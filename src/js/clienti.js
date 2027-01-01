// Pagina Clienti: elenco a tutto schermo. I nuovi clienti si creano da Lavori.
import {
  avviso, cella, cellaFiltro, cercaCon, chiedi, contesto, controlla, dataIt, entra, indirizzo,
  invioNonChiude, parametro, rigaVuota, spiegaErrore, supabase, vuoto
} from "./comune.js?v=22"

const ICONA = {
  visualizza: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  modifica: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5zM16 4.5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  cantieri: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  preventivi: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v6h6M8 13h8M8 17h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  elimina: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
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
  let filtroTipo = parametro("tipo")
  if (filtroTipo !== "privato" && filtroTipo !== "azienda") filtroTipo = ""
  const filtroAnno = /^\d{4}$/.test(parametro("anno")) ? parametro("anno") : ""
  const pulsantiTipo = [...document.querySelectorAll(".filtri-tipo button")]
  const schermoStretto = window.matchMedia("(max-width: 860px)")
  let elenco = []

  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#chiudi-scheda").addEventListener("click", () => scheda.close())
  // Il clic chiude solo se parte e finisce sul velo grigio.
  // Un clic sul nome (o un suggerimento del browser sopra il riquadro) non chiude.
  let premutoFuori = false
  modale.addEventListener("pointerdown", (evento) => {
    premutoFuori = clicFuori(evento, modale)
  })
  modale.addEventListener("click", (evento) => {
    if (premutoFuori && clicFuori(evento, modale)) modale.close()
  })
  scheda.addEventListener("click", (evento) => {
    if (evento.target === scheda) scheda.close()
  })
  schermoStretto.addEventListener("change", () => {
    if (scheda.open) scheda.close()
    disegna(filtra(cerca.value))
  })
  modale.addEventListener("close", () => {
    pulisci()
    carica()
  })
  form.addEventListener("submit", salva)
  invioNonChiude(form)
  cerca.addEventListener("input", () => {
    aggiornaContesto()
    disegna(filtra(cerca.value))
  })
  for (const pulsante of pulsantiTipo) {
    pulsante.addEventListener("click", () => applicaTipo(pulsante.dataset.tipo))
  }
  aggiornaPulsanti()
  aggiornaContesto()
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("clienti").select("*").order("nome")) || []
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function applicaTipo(tipo) {
    filtroTipo = filtroTipo === tipo ? "" : tipo
    aggiornaPulsanti()
    aggiornaContesto()
    disegna(filtra(cerca.value))
  }

  function aggiornaPulsanti() {
    for (const pulsante of pulsantiTipo) {
      pulsante.classList.toggle("attivo", pulsante.dataset.tipo === filtroTipo)
    }
  }

  function aggiornaContesto() {
    if (cerca.value.trim() || (filtroAnno && filtroTipo)) {
      contesto("Elenco filtrato", "clienti.html")
      return
    }
    if (filtroAnno) {
      contesto(`Solo i clienti del ${filtroAnno}`, "clienti.html")
      return
    }
    if (filtroTipo === "azienda") {
      contesto("Solo le aziende", "clienti.html")
      return
    }
    if (filtroTipo === "privato") {
      contesto("Solo i privati", "clienti.html")
      return
    }
    contesto("")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    return elenco.filter((cliente) => {
      if (filtroAnno && String(cliente.creato_il || "").slice(0, 4) !== filtroAnno) return false
      if (filtroTipo === "azienda" && cliente.tipo !== "azienda") return false
      if (filtroTipo === "privato" && cliente.tipo === "azienda") return false
      if (!ago) return true
      const tipo = cliente.tipo === "azienda" ? "Azienda" : "Privato"
      return [cliente.nome, tipo, cliente.citta, cliente.telefono, cliente.email, cliente.nato_a]
        .join(" ")
        .toLowerCase()
        .includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 5, elenco.length
        ? "Nessun cliente corrisponde alla ricerca."
        : "Nessun cliente ancora. Si aggiungono da Nuovo lavoro.")
      return
    }
    corpo.replaceChildren()
    for (const cliente of righe) {
      const tr = document.createElement("tr")
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        azioneIcona("Visualizza", ICONA.visualizza, () => visualizza(cliente)),
        azioneIcona("Modifica", ICONA.modifica, () => compila(cliente)),
        azioneIcona("Cantieri", ICONA.cantieri, null, `cantieri.html?cliente=${cliente.id}#cliente=${cliente.id}`),
        azioneIcona("Preventivi", ICONA.preventivi, null, indirizzo("offerte.html", { cliente: cliente.id })),
        azioneIcona("Elimina", ICONA.elimina, () => elimina(cliente), "", "pericolo")
      )
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => cerca.value.trim() === String(testo ?? "").trim() && String(testo ?? "").trim() !== ""
      const tipo = cliente.tipo === "azienda" ? "Azienda" : "Privato"
      const nome = schermoStretto.matches
        ? cellaApri(cliente.nome, () => visualizza(cliente))
        : cellaFiltro(cliente.nome, filtraTesto, attivo(cliente.nome))
      tr.append(
        nome,
        cellaFiltro(tipo, filtraTesto, attivo(tipo)),
        cellaFiltro(cliente.telefono, filtraTesto, attivo(cliente.telefono)),
        cellaFiltro(cliente.citta, filtraTesto, attivo(cliente.citta)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function cellaApri(testo, alClick) {
    const td = cella(testo)
    td.classList.add("apri-scheda")
    td.tabIndex = 0
    td.setAttribute("role", "button")
    td.title = "Apri la scheda"
    td.addEventListener("click", alClick)
    td.addEventListener("keydown", (evento) => {
      if (evento.key !== "Enter" && evento.key !== " ") return
      evento.preventDefault()
      alClick()
    })
    return td
  }

  function visualizza(cliente) {
    document.querySelector("#scheda-titolo").textContent = cliente.nome || "Cliente"
    const dati = document.querySelector("#scheda-dati")
    dati.replaceChildren()
    const tipo = cliente.tipo === "azienda" ? "Azienda" : "Privato"
    voce(dati, "Tipo", tipo)
    voce(dati, "Telefono", cliente.telefono)
    voce(dati, "Email", cliente.email)
    voce(dati, "Codice fiscale", cliente.codice_fiscale)
    voce(dati, "Partita IVA", cliente.partita_iva)
    voce(dati, "Nato a", cliente.nato_a)
    voce(dati, "Nato il", cliente.nato_il ? dataIt(cliente.nato_il) : "")
    voce(dati, "Indirizzo", cliente.indirizzo)
    voce(dati, "CAP", cliente.cap)
    voce(dati, "Città", cliente.citta)
    voce(dati, "Note", cliente.note)
    const azioniScheda = document.querySelector("#scheda-azioni")
    azioniScheda.replaceChildren(
      azioneIcona("Modifica", ICONA.modifica, () => {
        scheda.close()
        compila(cliente)
      }),
      azioneIcona("Cantieri", ICONA.cantieri, null, `cantieri.html?cliente=${cliente.id}#cliente=${cliente.id}`),
      azioneIcona("Preventivi", ICONA.preventivi, null, indirizzo("offerte.html", { cliente: cliente.id })),
      azioneIcona("Elimina", ICONA.elimina, () => elimina(cliente), "", "pericolo")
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

  function azioneIcona(etichetta, svg, alClick, href = "", classe = "secondario") {
    const elemento = href ? document.createElement("a") : document.createElement("button")
    if (href) {
      elemento.href = href
      elemento.className = `bottone ${classe}`.trim()
    } else {
      elemento.type = "button"
      elemento.className = classe
      elemento.addEventListener("click", alClick)
    }
    elemento.title = etichetta
    elemento.dataset.tooltip = etichetta
    elemento.classList.add("con-tooltip")
    elemento.setAttribute("aria-label", etichetta)
    elemento.innerHTML = svg
    return elemento
  }

  function clicFuori(evento, dialogo) {
    if (evento.target !== dialogo) return false
    const zona = dialogo.getBoundingClientRect()
    return evento.clientX < zona.left || evento.clientX > zona.right ||
      evento.clientY < zona.top || evento.clientY > zona.bottom
  }

  function compila(cliente) {
    campoId.value = cliente.id
    form.nome.value = cliente.nome || ""
    form.tipo.value = cliente.tipo || "privato"
    form.codice_fiscale.value = cliente.codice_fiscale || ""
    form.partita_iva.value = cliente.partita_iva || ""
    form.nato_a.value = cliente.nato_a || ""
    form.nato_il.value = String(cliente.nato_il || "").slice(0, 10)
    form.telefono.value = cliente.telefono || ""
    form.email.value = cliente.email || ""
    form.indirizzo.value = cliente.indirizzo || ""
    form.cap.value = cliente.cap || ""
    form.citta.value = cliente.citta || ""
    form.note.value = cliente.note || ""
    titoloForm.textContent = "Modifica cliente"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.nome.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    titoloForm.textContent = "Modifica cliente"
    salvaBottone.textContent = "Aggiorna"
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

  async function salva(evento) {
    evento.preventDefault()
    const dati = {
      nome: form.nome.value.trim(),
      tipo: form.tipo.value,
      codice_fiscale: vuoto(form.codice_fiscale.value),
      partita_iva: vuoto(form.partita_iva.value),
      nato_a: vuoto(form.nato_a.value),
      nato_il: vuoto(form.nato_il.value),
      telefono: vuoto(form.telefono.value),
      email: vuoto(form.email.value),
      indirizzo: vuoto(form.indirizzo.value),
      cap: vuoto(form.cap.value),
      citta: vuoto(form.citta.value),
      note: vuoto(form.note.value)
    }
    if (!campoId.value) return
    salvaBottone.disabled = true
    try {
      controlla(await supabase.from("clienti").update(dati).eq("id", campoId.value))
      avviso("Cliente aggiornato.")
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

  async function elimina(cliente) {
    if (!await chiedi(`Eliminare ${cliente.nome}? I cantieri collegati vengono eliminati. Se c'è una fattura, l'operazione viene rifiutata.`)) return
    try {
      controlla(await supabase.from("clienti").delete().eq("id", cliente.id))
      if (scheda.open) scheda.close()
      avviso("Cliente eliminato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
