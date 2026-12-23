// Pagamento di un acquisto: rata unica o più rate, con avviso in agenda.
import { avviso, controlla, dataIt, euro, oggi, supabase } from "./comune.js?v=21"
import { googleProntoAutomatico, mettiSuGoogleAutomatico, togliDaGoogle } from "./google-agenda.js?v=6"

const GIORNI_DEFAULT = 10
const GIORNI_PRIMA_RATA = 30

export function preparaPagamento(box, leggiTotale, { dividiRate = false, giorniPagamento = false } = {}) {
  const unica = box.querySelector(".rata-unica")
  const rate = box.querySelector(".rate")
  const elenco = box.querySelector(".elenco-rate")
  const campoGiorni = box.querySelector('[name="avviso_giorni"]')
  const campoScadenza = box.querySelector('[name="scadenza"]')
  const campoGiorniUnica = box.querySelector('[name="giorni_pagamento"]')
  const campoDataFattura = box.closest("form")?.querySelector("#fattura-data")
  const sommaNodo = box.querySelector("[data-somma]")

  for (const scelta of box.querySelectorAll('input[name="modalita_pagamento"]')) {
    scelta.addEventListener("change", aggiorna)
  }
  box.querySelector(".aggiungi-rata").addEventListener("click", () => {
    const prossima = elenco.children.length + 1
    aggiungiRiga("", "", GIORNI_PRIMA_RATA * prossima)
    aggiorna()
  })
  elenco.addEventListener("input", (evento) => {
    if (evento.target.name === "giorni_rata") {
      scriviScadenza(evento.target.closest(".riga-rata")?.querySelector('[name="data_rata"]'), evento.target.value)
    }
    aggiorna()
  })
  campoGiorniUnica?.addEventListener("input", () => {
    scriviScadenza(campoScadenza, campoGiorniUnica.value)
  })
  campoDataFattura?.addEventListener("input", ricalcolaScadenze)
  campoDataFattura?.addEventListener("change", ricalcolaScadenze)

  function modalita() {
    return box.querySelector('input[name="modalita_pagamento"]:checked')?.value || "unica"
  }

  function aggiungiRiga(importo = "", data = "", giorni = "") {
    const riga = document.createElement("div")
    riga.className = giorniPagamento ? "riga-rata con-giorni" : "riga-rata"
    const campoGiorniRata = giorniPagamento ? `
      <label>Giorni
        <input name="giorni_rata" type="number" min="0" max="9999" step="1" value="${giorni}">
      </label>
    ` : ""
    riga.innerHTML = `
      <label>Importo €
        <input name="importo_rata" type="number" min="0.01" step="0.01" value="${importo}" ${dividiRate ? "readonly tabindex=\"-1\"" : ""}>
      </label>
      ${campoGiorniRata}
      <label>Scadenza
        <input name="data_rata" type="date" value="${data}">
      </label>
      <button type="button" class="secondario togli-rata">Togli</button>
    `
    if (giorniPagamento && !data) {
      scriviScadenza(riga.querySelector('[name="data_rata"]'), giorni)
    }
    riga.querySelector(".togli-rata").addEventListener("click", () => {
      if (elenco.children.length <= 2) return
      riga.remove()
      aggiorna()
    })
    elenco.append(riga)
  }

  function dataFattura() {
    return campoDataFattura?.value || ""
  }

  function scriviScadenza(campo, giorni) {
    if (!giorniPagamento || !campo) return
    const scadenza = aggiungiGiorni(dataFattura(), giorni)
    if (scadenza) campo.value = scadenza
  }

  function ricalcolaScadenze() {
    scriviScadenza(campoScadenza, campoGiorniUnica?.value)
    for (const riga of elenco.querySelectorAll(".riga-rata")) {
      scriviScadenza(riga.querySelector('[name="data_rata"]'), riga.querySelector('[name="giorni_rata"]')?.value)
    }
  }

  function aggiorna() {
    const piuRate = modalita() === "rate"
    unica.hidden = piuRate
    rate.hidden = !piuRate
    const totale = centesimi(leggiTotale())
    for (const nodo of box.querySelectorAll("[data-conto], [data-importo-unica]")) {
      nodo.textContent = euro(totale / 100)
    }
    const campiImporto = [...elenco.querySelectorAll('[name="importo_rata"]')]
    if (dividiRate && campiImporto.length) {
      const importi = partiUguali(totale, campiImporto.length)
      campiImporto.forEach((campo, indice) => {
        campo.value = importi[indice].toFixed(2)
        campo.readOnly = true
      })
    }
    let somma = 0
    for (const campo of campiImporto) {
      const valore = Number(campo.value)
      if (valore > 0) somma += centesimi(valore)
    }
    if (sommaNodo) {
      sommaNodo.textContent = euro(somma / 100)
      sommaNodo.classList.toggle("scarto", piuRate && somma !== totale)
    }
    const blocca = elenco.children.length <= 2
    for (const bottone of elenco.querySelectorAll(".togli-rata")) bottone.disabled = blocca
  }

  function resetta() {
    const unicaScelta = box.querySelector('input[name="modalita_pagamento"][value="unica"]')
    if (unicaScelta) unicaScelta.checked = true
    campoGiorni.value = String(GIORNI_DEFAULT)
    if (campoGiorniUnica) campoGiorniUnica.value = String(GIORNI_PRIMA_RATA)
    campoScadenza.value = ""
    elenco.replaceChildren()
    if (giorniPagamento) {
      aggiungiRiga("", "", GIORNI_PRIMA_RATA)
      aggiungiRiga("", "", GIORNI_PRIMA_RATA * 2)
      ricalcolaScadenze()
    } else {
      aggiungiRiga()
      aggiungiRiga()
    }
    aggiorna()
  }

  function abilita(visibile) {
    box.hidden = !visibile
    box.disabled = !visibile
    if (visibile) aggiorna()
  }

  function leggi() {
    const giorni = leggiGiorni(campoGiorni.value)
    if (giorni === undefined) {
      return { errore: "I giorni di avviso sono un numero intero da 0 a 365. Di base sono 10." }
    }
    const totale = centesimi(leggiTotale())
    if (modalita() === "unica") {
      if (!campoScadenza.value) return { errore: "Indica la scadenza della rata unica." }
      return {
        avvisoGiorni: giorni,
        rate: [{ importo: totale / 100, data: campoScadenza.value }]
      }
    }
    const righe = [...elenco.querySelectorAll(".riga-rata")]
    if (righe.length < 2) return { errore: "Per più rate servono almeno due scadenze." }
    const calcolati = dividiRate ? partiUguali(totale, righe.length) : null
    const piano = []
    let somma = 0
    for (let indice = 0; indice < righe.length; indice += 1) {
      const riga = righe[indice]
      const importo = calcolati ? calcolati[indice] : Number(riga.querySelector('[name="importo_rata"]').value)
      const data = riga.querySelector('[name="data_rata"]').value
      if (!(importo > 0) || !data) return { errore: "Ogni rata ha un importo maggiore di zero e una scadenza." }
      const cent = centesimi(importo)
      somma += cent
      piano.push({ importo: cent / 100, data })
    }
    if (somma !== totale) {
      return {
        errore: `La somma delle rate (${euro(somma / 100)}) deve essere uguale al conto (${euro(totale / 100)}).`
      }
    }
    return { avvisoGiorni: giorni, rate: piano }
  }

  resetta()
  return { resetta, aggiorna, leggi, abilita }
}

