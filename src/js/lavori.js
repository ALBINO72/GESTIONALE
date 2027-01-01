// Elenco lavori a tutta pagina. Se arrivi da un'unità, vedi solo i suoi.
// Computazioni apre l'elenco delle computazioni di quel lavoro.
import {
  agganciaFiltro, avviso, cellaFiltro, cercaCon, conRitorno, contesto, controlla, dataIt, entra, indirizzo, invioNonChiude, oggi, parametro,
  pillola, riempiSelect, rigaVuota, spiegaErrore, STATI_LAVORO, supabase, uno, vuoto
} from "./comune.js?v=22"

const ICONA = {
  modifica: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5zM16 4.5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  preventivi: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v6h6M8 13h8M8 17h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  iva: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v6h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M8.5 16.5 15.5 9.5M9.2 10.2h.1M14.7 15.8h.1" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
}

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const corpo = document.querySelector("#righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const titoloPagina = document.querySelector("h1")
  const cerca = document.querySelector("#cerca")
  const pulsantiStato = [...document.querySelectorAll(".filtri-stato button")]
  const salvaBottone = form.querySelector("button[type=submit]")
  const bottoneNuovo = document.querySelector("#nuovo")
  const modaleCliente = document.querySelector("#modale-cliente")
  const formCliente = document.querySelector("#modulo-cliente")
  const modaleCantiere = document.querySelector("#modale-cantiere")
  const formCantiere = document.querySelector("#modulo-cantiere")
  const modaleUnita = document.querySelector("#modale-unita")
  const formUnita = document.querySelector("#modulo-unita")
  const filtroUnita = parametro("unita")
  let filtroStato = parametro("stato")
  if (!STATI_LAVORO[filtroStato]) filtroStato = ""
  const filtroAnno = /^\d{4}$/.test(parametro("anno")) ? parametro("anno") : ""
  let elenco = []
  let clienti = []
  let cantieri = []
  let unita = []

  bottoneNuovo.addEventListener("click", apriNuovo)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#nuovo-cliente").addEventListener("click", apriCliente)
  document.querySelector("#nuovo-cantiere").addEventListener("click", apriCantiere)
  document.querySelector("#nuovo-unita").addEventListener("click", apriUnita)
  document.querySelector("#chiudi-cliente").addEventListener("click", () => modaleCliente.close())
  document.querySelector("#chiudi-cantiere").addEventListener("click", () => modaleCantiere.close())
  document.querySelector("#chiudi-unita").addEventListener("click", () => modaleUnita.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  modaleCliente.addEventListener("click", (evento) => {
    if (evento.target === modaleCliente) modaleCliente.close()
  })
  modaleCantiere.addEventListener("click", (evento) => {
    if (evento.target === modaleCantiere) modaleCantiere.close()
  })
  modaleUnita.addEventListener("click", (evento) => {
    if (evento.target === modaleUnita) modaleUnita.close()
  })
  modale.addEventListener("close", () => {
    if (modaleCliente.open) modaleCliente.close()
    if (modaleCantiere.open) modaleCantiere.close()
    if (modaleUnita.open) modaleUnita.close()
    pulisci()
    carica()
  })
  form.addEventListener("submit", salva)
  formCliente.addEventListener("submit", salvaCliente)
  formCantiere.addEventListener("submit", salvaCantiere)
  formUnita.addEventListener("submit", salvaUnita)
  invioNonChiude(form)
  invioNonChiude(formCliente)
  invioNonChiude(formCantiere)
  invioNonChiude(formUnita)
  form.cliente_id.addEventListener("change", () => aggiornaCantieri(""))
  form.cantiere_id.addEventListener("change", () => aggiornaUnita(""))
  cerca.addEventListener("input", () => {
    aggiornaTitolo()
    disegna(filtra(cerca.value))
  })
  for (const pulsante of pulsantiStato) {
    pulsante.addEventListener("click", () => applicaStato(pulsante.dataset.stato))
  }
  aggiornaPulsanti()
  await prepara()

  function applicaStato(stato) {
    filtroStato = filtroStato === stato ? "" : stato
    aggiornaPulsanti()
    aggiornaTitolo()
    disegna(filtra(cerca.value))
  }

  function aggiornaPulsanti() {
    for (const pulsante of pulsantiStato) {
      pulsante.classList.toggle("attivo", pulsante.dataset.stato === filtroStato)
    }
  }

  async function prepara() {
    try {
      clienti = controlla(await supabase.from("clienti").select("id, nome").order("nome")) || []
      cantieri = controlla(await supabase.from("cantieri").select("id, nome, cliente_id").order("nome")) || []
      unita = controlla(await supabase.from("unita").select("id, nome, cantiere_id, cantieri(id, nome, cliente_id)").order("nome")) || []
      riempiSelect(form.cliente_id, clienti, (cliente) => cliente.nome)
      aggiornaCantieri("")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      elenco = controlla(await supabase.from("lavori")
        .select("*, unita(id, nome, cantiere_id, cantieri(id, nome, cliente_id))")
        .order("data_richiesta", { ascending: false })) || []
      aggiornaTitolo()
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function titoloStato(stato) {
    if (stato === "possibile") return "possibili"
    if (stato === "da_fare") return "da fare"
    if (stato === "in_corso") return "in corso"
    if (stato === "ultimato") return "chiusi"
    if (stato === "annullato") return "annullati"
    if (stato === "sospeso") return "sospesi"
    if (stato === "rifiutato") return "rifiutati"
    return ""
  }

  function aggiornaTitolo() {
    const scelta = unita.find((voce) => voce.id === filtroUnita)
    const nomeStato = titoloStato(filtroStato)
    const ricerca = cerca.value.trim()
    if (!filtroUnita && !filtroStato) {
      titoloPagina.textContent = "Lavori"
      document.title = "Lavori · Albino"
    } else if (filtroUnita) {
      titoloPagina.textContent = scelta ? `Lavori di ${scelta.nome}` : "Lavori dell'unità"
      document.title = `${titoloPagina.textContent} · Albino`
    } else {
      titoloPagina.textContent = nomeStato ? `Lavori ${nomeStato}` : "Lavori"
      document.title = `${titoloPagina.textContent} · Albino`
    }
    if (!filtroUnita && !filtroStato && !ricerca && !filtroAnno) {
      contesto("")
      return
    }
    contesto(filtroAnno && !filtroUnita && !filtroStato && !ricerca
      ? `Solo i lavori del ${filtroAnno}`
      : "Elenco filtrato", "lavori.html")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    return elenco.filter((lavoro) => {
      const voce = uno(lavoro.unita)
      const cantiere = uno(voce?.cantieri)
      if (filtroAnno && String(lavoro.data_richiesta || "").slice(0, 4) !== filtroAnno) return false
      if (filtroStato && lavoro.stato !== filtroStato) return false
      if (filtroUnita && lavoro.unita_id !== filtroUnita) return false
      if (!ago) return true
      return `${nomeCliente(cantiere?.cliente_id)} ${lavoro.titolo} ${cantiere?.nome || ""} ${voce?.nome || ""} ${dataIt(lavoro.data_richiesta)}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      const vuotoElenco = filtroUnita || filtroStato
        ? "Nessun lavoro con questo filtro."
        : "Nessun lavoro ancora. Premi Nuovo per aggiungerne uno."
      rigaVuota(corpo, 7, elenco.length ? "Nessun lavoro corrisponde alla ricerca." : vuotoElenco)
      return
    }
    corpo.replaceChildren()
    for (const lavoro of righe) {
      const tr = document.createElement("tr")
      const voce = uno(lavoro.unita)
      const cantiere = uno(voce?.cantieri)
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const data = dataIt(lavoro.data_richiesta)
      const cliente = nomeCliente(cantiere?.cliente_id)
      const stato = document.createElement("td")
      stato.append(pillola(lavoro.stato, STATI_LAVORO))
      agganciaFiltro(stato, () => applicaStato(lavoro.stato), filtroStato === lavoro.stato)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        azioneIcona("Modifica", ICONA.modifica, () => compila(lavoro)),
        azioneIcona("Preventivi", ICONA.preventivi, null, conRitorno("computazioni.html", { lavoro: lavoro.id }), ""),
        azioneIcona("IVA 10%", ICONA.iva, null, conRitorno("iva-10.html", { id: lavoro.id }), "")
      )
      tr.append(
        cellaFiltro(data, filtraTesto, attivo(data)),
        cellaFiltro(cliente, filtraTesto, attivo(cliente)),
        cellaFiltro(lavoro.titolo, filtraTesto, attivo(lavoro.titolo)),
        cellaFiltro(cantiere?.nome, filtraTesto, attivo(cantiere?.nome)),
        cellaFiltro(voce?.nome, filtraTesto, attivo(voce?.nome)),
        stato,
        azioni
      )
      corpo.append(tr)
    }
  }

  function nomeCliente(clienteId) {
    return clienti.find((cliente) => cliente.id === clienteId)?.nome || ""
  }

  function nomeCantiere(cantiereId) {
    return cantieri.find((cantiere) => cantiere.id === cantiereId)?.nome || ""
  }

  function aggiornaCantieri(selezionato = "") {
    const delCliente = cantieri.filter((cantiere) => cantiere.cliente_id === form.cliente_id.value)
    riempiSelect(form.cantiere_id, delCliente, (cantiere) => cantiere.nome, selezionato)
    document.querySelector("#nuovo-cantiere").disabled = !form.cliente_id.value
    aggiornaUnita("")
  }

  function aggiornaUnita(selezionato = "") {
    const delCantiere = unita.filter((voce) => voce.cantiere_id === form.cantiere_id.value)
    const scelta = selezionato || (delCantiere.length === 1 ? delCantiere[0].id : "")
    riempiSelect(form.unita_id, delCantiere, (voce) => voce.nome, scelta)
    document.querySelector("#nuovo-unita").disabled = !form.cantiere_id.value
  }

  function apriNuovo() {
    pulisci()
    const voce = unita.find((riga) => riga.id === filtroUnita)
    const cantiere = uno(voce?.cantieri)
    if (cantiere?.cliente_id) {
      form.cliente_id.value = cantiere.cliente_id
      aggiornaCantieri(cantiere.id || voce.cantiere_id)
      aggiornaUnita(voce.id)
    }
    modale.showModal()
    form.cliente_id.focus()
  }

  function compila(lavoro) {
    const voce = uno(lavoro.unita)
    const cantiere = uno(voce?.cantieri)
    campoId.value = lavoro.id
    form.cliente_id.value = cantiere?.cliente_id || ""
    aggiornaCantieri(cantiere?.id || voce?.cantiere_id || "")
    aggiornaUnita(lavoro.unita_id)
    form.titolo.value = lavoro.titolo || ""
    form.descrizione.value = lavoro.descrizione || ""
    form.stato.value = lavoro.stato || "possibile"
    form.data_richiesta.value = String(lavoro.data_richiesta || "").slice(0, 10)
    titoloForm.textContent = "Modifica lavoro"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.titolo.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    form.data_richiesta.value = oggi()
    aggiornaCantieri("")
    titoloForm.textContent = "Nuovo lavoro"
    salvaBottone.textContent = "Salva"
    salvaBottone.disabled = false
    avvisoModale("")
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

  function apriCliente() {
    formCliente.reset()
    avvisoPopup(document.querySelector("#avviso-cliente"), "")
    modaleCliente.showModal()
    formCliente.nome.focus()
  }

  function apriCantiere() {
    if (!form.cliente_id.value) return
    formCantiere.reset()
    document.querySelector("#cliente-scelto").textContent = `Cliente: ${nomeCliente(form.cliente_id.value)}`
    avvisoPopup(document.querySelector("#avviso-cantiere"), "")
    modaleCantiere.showModal()
    formCantiere.nome.focus()
  }

  function apriUnita() {
    if (!form.cantiere_id.value) return
    formUnita.reset()
    document.querySelector("#cantiere-scelto").textContent = `Cantiere: ${nomeCantiere(form.cantiere_id.value)}`
    avvisoPopup(document.querySelector("#avviso-unita"), "")
    modaleUnita.showModal()
    formUnita.nome.focus()
  }

  async function salvaCliente(evento) {
    evento.preventDefault()
    const bottone = formCliente.querySelector("button[type=submit]")
    const dati = {
      nome: formCliente.nome.value.trim(),
      tipo: formCliente.tipo.value,
      codice_fiscale: vuoto(formCliente.codice_fiscale.value),
      partita_iva: vuoto(formCliente.partita_iva.value),
      nato_a: vuoto(formCliente.nato_a.value),
      nato_il: vuoto(formCliente.nato_il.value),
      telefono: vuoto(formCliente.telefono.value),
      email: vuoto(formCliente.email.value),
      indirizzo: vuoto(formCliente.indirizzo.value),
      cap: vuoto(formCliente.cap.value),
      citta: vuoto(formCliente.citta.value),
      note: vuoto(formCliente.note.value)
    }
    bottone.disabled = true
    try {
      const creato = controlla(await supabase.from("clienti").insert(dati).select("id, nome").single())
      clienti.push(creato)
      clienti.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      riempiSelect(form.cliente_id, clienti, (cliente) => cliente.nome, creato.id)
      aggiornaCantieri("")
      modaleCliente.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-cliente"), spiegaErrore(errore))
    } finally {
      bottone.disabled = false
    }
  }

  async function salvaCantiere(evento) {
    evento.preventDefault()
    const bottone = formCantiere.querySelector("button[type=submit]")
    const clienteId = form.cliente_id.value
    const dati = {
      cliente_id: clienteId,
      nome: formCantiere.nome.value.trim(),
      indirizzo: vuoto(formCantiere.indirizzo.value),
      cap: vuoto(formCantiere.cap.value),
      citta: vuoto(formCantiere.citta.value),
      stato: formCantiere.stato.value,
      note: vuoto(formCantiere.note.value)
    }
    bottone.disabled = true
    try {
      const creato = controlla(await supabase.from("cantieri").insert(dati).select("id, nome, cliente_id").single())
      cantieri.push(creato)
      cantieri.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      aggiornaCantieri(creato.id)
      modaleCantiere.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-cantiere"), spiegaErrore(errore))
    } finally {
      bottone.disabled = false
    }
  }

  async function salvaUnita(evento) {
    evento.preventDefault()
    const bottone = formUnita.querySelector("button[type=submit]")
    const cantiereId = form.cantiere_id.value
    const cantiere = cantieri.find((voce) => voce.id === cantiereId)
    const dati = {
      cantiere_id: cantiereId,
      nome: formUnita.nome.value.trim(),
      piano: vuoto(formUnita.piano.value),
      tipologia: formUnita.tipologia.value,
      note: vuoto(formUnita.note.value)
    }
    bottone.disabled = true
    try {
      const creata = controlla(await supabase.from("unita").insert(dati).select("id, nome, cantiere_id").single())
      unita.push({
        ...creata,
        cantieri: cantiere
          ? { id: cantiere.id, nome: cantiere.nome, cliente_id: cantiere.cliente_id }
          : null
      })
      aggiornaUnita(creata.id)
      modaleUnita.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-unita"), spiegaErrore(errore))
    } finally {
      bottone.disabled = false
    }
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
      unita_id: form.unita_id.value,
      titolo: form.titolo.value.trim(),
      descrizione: vuoto(form.descrizione.value),
      stato: form.stato.value,
      data_richiesta: form.data_richiesta.value
    }
    salvaBottone.disabled = true
    try {
      if (campoId.value) {
        controlla(await supabase.from("lavori").update(dati).eq("id", campoId.value))
        avviso("Lavoro aggiornato.")
        modale.close()
      } else {
        controlla(await supabase.from("lavori").insert(dati))
        avviso("Lavoro inserito.")
        modale.close()
      }
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
      salvaBottone.disabled = false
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
