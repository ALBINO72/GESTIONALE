// Pagina Cantieri: elenco a tutta pagina. I nuovi cantieri si creano da Lavori.
import {
  agganciaFiltro, avviso, cellaFiltro, cercaCon, chiedi, conRitorno, contesto, controlla, entra, invioNonChiude,
  parametro, pillola, riempiSelect, rigaVuota, spiegaErrore, STATI_CANTIERE, supabase, uno, vuoto
} from "./comune.js?v=21"

const ICONA = {
  unita: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  modifica: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5zM16 4.5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  usato: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8l8-4 8 4-8 4-8-4zM4 8v8l8 4 8-4V8M12 12v8" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`,
  elimina: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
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
  const filtroCliente = parametro("cliente")
  let filtroStato = parametro("stato")
  const filtroAnno = /^\d{4}$/.test(parametro("anno")) ? parametro("anno") : ""
  let elenco = []
  let clienti = []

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
      riempiSelect(form.cliente_id, clienti, (cliente) => cliente.nome, filtroCliente)
      aggiornaTitolo()
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function aggiornaTitolo() {
    const cliente = clienti.find((voce) => voce.id === filtroCliente)
    const ricerca = cerca.value.trim()
    if (!filtroCliente && !filtroStato) {
      titoloPagina.textContent = "Cantieri"
      document.title = "Cantieri · Albino"
    } else {
      const pezzoStato = testoStato(filtroStato)
      const nome = cliente?.nome
      titoloPagina.textContent = nome
        ? `Cantieri${pezzoStato} di ${nome}`
        : (pezzoStato ? `Cantieri${pezzoStato}` : "Cantieri del cliente")
      document.title = `${titoloPagina.textContent} · Albino`
    }
    if (!filtroCliente && !filtroStato && !ricerca && !filtroAnno) {
      contesto("")
      return
    }
    contesto(filtroAnno && !filtroCliente && !filtroStato && !ricerca
      ? `Solo i cantieri del ${filtroAnno}`
      : "Elenco filtrato", "cantieri.html")
  }

  async function carica() {
    try {
      let query = supabase.from("cantieri").select("*, clienti(nome)").order("nome")
      if (filtroCliente) query = query.eq("cliente_id", filtroCliente)
      elenco = controlla(await query) || []
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function testoStato(stato) {
    if (stato === "chiuso") return " chiusi"
    if (stato === "aperti") return " aperti"
    if (stato === "da_fare") return " da fare"
    if (stato === "in_corso") return " in corso"
    return ""
  }

  function statoVisibile(stato) {
    if (!filtroStato) return true
    if (filtroStato === "aperti") return stato !== "chiuso"
    return stato === filtroStato
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    return elenco.filter((cantiere) => {
      const cliente = uno(cantiere.clienti)
      if (filtroAnno && String(cantiere.creato_il || "").slice(0, 4) !== filtroAnno) return false
      if (!statoVisibile(cantiere.stato)) return false
      if (!ago) return true
      return `${cantiere.nome} ${cliente?.nome || ""} ${cantiere.citta || ""} ${cantiere.indirizzo || ""}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      const vuotoElenco = filtroCliente
        ? "Nessun cantiere per questo cliente. Si aggiungono da Nuovo lavoro."
        : "Nessun cantiere ancora. Si aggiungono da Nuovo lavoro."
      rigaVuota(corpo, 6, elenco.length ? "Nessun cantiere corrisponde alla ricerca." : vuotoElenco)
      return
    }
    corpo.replaceChildren()
    for (const cantiere of righe) {
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const nomeCliente = uno(cantiere.clienti)?.nome
      const stato = document.createElement("td")
      stato.append(pillola(cantiere.stato, STATI_CANTIERE))
      agganciaFiltro(stato, () => applicaStato(cantiere.stato), filtroStato === cantiere.stato)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        azioneIcona("Unità", ICONA.unita, null, conRitorno("unita.html", { cantiere: cantiere.id })),
        azioneIcona("Modifica", ICONA.modifica, () => compila(cantiere)),
        azioneIcona("Usato", ICONA.usato, null, `usato.html?cantiere=${cantiere.id}`),
        azioneIcona("Elimina", ICONA.elimina, () => elimina(cantiere), "", "pericolo")
      )
      tr.append(
        cellaFiltro(cantiere.nome, filtraTesto, attivo(cantiere.nome)),
        cellaFiltro(nomeCliente, filtraTesto, attivo(nomeCliente)),
        cellaFiltro(cantiere.citta, filtraTesto, attivo(cantiere.citta)),
        cellaFiltro(cantiere.indirizzo, filtraTesto, attivo(cantiere.indirizzo)),
        stato,
        azioni
      )
      corpo.append(tr)
    }
  }

  function compila(cantiere) {
    campoId.value = cantiere.id
    form.cliente_id.value = cantiere.cliente_id
    form.nome.value = cantiere.nome || ""
    form.indirizzo.value = cantiere.indirizzo || ""
    form.cap.value = cantiere.cap || ""
    form.citta.value = cantiere.citta || ""
    form.stato.value = cantiere.stato || "da_fare"
    form.note.value = cantiere.note || ""
    titoloForm.textContent = "Modifica cantiere"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.nome.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    if (filtroCliente) form.cliente_id.value = filtroCliente
    titoloForm.textContent = "Modifica cantiere"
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
      cliente_id: form.cliente_id.value,
      nome: form.nome.value.trim(),
      indirizzo: vuoto(form.indirizzo.value),
      cap: vuoto(form.cap.value),
      citta: vuoto(form.citta.value),
      stato: form.stato.value,
      note: vuoto(form.note.value)
    }
    if (!campoId.value) return
    salvaBottone.disabled = true
    try {
      controlla(await supabase.from("cantieri").update(dati).eq("id", campoId.value))
      avviso("Cantiere aggiornato.")
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

  async function elimina(cantiere) {
    if (!await chiedi(`Eliminare il cantiere ${cantiere.nome}?`)) return
    try {
      controlla(await supabase.from("cantieri").delete().eq("id", cantiere.id))
      avviso("Cantiere eliminato.")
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