export async function salvaScadenze({ movimentoId, fornitore, prodotto, piano, fattura = null, fatturaId = null }) {
  const { data: vivo, error: erroreUtente } = await supabase.auth.getUser()
  if (erroreUtente || !vivo.user) throw new Error("La sessione è scaduta. Esci e entra di nuovo.")
  const utente = vivo.user
  const autore = String(utente.user_metadata?.nome || utente.email?.split("@")[0] || "Utente").trim()
  const quante = piano.rate.length
  const appuntiCreati = []
  const eventiGoogle = []
  const oggiIso = oggi()
  let avvisoGoogle = ""
  try {
    for (let indice = 0; indice < quante; indice += 1) {
      const rata = piano.rate[indice]
      const numero = indice + 1
      const scadenza = String(rata.data).slice(0, 10)
      let appuntoId = null
      if (scadenza > oggiIso) {
        const appunto = controlla(await supabase.from("appunti").insert({
          utente_id: utente.id,
          data: dataAvviso(scadenza, piano.avvisoGiorni),
          testo: testoAvviso({
            fornitore,
            prodotto,
            numero,
            quante,
            importo: rata.importo,
            scadenza,
            fattura
          }),
          fatto: false,
          ripeti: true,
          ordine: numero,
          visibilita: "tutti",
          autore
        }).select("id, data, testo, ripeti").single())
        appuntoId = appunto.id
        appuntiCreati.push(appuntoId)
        const esitoGoogle = await mettiAvvisoSuGoogle(appunto, scadenza)
        if (esitoGoogle.evento) eventiGoogle.push(esitoGoogle.evento)
        if (esitoGoogle.errore) avvisoGoogle = esitoGoogle.errore
      }
      const rigaScadenza = {
        numero,
        importo: rata.importo,
        data_scadenza: scadenza,
        avviso_giorni: piano.avvisoGiorni,
        pagata: false,
        appunto_id: appuntoId
      }
      if (movimentoId) rigaScadenza.movimento_id = movimentoId
      if (fatturaId) rigaScadenza.fattura_passiva_id = fatturaId
      controlla(await supabase.from("scadenze").insert(rigaScadenza))
    }
    if (avvisoGoogle) {
      avviso(`L'avviso è in agenda, ma Google Calendar non si è aggiornato. ${avvisoGoogle}`, "info")
    }
  } catch (errore) {
    if (movimentoId) await supabase.from("scadenze").delete().eq("movimento_id", movimentoId)
    else if (fatturaId) await supabase.from("scadenze").delete().eq("fattura_passiva_id", fatturaId)
    if (appuntiCreati.length) await supabase.from("appunti").delete().in("id", appuntiCreati)
    await togliEventiGoogle(eventiGoogle)
    throw new Error(messaggioScadenze(errore))
  }
}

