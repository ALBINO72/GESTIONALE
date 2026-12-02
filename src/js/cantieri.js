// Pagina Cantieri: elenco a tutta pagina. Se arrivi da un cliente, vedi solo i suoi.
import {
  avviso, bottone, cella, chiedi, collegamento, contesto, controlla, entra,
  parametro, pillola, riempiSelect, rigaVuota, spiegaErrore, STATI_CANTIERE, supabase, uno, vuoto
} from "./comune.js"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const corpo = document.querySelector("#righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const titoloPagina = document.querySelector("h1")
  const cerca = document.querySelector("#cerca")
  const filtroStatoSelect = document.querySelector("#filtro-stato")
  const salvaBottone = form.querySelector("button[type=submit]")
  const bottoneNuovo = document.querySelector("#nuovo")
  const filtroCliente = parametro("cliente")
  let filtroStato = parametro("stato")
  let elenco = []
  let clienti = []

  if ([...filtroStatoSelect.options].some((opzione) => opzione.value === filtroStato)) {
    filtroStatoSelect.value = filtroStato
  } else {
    filtroStatoSelect.value = ""
  }

  bottoneNuovo.hidden = false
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
  cerca.addEventListener("input", () => disegna(filtra(cerca.value)))
  filtroStatoSelect.addEventListener("change", () => {
    filtroStato = filtroStatoSelect.value
    aggiornaFreccia()
    aggiornaTitolo()
    disegna(filtra(cerca.value))
  })
  aggiornaFreccia()
  await prepara()

  function aggiornaFreccia() {
    document.querySelector("#freccia-stato").classList.toggle("attivo", Boolean(filtroStato))
  }

  async function prepara() {
    try {
      clienti = controlla(await supabase.from("clienti").select("id, nome").order("nome")) || []
      riempiSelect(form.cliente_id, clienti, (cliente) => cliente.nome, filtroCliente)
      if (!clienti.length) salvaBottone.disabled = true
      aggiornaTitolo()
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function aggiornaTitolo() {
    const cliente = clienti.find((voce) => voce.id === filtroCliente)
    if (!filtroCliente && !filtroStato) {
      titoloPagina.textContent = "Cantieri"
      document.title = "Cantieri · Albino"
      contesto("")
      return
    }
    const pezzoStato = testoStato(filtroStato)
    const nome = cliente?.nome
    titoloPagina.textContent = nome
      ? `Cantieri${pezzoStato} di ${nome}`
      : (pezzoStato ? `Cantieri${pezzoStato}` : "Cantieri del cliente")
    document.title = `${titoloPagina.textContent} · Albino`
    contesto("Elenco filtrato", "cantieri.html")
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
      if (!statoVisibile(cantiere.stato)) return false
      if (!ago) return true
      return `${cantiere.nome} ${cliente?.nome || ""}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      const vuotoElenco = filtroCliente
        ? "Nessun cantiere per questo cliente. Premi Nuovo per aggiungerne uno."
        : "Nessun cantiere ancora. Premi Nuovo per aggiungerne uno."
      rigaVuota(corpo, 5, elenco.length ? "Nessun cantiere corrisponde alla ricerca." : vuotoElenco)
      return
    }
    corpo.replaceChildren()
    for (const cantiere of righe) {
      const tr = document.createElement("tr")
      const stato = document.createElement("td")
      stato.append(pillola(cantiere.stato, STATI_CANTIERE))
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        bottone("Modifica", () => compila(cantiere)),
        collegamento("Unità", `unita.html?cantiere=${cantiere.id}#cantiere=${cantiere.id}`),
        collegamento("Usato", `usato.html?cantiere=${cantiere.id}`),
        bottone("Elimina", () => elimina(cantiere), "pericolo")
      )
      tr.append(
        cella(cantiere.nome),
        cella(uno(cantiere.clienti)?.nome),
        cella(cantiere.citta),
        stato,
        azioni
      )
      corpo.append(tr)
    }
  }

  function apriNuovo() {
    pulisci()
    if (!clienti.length) {
      avvisoModale("Prima inserisci un cliente.")
      salvaBottone.disabled = true
    }
    modale.showModal()
    form.nome.focus()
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
    titoloForm.textContent = "Nuovo cantiere"
    salvaBottone.textContent = "Salva"
    salvaBottone.disabled = clienti.length === 0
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
    salvaBottone.disabled = true
    try {
      if (campoId.value) {
        controlla(await supabase.from("cantieri").update(dati).eq("id", campoId.value))
        avviso("Cantiere aggiornato.")
      } else {
        controlla(await supabase.from("cantieri").insert(dati))
        avviso("Cantiere salvato.")
      }
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = clienti.length === 0
    }
  }

  async function elimina(cantiere) {
    if (!chiedi(`Eliminare il cantiere ${cantiere.nome}?`)) return
    try {
      controlla(await supabase.from("cantieri").delete().eq("id", cantiere.id))
      avviso("Cantiere eliminato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
