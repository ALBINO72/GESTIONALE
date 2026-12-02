// Disegna il foglio di offerta e di fattura, quello che si stampa.
import { DITTA } from "./config.js"
import { euro, quantita } from "./comune.js"
import { totali, importoRiga } from "./totali.js"

export function scriviDitta(elemento) {
  elemento.replaceChildren()
  const titolo = document.createElement("h2")
  titolo.textContent = DITTA.nome
  elemento.append(titolo)
  const righe = [
    DITTA.indirizzo,
    DITTA.partitaIva ? `P. IVA ${DITTA.partitaIva}` : "",
    DITTA.telefono,
    DITTA.email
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

export function disegnaRigheDocumento(corpo, righe) {
  corpo.replaceChildren()
  for (const riga of righe) {
    const tr = document.createElement("tr")
    const descrizione = document.createElement("td")
    descrizione.textContent = riga.descrizione
    if (riga.extra) {
      const extra = document.createElement("span")
      extra.className = "extra"
      extra.textContent = " extra"
      descrizione.append(extra)
    }
    tr.append(
      descrizione,
      cellaTesto(riga.unita_misura),
      cellaTesto(testoQuantita(riga)),
      cellaTesto(euro(riga.prezzo_unitario)),
      cellaTesto(euro(importoRiga(riga)))
    )
    corpo.append(tr)
  }
}

export function scriviTotali(elemento, righe, ivaPercentuale) {
  const conto = totali(righe, ivaPercentuale)
  elemento.replaceChildren()
  elemento.append(
    rigaTotale("Imponibile", euro(conto.imponibile)),
    rigaTotale(`IVA ${ivaPercentuale}%`, euro(conto.iva)),
    rigaTotale("Totale", euro(conto.totale), true)
  )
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
