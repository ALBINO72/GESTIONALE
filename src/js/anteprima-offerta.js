// Anteprima del foglio di stampa, mentre la computazione è ancora una bozza.
import {
  avviso, caricaDatiAzienda, entra, oggi, parametro, spiegaErrore, supabase, uno
} from "./comune.js?v=21"
import { chiediStampa, scriviStampaOfferta } from "./stampa-offerta.js?v=5"

const sessione = await entra()
const computazioneId = parametro("id")
const torna = document.querySelector("#torna-computazione")
const indietro = parametro("ritorno")
if (torna) {
  torna.href = /^computazione\.html([?#].*)?$/.test(indietro)
    ? indietro
    : (computazioneId ? `computazione.html?id=${computazioneId}#id=${computazioneId}` : "lavori.html")
}

if (sessione && !computazioneId) {
  avviso("Riapri la computazione e premi Anteprima.", "errore")
}

if (sessione && computazioneId) {
  let datiStampa = null
  let scelte = null

  document.querySelector("#cambia-stampa").addEventListener("click", async () => {
    if (!datiStampa) return
    const nuove = await chiediStampa(datiStampa.righe, scelte)
    if (!nuove) return
    scelte = nuove
    mostra()
  })
  document.querySelector("#stampa").addEventListener("click", () => {
    if (!datiStampa || !scelte) return
    window.print()
  })

  await carica()

  async function carica() {
    try {
      const computazione = uno(await leggi())
      if (!computazione) {
        avviso("Computazione non trovata.", "errore")
        return
      }
      const lavoro = uno(computazione.lavori)
      const unita = uno(lavoro?.unita)
      const cantiere = uno(unita?.cantieri)
      const cliente = uno(cantiere?.clienti)
      const righe = [...(computazione.computazione_righe || [])].sort((a, b) => a.ordine - b.ordine)
      if (!righe.length) {
        avviso("Aggiungi almeno un prodotto prima di vedere l’anteprima.", "info")
        return
      }
      await caricaDatiAzienda()
      datiStampa = {
        offerta: {
          numero: 0,
          revisione: computazione.revisione || 0,
          data: oggi(),
          note: computazione.note || ""
        },
        cliente,
        cantiere,
        lavoro,
        righe,
        scontoTesto: String(computazione.sconto_testo || sessionStorage.getItem(`albino-sconto-computazione-${computazioneId}`) || "")
      }
      document.title = "Anteprima preventivo · Albino"
      scelte = await chiediStampa(righe)
      if (!scelte) {
        location.href = torna.href
        return
      }
      mostra()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function mostra() {
    scriviStampaOfferta({ ...datiStampa, ...scelte })
    document.querySelector("#stampa-numero").textContent = "Bozza"
    document.querySelector(".stampa-offerta").classList.add("pronta")
  }

  async function leggi() {
    const campi = `
      id, titolo, note, revisione, stato,
      computazione_righe (*),
      lavori (
        id, titolo,
        unita (
          id, nome, cantiere_id,
          cantieri (
            id, nome, indirizzo, cap, citta, cliente_id,
            clienti (*)
          )
        )
      )
    `
    const conSconto = await supabase.from("computazioni").select(`sconto_testo, ${campi}`).eq("id", computazioneId).maybeSingle()
    if (!conSconto.error) return conSconto.data
    if (!/sconto_testo/i.test(String(conSconto.error.message || ""))) throw conSconto.error
    const senzaSconto = await supabase.from("computazioni").select(campi).eq("id", computazioneId).maybeSingle()
    if (senzaSconto.error) throw senzaSconto.error
    return senzaSconto.data
  }
}
