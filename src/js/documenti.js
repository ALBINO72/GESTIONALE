// Disegna il foglio di offerta e di fattura, quello che si stampa.
import { DITTA, euro, indirizzoDitta, quantita } from "./comune.js?v=21"
import { totali, importoRiga } from "./totali.js"

export function scriviDitta(elemento) {
  elemento.replaceChildren()
  const titolo = document.createElement("h2")
  titolo.textContent = DITTA.nome
  elemento.append(titolo)
  const righe = [
    indirizzoDitta(),
    DITTA.partitaIva ? `P. IVA ${DITTA.partitaIva}` : "",
    DITTA.telefono,
    DITTA.email,
    DITTA.iban ? `IBAN ${DITTA.iban}` : ""
  ].filter(Boolean)
  for (const testo of righe) {
    const riga = document.createElement("p")
    riga.textContent = testo
    elemento.append(riga)
  }
}

export function scriviCliente(elemento, cliente) {
  elemento.replaceChildren()
  const voce = cliente || {}
  if (voce.nome) {
    const nome = document.createElement("strong")
    nome.className = "riquadro-nome"
    nome.textContent = voce.nome
    elemento.append(nome)
  }
  appendiRighe(elemento, [
    voce.indirizzo,
    [voce.cap, voce.citta].filter(Boolean).join(" "),
    voce.partita_iva ? `P. IVA ${voce.partita_iva}` : "",
    voce.codice_fiscale ? `C.F. ${voce.codice_fiscale}` : ""
  ])
}

export function scriviContesto(elemento, dati) {
  elemento.replaceChildren()
  appendiRighe(elemento, [
    dati.cantiere ? `Cantiere: ${dati.cantiere.nome}` : "",
    dati.unita ? `Unità: ${dati.unita.nome}` : "",
    dati.lavoro ? `Lavoro: ${dati.lavoro.titolo}` : ""
  ])
}

export function scriviDestinatario(elemento, dati) {
  elemento.replaceChildren()
  const voce = dati.cliente || {}
  appendiRighe(elemento, [
    voce.nome,
    voce.indirizzo,
    [voce.cap, voce.citta].filter(Boolean).join(" "),
    voce.partita_iva ? `P. IVA ${voce.partita_iva}` : "",
    voce.codice_fiscale ? `C.F. ${voce.codice_fiscale}` : "",
    dati.cantiere ? `Cantiere: ${dati.cantiere.nome}` : "",
    dati.unita ? `Unità: ${dati.unita.nome}` : "",
    dati.lavoro ? `Lavoro: ${dati.lavoro.titolo}` : ""
  ])
}

function appendiRighe(elemento, elenco) {
  for (const testo of elenco.filter(Boolean)) {
    const riga = document.createElement("p")
    riga.textContent = testo
    elemento.append(riga)
  }
}

export function nomeCapitolo(riga) {
  return String(riga?.capitolo || "").trim()
}

export function haCapitoli(righe) {
  return (righe || []).some((riga) => !riga.extra && nomeCapitolo(riga))
}

// Raggruppa per capitolo, nell'ordine in cui i capitoli compaiono.
// Le righe senza capitolo vanno in fondo, poi le opere extra.
export function gruppiCapitolo(righe) {
  const elenco = righe || []
  const extra = elenco.filter((riga) => riga.extra)
  const previste = elenco.filter((riga) => !riga.extra)
  if (!haCapitoli(previste)) {
    const gruppi = [{ capitolo: "", righe: previste }]
    if (extra.length) gruppi.push({ capitolo: "Opere extra", righe: extra, extra: true })
    return gruppi
  }
  const gruppi = []
  const mappa = new Map()
  const senza = []
  for (const riga of previste) {
    const nome = nomeCapitolo(riga)
    if (!nome) {
      senza.push(riga)
      continue
    }
    const chiave = nome.toLocaleLowerCase("it")
    if (!mappa.has(chiave)) {
      const gruppo = { capitolo: nome, righe: [] }
      mappa.set(chiave, gruppo)
      gruppi.push(gruppo)
    }
    mappa.get(chiave).righe.push(riga)
  }
  if (senza.length) gruppi.push({ capitolo: "Senza capitolo", righe: senza, senza: true })
  if (extra.length) gruppi.push({ capitolo: "Opere extra", righe: extra, extra: true })
  return gruppi
}

