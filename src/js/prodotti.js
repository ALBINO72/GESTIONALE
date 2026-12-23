// Catalogo prodotti a tutto schermo. Il prezzo salvato qui è il listino.
import {
  avviso, cellaFiltro, cercaCon, chiedi, collegaCategoria, contesto, controlla, dataIt, entra, euro, importoScontato, invioNonChiude, leggiAnno, leggiPercentuale, parametro, prezzoApplicato, quantita,
  riempiCategorie, riempiSelect, rigaVuota, spiegaErrore, supabase, uno, vuoto
} from "./comune.js?v=21"

const ICONA = {
  offerte: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h8l5 5v13H7z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M15 3v5h5M9 13h8M9 17h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  modifica: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 16.5V20h3.5L19 8.5 15.5 5 4 16.5zM16 4.5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`,
  elimina: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const modaleOfferte = document.querySelector("#modale-offerte")
  const corpo = document.querySelector("#righe")
  const corpoOfferte = document.querySelector("#offerte-righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const titoloPagina = document.querySelector("h1")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = form.querySelector("button[type=submit]")
  const filtroFornitore = parametro("fornitore")
  let elenco = []
  let schede = []
  let fornitori = []
  let puoSalvare = true
  const categoria = collegaCategoria(document.querySelector("#categoria-scelta"))

  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#chiudi-offerte").addEventListener("click", () => modaleOfferte.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  modaleOfferte.addEventListener("click", (evento) => {
    if (evento.target === modaleOfferte) modaleOfferte.close()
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
  for (const campo of [form.prezzo, form.maggiorazione, form.sconto, form.sconto_1, form.sconto_2]) {
    campo.addEventListener("input", aggiornaConti)
  }
  await prepara()

  async function prepara() {
    try {
      fornitori = controlla(await supabase.from("fornitori").select("id, nome").order("nome")) || []
      riempiSelect(form.fornitore_id, fornitori, (fornitore) => fornitore.nome, filtroFornitore)
      if (!fornitori.length) {
        puoSalvare = false
        salvaBottone.disabled = true
        avviso("Prima inserisci un fornitore.", "info")
      }
      const fornitore = fornitori.find((voce) => voce.id === filtroFornitore)
      const torna = document.querySelector("#torna-fornitori")
      if (filtroFornitore) {
        titoloPagina.textContent = fornitore ? `Prodotti di ${fornitore.nome}` : "Prodotti del fornitore"
        document.title = `${titoloPagina.textContent} · Albino`
        if (torna) torna.hidden = false
      } else if (torna) {
        torna.hidden = true
      }
      aggiornaContesto()
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      let query = supabase.from("prodotti").select("*, fornitori(nome)").order("descrizione")
      if (filtroFornitore) query = query.eq("fornitore_id", filtroFornitore)
      elenco = controlla(await query) || []
      schede = controlla(await supabase.from("prodotti").select("categoria")) || []
      riempiCategorie(document.querySelector("#categoria-scelta"), schede)
      aggiornaContesto()
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function aggiornaContesto() {
    if (cerca.value.trim()) {
      contesto("Elenco filtrato", "prodotti.html")
      return
    }
    if (filtroFornitore) {
      contesto("Solo i prodotti di questo fornitore", "prodotti.html")
      return
    }
    contesto("")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((prodotto) => {
      const fornitore = uno(prodotto.fornitori)
      const importo = euro(importoDi(prodotto))
      const applicato = euro(applicatoDi(prodotto))
      return `${prodotto.codice || ""} ${prodotto.descrizione} ${prodotto.marca || ""} ${prodotto.categoria || ""} ${prodotto.serie || ""} ${prodotto.anno ?? ""} ${fornitore?.nome || ""} ${euro(prodotto.prezzo)} ${percento(prodotto.sconto)} ${percento(prodotto.sconto_1)} ${percento(prodotto.sconto_2)} ${importo} ${applicato}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 13, elenco.length
        ? "Nessun prodotto corrisponde alla ricerca."
        : "Nessun prodotto ancora. Si aggiungono dal Magazzino.")
      return
    }
    corpo.replaceChildren()
    for (const prodotto of righe) {
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const fornitore = uno(prodotto.fornitori)?.nome
      const prezzo = euro(prodotto.prezzo)
      const sconto = percento(prodotto.sconto)
      const sconto1 = percento(prodotto.sconto_1)
      const sconto2 = percento(prodotto.sconto_2)
      const importo = euro(importoDi(prodotto))
      const applicato = euro(applicatoDi(prodotto))
      const descrizione = cellaFiltro(prodotto.descrizione, filtraTesto, attivo(prodotto.descrizione))
      if (!prodotto.attivo) {
        const spento = document.createElement("span")
        spento.className = "pill"
        spento.textContent = " Non in uso"
        descrizione.append(spento)
      }
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        azioneIcona("Offerte", ICONA.offerte, () => apriOfferte(prodotto)),
        azioneIcona("Modifica", ICONA.modifica, () => compila(prodotto)),
        azioneIcona("Elimina", ICONA.elimina, () => elimina(prodotto), "", "pericolo")
      )
      tr.append(
        cellaFiltro(prodotto.codice, filtraTesto, attivo(prodotto.codice)),
        descrizione,
        cellaFiltro(prodotto.marca, filtraTesto, attivo(prodotto.marca)),
        cellaFiltro(prodotto.categoria, filtraTesto, attivo(prodotto.categoria)),
        cellaFiltro(prodotto.anno, filtraTesto, attivo(prodotto.anno)),
        cellaFiltro(fornitore, filtraTesto, attivo(fornitore)),
        cellaFiltro(prezzo, filtraTesto, attivo(prezzo)),
        cellaFiltro(applicato, filtraTesto, attivo(applicato)),
        cellaFiltro(sconto, filtraTesto, attivo(sconto)),
        cellaFiltro(sconto1, filtraTesto, attivo(sconto1)),
        cellaFiltro(sconto2, filtraTesto, attivo(sconto2)),
        cellaFiltro(importo, filtraTesto, attivo(importo)),
        azioni
      )
      corpo.append(tr)
    }
  }

  async function apriOfferte(prodotto) {
    document.querySelector("#offerte-titolo").textContent = prodotto.descrizione || "Offerte del prodotto"
    avvisoOfferte("")
    rigaVuota(corpoOfferte, 10, "Caricamento offerte...")
    modaleOfferte.showModal()
    try {
      const offerte = await leggiOfferte(prodotto)
      disegnaOfferte(offerte, prodotto)
    } catch (errore) {
      rigaVuota(corpoOfferte, 10, "Non riesco a leggere le offerte.")
      avvisoOfferte(spiegaTabellaOfferte(errore))
    }
  }

  async function leggiOfferte(prodotto) {
    const completa = await supabase.from("offerte_prodotto").select(`
      id, data_offerta, prezzo, sconto, sconto_1, sconto_2, stato, quantita,
      fornitori (nome),
      computazioni (titolo, lavori (titolo))
    `).eq("prodotto_id", prodotto.id)
      .order("data_offerta", { ascending: false })
      .order("creato_il", { ascending: false })
    if (!completa.error) return completa.data || []
    const testo = String(completa.error.message || "")
    if (!/computazione|quantita|lavori|schema cache|could not find/i.test(testo)) throw completa.error
    const semplice = await supabase.from("offerte_prodotto").select(`
      id, data_offerta, prezzo, sconto, sconto_1, sconto_2, stato,
      fornitori (nome)
    `).eq("prodotto_id", prodotto.id)
      .order("data_offerta", { ascending: false })
      .order("creato_il", { ascending: false })
    return controlla(semplice) || []
  }

  function disegnaOfferte(offerte, prodotto) {
    if (!offerte.length) {
      rigaVuota(corpoOfferte, 10, "Nessuna offerta ricevuta per questo prodotto.")
      return
    }
    corpoOfferte.replaceChildren()
    const unita = prodotto.unita_misura || "pz"
    for (const offerta of offerte) {
      const tr = document.createElement("tr")
      const fornitore = uno(offerta.fornitori)?.nome || uno(prodotto.fornitori)?.nome || ""
      const importo = euro(importoScontato(offerta.prezzo, offerta.sconto, offerta.sconto_1, offerta.sconto_2))
      const pezzi = offerta.quantita == null ? "" : `${quantita(offerta.quantita)} ${unita}`.trim()
      const stato = document.createElement("td")
      const pill = document.createElement("span")
      pill.className = `pill ${offerta.stato === "da_acquistare" ? "da_fare" : "ultimato"}`
      pill.textContent = offerta.stato === "da_acquistare" ? "Da acquistare" : "Già acquistata"
      stato.append(pill)
      tr.append(
        cella(dataIt(offerta.data_offerta)),
        cella(fornitore),
        cella(euro(offerta.prezzo)),
        cella(percento(offerta.sconto)),
        cella(percento(offerta.sconto_1)),
        cella(percento(offerta.sconto_2)),
        cella(importo),
        cella(pezzi),
        stato,
        cella(testoComputazione(offerta))
      )
      corpoOfferte.append(tr)
    }
  }

  function avvisoOfferte(testo) {
    const elemento = document.querySelector("#avviso-offerte")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  function compila(prodotto) {
    campoId.value = prodotto.id
    form.fornitore_id.value = prodotto.fornitore_id
    form.codice.value = prodotto.codice || ""
    form.marca.value = prodotto.marca || ""
    riempiCategorie(document.querySelector("#categoria-scelta"), schede, prodotto.categoria)
    categoria.mostra(prodotto.categoria)
    form.serie.value = prodotto.serie || ""
    form.anno.value = prodotto.anno ?? ""
    form.descrizione.value = prodotto.descrizione || ""
    form.unita_misura.value = prodotto.unita_misura || "pz"
    form.prezzo.value = Number(prodotto.prezzo || 0)
    form.maggiorazione.value = Number(prodotto.maggiorazione || 0)
    form.sconto.value = Number(prodotto.sconto || 0)
    form.sconto_1.value = Number(prodotto.sconto_1 || 0)
    form.sconto_2.value = Number(prodotto.sconto_2 || 0)
    form.giacenza_minima.value = Number(prodotto.giacenza_minima ?? 5)
    form.note.value = prodotto.note || ""
    form.attivo.checked = Boolean(prodotto.attivo)
    aggiornaConti()
    titoloForm.textContent = "Modifica prodotto"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.descrizione.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    form.attivo.checked = true
    form.prezzo.value = "0"
    form.maggiorazione.value = "0"
    form.sconto.value = "0"
    form.sconto_1.value = "0"
    form.sconto_2.value = "0"
    form.giacenza_minima.value = "5"
    aggiornaConti()
    if (filtroFornitore) form.fornitore_id.value = filtroFornitore
    categoria.aggiorna()
    titoloForm.textContent = "Nuovo prodotto"
    salvaBottone.textContent = "Salva"
    salvaBottone.disabled = !puoSalvare
    avvisoModale("")
  }

  function aggiornaConti() {
    const importo = importoScontato(
      form.prezzo.value,
      form.sconto.value,
      form.sconto_1.value,
      form.sconto_2.value
    )
    document.querySelector("#importo").value = euro(importo)
    document.querySelector("#prezzo-applicato").value = euro(prezzoApplicato(importo, form.maggiorazione.value))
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
    if (!fornitori.length) {
      avvisoModale("Prima inserisci un fornitore.", "info")
      return
    }
    const anno = leggiAnno(form.anno.value)
    if (anno === undefined) {
      avvisoModale("L'anno va lasciato vuoto, oppure è un numero fra 1900 e 2100.")
      return
    }
    const sconti = leggiSconti(form)
    if (!sconti) {
      avvisoModale("Gli sconti sono percentuali da 0 a 100.")
      return
    }
    const dati = {
      fornitore_id: form.fornitore_id.value,
      codice: vuoto(form.codice.value),
      marca: vuoto(form.marca.value),
      categoria: categoria.leggi(),
      serie: vuoto(form.serie.value),
      anno,
      descrizione: form.descrizione.value.trim(),
      unita_misura: form.unita_misura.value,
      prezzo: Number(form.prezzo.value || 0),
      maggiorazione: Number(form.maggiorazione.value || 0),
      sconto: sconti.sconto,
      sconto_1: sconti.sconto_1,
      sconto_2: sconti.sconto_2,
      giacenza_minima: Number(form.giacenza_minima.value || 0),
      note: vuoto(form.note.value),
      attivo: form.attivo.checked
    }
    salvaBottone.disabled = true
    try {
      if (!campoId.value) return
      controlla(await supabase.from("prodotti").update(dati).eq("id", campoId.value))
      avviso("Prodotto aggiornato.")
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = !puoSalvare
    }
  }

  async function elimina(prodotto) {
    if (!await chiedi(`Eliminare ${prodotto.descrizione}? I preventivi già fatti tengono il testo e il prezzo copiati.`)) return
    try {
      controlla(await supabase.from("prodotti").delete().eq("id", prodotto.id))
      avviso("Prodotto eliminato.")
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

function cella(testo) {
  const td = document.createElement("td")
  td.textContent = testo ?? ""
  return td
}

function testoComputazione(offerta) {
  const computazione = uno(offerta.computazioni)
  if (!computazione) return ""
  const lavoro = uno(computazione.lavori)?.titolo
  return [computazione.titolo, lavoro].filter(Boolean).join(" · ")
}

function spiegaTabellaOfferte(errore) {
  const testo = String(errore?.message || "")
  if (/schema cache|could not find the table|does not exist/i.test(testo)) {
    return "Le offerte non sono ancora pronte. In Supabase esegui una volta il file offerte_prodotto.sql."
  }
  return spiegaErrore(errore)
}

function importoDi(prodotto) {
  return importoScontato(prodotto.prezzo, prodotto.sconto, prodotto.sconto_1, prodotto.sconto_2)
}

function applicatoDi(prodotto) {
  return prezzoApplicato(importoDi(prodotto), prodotto.maggiorazione)
}

function percento(valore) {
  return `${new Intl.NumberFormat("it-IT", { maximumFractionDigits: 2, useGrouping: true }).format(Number(valore) || 0)}%`
}

function leggiSconti(form) {
  const sconto = leggiPercentuale(form.sconto.value)
  const sconto1 = leggiPercentuale(form.sconto_1.value)
  const sconto2 = leggiPercentuale(form.sconto_2.value)
  if (sconto === undefined || sconto1 === undefined || sconto2 === undefined) return null
  return { sconto, sconto_1: sconto1, sconto_2: sconto2 }
}
