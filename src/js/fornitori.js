// Pagina Fornitori: elenco a tutto schermo. Visualizza è in sola lettura. Modifica ha due schede.
import {
  avviso, cella, cellaFiltro, cercaCon, chiedi, contesto, controlla, entra, indirizzo, invioNonChiude,
  rigaVuota, spiegaErrore, supabase, vuoto
} from "./comune.js?v=11"

const ICONA = {
  visualizza: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`,
  modifica: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5zM16 4.5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  prodotti: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8-4 8 4-8 4-8-4zM4 8v8l8 4 8-4V8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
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
  const formReferente = document.querySelector("#modulo-referente")
  let elenco = []
  let fornitoreAperto = null
  let referenti = []
  let tabellaReferentiMancante = false

  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#chiudi-scheda").addEventListener("click", () => scheda.close())
  document.querySelector("#annulla-referente").addEventListener("click", pulisciReferente)
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  scheda.addEventListener("click", (evento) => {
    if (evento.target === scheda) scheda.close()
  })
  for (const tab of scheda.querySelectorAll(".scheda-tab")) {
    tab.addEventListener("click", () => mostraScheda(scheda, tab.dataset.scheda, "#pannello-dati", "#pannello-referenti"))
  }
  for (const tab of modale.querySelectorAll(".scheda-tab")) {
    tab.addEventListener("click", () => mostraScheda(modale, tab.dataset.scheda, "#modifica-pannello-dati", "#modifica-pannello-referenti"))
  }
  modale.addEventListener("close", () => {
    pulisci()
    carica()
  })
  form.addEventListener("submit", salva)
  formReferente.addEventListener("submit", salvaReferente)
  invioNonChiude(form)
  invioNonChiude(formReferente)
  cerca.addEventListener("input", () => {
    aggiornaContesto()
    disegna(filtra(cerca.value))
  })
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("fornitori").select("*").order("nome")) || []
      aggiornaContesto()
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function aggiornaContesto() {
    if (!cerca.value.trim()) {
      contesto("")
      return
    }
    contesto("Elenco filtrato", "fornitori.html")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((fornitore) => {
      return `${fornitore.nome} ${fornitore.citta || ""} ${fornitore.telefono || ""} ${fornitore.email || ""} ${fornitore.pec || ""} ${fornitore.iban || ""}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 7, elenco.length
        ? "Nessun fornitore corrisponde alla ricerca."
        : "Nessun fornitore ancora. Si aggiungono da Registra acquisto nel Magazzino.")
      return
    }
    corpo.replaceChildren()
    for (const fornitore of righe) {
      const tr = document.createElement("tr")
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        azioneIcona("Visualizza", ICONA.visualizza, () => visualizza(fornitore)),
        azioneIcona("Modifica", ICONA.modifica, () => compila(fornitore)),
        azioneIcona("Prodotti", ICONA.prodotti, null, indirizzo("prodotti.html", { fornitore: fornitore.id })),
        azioneIcona("Elimina", ICONA.elimina, () => elimina(fornitore), "", "pericolo")
      )
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      tr.append(
        cellaFiltro(fornitore.nome, filtraTesto, attivo(fornitore.nome)),
        cellaFiltro(fornitore.telefono, filtraTesto, attivo(fornitore.telefono)),
        cellaFiltro(fornitore.email, filtraTesto, attivo(fornitore.email)),
        cellaFiltro(fornitore.pec, filtraTesto, attivo(fornitore.pec)),
        cellaFiltro(fornitore.iban, filtraTesto, attivo(fornitore.iban)),
        cellaFiltro(fornitore.citta, filtraTesto, attivo(fornitore.citta)),
        azioni
      )
      corpo.append(tr)
    }
  }

  async function visualizza(fornitore) {
    fornitoreAperto = fornitore
    document.querySelector("#scheda-titolo").textContent = fornitore.nome || "Fornitore"
    const dati = document.querySelector("#scheda-dati")
    dati.replaceChildren()
    voce(dati, "Nome", fornitore.nome)
    voce(dati, "Partita IVA", fornitore.partita_iva)
    voce(dati, "Telefono", fornitore.telefono)
    voce(dati, "Email", fornitore.email)
    voce(dati, "PEC", fornitore.pec)
    voce(dati, "IBAN", fornitore.iban)
    voce(dati, "Indirizzo", fornitore.indirizzo)
    voce(dati, "Città", fornitore.citta)
    voce(dati, "Note", fornitore.note)
    mostraScheda(scheda, "dati", "#pannello-dati", "#pannello-referenti")
    scheda.showModal()
    await caricaReferenti()
    disegnaReferenti(document.querySelector("#elenco-referenti"), false)
  }

  function mostraScheda(dialogo, nome, selettoreDati, selettoreReferenti) {
    for (const tab of dialogo.querySelectorAll(".scheda-tab")) {
      const attiva = tab.dataset.scheda === nome
      tab.classList.toggle("attivo", attiva)
      tab.setAttribute("aria-selected", attiva ? "true" : "false")
    }
    document.querySelector(selettoreDati).hidden = nome !== "dati"
    document.querySelector(selettoreReferenti).hidden = nome !== "referenti"
  }

  async function caricaReferenti() {
    if (!fornitoreAperto) return
    try {
      const risposta = await supabase
        .from("referenti")
        .select("*")
        .eq("fornitore_id", fornitoreAperto.id)
        .order("nome")
      if (risposta.error) {
        const testo = String(risposta.error.message || "")
        if (/referenti|schema cache|does not exist|could not find/i.test(testo)) {
          tabellaReferentiMancante = true
          referenti = []
          return
        }
        throw risposta.error
      }
      tabellaReferentiMancante = false
      referenti = risposta.data || []
    } catch (errore) {
      if (modale.open) avvisoReferente(spiegaErrore(errore))
      else avviso(spiegaErrore(errore), "errore")
    }
  }

  function disegnaReferenti(elencoReferenti, modificabile) {
    elencoReferenti.replaceChildren()
    if (modificabile) formReferente.hidden = tabellaReferentiMancante
    if (tabellaReferentiMancante) {
      const avvisoTabella = document.createElement("p")
      avvisoTabella.className = "avviso errore"
      avvisoTabella.textContent = "Per salvare i referenti, in Supabase esegui una volta il file referenti.sql."
      elencoReferenti.append(avvisoTabella)
      return
    }
    if (!referenti.length) {
      const vuotoElenco = document.createElement("p")
      vuotoElenco.className = "muted"
      vuotoElenco.textContent = "Nessun referente ancora."
      elencoReferenti.append(vuotoElenco)
      return
    }
    elencoReferenti.append(tabellaReferenti(modificabile))
  }

  function tabellaReferenti(modificabile) {
    const wrap = document.createElement("div")
    wrap.className = "tabella-wrap"
    const tabella = document.createElement("table")
    const testa = document.createElement("thead")
    const rigaTesta = document.createElement("tr")
    const titoli = ["Nome", "Telefono", "Email", "Note"]
    if (modificabile) titoli.push("")
    for (const titolo of titoli) {
      const th = document.createElement("th")
      th.textContent = titolo
      rigaTesta.append(th)
    }
    testa.append(rigaTesta)
    const corpoTabella = document.createElement("tbody")
    for (const referente of referenti) {
      const tr = document.createElement("tr")
      tr.append(
        cella(referente.nome),
        cella(referente.telefono),
        cella(referente.email),
        cella(referente.note)
      )
      if (modificabile) {
        const azioni = document.createElement("td")
        azioni.className = "azioni-riga"
        azioni.append(
          azioneIcona("Modifica", ICONA.modifica, () => compilaReferente(referente)),
          azioneIcona("Elimina", ICONA.elimina, () => eliminaReferente(referente), "", "pericolo")
        )
        tr.append(azioni)
      }
      corpoTabella.append(tr)
    }
    tabella.append(testa, corpoTabella)
    wrap.append(tabella)
    return wrap
  }

  function compilaReferente(referente) {
    document.querySelector("#referente-id").value = referente.id
    document.querySelector("#referente-nome").value = referente.nome || ""
    document.querySelector("#referente-telefono").value = referente.telefono || ""
    document.querySelector("#referente-email").value = referente.email || ""
    document.querySelector("#referente-note").value = referente.note || ""
    document.querySelector("#titolo-referente").textContent = "Modifica referente"
    document.querySelector("#salva-referente").textContent = "Aggiorna"
    document.querySelector("#annulla-referente").hidden = false
    avvisoReferente("")
    document.querySelector("#referente-nome").focus()
  }

  function pulisciReferente() {
    formReferente.reset()
    document.querySelector("#referente-id").value = ""
    document.querySelector("#titolo-referente").textContent = "Nuovo referente"
    document.querySelector("#salva-referente").textContent = "Aggiungi referente"
    document.querySelector("#annulla-referente").hidden = true
    avvisoReferente("")
  }

  function avvisoReferente(testo) {
    const elemento = document.querySelector("#avviso-referente")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  async function salvaReferente(evento) {
    evento.preventDefault()
    if (!fornitoreAperto) return
    if (tabellaReferentiMancante) {
      avvisoReferente("Per salvare i referenti, in Supabase esegui una volta il file referenti.sql.")
      return
    }
    const nome = document.querySelector("#referente-nome").value.trim()
    if (!nome) {
      avvisoReferente("Scrivi il nome del referente.")
      return
    }
    const dati = {
      fornitore_id: fornitoreAperto.id,
      nome,
      telefono: vuoto(document.querySelector("#referente-telefono").value),
      email: vuoto(document.querySelector("#referente-email").value),
      note: vuoto(document.querySelector("#referente-note").value)
    }
    const id = document.querySelector("#referente-id").value
    const salvaReferenteBottone = document.querySelector("#salva-referente")
    salvaReferenteBottone.disabled = true
    try {
      if (id) {
        controlla(await supabase.from("referenti").update(dati).eq("id", id))
      } else {
        controlla(await supabase.from("referenti").insert(dati))
      }
      pulisciReferente()
      await caricaReferenti()
      disegnaReferenti(document.querySelector("#elenco-referenti-modifica"), true)
    } catch (errore) {
      const testo = String(errore?.message || "")
      avvisoReferente(/referenti|schema cache|does not exist|could not find/i.test(testo)
        ? "Per salvare i referenti, in Supabase esegui una volta il file referenti.sql."
        : spiegaErrore(errore))
    } finally {
      salvaReferenteBottone.disabled = false
    }
  }

  async function eliminaReferente(referente) {
    if (!await chiedi(`Eliminare ${referente.nome}?`)) return
    try {
      controlla(await supabase.from("referenti").delete().eq("id", referente.id))
      if (document.querySelector("#referente-id").value === referente.id) pulisciReferente()
      await caricaReferenti()
      disegnaReferenti(document.querySelector("#elenco-referenti-modifica"), true)
    } catch (errore) {
      avvisoReferente(spiegaErrore(errore))
    }
  }

  function voce(dati, etichetta, valore) {
    const titolo = document.createElement("dt")
    titolo.textContent = etichetta
    const testo = document.createElement("dd")
    testo.textContent = valore || "—"
    dati.append(titolo, testo)
  }

  async function compila(fornitore) {
    fornitoreAperto = fornitore
    campoId.value = fornitore.id
    form.nome.value = fornitore.nome || ""
    form.partita_iva.value = fornitore.partita_iva || ""
    form.telefono.value = fornitore.telefono || ""
    form.email.value = fornitore.email || ""
    form.pec.value = fornitore.pec || ""
    form.iban.value = fornitore.iban || ""
    form.indirizzo.value = fornitore.indirizzo || ""
    form.citta.value = fornitore.citta || ""
    form.note.value = fornitore.note || ""
    titoloForm.textContent = "Modifica fornitore"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    pulisciReferente()
    mostraScheda(modale, "dati", "#modifica-pannello-dati", "#modifica-pannello-referenti")
    modale.showModal()
    form.nome.focus()
    await caricaReferenti()
    disegnaReferenti(document.querySelector("#elenco-referenti-modifica"), true)
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    titoloForm.textContent = "Modifica fornitore"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    pulisciReferente()
    fornitoreAperto = null
  }

  function spiegaErroreFornitore(errore) {
    const testo = String(errore?.message || "")
    if (/pec|iban/i.test(testo) && /column|schema cache|could not find|does not exist/i.test(testo)) {
      return "Per salvare PEC e IBAN, in Supabase esegui una volta il file fornitori_iban_pec.sql."
    }
    return spiegaErrore(errore)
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
      partita_iva: vuoto(form.partita_iva.value),
      telefono: vuoto(form.telefono.value),
      email: vuoto(form.email.value),
      pec: vuoto(form.pec.value),
      iban: vuoto(form.iban.value),
      indirizzo: vuoto(form.indirizzo.value),
      citta: vuoto(form.citta.value),
      note: vuoto(form.note.value)
    }
    if (!campoId.value) return
    salvaBottone.disabled = true
    try {
      controlla(await supabase.from("fornitori").update(dati).eq("id", campoId.value))
      avviso("Fornitore aggiornato.")
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErroreFornitore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

  async function elimina(fornitore) {
    if (!await chiedi(`Eliminare ${fornitore.nome}? Se ha dei prodotti, eliminali prima.`)) return
    try {
      controlla(await supabase.from("fornitori").delete().eq("id", fornitore.id))
      avviso("Fornitore eliminato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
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
}