export function disegnaRigheDocumento(corpo, righe, opzioni = {}) {
  corpo.replaceChildren()
  const conAzione = typeof opzioni.azioneRiga === "function"
  preparaColonnaAzione(corpo, conAzione)
  const previste = righe.filter((riga) => !riga.extra)
  const extra = righe.filter((riga) => riga.extra)
  const colonne = conAzione ? 6 : 5
  if (haCapitoli(previste)) {
    for (const gruppo of gruppiCapitolo(righe)) {
      if (!gruppo.righe.length) continue
      corpo.append(rigaSeparazione(gruppo.capitolo, colonne))
      for (const riga of gruppo.righe) corpo.append(rigaDocumento(riga, opzioni))
    }
    return
  }
  const divise = previste.length > 0 && extra.length > 0
  if (divise) corpo.append(rigaSeparazione("Opere previste nel preventivo", colonne))
  for (const riga of previste) corpo.append(rigaDocumento(riga, opzioni))
  if (divise) corpo.append(rigaSeparazione("Opere extra", colonne))
  for (const riga of extra) corpo.append(rigaDocumento(riga, opzioni))
}

function preparaColonnaAzione(corpo, conAzione) {
  const testa = corpo.closest("table")?.querySelector("thead tr")
  if (!testa) return
  testa.querySelector(".colonna-azione")?.remove()
  if (!conAzione) return
  const th = document.createElement("th")
  th.className = "colonna-azione no-stampa"
  th.setAttribute("aria-hidden", "true")
  testa.append(th)
}

function rigaDocumento(riga, opzioni = {}) {
  const tr = document.createElement("tr")
  if (riga.nonEseguita) tr.className = "non-eseguita"
  const descrizione = document.createElement("td")
  descrizione.textContent = riga.descrizione
  if (riga.nonEseguita) {
    const segno = document.createElement("span")
    segno.className = "segna-non-eseguita no-stampa"
    segno.textContent = " · non entra in fattura"
    descrizione.append(segno)
  }
  tr.append(
    descrizione,
    cellaTesto(riga.unita_misura),
    cellaTesto(testoQuantita(riga)),
    cellaTesto(euro(riga.prezzo_unitario)),
    cellaTesto(euro(importoRiga(riga)))
  )
  if (typeof opzioni.azioneRiga === "function") {
    const azioni = document.createElement("td")
    azioni.className = "cella-azione no-stampa"
    if (!riga.extra) azioni.append(opzioni.azioneRiga(riga))
    tr.append(azioni)
  }
  return tr
}

function rigaSeparazione(testo, colonne) {
  const tr = document.createElement("tr")
  tr.className = "separazione-opere"
  const cella = document.createElement("td")
  cella.colSpan = colonne
  cella.textContent = testo
  tr.append(cella)
  return tr
}

export function scriviTotali(elemento, righe, ivaPercentuale, conIva = true) {
  const conto = totali(righe, conIva ? ivaPercentuale : 0)
  elemento.replaceChildren()
  if (conIva) {
    elemento.append(
      rigaTotale("Imponibile", euro(conto.imponibile)),
      rigaTotale(`IVA ${ivaPercentuale}%`, euro(conto.iva))
    )
  }
  elemento.append(rigaTotale("Totale", euro(conto.totale), true))
  return conto
}

function rigaTotale(etichetta, valore, forte = false) {
  const riga = document.createElement("div")
  riga.className = forte ? "riga-totale totale-finale" : "riga-totale"
  const label = document.createElement("span")
  label.textContent = etichetta
  const cifra = document.createElement("strong")
  cifra.textContent = valore
  riga.append(label, cifra)
  return riga
}

function testoQuantita(riga) {
  if (riga.quantita_testo) return riga.quantita_testo
  if (riga.quantita == null || riga.quantita === "") return ""
  return quantita(riga.quantita)
}

function cellaTesto(testo) {
  const td = document.createElement("td")
  td.textContent = testo
  return td
}