async function mettiAvvisoSuGoogle(appunto, scadenza) {
  if (!googleProntoAutomatico()) return {}
  try {
    const evento = await mettiSuGoogleAutomatico({
      ...appunto,
      fino_a: scadenza
    })
    if (!evento) return {}
    const { error } = await supabase.from("appunti").update({ google_event_id: evento }).eq("id", appunto.id)
    if (error) return { evento, errore: "Per ricordare il collegamento, esegui supabase/appunti-google.sql." }
    return { evento }
  } catch (errore) {
    return { errore: errore?.message || "Google non ha risposto." }
  }
}

async function togliEventiGoogle(ids) {
  if (!googleProntoAutomatico()) return
  for (const id of ids.filter(Boolean)) {
    try {
      await togliDaGoogle(id)
    } catch {
      // L'acquisto o la fattura restano comunque da sistemare.
    }
  }
}

export async function sincronizzaAvvisoPagato(appuntoId, pagata, scadenza) {
  if (!appuntoId || !googleProntoAutomatico()) return
  const { data: appunto, error } = await supabase.from("appunti").select("id, data, testo, ripeti, google_event_id").eq("id", appuntoId).maybeSingle()
  if (error || !appunto) return
  try {
    if (pagata) {
      if (appunto.google_event_id) {
        await togliDaGoogle(appunto.google_event_id)
        await supabase.from("appunti").update({ google_event_id: null }).eq("id", appuntoId)
      }
      return
    }
    if (!appunto.google_event_id) await mettiAvvisoSuGoogle(appunto, scadenza)
  } catch {
    // Il pagamento resta salvato anche se Google non risponde.
  }
}

function leggiGiorni(testo) {
  const grezzo = String(testo ?? "").trim()
  if (!/^\d+$/.test(grezzo)) return undefined
  const giorni = Number(grezzo)
  if (giorni > 365) return undefined
  return giorni
}

