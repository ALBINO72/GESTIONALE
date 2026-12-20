// Il foglio dell'offerta. I pulsanti chiamano le funzioni di Supabase.
import {
  aggiornaAvvisoPreventivi, avviso, bottone, caricaDatiAzienda, chiedi, controlla, dataIt, DITTA, entra, euro, indirizzo, indirizzoDitta, invioNonChiude, mostraSchedaProdotto, numeroFattura, numeroOfferta, offertaAccettata, oggi, parametro, quantita,
  pillola, riempiSelect, spiegaErrore, STATI_OFFERTA, statoPreventivo, supabase, uno, vuoto
} from "./comune.js?v=12"
import { disegnaRigheDocumento, scriviCliente, scriviContesto, scriviDitta, scriviTotali } from "./documenti.js?v=10"
import { arrotonda, importoRiga, totali } from "./totali.js?v=2"
import {
  accettaOfferta, annullaAccettazione, emettiFattura,
  nuovaRevisione, rifiutaOfferta
} from "./flusso.js"

const sessione = await entra()
const offertaId = parametro("id")
const tornaElenco = document.querySelector("#torna-elenco")
const indietro = parametro("ritorno")
if (tornaElenco) {
  tornaElenco.href = /^offerte\.html([?#].*)?$/.test(indietro) ? indietro : "offerte.html"
  tornaElenco.title = "Torna all'elenco preventivi"
  tornaElenco.setAttribute("aria-label", "Torna all'elenco preventivi")
}

if (sessione && !offertaId) avviso("Manca il preventivo.", "errore")

if (sessione && offertaId) {
  document.querySelector("#data-fattura").value = oggi()
  document.querySelector("#accetta").addEventListener("click", () => azione("accetta"))
  document.querySelector("#revisione").addEventListener("click", () => azione("revisione"))
  document.querySelector("#rifiuta").addEventListener("click", () => azione("rifiuta"))
  document.querySelector("#annulla-accettazione").addEventListener("click", () => azione("riapri"))
  document.querySelector("#fattura").addEventListener("click", creaFattura)
  document.querySelector("#stampa").addEventListener("click", async () => {
    await salvaSconto()
    const conPrezzi = await chiediStampaPrezzi()
    if (conPrezzi == null) return
    if (datiStampaOfferta) {
      scriviStampaOfferta({ ...datiStampaOfferta, scontoTesto, conPrezzi })
    }
    window.print()
  })
  const bottoneDuplica = document.querySelector("#duplica")
  const modaleDuplica = document.querySelector("#modale-duplica")
  const formDuplica = document.querySelector("#modulo-duplica")
  const modaleCliente = document.querySelector("#modale-cliente")
  const formCliente = document.querySelector("#modulo-cliente")
  const modaleCantiere = document.querySelector("#modale-cantiere")
  const formCantiere = document.querySelector("#modulo-cantiere")
  const modaleUnita = document.querySelector("#modale-unita")
  const formUnita = document.querySelector("#modulo-unita")
  const modaleLavoro = document.querySelector("#modale-lavoro")
  const formLavoro = document.querySelector("#modulo-lavoro")
  let clienti = []
  let cantieri = []
  let unita = []
  let lavori = []
  let scheda = null
  let extraRighe = []
  let tabellaExtraMancante = false
  let esclusioni = []
  let tabellaEsclusaMancante = false
  let prodottiExtra = []
  let scontoTesto = ""
  let scontoAperto = false
  let scontoSalvabile = true
  let totaleSconto = 0
  let datiStampaOfferta = null
  const modaleExtra = document.querySelector("#modale-extra")
  const formExtra = document.querySelector("#modulo-extra")
  document.querySelector("#apri-extra").addEventListener("click", apriExtra)
  document.querySelector("#chiudi-extra").addEventListener("click", () => modaleExtra.close())
  modaleExtra.addEventListener("click", (evento) => {
    if (evento.target === modaleExtra) modaleExtra.close()
  })
  formExtra.addEventListener("submit", aggiungiExtra)
  invioNonChiude(formExtra)
  document.querySelector("#extra-fornitore").addEventListener("change", caricaProdottiExtra)
  document.querySelector("#extra-prodotto").addEventListener("change", compilaProdottoExtra)
  bottoneDuplica.addEventListener("click", apriDuplica)
  formDuplica.addEventListener("submit", duplica)
  invioNonChiude(formDuplica)
  document.querySelector("#chiudi-duplica").addEventListener("click", () => modaleDuplica.close())
  modaleDuplica.addEventListener("click", (evento) => {
    if (evento.target === modaleDuplica) modaleDuplica.close()
  })
  formDuplica.cliente_id.addEventListener("change", () => aggiornaCantieri(""))
  formDuplica.cantiere_id.addEventListener("change", () => aggiornaUnita(""))
  formDuplica.unita_id.addEventListener("change", () => aggiornaLavori(""))
  document.querySelector("#nuovo-cliente").addEventListener("click", apriCliente)
  document.querySelector("#nuovo-cantiere").addEventListener("click", apriCantiere)
  document.querySelector("#nuovo-unita").addEventListener("click", apriUnita)
  document.querySelector("#nuovo-lavoro").addEventListener("click", apriLavoro)
  document.querySelector("#chiudi-cliente").addEventListener("click", () => modaleCliente.close())
  document.querySelector("#chiudi-cantiere").addEventListener("click", () => modaleCantiere.close())
  document.querySelector("#chiudi-unita").addEventListener("click", () => modaleUnita.close())
  document.querySelector("#chiudi-lavoro").addEventListener("click", () => modaleLavoro.close())
  formCliente.addEventListener("submit", salvaCliente)
  formCantiere.addEventListener("submit", salvaCantiere)
  formUnita.addEventListener("submit", salvaUnita)
  formLavoro.addEventListener("submit", salvaLavoro)
  invioNonChiude(formCliente)
  invioNonChiude(formCantiere)
  invioNonChiude(formUnita)
  invioNonChiude(formLavoro)
  for (const dialogo of [modaleCliente, modaleCantiere, modaleUnita, modaleLavoro]) {
    dialogo.addEventListener("click", (evento) => {
      if (evento.target === dialogo) dialogo.close()
    })
  }
  const ICONA_NON_ESEGUITO = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7.5 16.5L16.5 7.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
  const ICONA_RIMETTI = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h9a6 6 0 1 1 0 12h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
  await carica()

  async function carica() {
    try {
      const offerta = uno(await leggi())
      scheda = offerta
      if (!offerta) {
        avviso("Preventivo non trovato.", "errore")
        bottoneDuplica.hidden = true
        return
      }
      const computazione = uno(offerta.computazioni)
      const lavoro = uno(computazione?.lavori)
      const unita = uno(lavoro?.unita)
      const cantiere = uno(unita?.cantieri)
      const cliente = uno(cantiere?.clienti)
      const righeBase = [...(computazione?.computazione_righe || [])].sort((a, b) => a.ordine - b.ordine)
      const fattura = (offerta.fatture || []).find((voce) => voce.stato !== "annullata") || null
      const caricati = await leggiExtra()
      extraRighe = caricati.righe
      tabellaExtraMancante = caricati.mancante
      const segnate = await leggiEsclusioni()
      esclusioni = segnate.righe
      tabellaEsclusaMancante = segnate.mancante
      const segnateId = new Set(esclusioni.map((voce) => voce.computazione_riga_id))
      const righe = righeBase.map((riga) => ({ ...riga, nonEseguita: segnateId.has(riga.id) }))

      await caricaDatiAzienda()
      scriviDitta(document.querySelector("#ditta"))
      document.querySelector("#numero").textContent = numeroOfferta(offerta.numero, offerta.revisione)
      document.querySelector("#data").textContent = dataIt(offerta.data)
      document.querySelector("#stato").replaceChildren(pillola(statoPreventivo(offerta), STATI_OFFERTA))
      scriviCliente(document.querySelector("#cliente"), cliente)
      scriviContesto(document.querySelector("#contesto"), { cantiere, unita, lavoro })
      const statoVisibile = statoPreventivo(offerta)
      const accettata = offertaAccettata(statoVisibile)
      const siPossonoAggiungere = accettata && !fattura
      const nelFoglio = siPossonoAggiungere
        ? [...righe, ...extraRighe.map((riga) => ({ ...riga, extra: true }))]
        : righe
      disegnaRigheDocumento(document.querySelector("#righe"), nelFoglio, siPossonoAggiungere ? {
        azioneRiga: iconaRiga
      } : {})
      const conto = scriviTotali(document.querySelector("#totali"), nelFoglio, 0, false)
      if (!scontoAperto) scontoTesto = String(offerta.sconto_testo || "")
      preparaSconto(conto.totale)
      datiStampaOfferta = { offerta, cliente, cantiere, lavoro, righe: nelFoglio }
      scriviStampaOfferta({ ...datiStampaOfferta, scontoTesto })
      scriviContoNonEseguito(righe, nelFoglio)
      document.querySelector("#nota-non-eseguito").hidden = !siPossonoAggiungere
      disegnaExtra(siPossonoAggiungere)
      document.querySelector("#note").textContent = offerta.note || ""
      document.title = `${numeroOfferta(offerta.numero, offerta.revisione)} · Albino`
      aggiornaAvvisoPreventivi()

      bottoneDuplica.hidden = false
      const aperta = statoVisibile === "emessa"
      document.querySelector("#accetta").hidden = !aperta
      document.querySelector("#revisione").hidden = !aperta
      document.querySelector("#rifiuta").hidden = !aperta
      document.querySelector("#annulla-accettazione").hidden = !(accettata && !fattura)
      document.querySelector("#apri-extra").hidden = !siPossonoAggiungere
      document.querySelector("#blocco-fattura").hidden = !(accettata && !fattura)
      document.querySelector("#fattura").hidden = !(accettata && !fattura)
      const vai = document.querySelector("#vai-fattura")
      if (fattura) {
        vai.hidden = false
        vai.href = indirizzo("fattura.html", { id: fattura.id })
        vai.textContent = `Apri fattura ${numeroFattura(fattura.numero, fattura.anno)}`
      } else {
        vai.hidden = true
      }
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function leggi() {
    return supabase.from("offerte").select(`
      *,
      fatture (id, numero, anno, stato),
      computazioni (
        id, titolo, note, iva_percentuale,
        computazione_righe (*),
        lavori (
          id, titolo, stato,
          unita (
            id, nome, cantiere_id,
            cantieri (
              id, nome, cliente_id,
              clienti (*)
            )
          )
        )
      )
    `).eq("id", offertaId).maybeSingle().then((risposta) => {
      if (risposta.error) throw risposta.error
      return risposta.data
    })
  }

  async function azione(tipo) {
    try {
      if (tipo === "accetta") {
        const domanda = Number(scheda?.revisione) > 0
          ? "Segnare la revisione come accettata?"
          : "Segnare il preventivo come accettato?"
        if (!await chiedi(domanda)) return
        await accettaOfferta(offertaId)
        avviso("Preventivo accettato.")
      }
      if (tipo === "revisione") {
        if (!await chiedi("Creare una revisione? Questo preventivo diventa Revisionato e si apre una nuova bozza.")) return
        const nuovaId = await nuovaRevisione(offertaId)
        location.href = indirizzo("computazione.html", { id: nuovaId })
        return
      }
      if (tipo === "rifiuta") {
        if (!await chiedi("Segnare il preventivo come rifiutato?")) return
        await rifiutaOfferta(offertaId)
        avviso("Preventivo rifiutato.")
      }
      if (tipo === "riapri") {
        if (!await chiedi("Annullare l'accettazione e riaprire il preventivo?")) return
        await annullaAccettazione(offertaId)
        avviso("Accettazione annullata.")
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function creaFattura() {
    const previste = (uno(scheda?.computazioni)?.computazione_righe || [])
    const segnateId = new Set(esclusioni.map((voce) => voce.computazione_riga_id))
    const restaQualcosa = previste.some((riga) => !segnateId.has(riga.id)) || extraRighe.length > 0
    if (!restaQualcosa) {
      avviso("Non resta niente da fatturare. Rimetti almeno una riga.", "errore")
      return
    }
    if (!await chiedi("Emettere la fattura da questo preventivo?")) return
    try {
      const id = await emettiFattura(offertaId, document.querySelector("#data-fattura").value || oggi())
      location.href = indirizzo("fattura.html", { id })
    } catch (errore) {
      const messaggio = spiegaErrore(errore)
      if (/già una fattura/i.test(messaggio)) {
        const { data } = await supabase.from("fatture").select("id").eq("offerta_id", offertaId).neq("stato", "annullata").maybeSingle()
        if (data?.id) {
          location.href = indirizzo("fattura.html", { id: data.id })
          return
        }
      }
      avviso(messaggio, "errore")
    }
  }

  function iconaRiga(riga) {
    const etichetta = riga.nonEseguita ? "Rimetti in fattura" : "Non eseguito"
    const pulsante = document.createElement("button")
    pulsante.type = "button"
    pulsante.className = riga.nonEseguita ? "icona-riga rimetti" : "icona-riga non-eseguito"
    pulsante.title = etichetta
    pulsante.dataset.etichetta = etichetta
    pulsante.setAttribute("aria-label", etichetta)
    pulsante.innerHTML = riga.nonEseguita ? ICONA_RIMETTI : ICONA_NON_ESEGUITO
    pulsante.addEventListener("click", () => segnaNonEseguito(riga))
    return pulsante
  }

  function scriviContoNonEseguito(righe, nelFoglio) {
    const conto = document.querySelector("#conto-non-eseguito")
    const escluse = righe.filter((riga) => riga.nonEseguita)
    if (!escluse.length) {
      conto.hidden = true
      conto.textContent = ""
      return
    }
    const tolto = totali(escluse, 0).totale
    const inFattura = totali(nelFoglio.filter((riga) => !riga.nonEseguita), 0).totale
    conto.hidden = false
    conto.textContent = `Non eseguito: ${euro(tolto)}. In fattura entra ${euro(inFattura)}.`
  }

  async function leggiEsclusioni() {
    const risposta = await supabase
      .from("offerta_non_eseguita")
      .select("id, computazione_riga_id")
      .eq("offerta_id", offertaId)
    if (risposta.error) {
      const testo = String(risposta.error.message || "")
      if (/offerta_non_eseguita|schema cache|does not exist|could not find/i.test(testo)) {
        return { mancante: true, righe: [] }
      }
      throw risposta.error
    }
    return { mancante: false, righe: risposta.data || [] }
  }

  async function segnaNonEseguito(riga) {
    if (tabellaEsclusaMancante) {
      avviso("Per segnare una riga non eseguita, in Supabase esegui una volta il file offerta_non_eseguita.sql.", "errore")
      return
    }
    const giaSegnata = esclusioni.find((voce) => voce.computazione_riga_id === riga.id)
    const domanda = giaSegnata
      ? `Rimettere «${riga.descrizione}» in fattura?`
      : `Segnare «${riga.descrizione}» come non eseguito? Resta sul preventivo e non entra in fattura.`
    if (!await chiedi(domanda, giaSegnata ? {} : { ok: "Non eseguito", esci: "Annulla" })) return
    try {
      if (giaSegnata) {
        controlla(await supabase.from("offerta_non_eseguita").delete().eq("id", giaSegnata.id))
      } else {
        controlla(await supabase.from("offerta_non_eseguita").insert({
          offerta_id: offertaId,
          computazione_riga_id: riga.id
        }))
      }
      await carica()
    } catch (errore) {
      const testo = String(errore?.message || "")
      avviso(/offerta_non_eseguita|schema cache|does not exist|could not find/i.test(testo)
        ? "Per segnare una riga non eseguita, in Supabase esegui una volta il file offerta_non_eseguita.sql."
        : spiegaErrore(errore), "errore")
    }
  }

  async function leggiExtra() {
    const risposta = await supabase
      .from("offerta_extra")
      .select("*")
      .eq("offerta_id", offertaId)
      .order("ordine")
    if (risposta.error) {
      const testo = String(risposta.error.message || "")
      if (/offerta_extra|schema cache|does not exist|could not find/i.test(testo)) {
        return { mancante: true, righe: [] }
      }
      throw risposta.error
    }
    return { mancante: false, righe: risposta.data || [] }
  }

  function disegnaExtra(visibile) {
    const elenco = document.querySelector("#elenco-extra")
    elenco.replaceChildren()
    if (!visibile) {
      if (modaleExtra.open) modaleExtra.close()
      return
    }
    if (tabellaExtraMancante) {
      const avvisoTabella = document.createElement("p")
      avvisoTabella.className = "avviso errore"
      avvisoTabella.textContent = "Per salvare i lavori extra, in Supabase esegui una volta il file offerta_extra.sql."
      elenco.append(avvisoTabella)
      return
    }
    if (!extraRighe.length) {
      const vuotoElenco = document.createElement("p")
      vuotoElenco.className = "muted"
      vuotoElenco.textContent = "Nessun lavoro extra."
      elenco.append(vuotoElenco)
      return
    }
    for (const riga of extraRighe) {
      const voce = document.createElement("div")
      voce.className = "azioni-riga"
      const testo = document.createElement("span")
      const pezzi = riga.quantita_testo || (riga.quantita == null ? "" : String(riga.quantita).replace(".", ","))
      testo.textContent = pezzi
        ? `${riga.descrizione} · ${pezzi} · ${euro(riga.prezzo_unitario)}`
        : `${riga.descrizione} · ${euro(riga.prezzo_unitario)}`
      voce.append(testo, bottone("Togli", () => togliExtra(riga), "pericolo"))
      elenco.append(voce)
    }
  }

  async function apriExtra() {
    if (tabellaExtraMancante) {
      avviso("Per salvare i lavori extra, in Supabase esegui una volta il file offerta_extra.sql.", "errore")
      return
    }
    try {
      await preparaModuloExtra()
      modaleExtra.showModal()
      document.querySelector("#extra-descrizione").focus()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function preparaModuloExtra() {
    avvisoExtra("")
    formExtra.reset()
    prodottiExtra = []
    const fornitori = controlla(await supabase.from("fornitori").select("id, nome").order("nome")) || []
    riempiSelect(document.querySelector("#extra-fornitore"), fornitori, (voce) => voce.nome)
    riempiSelect(document.querySelector("#extra-prodotto"), [], () => "")
    mostraSchedaProdotto(document.querySelector("#extra-scheda"), null)
  }

  async function caricaProdottiExtra() {
    const fornitoreId = document.querySelector("#extra-fornitore").value
    if (!fornitoreId) {
      prodottiExtra = []
      riempiSelect(document.querySelector("#extra-prodotto"), [], () => "")
      mostraSchedaProdotto(document.querySelector("#extra-scheda"), null)
      return
    }
    prodottiExtra = controlla(await supabase.from("prodotti").select("*").eq("fornitore_id", fornitoreId).eq("attivo", true).order("descrizione")) || []
    riempiSelect(document.querySelector("#extra-prodotto"), prodottiExtra, (prodotto) => prodotto.descrizione)
    compilaProdottoExtra()
  }

  function compilaProdottoExtra() {
    const prodotto = prodottiExtra.find((voce) => voce.id === document.querySelector("#extra-prodotto").value)
    mostraSchedaProdotto(document.querySelector("#extra-scheda"), prodotto)
    if (!prodotto) return
    document.querySelector("#extra-descrizione").value = prodotto.descrizione
    document.querySelector("#extra-prezzo").value = Number(prodotto.prezzo || 0)
  }

  function avvisoExtra(testo) {
    const elemento = document.querySelector("#avviso-extra")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  function leggiQuantitaExtra(valore) {
    const scritto = String(valore || "").trim()
    if (!scritto) return { quantita: null, testo: null }
    const normalizzato = scritto.replace(",", ".")
    if (/^\d+(\.\d+)?$/.test(normalizzato)) {
      const numero = Number(normalizzato)
      if (numero <= 0) {
        throw new Error("Se scrivi un numero, deve essere maggiore di zero. Altrimenti scrivi una frase o lascia vuoto.")
      }
      return { quantita: numero, testo: null }
    }
    return { quantita: null, testo: scritto }
  }

  async function aggiungiExtra(evento) {
    evento.preventDefault()
    const descrizione = document.querySelector("#extra-descrizione").value.trim()
    if (!descrizione) {
      avvisoExtra("Scrivi la descrizione.")
      return
    }
    let quantitaSalvata
    try {
      quantitaSalvata = leggiQuantitaExtra(document.querySelector("#extra-quantita").value)
    } catch (errore) {
      avvisoExtra(errore.message)
      return
    }
    const prezzo = Number(document.querySelector("#extra-prezzo").value)
    if (!(prezzo >= 0) || Number.isNaN(prezzo)) {
      avvisoExtra("Il prezzo non è valido.")
      return
    }
    const prodotto = prodottiExtra.find((voce) => voce.id === document.querySelector("#extra-prodotto").value)
    const salva = formExtra.querySelector("button[type=submit]")
    salva.disabled = true
    try {
      controlla(await supabase.from("offerta_extra").insert({
        offerta_id: offertaId,
        prodotto_id: prodotto?.id || null,
        descrizione,
        quantita: quantitaSalvata.quantita,
        quantita_testo: quantitaSalvata.testo,
        prezzo_unitario: prezzo,
        unita_misura: prodotto && quantitaSalvata.quantita != null ? (prodotto.unita_misura || "pz") : "pz",
        ordine: extraRighe.length
      }))
      avviso("Lavoro extra aggiunto. Entra in fattura quando premi Emetti fattura.")
      await carica()
      await preparaModuloExtra()
      document.querySelector("#extra-descrizione").focus()
    } catch (errore) {
      const testo = String(errore?.message || "")
      avvisoExtra(/offerta_extra|schema cache|does not exist|could not find/i.test(testo)
        ? "Per salvare i lavori extra, in Supabase esegui una volta il file offerta_extra.sql."
        : spiegaErrore(errore))
    } finally {
      salva.disabled = false
    }
  }

  async function togliExtra(riga) {
    if (!await chiedi(`Togliere ${riga.descrizione}?`)) return
    try {
      controlla(await supabase.from("offerta_extra").delete().eq("id", riga.id))
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function apriDuplica() {
    avvisoDuplica("")
    const computazione = uno(scheda?.computazioni)
    if (!computazione) {
      avviso("Questo preventivo non ha una computazione da copiare.", "errore")
      return
    }
    try {
      await caricaDestinazioni()
      const lavoro = uno(computazione.lavori)
      const voceUnita = uno(lavoro?.unita)
      const cantiere = uno(voceUnita?.cantieri)
      formDuplica.cliente_id.value = cantiere?.cliente_id || ""
      aggiornaCantieri(cantiere?.id || "")
      aggiornaUnita(voceUnita?.id || "")
      aggiornaLavori(lavoro?.id || "")
      modaleDuplica.showModal()
      formDuplica.cliente_id.focus()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function caricaDestinazioni() {
    clienti = controlla(await supabase.from("clienti").select("id, nome").order("nome")) || []
    cantieri = controlla(await supabase.from("cantieri").select("id, nome, cliente_id").order("nome")) || []
    unita = controlla(await supabase.from("unita").select("id, nome, cantiere_id").order("nome")) || []
    lavori = controlla(await supabase.from("lavori").select("id, titolo, unita_id").order("titolo")) || []
    riempiSelect(formDuplica.cliente_id, clienti, (cliente) => cliente.nome)
  }

  function nomeDi(elenco, id) {
    return elenco.find((voce) => voce.id === id)?.nome || elenco.find((voce) => voce.id === id)?.titolo || ""
  }

  function aggiornaCantieri(selezionato = "") {
    const delCliente = cantieri.filter((cantiere) => cantiere.cliente_id === formDuplica.cliente_id.value)
    riempiSelect(formDuplica.cantiere_id, delCliente, (cantiere) => cantiere.nome, selezionato)
    document.querySelector("#nuovo-cantiere").disabled = !formDuplica.cliente_id.value
    aggiornaUnita("")
  }

  function aggiornaUnita(selezionato = "") {
    const delCantiere = unita.filter((voce) => voce.cantiere_id === formDuplica.cantiere_id.value)
    const scelta = selezionato || (delCantiere.length === 1 ? delCantiere[0].id : "")
    riempiSelect(formDuplica.unita_id, delCantiere, (voce) => voce.nome, scelta)
    document.querySelector("#nuovo-unita").disabled = !formDuplica.cantiere_id.value
    aggiornaLavori("")
  }

  function aggiornaLavori(selezionato = "") {
    const dellUnita = lavori.filter((lavoro) => lavoro.unita_id === formDuplica.unita_id.value)
    const scelta = selezionato || (dellUnita.length === 1 ? dellUnita[0].id : "")
    riempiSelect(formDuplica.lavoro_id, dellUnita, (lavoro) => lavoro.titolo, scelta)
    document.querySelector("#nuovo-lavoro").disabled = !formDuplica.unita_id.value
  }

  function avvisoPopup(elemento, testo) {
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  function avvisoDuplica(testo) {
    avvisoPopup(document.querySelector("#avviso-duplica"), testo)
  }

  function apriCliente() {
    formCliente.reset()
    avvisoPopup(document.querySelector("#avviso-cliente"), "")
    modaleCliente.showModal()
    formCliente.nome.focus()
  }

  function apriCantiere() {
    if (!formDuplica.cliente_id.value) return
    formCantiere.reset()
    document.querySelector("#cliente-scelto").textContent = `Cliente: ${nomeDi(clienti, formDuplica.cliente_id.value)}`
    avvisoPopup(document.querySelector("#avviso-cantiere"), "")
    modaleCantiere.showModal()
    formCantiere.nome.focus()
  }

  function apriUnita() {
    if (!formDuplica.cantiere_id.value) return
    formUnita.reset()
    document.querySelector("#cantiere-scelto").textContent = `Cantiere: ${nomeDi(cantieri, formDuplica.cantiere_id.value)}`
    avvisoPopup(document.querySelector("#avviso-unita"), "")
    modaleUnita.showModal()
    formUnita.nome.focus()
  }

  function apriLavoro() {
    if (!formDuplica.unita_id.value) return
    formLavoro.reset()
    formLavoro.data_richiesta.value = oggi()
    document.querySelector("#unita-scelta").textContent = `Unità: ${nomeDi(unita, formDuplica.unita_id.value)}`
    avvisoPopup(document.querySelector("#avviso-lavoro"), "")
    modaleLavoro.showModal()
    formLavoro.titolo.focus()
  }

  async function salvaCliente(evento) {
    evento.preventDefault()
    const bottoneSalva = formCliente.querySelector("button[type=submit]")
    const dati = {
      nome: formCliente.nome.value.trim(),
      tipo: formCliente.tipo.value,
      codice_fiscale: vuoto(formCliente.codice_fiscale.value),
      partita_iva: vuoto(formCliente.partita_iva.value),
      telefono: vuoto(formCliente.telefono.value),
      email: vuoto(formCliente.email.value),
      indirizzo: vuoto(formCliente.indirizzo.value),
      cap: vuoto(formCliente.cap.value),
      citta: vuoto(formCliente.citta.value),
      note: vuoto(formCliente.note.value)
    }
    bottoneSalva.disabled = true
    try {
      const creato = controlla(await supabase.from("clienti").insert(dati).select("id, nome").single())
      clienti.push(creato)
      clienti.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      riempiSelect(formDuplica.cliente_id, clienti, (cliente) => cliente.nome, creato.id)
      aggiornaCantieri("")
      modaleCliente.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-cliente"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function salvaCantiere(evento) {
    evento.preventDefault()
    const bottoneSalva = formCantiere.querySelector("button[type=submit]")
    const dati = {
      cliente_id: formDuplica.cliente_id.value,
      nome: formCantiere.nome.value.trim(),
      indirizzo: vuoto(formCantiere.indirizzo.value),
      cap: vuoto(formCantiere.cap.value),
      citta: vuoto(formCantiere.citta.value),
      stato: formCantiere.stato.value,
      note: vuoto(formCantiere.note.value)
    }
    bottoneSalva.disabled = true
    try {
      const creato = controlla(await supabase.from("cantieri").insert(dati).select("id, nome, cliente_id").single())
      cantieri.push(creato)
      cantieri.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      aggiornaCantieri(creato.id)
      modaleCantiere.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-cantiere"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function salvaUnita(evento) {
    evento.preventDefault()
    const bottoneSalva = formUnita.querySelector("button[type=submit]")
    const dati = {
      cantiere_id: formDuplica.cantiere_id.value,
      nome: formUnita.nome.value.trim(),
      piano: vuoto(formUnita.piano.value),
      tipologia: formUnita.tipologia.value,
      note: vuoto(formUnita.note.value)
    }
    bottoneSalva.disabled = true
    try {
      const creata = controlla(await supabase.from("unita").insert(dati).select("id, nome, cantiere_id").single())
      unita.push(creata)
      aggiornaUnita(creata.id)
      modaleUnita.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-unita"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function salvaLavoro(evento) {
    evento.preventDefault()
    const bottoneSalva = formLavoro.querySelector("button[type=submit]")
    const dati = {
      unita_id: formDuplica.unita_id.value,
      titolo: formLavoro.titolo.value.trim(),
      descrizione: vuoto(formLavoro.descrizione.value),
      stato: formLavoro.stato.value,
      data_richiesta: formLavoro.data_richiesta.value
    }
    bottoneSalva.disabled = true
    try {
      const creato = controlla(await supabase.from("lavori").insert(dati).select("id, titolo, unita_id").single())
      lavori.push(creato)
      lavori.sort((a, b) => a.titolo.localeCompare(b.titolo, "it"))
      aggiornaLavori(creato.id)
      modaleLavoro.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-lavoro"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function duplica(evento) {
    evento.preventDefault()
    const computazione = uno(scheda?.computazioni)
    const righe = [...(computazione?.computazione_righe || [])]
    const lavoroId = formDuplica.lavoro_id.value
    if (!computazione) {
      avvisoDuplica("Questo preventivo non ha una computazione da copiare.")
      return
    }
    if (!lavoroId) {
      avvisoDuplica("Scegli il lavoro dove mettere la copia.")
      return
    }
    const conferma = document.querySelector("#conferma-duplica")
    conferma.disabled = true
    let creata = null
    try {
      const gia = controlla(await supabase.from("computazioni").select("revisione, stato").eq("lavoro_id", lavoroId)) || []
      if (gia.some((voce) => voce.stato === "bozza")) {
        avvisoDuplica("Questo lavoro ha già una computazione in bozza. Scegline un altro, oppure creane uno nuovo con Nuovo.")
        return
      }
      const revisione = gia.reduce((massimo, voce) => Math.max(massimo, Number(voce.revisione) || 0), -1) + 1
      const titolo = `Copia di ${computazione.titolo || "Computazione"}`.slice(0, 200)
      creata = controlla(await supabase.from("computazioni").insert({
        lavoro_id: lavoroId,
        revisione,
        titolo,
        note: computazione.note || scheda.note || null,
        stato: "bozza",
        iva_percentuale: Number(scheda.iva_percentuale ?? computazione.iva_percentuale ?? DITTA.iva)
      }).select("id").single())
      if (righe.length) {
        controlla(await supabase.from("computazione_righe").insert(righe.map((riga) => ({
          computazione_id: creata.id,
          prodotto_id: riga.prodotto_id,
          descrizione: riga.descrizione,
          quantita: riga.quantita,
          prezzo_unitario: riga.prezzo_unitario,
          prezzo_acquisto: riga.prezzo_acquisto,
          maggiorazione: riga.maggiorazione,
          unita_misura: riga.unita_misura || "pz",
          ordine: riga.ordine
        }))))
      }
      location.href = indirizzo("computazione.html", { id: creata.id })
    } catch (errore) {
      if (creata?.id) {
        await supabase.from("computazioni").delete().eq("id", creata.id)
      }
      avvisoDuplica(spiegaErrore(errore))
    } finally {
      conferma.disabled = false
    }
  }

  function preparaSconto(totale) {
    totaleSconto = totale
    const apri = document.querySelector("#apri-sconto")
    const tipo = document.querySelector("#tipo-sconto")
    const campo = document.querySelector("#campo-sconto")
    apri.onclick = () => {
      scontoAperto = true
      disegnaSconto(totale, true)
    }
    tipo.onchange = () => {
      aggiornaAspettoSconto()
      scontoTesto = componiSconto(tipo.value, campo.value)
      aggiornaTotaleScontato(totale)
      aggiornaStampaSconto(totale)
      salvaSconto()
    }
    campo.oninput = () => {
      scontoTesto = componiSconto(tipo.value, campo.value)
      aggiornaTotaleScontato(totale)
      aggiornaStampaSconto(totale)
    }
    campo.onchange = () => salvaSconto()
    disegnaSconto(totale, scontoAperto || Boolean(scontoTesto))
  }

  function disegnaSconto(totale, mostraCasella) {
    const tipo = document.querySelector("#tipo-sconto")
    const campo = document.querySelector("#campo-sconto")
    const unita = document.querySelector("#unita-sconto")
    tipo.hidden = !mostraCasella
    campo.hidden = !mostraCasella
    unita.hidden = !mostraCasella
    if (scontoTesto) tipo.value = tipoDaTesto(scontoTesto)
    campo.value = valoreDaTesto(scontoTesto)
    aggiornaAspettoSconto()
    if (mostraCasella && scontoAperto) campo.focus()
    aggiornaTotaleScontato(totale)
  }

  function aggiornaAspettoSconto() {
    const percentuale = document.querySelector("#tipo-sconto").value === "percentuale"
    document.querySelector("#campo-sconto").placeholder = percentuale ? "10" : "780,00"
    document.querySelector("#unita-sconto").textContent = percentuale ? "%" : "€"
  }

  function aggiornaTotaleScontato(totale) {
    const box = document.querySelector("#totali")
    box.querySelector(".totale-scontato")?.remove()
    const sconto = leggiSconto(scontoTesto, totale)
    if (!(sconto?.importo > 0)) return
    const riga = document.createElement("div")
    riga.className = "riga-totale totale-scontato"
    const label = document.createElement("span")
    label.textContent = "Totale scontato"
    const cifra = document.createElement("strong")
    cifra.textContent = euro(sconto.totaleScontato)
    riga.append(label, cifra)
    box.append(riga)
  }

  async function salvaSconto() {
    const pulito = String(scontoTesto || "").trim()
    if (pulito && !leggiSconto(pulito, totaleSconto)) {
      const percentuale = document.querySelector("#tipo-sconto").value === "percentuale"
      avviso(
        percentuale
          ? "Scrivi una percentuale da 1 a 100, per esempio 10."
          : "Scrivi la cifra finale dell'offerta, più bassa del totale, per esempio 780,00.",
        "errore"
      )
      return
    }
    scontoTesto = pulito
    if (!scontoSalvabile) return
    try {
      const { error } = await supabase.rpc("salva_sconto_offerta", {
        p_offerta: offertaId,
        p_testo: pulito
      })
      if (error) throw error
      if (scheda) scheda.sconto_testo = pulito || null
    } catch (errore) {
      const testo = String(errore?.message || "")
      if (/salva_sconto_offerta|sconto_testo|schema cache|does not exist|could not find/i.test(testo)) {
        scontoSalvabile = false
        avviso("Lo sconto vale per questa stampa. Per salvarlo, in Supabase esegui una volta il file offerta_sconto.sql.", "info")
        return
      }
      avviso(spiegaErrore(errore), "errore")
    }
  }
}

// Foglio che esce solo in stampa. Lo schermo resta con i tre riquadri.
function chiediStampaPrezzi() {
  const dialogo = document.querySelector("#modale-stampa")
  dialogo.returnValue = ""
  return new Promise((resolve) => {
    const fine = () => {
      dialogo.removeEventListener("close", fine)
      if (dialogo.returnValue === "si") resolve(true)
      else if (dialogo.returnValue === "no") resolve(false)
      else resolve(null)
    }
    dialogo.addEventListener("close", fine)
    dialogo.showModal()
  })
}

function scriviStampaOfferta({ offerta, cliente, cantiere, lavoro, righe, scontoTesto = "", conPrezzi = false }) {
  scriviNomeStampa(DITTA.nome || "")
  document.querySelector("#stampa-attivita").textContent = DITTA.attivita || ""
  document.querySelector("#stampa-numero").textContent = numeroOfferta(offerta.numero, offerta.revisione)
  document.querySelector("#stampa-data").textContent = dataIt(offerta.data)
  document.querySelector("#stampa-oggetto").textContent = lavoro?.titolo || "—"

  const viaCantiere = cantiere?.indirizzo || cantiere?.nome || ""
  const luogoCantiere = [cantiere?.cap, cantiere?.citta].filter(Boolean).join(" ")
  document.querySelector("#stampa-cantiere-indirizzo").textContent = viaCantiere
  document.querySelector("#stampa-cantiere-luogo").textContent = luogoCantiere

  document.querySelector("#stampa-cliente-nome").textContent = cliente?.nome || ""
  const viaCliente = cliente?.indirizzo || ""
  const luogoCliente = [cliente?.cap, cliente?.citta].filter(Boolean).join(" ")
  document.querySelector("#stampa-cliente-luogo").textContent = [viaCliente, luogoCliente].filter(Boolean).join(", ")

  scriviColonneStampa(conPrezzi)
  const corpo = document.querySelector("#stampa-righe")
  corpo.replaceChildren()
  for (const riga of righe) {
    const tr = document.createElement("tr")
    const descrizione = document.createElement("td")
    descrizione.textContent = riga.descrizione || ""
    const nr = document.createElement("td")
    nr.textContent = testoNr(riga)
    tr.append(descrizione, nr)
    if (conPrezzi) {
      const prezzo = document.createElement("td")
      prezzo.textContent = euro(riga.prezzo_unitario)
      const importo = document.createElement("td")
      importo.textContent = euro(importoRiga(riga))
      tr.append(prezzo, importo)
    }
    corpo.append(tr)
  }

  const conto = totali(righe, 0)
  const sconto = leggiSconto(scontoTesto, conto.totale)
  document.querySelector("#stampa-totale-preventivo").textContent = euro(conto.totale)
  aggiornaStampaSconto(conto.totale, sconto)

  const note = document.querySelector("#stampa-note")
  note.textContent = offerta.note || ""
  note.hidden = !offerta.note

  document.querySelector("#stampa-piede-ditta").textContent = piedeDitta()
  document.querySelector("#stampa-piede-fiscale").textContent = piedeFiscale()
}

function scriviNomeStampa(testo) {
  const nome = document.querySelector("#stampa-nome")
  nome.replaceChildren()
  for (const lettera of testo) {
    const pezzo = document.createElement("span")
    pezzo.textContent = lettera === " " ? "\u00a0" : lettera
    nome.append(pezzo)
  }
}

function aggiornaStampaSconto(totale, sconto = leggiSconto(
  componiSconto(
    document.querySelector("#tipo-sconto")?.value || "percentuale",
    document.querySelector("#campo-sconto")?.value || ""
  ),
  totale
)) {
  const riga = document.querySelector("#stampa-riga-sconto")
  const valore = document.querySelector("#stampa-sconto-valore")
  const attivo = Boolean(sconto?.importo > 0)
  riga.hidden = !attivo
  if (!attivo) {
    valore.textContent = ""
    document.querySelector("#stampa-totale-offerta").textContent = euro(totale)
    return
  }
  valore.textContent = sconto.percentuale
    ? `${testoPercento(sconto.valore)}%`
    : ""
  document.querySelector("#stampa-totale-offerta").textContent = euro(sconto.totaleScontato)
}

function tipoDaTesto(testo) {
  return String(testo || "").trim().endsWith("%") ? "percentuale" : (String(testo || "").trim() ? "libero" : "percentuale")
}

function valoreDaTesto(testo) {
  return String(testo || "").trim().replace(/%/g, "").replace("€", "").trim()
}

function componiSconto(tipo, valore) {
  const pulito = String(valore || "").trim().replace(/%/g, "").replace("€", "").trim()
  if (!pulito) return ""
  return tipo === "percentuale" ? `${pulito}%` : pulito
}

function leggiSconto(testo, totale) {
  const pulito = String(testo || "").trim().replace(/\s+/g, "").replace("€", "")
  if (!pulito) return null
  const percentuale = pulito.endsWith("%")
  const grezzo = percentuale ? pulito.slice(0, -1) : pulito
  const numero = Number(grezzo.includes(",") ? grezzo.replace(/\./g, "").replace(",", ".") : grezzo)
  if (!Number.isFinite(numero) || numero <= 0) return null
  if (percentuale) {
    if (numero > 100) return null
    const importo = arrotonda(totale * numero / 100)
    return {
      percentuale: true,
      valore: numero,
      importo,
      totaleScontato: arrotonda(Math.max(totale - importo, 0))
    }
  }
  const totaleScontato = arrotonda(numero)
  if (totaleScontato >= totale) return null
  const importo = arrotonda(totale - totaleScontato)
  return {
    percentuale: false,
    valore: totaleScontato,
    importo,
    totaleScontato
  }
}

function testoPercento(valore) {
  return String(valore).replace(".", ",")
}

function scriviColonneStampa(conPrezzi) {
  const tabella = document.querySelector("#stampa-tabella")
  const testa = document.querySelector("#stampa-intestazione")
  tabella.classList.toggle("stampa-con-prezzi", conPrezzi)
  testa.replaceChildren()
  const descrizione = document.createElement("th")
  descrizione.textContent = "Contenuto dell'offerta"
  testa.append(descrizione)
  if (conPrezzi) {
    for (const nome of ["Qtà", "Prezzo", "Importo"]) {
      const th = document.createElement("th")
      th.textContent = nome
      testa.append(th)
    }
  } else {
    const nr = document.createElement("th")
    nr.textContent = "Nr"
    testa.append(nr)
  }
  const span = conPrezzi ? 3 : 1
  document.querySelector("#stampa-etichetta-preventivo").colSpan = span
  document.querySelector("#stampa-etichetta-sconto").colSpan = span
  document.querySelector("#stampa-etichetta-offerta").colSpan = span
}

function testoNr(riga) {
  if (riga.quantita_testo) return riga.quantita_testo
  if (riga.quantita == null || riga.quantita === "") return ""
  return quantita(riga.quantita)
}

function piedeDitta() {
  const pezzi = [DITTA.nome, indirizzoDitta()]
  if (DITTA.telefono) pezzi.push(`Tel. ${DITTA.telefono}`)
  if (DITTA.email) pezzi.push(`Email: ${DITTA.email}`)
  if (DITTA.pec) pezzi.push(`PEC: ${DITTA.pec}`)
  return pezzi.filter(Boolean).join(" · ")
}

function piedeFiscale() {
  const pezzi = []
  if (DITTA.partitaIva) pezzi.push(`Part. I.V.A. ${DITTA.partitaIva}`)
  if (DITTA.codiceFiscale) pezzi.push(`Cod. Fisc. ${DITTA.codiceFiscale}`)
  if (DITTA.iban) pezzi.push(`IBAN ${DITTA.iban}`)
  return pezzi.join(" – ")
}
