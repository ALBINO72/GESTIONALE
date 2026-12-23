// All'ultima offerta di un prodotto: Usa la copia nel modulo, Aggiorna ne salva una nuova.
// Precedenti mostra le offerte più vecchie e dice se quei pezzi sono ancora in magazzino.
import { aggiornaAvvisoOrdini, controlla, dataIt, euro, leggiPercentuale, oggi, quantita, spiegaErrore, supabase } from "./comune.js?v=21"

export function preparaOffertaProdotto({
  alUsa,
  avvisa,
  dopoOfferta = null,
  computazioneId = null,
  leggiQuantita = null
}) {
  const modale = document.querySelector("#modale-offerta")
  const form = document.querySelector("#modulo-offerta")
  const vista = document.querySelector("#offerta-vista")
  const nuova = document.querySelector("#offerta-nuova")
  const precedenti = document.querySelector("#offerta-precedenti")
  const elencoPrecedenti = document.querySelector("#offerta-elenco-precedenti")
  const azioniVista = document.querySelector("#offerta-azioni-vista")
  const azioniNuova = document.querySelector("#offerta-azioni-nuova")
  const azioniPrecedenti = document.querySelector("#offerta-azioni-precedenti")
  const etichetta = document.querySelector("#etichetta-da-acquistare")
  let prodottoAperto = null
  let offertaAperta = null
  let offerteProdotto = []
  let richiesta = 0

  document.querySelector("#offerta-usa").addEventListener("click", usa)
  document.querySelector("#offerta-aggiorna").addEventListener("click", () => mostraNuova(prodottoAperto))
  document.querySelector("#offerta-precedenti-btn")?.addEventListener("click", mostraPrecedenti)
  document.querySelector("#offerta-indietro")?.addEventListener("click", tornaAllaVista)
  document.querySelector("#offerta-chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#offerta-chiudi-precedenti")?.addEventListener("click", () => modale.close())
  document.querySelector("#offerta-annulla").addEventListener("click", annullaNuova)
  form.addEventListener("submit", salvaNuova)
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })

  return { apri, chiudi: () => { if (modale.open) modale.close() } }

  async function apri(prodotto) {
    const mia = ++richiesta
    prodottoAperto = prodotto
    offertaAperta = null
    offerteProdotto = []
    avviso("")
    try {
      const righe = controlla(await supabase
        .from("offerte_prodotto")
        .select("*")
        .eq("prodotto_id", prodotto.id)
        .order("data_offerta", { ascending: false })
        .order("creato_il", { ascending: false })) || []
      if (mia !== richiesta) return
      offerteProdotto = righe
      const offerta = righe[0]
      if (offerta) mostraVista(prodotto, offerta)
      else mostraNuova(prodotto)
      if (!modale.open) modale.showModal()
    } catch (errore) {
      if (mia !== richiesta) return
      const testo = String(errore?.message || "")
      if (/schema cache|could not find the table|does not exist/i.test(testo)) {
        avvisa("Le offerte non sono ancora pronte. In Supabase esegui una volta il file offerte_prodotto.sql.")
        return
      }
      avvisa(spiegaErrore(errore))
    }
  }

  function mostraVista(prodotto, offerta) {
    offertaAperta = offerta
    document.querySelector("#offerta-titolo").textContent = "Offerta del prodotto"
    document.querySelector("#offerta-prodotto").textContent = prodotto.descrizione || ""
    document.querySelector("#offerta-listino").textContent = euro(offerta.prezzo)
    document.querySelector("#offerta-sconto").textContent = percento(offerta.sconto)
    document.querySelector("#offerta-sconto-1").textContent = percento(offerta.sconto_1)
    document.querySelector("#offerta-sconto-2").textContent = percento(offerta.sconto_2)
    document.querySelector("#offerta-data").textContent = dataIt(offerta.data_offerta)
    document.querySelector("#offerta-stato").textContent = offerta.stato === "da_acquistare"
      ? "Da acquistare"
      : "Già acquistata"
    vista.hidden = false
    nuova.hidden = true
    if (precedenti) precedenti.hidden = true
    azioniVista.hidden = false
    azioniNuova.hidden = true
    if (azioniPrecedenti) azioniPrecedenti.hidden = true
    const bottonePrecedenti = document.querySelector("#offerta-precedenti-btn")
    if (bottonePrecedenti) bottonePrecedenti.hidden = offerteProdotto.length < 2
    segnaEtichetta(offerta.stato === "da_acquistare")
  }

  function mostraNuova(prodotto) {
    if (!prodotto) return
    prodottoAperto = prodotto
    document.querySelector("#offerta-titolo").textContent = "Nuova offerta"
    document.querySelector("#offerta-prodotto").textContent = prodotto.descrizione || ""
    form.data_offerta.value = oggi()
    form.prezzo.value = ""
    form.sconto.value = "0"
    form.sconto_1.value = "0"
    form.sconto_2.value = "0"
    vista.hidden = true
    nuova.hidden = false
    if (precedenti) precedenti.hidden = true
    azioniVista.hidden = true
    azioniNuova.hidden = false
    if (azioniPrecedenti) azioniPrecedenti.hidden = true
    avviso("")
    if (modale.open) form.prezzo.focus()
  }

  async function mostraPrecedenti() {
    if (!prodottoAperto || !precedenti || !elencoPrecedenti) return
    const mia = ++richiesta
    const bottone = document.querySelector("#offerta-precedenti-btn")
    if (bottone) bottone.disabled = true
    avviso("")
    try {
      const movimenti = controlla(await supabase
        .from("movimenti_magazzino")
        .select("id, tipo, quantita, data, creato_il")
        .eq("prodotto_id", prodottoAperto.id)
        .order("data", { ascending: true })
        .order("creato_il", { ascending: true })) || []
      if (mia !== richiesta) return
      const resti = restiPerCarico(movimenti)
      const vecchie = offerteProdotto.filter((offerta) => offerta.id !== offertaAperta?.id)
      disegnaPrecedenti(vecchie, resti, movimenti)
      document.querySelector("#offerta-titolo").textContent = "Offerte precedenti"
      document.querySelector("#offerta-prodotto").textContent = prodottoAperto.descrizione || ""
      vista.hidden = true
      nuova.hidden = true
      precedenti.hidden = false
      azioniVista.hidden = true
      azioniNuova.hidden = true
      if (azioniPrecedenti) azioniPrecedenti.hidden = false
    } catch (errore) {
      if (mia !== richiesta) return
      avviso(spiegaErrore(errore))
    } finally {
      if (bottone) bottone.disabled = false
    }
  }

  function disegnaPrecedenti(vecchie, resti, movimenti) {
    elencoPrecedenti.replaceChildren()
    if (!vecchie.length) {
      const vuoto = document.createElement("p")
      vuoto.className = "muted"
      vuoto.textContent = "Non ci sono offerte precedenti per questo prodotto."
      elencoPrecedenti.append(vuoto)
      return
    }
    const unita = prodottoAperto?.unita_misura || "pz"
    for (const offerta of vecchie) {
      const scheda = document.createElement("article")
      scheda.className = "offerta-precedente"
      const testa = document.createElement("p")
      const data = document.createElement("strong")
      data.textContent = dataIt(offerta.data_offerta)
      testa.append(data, document.createTextNode(
        offerta.stato === "da_acquistare" ? " · Da acquistare" : " · Già acquistata"
      ))
      const prezzi = document.createElement("p")
      prezzi.textContent = `Listino ${euro(offerta.prezzo)} · Sconto ${percento(offerta.sconto)} · Sconto 1 ${percento(offerta.sconto_1)} · Sconto 2 ${percento(offerta.sconto_2)}`
      const carico = document.createElement("p")
      carico.className = "offerta-carico"
      const statoCarico = testoCarico(offerta, resti, movimenti, unita)
      carico.textContent = statoCarico.testo
      carico.classList.toggle("ancora", statoCarico.ancora)
      carico.classList.toggle("finito", statoCarico.finito)
      const azioni = document.createElement("div")
      azioni.className = "azioni"
      const usaQuesta = document.createElement("button")
      usaQuesta.type = "button"
      usaQuesta.textContent = "Usa"
      usaQuesta.addEventListener("click", () => {
        alUsa(offerta)
        modale.close()
      })
      azioni.append(usaQuesta)
      scheda.append(testa, prezzi, carico, azioni)
      elencoPrecedenti.append(scheda)
    }
  }

  function tornaAllaVista() {
    if (offertaAperta && prodottoAperto) mostraVista(prodottoAperto, offertaAperta)
    else modale.close()
  }

  function usa() {
    if (!offertaAperta) return
    alUsa(offertaAperta)
    modale.close()
  }

  function annullaNuova() {
    if (offertaAperta) mostraVista(prodottoAperto, offertaAperta)
    else modale.close()
  }

  async function salvaNuova(evento) {
    evento.preventDefault()
    if (nuova.hidden || !prodottoAperto) return
    const listino = Number(form.prezzo.value)
    if (String(form.prezzo.value).trim() === "" || !(listino >= 0) || Number.isNaN(listino)) {
      avviso("Il prezzo di listino non è valido.")
      return
    }
    const sconto = leggiPercentuale(form.sconto.value)
    const sconto1 = leggiPercentuale(form.sconto_1.value)
    const sconto2 = leggiPercentuale(form.sconto_2.value)
    if (sconto === undefined || sconto1 === undefined || sconto2 === undefined) {
      avviso("Gli sconti sono percentuali da 0 a 100.")
      return
    }
    if (!form.data_offerta.value) {
      avviso("Indica la data dell'offerta.")
      return
    }
    const bottone = form.querySelector("button[type=submit]")
    bottone.disabled = true
    try {
      const pezzi = Number(leggiQuantita?.() || 1)
      const dati = {
        prodotto_id: prodottoAperto.id,
        fornitore_id: prodottoAperto.fornitore_id || null,
        data_offerta: form.data_offerta.value,
        prezzo: listino,
        sconto,
        sconto_1: sconto1,
        sconto_2: sconto2,
        stato: "da_acquistare"
      }
      if (computazioneId) {
        dati.computazione_id = computazioneId
        dati.quantita = pezzi > 0 ? pezzi : 1
      }
      const creata = controlla(await supabase.from("offerte_prodotto").insert(dati).select("*").single())
      aggiornaAvvisoOrdini()
      offertaAperta = creata
      offerteProdotto = [creata, ...offerteProdotto]
      segnaEtichetta(true)
      const riga = dopoOfferta ? await dopoOfferta(creata, prodottoAperto) : null
      if (creata?.id && riga?.id) {
        controlla(await supabase.from("offerte_prodotto").update({
          computazione_riga_id: riga.id
        }).eq("id", creata.id))
      }
      if (modale.open) modale.close()
      if (!dopoOfferta) {
        avvisa("Offerta salvata. Il prodotto è da acquistare: lo trovi in Scadenze.")
      }
    } catch (errore) {
      const testo = String(errore?.message || "")
      if (/schema cache|could not find the table|does not exist/i.test(testo)) {
        avviso(messaggioTabellaMancante(testo))
      } else {
        avviso(spiegaErrore(errore))
      }
    } finally {
      bottone.disabled = false
    }
  }

  function segnaEtichetta(visibile) {
    if (!etichetta) return
    etichetta.hidden = !visibile
  }

  function avviso(testo) {
    const elemento = document.querySelector("#avviso-offerta")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }
}