function aggiungiGiorni(iso, giorni) {
  const testo = String(giorni ?? "").trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || "")) || !/^\d{1,4}$/.test(testo)) return ""
  const data = new Date(`${iso}T12:00:00`)
  data.setDate(data.getDate() + Number(testo))
  const mese = String(data.getMonth() + 1).padStart(2, "0")
  const giorno = String(data.getDate()).padStart(2, "0")
  return `${data.getFullYear()}-${mese}-${giorno}`
}

function centesimi(valore) {
  return Math.round((Number(valore) || 0) * 100)
}

function partiUguali(totale, quante) {
  const n = Math.max(1, quante)
  const base = Math.floor(totale / n)
  const resto = totale - base * n
  return Array.from({ length: n }, (_, indice) => (base + (indice === n - 1 ? resto : 0)) / 100)
}

function sottraiGiorni(iso, giorni) {
  const [anno, mese, giorno] = String(iso).slice(0, 10).split("-").map(Number)
  const data = new Date(Date.UTC(anno, mese - 1, giorno))
  data.setUTCDate(data.getUTCDate() - giorni)
  return data.toISOString().slice(0, 10)
}

function dataAvviso(scadenza, giorni) {
  const calcolata = sottraiGiorni(scadenza, giorni)
  const oggiIso = oggi()
  return calcolata < oggiIso ? oggiIso : calcolata
}

function testoAvviso({ fornitore, prodotto, numero, quante, importo, scadenza, fattura }) {
  const rata = quante === 1 ? "rata unica" : `rata ${numero} di ${quante}`
  const chi = fornitore || "Fornitore"
  const cosa = prodotto || "Prodotto"
  const base = `Pagamento in scadenza: ${chi} — ${cosa} — ${rata} — ${euro(importo)}. Scade il ${dataIt(scadenza)}.`
  if (!fattura) return base
  return `${base} Fattura n. ${fattura.numero} del ${dataIt(fattura.data)}, emessa da ${fattura.emettitore}. Modalità: ${fattura.metodo}.`
}

export async function registraAcquistiPagati({ voci, piano, fattura }) {
  const gruppo = voci.length > 1 ? crypto.randomUUID() : ""
  const creati = []
  const aggiornate = []
  const importo = piano.rate.reduce((somma, rata) => somma + Number(rata.importo || 0), 0)
  const fatturaCreata = await creaFatturaPassiva(fattura, importo)
  try {
    for (const voce of voci) {
      const creato = controlla(await supabase.from("movimenti_magazzino").insert({
        prodotto_id: voce.prodottoId,
        data: oggi(),
        tipo: "carico",
        quantita: voce.pezzi,
        prezzo_acquisto: voce.prezzoUnitario,
        note: gruppo ? `gruppo:${gruppo}` : null
      }).select("id").single())
      creati.push(creato.id)
    }
    const fornitori = [...new Set(voci.map((voce) => voce.fornitore).filter(Boolean))]
    await salvaScadenze({
      movimentoId: creati[0],
      fornitore: fornitori.join(", ") || "Fornitore",
      prodotto: voci.map((voce) => voce.prodotto).filter(Boolean).join(", "),
      piano,
      fattura,
      fatturaId: fatturaCreata.id
    })
    for (let indice = 0; indice < voci.length; indice += 1) {
      controlla(await supabase.from("offerte_prodotto").update({
        stato: "acquistata",
        movimento_id: creati[indice],
        fattura_passiva_id: fatturaCreata.id
      }).eq("id", voci[indice].id))
      aggiornate.push(voci[indice].id)
    }
  } catch (errore) {
    if (aggiornate.length) {
      await supabase.from("offerte_prodotto").update({
        stato: "da_acquistare",
        movimento_id: null,
        fattura_passiva_id: null
      }).in("id", aggiornate)
    }
    if (creati.length) await supabase.from("movimenti_magazzino").delete().in("id", creati)
    await supabase.from("fatture_passive").delete().eq("id", fatturaCreata.id)
    throw errore
  }
}

export async function registraFatturaPassivaLibera({ descrizione, fattura, piano }) {
  const importo = piano.rate.reduce((somma, rata) => somma + Number(rata.importo || 0), 0)
  const creata = await creaFatturaPassiva(fattura, importo, descrizione)
  try {
    await salvaScadenze({
      movimentoId: null,
      fornitore: fattura.emettitore,
      prodotto: descrizione,
      piano,
      fattura,
      fatturaId: creata.id
    })
  } catch (errore) {
    await supabase.from("fatture_passive").delete().eq("id", creata.id)
    throw errore
  }
}

