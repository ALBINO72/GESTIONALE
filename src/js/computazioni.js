// Elenco delle computazioni di un lavoro. Nuovo ne prepara una, Modifica apre quella scelta.
import { DITTA } from "./config.js"
import {
  agganciaFiltro, avviso, cellaFiltro, cercaCon, collegamento, conRitorno, controlla, entra, invioNonChiude, mostraFreccia, numeroOfferta, offertaAccettata, parametro,
  pillola, rigaVuota, spiegaErrore, STATI_COMPUTAZIONE, STATI_OFFERTA, supabase, uno, vuoto
} from "./comune.js"
import { nuovaComputazione } from "./flusso.js"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const corpo = document.querySelector("#righe")
  const titoloPagina = document.querySelector("h1")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = form.querySelector("button[type=submit]")
  const bottoneNuovo = document.querySelector("#nuovo")
  const filtroLavoro = parametro("lavoro")
  let elenco = []

  bottoneNuovo.hidden = !filtroLavoro
  bottoneNuovo.addEventListener("click", apriNuovo)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  modale.addEventListener("close", () => {
    pulisci()
    carica()
  })
  form.addEventListener("submit", salva)
  invioNonChiude(form)
  cerca.addEventListener("input", () => disegna(filtra(cerca.value)))
  await prepara()

  async function prepara() {
    if (!filtroLavoro) {
      avviso("Apri le computazioni dal pulsante su un lavoro.", "info")
      rigaVuota(corpo, 4, "Nessun lavoro selezionato.")
      return
    }
    try {
      const lavoro = controlla(await supabase.from("lavori").select("id, titolo").eq("id", filtroLavoro).maybeSingle())
      if (!lavoro) {
        avviso("Lavoro non trovato.", "errore")
        bottoneNuovo.hidden = true
        return
      }
      titoloPagina.textContent = `Preventivi per ${lavoro.titolo}`
      document.title = `${titoloPagina.textContent} · Albino`
      const indietro = parametro("ritorno")
      const versoLavori = /^lavori\.html([?#].*)?$/.test(indietro) ? indietro : "lavori.html"
      const freccia = document.querySelector("main .torna-home")
      if (freccia) {
        freccia.href = versoLavori
        freccia.title = "Torna ai lavori"
        freccia.setAttribute("aria-label", "Torna ai lavori")
      } else {
        mostraFreccia(versoLavori, "Torna ai lavori")
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      elenco = controlla(await supabase.from("computazioni").select(`
        id, revisione, titolo, stato,
        offerte (id, numero, revisione, stato)
      `).eq("lavoro_id", filtroLavoro)) || []
      elenco.sort((a, b) => b.revisione - a.revisione)
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((voce) => {
      const nome = voce.revisione === 0 ? voce.titolo : `${voce.titolo} (n. ${voce.revisione})`
      return `${nome} ${STATI_COMPUTAZIONE[voce.stato] || ""}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 4, elenco.length
        ? "Nessuna computazione corrisponde alla ricerca."
        : "Nessuna computazione per questo lavoro. Premi Nuovo per prepararne una.")
      return
    }
    corpo.replaceChildren()
    for (const voce of righe) {
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const nome = voce.revisione === 0 ? voce.titolo : `${voce.titolo} (n. ${voce.revisione})`
      const etichettaStato = STATI_COMPUTAZIONE[voce.stato] || voce.stato
      const stato = document.createElement("td")
      stato.append(pillola(voce.stato, STATI_COMPUTAZIONE))
      agganciaFiltro(stato, () => filtraTesto(etichettaStato), attivo(etichettaStato))
      const offerta = uno(voce.offerte)
      const cellaOfferta = document.createElement("td")
      if (offerta) {
        cellaOfferta.append(
          collegamento(numeroOfferta(offerta.numero, offerta.revisione), conRitorno("offerta.html", { id: offerta.id })),
          document.createTextNode(" "),
          pillola(offerta.stato, STATI_OFFERTA)
        )
      } else {
        cellaOfferta.textContent = "—"
      }
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      const etichetta = voce.stato === "bozza" ? "Modifica" : "Apri"
      azioni.append(collegamento(etichetta, conRitorno("computazione.html", { id: voce.id }), ""))
      tr.append(cellaFiltro(nome, filtraTesto, attivo(nome)), stato, cellaOfferta, azioni)
      corpo.append(tr)
    }
  }

  function motivoBlocco() {
    if (elenco.some((voce) => voce.stato === "bozza")) {
      return "C'è già una bozza. Premi Modifica su quella."
    }
    if (elenco.some((voce) => uno(voce.offerte)?.stato === "emessa")) {
      return "C'è già un preventivo aperto. Prima accettalo, rifiutalo o chiedi una revisione."
    }
    if (elenco.some((voce) => offertaAccettata(uno(voce.offerte)?.stato))) {
      return "Questo lavoro ha già un preventivo accettato."
    }
    return ""
  }

  function apriNuovo() {
    const motivo = motivoBlocco()
    if (motivo) {
      avviso(motivo, "info")
      return
    }
    pulisci()
    modale.showModal()
    form.titolo.focus()
  }

  function pulisci() {
    form.reset()
    form.iva.value = DITTA.iva
    form.titolo.value = elenco.length ? `Computazione ${elenco.length}` : "Computazione iniziale"
    avvisoModale("")
    salvaBottone.disabled = false
  }

  function avvisoModale(testo, tipo = "errore") {
    const elemento = document.querySelector("#avviso-modale")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = `avviso ${tipo}`
    elemento.textContent = testo
  }

  async function salva(evento) {
    evento.preventDefault()
    const motivo = motivoBlocco()
    if (motivo) {
      avvisoModale(motivo, "info")
      return
    }
    salvaBottone.disabled = true
    try {
      const id = await nuovaComputazione(filtroLavoro)
      controlla(await supabase.from("computazioni").update({
        titolo: form.titolo.value.trim(),
        note: vuoto(form.note.value),
        iva_percentuale: Number(form.iva.value)
      }).eq("id", id))
      location.href = conRitorno("computazione.html", { id })
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
      salvaBottone.disabled = false
    }
  }
}
