// Videata nascosta: elenco delle note, con nuovo, scheda e modifica.
import {
  avviso, cellaFiltro, cercaCon, contesto, controlla, dataIt, entra, euro, invioNonChiude,
  oggi, rigaVuota, spiegaErrore, supabase, vuoto
} from "./comune.js?v=21"
import { arrotonda } from "./totali.js"

const ICONA = {
  visualizza: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  modifica: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5zM16 4.5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`
}

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const scheda = document.querySelector("#scheda")
  const corpo = document.querySelector("#righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = form.querySelector("button[type=submit]")
  let elenco = []

  document.querySelector("#nuovo").addEventListener("click", apriNuovo)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#chiudi-scheda").addEventListener("click", () => scheda.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  scheda.addEventListener("click", (evento) => {
    if (evento.target === scheda) scheda.close()
  })
  modale.addEventListener("close", pulisci)
  form.addEventListener("submit", salva)
  invioNonChiude(form)
  cerca.addEventListener("input", () => {
    aggiornaContesto()
    disegna(filtra(cerca.value))
  })
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("note").select("*").order("data", { ascending: false }).order("creato_il", { ascending: false })) || []
      aggiornaContesto()
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaTabella(errore), "errore")
    }
  }

  function spiegaTabella(errore) {
    const testo = String(errore?.message || "")
    if (/could not find the table|schema cache|does not exist/i.test(testo) && /note/i.test(testo)) {
      return "Manca la tabella note. In Supabase esegui una volta il file supabase/note.sql."
    }
    return spiegaErrore(errore)
  }

  function aggiornaContesto() {
    if (!cerca.value.trim()) {
      contesto("")
      return
    }
    contesto("Elenco filtrato", "note.html")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((nota) => {
      return [nota.committente, dataIt(nota.data), nota.lavoro, euro(nota.somma), nota.note_extra]
        .join(" ")
        .toLowerCase()
        .includes(ago)
    })
  }

  function disegna(righe) {
    disegnaPiede(righe)
    if (!righe.length) {
      rigaVuota(corpo, 5, elenco.length
        ? "Nessuna nota corrisponde alla ricerca."
        : "Nessuna nota ancora. Premi Nuovo per aggiungerne una.")
      return
    }
    corpo.replaceChildren()
    for (const nota of righe) {
      const tr = document.createElement("tr")
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        azioneIcona("Visualizza", ICONA.visualizza, () => visualizza(nota)),
        azioneIcona("Modifica", ICONA.modifica, () => apriModifica(nota))
      )
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => cerca.value.trim() === String(testo ?? "").trim() && String(testo ?? "").trim() !== ""
      const committente = nota.committente || ""
      const data = dataIt(nota.data)
      const lavoro = nota.lavoro || ""
      const somma = euro(nota.somma)
      tr.append(
        cellaFiltro(committente, filtraTesto, attivo(committente)),
        cellaFiltro(data, filtraTesto, attivo(data)),
        cellaFiltro(lavoro, filtraTesto, attivo(lavoro)),
        cellaFiltro(somma, filtraTesto, attivo(somma)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function disegnaPiede(righe) {
    const somma = arrotonda(righe.reduce((totale, nota) => totale + (Number(nota.somma) || 0), 0))
    document.querySelector("#piede-importo").textContent = euro(somma)
  }

  function visualizza(nota) {
    document.querySelector("#scheda-titolo").textContent = nota.committente || "Nota"
    const dati = document.querySelector("#scheda-dati")
    dati.replaceChildren()
    voce(dati, "Committente", nota.committente)
    voce(dati, "Data", dataIt(nota.data))
    voce(dati, "Lavoro", nota.lavoro)
    voce(dati, "Somma", euro(nota.somma))
    voce(dati, "Note extra", nota.note_extra)
    const azioniScheda = document.querySelector("#scheda-azioni")
    azioniScheda.replaceChildren(
      azioneIcona("Modifica", ICONA.modifica, () => {
        scheda.close()
        apriModifica(nota)
      })
    )
    scheda.showModal()
  }

  function voce(dati, etichetta, valore) {
    const coppia = document.createElement("div")
    coppia.className = "coppia"
    const titolo = document.createElement("dt")
    titolo.textContent = etichetta
    const testo = document.createElement("dd")
    testo.textContent = valore || "—"
    coppia.append(titolo, testo)
    dati.append(coppia)
  }

  function azioneIcona(etichetta, svg, alClick) {
    const elemento = document.createElement("button")
    elemento.type = "button"
    elemento.className = "secondario con-tooltip"
    elemento.title = etichetta
    elemento.dataset.tooltip = etichetta
    elemento.setAttribute("aria-label", etichetta)
    elemento.innerHTML = svg
    elemento.addEventListener("click", alClick)
    return elemento
  }

  function apriNuovo() {
    pulisci()
    titoloForm.textContent = "Nuova nota"
    salvaBottone.textContent = "Salva"
    form.data.value = oggi()
    form.somma.value = ""
    modale.showModal()
    form.committente.focus()
  }

  function apriModifica(nota) {
    campoId.value = nota.id
    form.committente.value = nota.committente || ""
    form.data.value = String(nota.data || "").slice(0, 10)
    form.lavoro.value = nota.lavoro || ""
    form.somma.value = nota.somma == null ? "" : String(nota.somma).replace(".", ",")
    form.note_extra.value = nota.note_extra || ""
    titoloForm.textContent = "Modifica nota"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.committente.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    titoloForm.textContent = "Nuova nota"
    salvaBottone.textContent = "Salva"
    avvisoModale("")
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

  function prossimoIdCommittente() {
    const numeri = elenco
      .map((nota) => Number(nota.id_committente))
      .filter((numero) => Number.isFinite(numero) && numero > 0)
    return String((numeri.length ? Math.max(...numeri) : 0) + 1)
  }

  function leggiSomma(testo) {
    const grezzo = String(testo ?? "").trim()
    if (!grezzo) return 0
    const numero = Number(grezzo.includes(",") ? grezzo.replace(/\./g, "").replace(",", ".") : grezzo)
    if (!Number.isFinite(numero) || numero < 0) return null
    return arrotonda(numero)
  }

  async function salva(evento) {
    evento.preventDefault()
    const somma = leggiSomma(form.somma.value)
    if (somma == null) {
      avvisoModale("La somma deve essere un numero, per esempio 120,50.")
      form.somma.focus()
      return
    }
    const dati = {
      committente: form.committente.value.trim(),
      data: form.data.value,
      lavoro: vuoto(form.lavoro.value),
      somma,
      note_extra: vuoto(form.note_extra.value)
    }
    salvaBottone.disabled = true
    try {
      if (campoId.value) {
        controlla(await supabase.from("note").update(dati).eq("id", campoId.value))
        avviso("Nota aggiornata.")
      } else {
        dati.id_committente = prossimoIdCommittente()
        controlla(await supabase.from("note").insert(dati))
        avviso("Nota salvata.")
      }
      modale.close()
      await carica()
    } catch (errore) {
      avvisoModale(spiegaTabella(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }
}