async function togliAvvisiGoogleDeiMovimenti(ids) {
  if (!ids?.length || !googleProntoAutomatico()) return
  const scadenze = await supabase.from("scadenze").select("appunto_id").in("movimento_id", ids)
  const appuntoIds = [...new Set((scadenze.data || []).map((voce) => voce.appunto_id).filter(Boolean))]
  if (!appuntoIds.length) return
  const appunti = await supabase.from("appunti").select("google_event_id").in("id", appuntoIds)
  await togliEventiGoogle((appunti.data || []).map((voce) => voce.google_event_id))
}

async function creaFatturaPassiva(fattura, importo, descrizione = "") {
  const riga = {
    numero: fattura.numero,
    data_fattura: fattura.data,
    emettitore: fattura.emettitore,
    metodo: fattura.metodo,
    importo
  }
  const testo = String(descrizione || "").trim()
  if (testo) riga.descrizione = testo
  try {
    return controlla(await supabase.from("fatture_passive").insert(riga).select("id").single())
  } catch (errore) {
    const testo = String(errore?.message || "")
    if (/fatture_passive|schema cache|does not exist|could not find/i.test(testo)) {
      throw new Error("Per salvare le fatture passive, in Supabase esegui una volta il file fatture_passive.sql.")
    }
    throw errore
  }
}

export async function annullaMovimentiAcquisto(movimentoId) {
  if (!movimentoId) return
  const riga = controlla(await supabase.from("movimenti_magazzino").select("note").eq("id", movimentoId).maybeSingle())
  let ids = [movimentoId]
  if (String(riga?.note || "").startsWith("gruppo:")) {
    const fratelli = controlla(await supabase.from("movimenti_magazzino").select("id").eq("note", riga.note)) || []
    if (fratelli.length) ids = fratelli.map((voce) => voce.id)
  }
  let fatture = []
  const collegate = await supabase.from("offerte_prodotto").select("fattura_passiva_id").in("movimento_id", ids)
  if (!collegate.error) {
    fatture = [...new Set((collegate.data || []).map((voce) => voce.fattura_passiva_id).filter(Boolean))]
  }
  await togliAvvisiGoogleDeiMovimenti(ids)
  const ripristino = await supabase.from("offerte_prodotto").update({
    stato: "da_acquistare",
    movimento_id: null,
    fattura_passiva_id: null
  }).in("movimento_id", ids)
  if (ripristino.error && /fattura_passiva/i.test(ripristino.error.message || "")) {
    controlla(await supabase.from("offerte_prodotto").update({
      stato: "da_acquistare",
      movimento_id: null
    }).in("movimento_id", ids))
  } else if (ripristino.error) {
    throw ripristino.error
  }
  controlla(await supabase.from("movimenti_magazzino").delete().in("id", ids))
  if (fatture.length) await supabase.from("fatture_passive").delete().in("id", fatture)
}

function messaggioScadenze(errore) {
  const testo = String(errore?.message || errore || "")
  if (/ripeti/i.test(testo)) {
    return "Per ripetere l'avviso ogni giorno in agenda, esegui una volta il file appunti-ripeti.sql."
  }
  if (/movimento_id/i.test(testo) && /null/i.test(testo)) {
    return "Per registrare una bolletta, in Supabase esegui di nuovo il file fatture_passive.sql."
  }
  if (/descrizione/i.test(testo)) {
    return "Per registrare una bolletta, in Supabase esegui di nuovo il file fatture_passive.sql."
  }
  if (/fatture_passive|fattura_passiva/i.test(testo)) {
    return "Per salvare le fatture passive, in Supabase esegui una volta il file fatture_passive.sql."
  }
  if (/schema cache|could not find the table|does not exist/i.test(testo)) {
    return "Le scadenze non sono ancora pronte. In Supabase esegui una volta il file scadenze.sql, poi riprova."
  }
  return testo || "Non riesco a salvare le scadenze."
}
