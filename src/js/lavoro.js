// Dettaglio di un lavoro: da qui si apre la computazione e si segna l'avanzamento.
import {
  avviso, chiedi, collegamento, controlla, entra, indirizzo, numeroOfferta, offertaAccettata, parametro,
  percorso, pillola, spiegaErrore, STATI_COMPUTAZIONE, STATI_LAVORO, STATI_OFFERTA,
  supabase, uno, vuoto
} from "./comune.js"
import { catenaDaLavoro, caricaLavoro, nuovaComputazione } from "./flusso.js"

const sessione = await entra()
const lavoroId = parametro("id")

if (sessione && !lavoroId) {
  avviso("Manca il lavoro da aprire.", "errore")
}

if (sessione && lavoroId) {
  const form = document.querySelector("#modulo")
  document.querySelector("#elimina").addEventListener("click", elimina)
  document.querySelector("#nuova").addEventListener("click", creaComputazione)
  form.addEventListener("submit", salva)
  await carica()

  async function carica() {
    try {
      const lavoro = await caricaLavoro(lavoroId)
      if (!lavoro) {
        avviso("Lavoro non trovato.", "errore")
        return
      }
      const catena = catenaDaLavoro(lavoro)
      document.querySelector("#titolo").textContent = lavoro.titolo
      const stato = document.querySelector("#stato")
      stato.replaceChildren(pillola(lavoro.stato, STATI_LAVORO))
      percorso([
        { testo: catena.cliente?.nome, href: catena.cliente ? `cantieri.html?cliente=${catena.cliente.id}` : "" },
        { testo: catena.cantiere?.nome, href: catena.cantiere ? `unita.html?cantiere=${catena.cantiere.id}#cantiere=${catena.cantiere.id}` : "" },
        { testo: catena.unita?.nome, href: catena.unita ? `lavori.html?unita=${catena.unita.id}#unita=${catena.unita.id}` : "" },
        { testo: lavoro.titolo }
      ])
      form.titolo.value = lavoro.titolo || ""
      form.descrizione.value = lavoro.descrizione || ""
      form.stato.value = lavoro.stato || "possibile"
      form.data_richiesta.value = String(lavoro.data_richiesta || "").slice(0, 10)

      document.querySelector("#elimina").hidden = !["possibile", "da_fare"].includes(lavoro.stato)

      const computazioni = controlla(await supabase.from("computazioni").select(`
        id, revisione, titolo, stato,
        offerte (id, numero, revisione, stato)
      `).eq("lavoro_id", lavoroId)) || []
      computazioni.sort((a, b) => b.revisione - a.revisione)
      disegnaComputazioni(computazioni)
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function disegnaComputazioni(computazioni) {
    const box = document.querySelector("#computazioni")
    box.replaceChildren()
    const pulsante = document.querySelector("#nuova")
    const bozza = computazioni.find((voce) => voce.stato === "bozza")
    const aperta = computazioni.find((voce) => uno(voce.offerte)?.stato === "emessa")
    const accettata = computazioni.some((voce) => offertaAccettata(uno(voce.offerte)?.stato))
    if (!computazioni.length) {
      pulsante.hidden = false
      pulsante.textContent = "Prepara la computazione"
      return
    }
    pulsante.hidden = Boolean(bozza || aperta || accettata)
    pulsante.textContent = "Nuova computazione"
    for (const voce of computazioni) {
      const riga = document.createElement("article")
      riga.className = "voce-computazione"
      const testi = document.createElement("div")
      const titolo = document.createElement("strong")
      titolo.textContent = voce.revisione === 0 ? voce.titolo : `${voce.titolo} (n. ${voce.revisione})`
      testi.append(titolo)
      const meta = document.createElement("div")
      meta.append(pillola(voce.stato, STATI_COMPUTAZIONE))
      const offerta = uno(voce.offerte)
      if (offerta) {
        meta.append(document.createTextNode(` ${numeroOfferta(offerta.numero, offerta.revisione)} `))
        meta.append(pillola(offerta.stato, STATI_OFFERTA))
      }
      testi.append(meta)
      const azioni = document.createElement("div")
      azioni.className = "azioni-riga"
      if (voce.stato === "bozza") {
        azioni.append(collegamento("Apri bozza", indirizzo("computazione.html", { id: voce.id }), ""))
      } else if (offerta) {
        azioni.append(collegamento("Apri preventivo", indirizzo("offerta.html", { id: offerta.id }), ""))
      } else {
        azioni.append(collegamento("Apri", indirizzo("computazione.html", { id: voce.id })))
      }
      riga.append(testi, azioni)
      box.append(riga)
    }
  }

  async function salva(evento) {
    evento.preventDefault()
    try {
      controlla(await supabase.from("lavori").update({
        titolo: form.titolo.value.trim(),
        descrizione: vuoto(form.descrizione.value),
        stato: form.stato.value,
        data_richiesta: form.data_richiesta.value
      }).eq("id", lavoroId))
      avviso("Lavoro aggiornato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function creaComputazione() {
    try {
      const id = await nuovaComputazione(lavoroId)
      location.href = indirizzo("computazione.html", { id })
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function elimina() {
    if (!await chiedi("Eliminare questo lavoro?")) return
    try {
      controlla(await supabase.from("lavori").delete().eq("id", lavoroId))
      location.href = "lavori.html"
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