function messaggioTabellaMancante(testo) {
  if (/computazione_id|quantita|computazione_riga_id/i.test(testo)) {
    return "Per legare il prodotto alla computazione, in Supabase esegui una volta il file offerte_prodotto_computazione.sql."
  }
  return "Le offerte non sono ancora pronte. In Supabase esegui una volta il file offerte_prodotto.sql."
}

function percento(valore) {
  return `${Number(valore || 0).toLocaleString("it-IT", { useGrouping: true })}%`
}

// Il magazzino tiene un solo totale. Per capire se restano i pezzi di un acquisto,
// si scaricano prima i carichi più vecchi.
function restiPerCarico(movimenti) {
  const lotti = []
  const ordinati = [...movimenti].sort((a, b) => {
    const data = String(a.data || "").localeCompare(String(b.data || ""))
    if (data) return data
    return String(a.creato_il || "").localeCompare(String(b.creato_il || ""))
  })
  for (const movimento of ordinati) {
    const pezzi = Number(movimento.quantita) || 0
    if (movimento.tipo === "carico") {
      lotti.push({ id: movimento.id, acquistati: pezzi, rimanenti: pezzi })
      continue
    }
    let daTogliere = pezzi
    for (const lotto of lotti) {
      if (daTogliere <= 0) break
      const preso = Math.min(lotto.rimanenti, daTogliere)
      lotto.rimanenti -= preso
      daTogliere -= preso
    }
  }
  return new Map(lotti.map((lotto) => [lotto.id, lotto]))
}

function testoCarico(offerta, resti, movimenti, unita) {
  if (offerta.stato === "da_acquistare") {
    return { testo: "Questa offerta non è ancora stata acquistata.", ancora: false, finito: false }
  }
  if (!offerta.movimento_id) {
    return { testo: "Acquistata, ma non trovo il carico in magazzino.", ancora: false, finito: false }
  }
  const lotto = resti.get(offerta.movimento_id)
  const movimento = movimenti.find((voce) => voce.id === offerta.movimento_id)
  if (!lotto || !movimento) {
    return { testo: "Acquistata, ma il carico non è più in magazzino.", ancora: false, finito: true }
  }
  if (lotto.rimanenti > 0.0001) {
    return {
      testo: `Sì, hai ancora in carico ${quantita(lotto.rimanenti)} ${unita} acquistati con questa offerta (ne avevi presi ${quantita(lotto.acquistati)}).`,
      ancora: true,
      finito: false
    }
  }
  return {
    testo: `No, i ${quantita(lotto.acquistati)} ${unita} acquistati con questa offerta non sono più in magazzino.`,
    ancora: false,
    finito: true
  }
}
