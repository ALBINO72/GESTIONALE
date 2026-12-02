// Elenco lavori a tutta pagina. Se arrivi da un'unità, vedi solo i suoi.
// Computazioni apre l'elenco delle computazioni di quel lavoro.
import {
  avviso, bottone, cella, collegamento, contesto, controlla, dataIt, entra, indirizzo, oggi, parametro,
  pillola, riempiSelect, rigaVuota, spiegaErrore, STATI_LAVORO, supabase, uno, vuoto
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
  const filtroCantiereSelect = document.querySelector("#filtro-cantiere")
  const filtroUnitaSelect = document.querySelector("#filtro-unita")
  const filtroStatoSelect = document.querySelector("#filtro-stato")
  const salvaBottone = form.querySelector("button[type=submit]")
  const bottoneNuovo = document.querySelector("#nuovo")
  const filtroUnitaUrl = parametro("unita")
  let filtroCantiere = ""
  let filtroUnita = filtroUnitaUrl
  let filtroStato = parametro("stato")
  let elenco = []
  let unita = []

  if ([...filtroStatoSelect.options].some((opzione) => opzione.value === filtroStato)) {
    filtroStatoSelect.value = filtroStato
  } else {
    filtroStato = ""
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
  filtroCantiereSelect.addEventListener("change", () => {
    filtroCantiere = filtroCantiereSelect.value
    if (filtroUnita && !unitaDelCantiere(filtroCantiere).has(filtroUnita)) {
      filtroUnita = ""
      filtroUnitaSelect.value = ""
    }
    aggiornaFrecce()
    aggiornaTitolo()
    disegna(filtra(cerca.value))
  })
  filtroUnitaSelect.addEventListener("change", () => {
    filtroUnita = filtroUnitaSelect.value
    aggiornaFrecce()
    aggiornaTitolo()
    disegna(filtra(cerca.value))
  })
  filtroStatoSelect.addEventListener("change", () => {
    filtroStato = filtroStatoSelect.value
    aggiornaFrecce()
    aggiornaTitolo()
    disegna(filtra(cerca.value))
  })
  await prepara()

  async function prepara() {
    try {
      unita = controlla(await supabase.from("unita").select("id, nome, cantieri(nome)").order("nome")) || []
      riempiSelect(form.unita_id, unita, (voce) => {
        const cantiere = uno(voce.cantieri)
        return cantiere ? `${voce.nome} — ${cantiere.nome}` : voce.nome
      }, filtroUnitaUrl)
      if (!unita.length) salvaBottone.disabled = true
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      elenco = controlla(await supabase.from("lavori")
        .select("*, unita(id, nome, cantieri(id, nome))")
        .order("data_richiesta", { ascending: false })) || []
      riempiOpzioniFiltri()
      if (filtroUnita && ![...filtroUnitaSelect.options].some((opzione) => opzione.value === filtroUnita)) {
        filtroUnita = ""
      }
      filtroUnitaSelect.value = filtroUnita
      filtroCantiereSelect.value = filtroCantiere
      aggiornaFrecce()
      aggiornaTitolo()
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function riempiOpzioniFiltri() {
    const cantieri = new Map()
    const unitaViste = new Map()
    for (const lavoro of elenco) {
      const voce = uno(lavoro.unita)
      const cantiere = uno(voce?.cantieri)
      if (cantiere?.id) cantieri.set(cantiere.id, cantiere.nome || "Senza nome")
      if (voce?.id) unitaViste.set(voce.id, voce.nome || "Senza nome")
    }
    riempiOpzioni(filtroCantiereSelect, [...cantieri.entries()].sort((a, b) => a[1].localeCompare(b[1], "it")))
    riempiOpzioni(filtroUnitaSelect, [...unitaViste.entries()].sort((a, b) => a[1].localeCompare(b[1], "it")))
  }

  function riempiOpzioni(select, voci) {
    const attuale = select.value
    select.replaceChildren()
    const tutti = document.createElement("option")
    tutti.value = ""
    tutti.textContent = "Tutti"
    select.append(tutti)
    for (const [valore, testo] of voci) {
      const opzione = document.createElement("option")
      opzione.value = valore
      opzione.textContent = testo
      select.append(opzione)
    }
    if ([...select.options].some((opzione) => opzione.value === attuale)) select.value = attuale
    else select.value = ""
  }

  function unitaDelCantiere(cantiereId) {
    const ids = new Set()
    if (!cantiereId) return ids
    for (const lavoro of elenco) {
      const voce = uno(lavoro.unita)
      if (uno(voce?.cantieri)?.id === cantiereId && voce?.id) ids.add(voce.id)
    }
    return ids
  }

  function titoloStato(stato) {
    if (stato === "possibile") return "possibili"
    if (stato === "da_fare") return "da fare"
    if (stato === "in_corso") return "in corso"
    if (stato === "ultimato") return "chiusi"
    return ""
  }

  function aggiornaFrecce() {
    document.querySelector("#freccia-cantiere").classList.toggle("attivo", Boolean(filtroCantiere))
    document.querySelector("#freccia-unita").classList.toggle("attivo", Boolean(filtroUnita))
    document.querySelector("#freccia-stato").classList.toggle("attivo", Boolean(filtroStato))
  }

  function aggiornaTitolo() {
    const scelta = unita.find((voce) => voce.id === filtroUnita)
    const nomeCantiere = [...filtroCantiereSelect.options].find((opzione) => opzione.value === filtroCantiere)?.textContent
    const nomeStato = titoloStato(filtroStato)
    if (!filtroUnita && !filtroCantiere && !filtroStato) {
      titoloPagina.textContent = "Lavori"
      document.title = "Lavori · Albino"
      contesto("")
      return
    }
    if (filtroUnita) {
      titoloPagina.textContent = scelta ? `Lavori di ${scelta.nome}` : "Lavori dell'unità"
    } else if (filtroCantiere) {
      titoloPagina.textContent = nomeCantiere ? `Lavori di ${nomeCantiere}` : "Lavori del cantiere"
    } else {
      titoloPagina.textContent = nomeStato ? `Lavori ${nomeStato}` : "Lavori"
    }
    document.title = `${titoloPagina.textContent} · Albino`
    contesto("Elenco filtrato", "lavori.html")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    return elenco.filter((lavoro) => {
      const voce = uno(lavoro.unita)
      const cantiere = uno(voce?.cantieri)
      if (filtroStato && lavoro.stato !== filtroStato) return false
      if (filtroCantiere && cantiere?.id !== filtroCantiere) return false
      if (filtroUnita && lavoro.unita_id !== filtroUnita) return false
      if (!ago) return true
      return `${lavoro.titolo} ${cantiere?.nome || ""} ${voce?.nome || ""}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      const vuotoElenco = filtroUnita || filtroCantiere || filtroStato
        ? "Nessun lavoro con questo filtro."
        : "Nessun lavoro ancora. Premi Nuovo per aggiungerne uno."
      rigaVuota(corpo, 6, elenco.length ? "Nessun lavoro corrisponde alla ricerca." : vuotoElenco)
      return
    }
    corpo.replaceChildren()
    for (const lavoro of righe) {
      const tr = document.createElement("tr")
      const voce = uno(lavoro.unita)
      const stato = document.createElement("td")
      stato.append(pillola(lavoro.stato, STATI_LAVORO))
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        bottone("Modifica", () => compila(lavoro)),
        collegamento("Preventivi", `computazioni.html?lavoro=${lavoro.id}#lavoro=${lavoro.id}`, "")
      )
      tr.append(
        cella(lavoro.titolo),
        cella(uno(voce?.cantieri)?.nome),
        cella(voce?.nome),
        stato,
        cella(dataIt(lavoro.data_richiesta)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function apriNuovo() {
    pulisci()
    if (!unita.length) {
      avvisoModale("Prima inserisci un'unità.")
      salvaBottone.disabled = true
    }
    modale.showModal()
    form.titolo.focus()
  }

  function compila(lavoro) {
    campoId.value = lavoro.id
    form.unita_id.value = lavoro.unita_id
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
    if (filtroUnita) form.unita_id.value = filtroUnita
    titoloForm.textContent = "Nuovo lavoro"
    salvaBottone.textContent = "Salva"
    salvaBottone.disabled = unita.length === 0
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
        const creato = controlla(await supabase.from("lavori").insert(dati).select("id").single())
        location.href = indirizzo("lavoro.html", { id: creato.id })
      }
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
      salvaBottone.disabled = unita.length === 0
    }
  }
}
