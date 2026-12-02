// Il foglio dell'offerta. I pulsanti chiamano le funzioni di Supabase.
import {
  avviso, chiedi, dataIt, entra, indirizzo, numeroFattura, numeroOfferta, offertaAccettata, oggi, parametro,
  percorso, pillola, spiegaErrore, STATI_OFFERTA, supabase, uno
} from "./comune.js"
import { disegnaRigheDocumento, scriviCliente, scriviContesto, scriviDitta, scriviTotali } from "./documenti.js"
import {
  accettaOfferta, annullaAccettazione, emettiFattura,
  nuovaRevisione, rifiutaOfferta
} from "./flusso.js"

const sessione = await entra()
const offertaId = parametro("id")

if (sessione && !offertaId) avviso("Manca il preventivo.", "errore")

if (sessione && offertaId) {
  document.querySelector("#data-fattura").value = oggi()
  document.querySelector("#accetta").addEventListener("click", () => azione("accetta"))
  document.querySelector("#revisione").addEventListener("click", () => azione("revisione"))
  document.querySelector("#rifiuta").addEventListener("click", () => azione("rifiuta"))
  document.querySelector("#annulla-accettazione").addEventListener("click", () => azione("riapri"))
  document.querySelector("#fattura").addEventListener("click", creaFattura)
  document.querySelector("#stampa").addEventListener("click", () => window.print())
  let scheda = null
  await carica()

  async function carica() {
    try {
      const offerta = uno(await leggi())
      scheda = offerta
      if (!offerta) {
        avviso("Preventivo non trovato.", "errore")
        return
      }
      const computazione = uno(offerta.computazioni)
      const lavoro = uno(computazione?.lavori)
      const unita = uno(lavoro?.unita)
      const cantiere = uno(unita?.cantieri)
      const cliente = uno(cantiere?.clienti)
      const righe = [...(computazione?.computazione_righe || [])].sort((a, b) => a.ordine - b.ordine)
      const fattura = (offerta.fatture || []).find((voce) => voce.stato !== "annullata") || null

      scriviDitta(document.querySelector("#ditta"))
      document.querySelector("#numero").textContent = numeroOfferta(offerta.numero, offerta.revisione)
      document.querySelector("#data").textContent = dataIt(offerta.data)
      document.querySelector("#stato").replaceChildren(pillola(offerta.stato, STATI_OFFERTA))
      scriviCliente(document.querySelector("#cliente"), cliente)
      scriviContesto(document.querySelector("#contesto"), { cantiere, unita, lavoro })
      disegnaRigheDocumento(document.querySelector("#righe"), righe)
      scriviTotali(document.querySelector("#totali"), righe, offerta.iva_percentuale)
      document.querySelector("#note").textContent = offerta.note || ""
      percorso([
        { testo: "Preventivi", href: "offerte.html" },
        { testo: lavoro?.titolo, href: lavoro ? indirizzo("lavoro.html", { id: lavoro.id }) : "" },
        { testo: numeroOfferta(offerta.numero, offerta.revisione) }
      ])
      document.title = `${numeroOfferta(offerta.numero, offerta.revisione)} · Albino`

      const aperta = offerta.stato === "emessa"
      const accettata = offertaAccettata(offerta.stato)
      document.querySelector("#accetta").hidden = !aperta
      document.querySelector("#revisione").hidden = !aperta
      document.querySelector("#rifiuta").hidden = !aperta
      document.querySelector("#annulla-accettazione").hidden = !(accettata && !fattura)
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
        id, note,
        computazione_righe (*),
        lavori (
          id, titolo, stato,
          unita (
            id, nome,
            cantieri (
              id, nome,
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
        if (!chiedi(domanda)) return
        await accettaOfferta(offertaId)
        avviso("Preventivo accettato.")
      }
      if (tipo === "revisione") {
        if (!chiedi("Creare una revisione? Questo preventivo diventa Revisionato e si apre una nuova bozza.")) return
        const nuovaId = await nuovaRevisione(offertaId)
        location.href = indirizzo("computazione.html", { id: nuovaId })
        return
      }
      if (tipo === "rifiuta") {
        if (!chiedi("Segnare il preventivo come rifiutato?")) return
        await rifiutaOfferta(offertaId)
        avviso("Preventivo rifiutato.")
      }
      if (tipo === "riapri") {
        if (!chiedi("Annullare l'accettazione e riaprire il preventivo?")) return
        await annullaAccettazione(offertaId)
        avviso("Accettazione annullata.")
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function creaFattura() {
    if (!chiedi("Emettere la fattura da questo preventivo?")) return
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
}
