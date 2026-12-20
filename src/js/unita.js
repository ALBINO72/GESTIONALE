// Pagina Unità: elenco a tutta pagina. Se arrivi da un cantiere, vedi solo le sue.
import {
  avviso, bottone, cellaFiltro, cercaCon, chiedi, collegamento, contesto, controlla, entra, invioNonChiude, mostraFreccia,
  parametro, riempiSelect, rigaVuota, spiegaErrore, supabase, TIPOLOGIE, uno, vuoto
} from "./comune.js?v=12"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const corpo = document.querySelector("#righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const titoloPagina = document.querySelector("h1")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = form.querySelector("button[type=submit]")
  const bottoneNuovo = document.querySelector("#nuovo")
  const filtroCantiere = parametro("cantiere")
  let elenco = []
  let cantieri = []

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
  invioNonChiude(form)
  cerca.addEventListener("input", () => disegna(filtra(cerca.value)))
  await prepara()

  async function prepara() {
    try {
      cantieri = controlla(await supabase.from("cantieri").select("id, nome, clienti(nome)").order("nome")) || []
      riempiSelect(form.cantiere_id, cantieri, (cantiere) => {
        const cliente = uno(cantiere.clienti)
        return cliente ? `${cantiere.nome} — ${cliente.nome}` : cantiere.nome
      }, filtroCantiere)
      if (!cantieri.length) salvaBottone.disabled = true
      const cantiere = cantieri.find((voce) => voce.id === filtroCantiere)
      if (filtroCantiere) {
        titoloPagina.textContent = cantiere ? `Unità di ${cantiere.nome}` : "Unità del cantiere"
        document.title = `${titoloPagina.textContent} · Albino`
        contesto("Solo le unità di questo cantiere", "unita.html")
        const indietro = parametro("ritorno")
        const versoCantieri = /^cantieri\.html([?#].*)?$/.test(indietro) ? indietro : "cantieri.html"
        const freccia = document.querySelector("main .torna-home")
        if (freccia) {
          freccia.href = versoCantieri
          freccia.title = "Torna ai cantieri"
          freccia.setAttribute("aria-label", "Torna ai cantieri")
        } else {
          mostraFreccia(versoCantieri, "Torna ai cantieri")
        }
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      let query = supabase.from("unita").select("*, cantieri(nome)").order("nome")
      if (filtroCantiere) query = query.eq("cantiere_id", filtroCantiere)
      elenco = controlla(await query) || []
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((unita) => {
      const cantiere = uno(unita.cantieri)
      const nome = `${unita.nome} (${TIPOLOGIE[unita.tipologia] || unita.tipologia})`
      return `${nome} ${cantiere?.nome || ""} ${unita.piano || ""}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      const vuotoElenco = filtroCantiere
        ? "Nessuna unità per questo cantiere. Premi Nuovo per aggiungerne una."
        : "Nessuna unità ancora. Premi Nuovo per aggiungerne una."
      rigaVuota(corpo, 4, elenco.length ? "Nessuna unità corrisponde alla ricerca." : vuotoElenco)
      return
    }
    corpo.replaceChildren()
    for (const unita of righe) {
      const tr = document.createElement("tr")
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        bottone("Modifica", () => compila(unita)),
        collegamento("Lavori", `lavori.html?unita=${unita.id}#unita=${unita.id}`),
        bottone("Elimina", () => elimina(unita), "pericolo")
      )
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const nome = `${unita.nome} (${TIPOLOGIE[unita.tipologia] || unita.tipologia})`
      const cantiere = uno(unita.cantieri)?.nome
      tr.append(
        cellaFiltro(nome, filtraTesto, attivo(nome)),
        cellaFiltro(cantiere, filtraTesto, attivo(cantiere)),
        cellaFiltro(unita.piano, filtraTesto, attivo(unita.piano)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function apriNuovo() {
    pulisci()
    if (!cantieri.length) {
      avvisoModale("Prima inserisci un cantiere.")
      salvaBottone.disabled = true
    }
    modale.showModal()
    form.nome.focus()
  }

  function compila(unita) {
    campoId.value = unita.id
    form.cantiere_id.value = unita.cantiere_id
    form.nome.value = unita.nome || ""
    form.piano.value = unita.piano || ""
    form.tipologia.value = unita.tipologia || "appartamento"
    form.note.value = unita.note || ""
    titoloForm.textContent = "Modifica unità"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.nome.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    if (filtroCantiere) form.cantiere_id.value = filtroCantiere
    titoloForm.textContent = "Nuova unità"
    salvaBottone.textContent = "Salva"
    salvaBottone.disabled = cantieri.length === 0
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
      cantiere_id: form.cantiere_id.value,
      nome: form.nome.value.trim(),
      piano: vuoto(form.piano.value),
      tipologia: form.tipologia.value,
      note: vuoto(form.note.value)
    }
    salvaBottone.disabled = true
    try {
      if (campoId.value) {
        controlla(await supabase.from("unita").update(dati).eq("id", campoId.value))
        avviso("Unità aggiornata.")
      } else {
        controlla(await supabase.from("unita").insert(dati))
        avviso("Unità salvata.")
      }
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = cantieri.length === 0
    }
  }

  async function elimina(unita) {
    if (!await chiedi(`Eliminare l'unità ${unita.nome}?`)) return
    try {
      controlla(await supabase.from("unita").delete().eq("id", unita.id))
      avviso("Unità eliminata.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
