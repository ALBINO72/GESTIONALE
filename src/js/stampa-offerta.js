// Foglio ocra del preventivo: domande di stampa e disegno della pagina.
import { DITTA, dataIt, euro, indirizzoDitta, numeroOfferta, quantita } from "./comune.js?v=21"
import { gruppiCapitolo, haCapitoli } from "./documenti.js?v=13"
import { arrotonda, importoRiga, totali } from "./totali.js?v=2"

let modaleStampaPronto = false

export function chiediStampa(righe, precedenti = null) {
  const dialogo = document.querySelector("#modale-stampa")
  const form = document.querySelector("#modulo-stampa")
  const checkPrezzi = document.querySelector("#stampa-con-prezzi")
  const checkCapitoli = document.querySelector("#stampa-con-capitoli")
  const bloccoCapitoli = document.querySelector("#blocco-stampa-capitoli")
  const annulla = document.querySelector("#annulla-stampa")
  const conCapitoli = haCapitoli(righe)

  preparaModaleStampa(dialogo, form, checkPrezzi, checkCapitoli, annulla)
  bloccoCapitoli.hidden = !conCapitoli
  checkPrezzi.checked = Boolean(precedenti?.conPrezzi)
  checkCapitoli.checked = Boolean(precedenti?.conTotaliCapitolo)
  aggiornaCasellaCapitoli(checkPrezzi, checkCapitoli, conCapitoli)

  dialogo.returnValue = ""
  return new Promise((resolve) => {
    const fine = () => {
      dialogo.removeEventListener("close", fine)
      if (dialogo.returnValue !== "ok") {
        resolve(null)
        return
      }
      const conPrezzi = checkPrezzi.checked
      resolve({
        conPrezzi,
        conTotaliCapitolo: conPrezzi && conCapitoli && checkCapitoli.checked
      })
    }
    dialogo.addEventListener("close", fine)
    dialogo.showModal()
    checkPrezzi.focus()
  })
}

function preparaModaleStampa(dialogo, form, checkPrezzi, checkCapitoli, annulla) {
  if (modaleStampaPronto) return
  modaleStampaPronto = true
  form.addEventListener("submit", (evento) => {
    evento.preventDefault()
    dialogo.close("ok")
  })
  annulla.addEventListener("click", () => dialogo.close(""))
  dialogo.addEventListener("click", (evento) => {
    if (evento.target === dialogo) dialogo.close("")
  })
  checkPrezzi.addEventListener("change", () => {
    aggiornaCasellaCapitoli(checkPrezzi, checkCapitoli, !document.querySelector("#blocco-stampa-capitoli").hidden)
  })
}

function aggiornaCasellaCapitoli(checkPrezzi, checkCapitoli, conCapitoli) {
  const attivo = conCapitoli && checkPrezzi.checked
  checkCapitoli.disabled = !attivo
  if (!attivo) checkCapitoli.checked = false
}

export function scriviStampaOfferta({ offerta, cliente, cantiere, lavoro, righe, scontoTesto = "", conPrezzi = false, conTotaliCapitolo = false }) {
  scriviNomeStampa(DITTA.nome || "")
  document.querySelector("#stampa-attivita").textContent = DITTA.attivita || ""
  document.querySelector("#stampa-numero").textContent = numeroOfferta(offerta.numero, offerta.revisione)
  document.querySelector("#stampa-data").textContent = dataIt(offerta.data)
  document.querySelector("#stampa-oggetto").textContent = lavoro?.titolo || "—"

  const viaCantiere = cantiere?.indirizzo || cantiere?.nome || ""
  const luogoCantiere = [cantiere?.cap, cantiere?.citta].filter(Boolean).join(" ")
  document.querySelector("#stampa-cantiere-indirizzo").textContent = viaCantiere
  document.querySelector("#stampa-cantiere-luogo").textContent = luogoCantiere

  document.querySelector("#stampa-cliente-nome").textContent = cliente?.nome || ""
  const viaCliente = cliente?.indirizzo || ""
  const luogoCliente = [cliente?.cap, cliente?.citta].filter(Boolean).join(" ")
  document.querySelector("#stampa-cliente-luogo").textContent = [viaCliente, luogoCliente].filter(Boolean).join(", ")

  scriviColonneStampa(conPrezzi)
  const corpo = document.querySelector("#stampa-righe")
  corpo.replaceChildren()
  const colonne = conPrezzi ? 5 : 3
  const gruppi = haCapitoli(righe) ? gruppiCapitolo(righe) : [{ capitolo: "", righe }]
  let capitoloGiaScritto = false
  for (const gruppo of gruppi) {
    if (gruppo.capitolo) {
      if (capitoloGiaScritto) corpo.append(rigaStaccoCapitolo(colonne))
      corpo.append(rigaStampaCapitolo(gruppo.capitolo, colonne))
      capitoloGiaScritto = true
    }
    for (const riga of gruppo.righe) corpo.append(rigaStampaProdotto(riga, conPrezzi))
    if (conTotaliCapitolo && gruppo.capitolo && !gruppo.extra) {
      const totale = gruppo.righe.reduce((somma, riga) => somma + importoRiga(riga), 0)
      corpo.append(rigaStampaTotaleCapitolo(gruppo.capitolo, totale, colonne))
    }
  }

  const conto = totali(righe, 0)
  const sconto = leggiSconto(scontoTesto, conto.totale)
  document.querySelector("#stampa-totale-preventivo").textContent = euro(conto.totale)
  aggiornaStampaSconto(conto.totale, sconto)

  const note = document.querySelector("#stampa-note")
  note.textContent = offerta.note || ""
  note.hidden = !offerta.note

  document.querySelector("#stampa-piede-ditta").textContent = piedeDitta()
  document.querySelector("#stampa-piede-fiscale").textContent = piedeFiscale()
}

function scriviNomeStampa(testo) {
  const nome = document.querySelector("#stampa-nome")
  nome.replaceChildren()
  for (const lettera of testo) {
    const pezzo = document.createElement("span")
    pezzo.textContent = lettera === " " ? "\u00a0" : lettera
    nome.append(pezzo)
  }
}

export function aggiornaStampaSconto(totale, sconto = leggiSconto(
  componiSconto(
    document.querySelector("#tipo-sconto")?.value || "percentuale",
    document.querySelector("#campo-sconto")?.value || ""
  ),
  totale
)) {
  const riga = document.querySelector("#stampa-riga-sconto")
  const valore = document.querySelector("#stampa-sconto-valore")
  const attivo = Boolean(sconto?.importo > 0)
  riga.hidden = !attivo
  if (!attivo) {
    valore.textContent = ""
    document.querySelector("#stampa-totale-offerta").textContent = euro(totale)
    return
  }
  valore.textContent = sconto.percentuale
    ? `${testoPercento(sconto.valore)}%`
    : ""
  document.querySelector("#stampa-totale-offerta").textContent = euro(sconto.totaleScontato)
}

export function tipoDaTesto(testo) {
  return String(testo || "").trim().endsWith("%") ? "percentuale" : (String(testo || "").trim() ? "libero" : "percentuale")
}

export function valoreDaTesto(testo) {
  return String(testo || "").trim().replace(/%/g, "").replace("€", "").trim()
}

export function componiSconto(tipo, valore) {
  const pulito = String(valore || "").trim().replace(/%/g, "").replace("€", "").trim()
  if (!pulito) return ""
  return tipo === "percentuale" ? `${pulito}%` : pulito
}

export function leggiSconto(testo, totale) {
  const pulito = String(testo || "").trim().replace(/\s+/g, "").replace("€", "")
  if (!pulito) return null
  const percentuale = pulito.endsWith("%")
  const grezzo = percentuale ? pulito.slice(0, -1) : pulito
  const numero = Number(grezzo.includes(",") ? grezzo.replace(/\./g, "").replace(",", ".") : grezzo)
  if (!Number.isFinite(numero) || numero <= 0) return null
  if (percentuale) {
    if (numero > 100) return null
    const importo = arrotonda(totale * numero / 100)
    return {
      percentuale: true,
      valore: numero,
      importo,
      totaleScontato: arrotonda(Math.max(totale - importo, 0))
    }
  }
  const totaleScontato = arrotonda(numero)
  if (totaleScontato >= totale) return null
  const importo = arrotonda(totale - totaleScontato)
  return {
    percentuale: false,
    valore: totaleScontato,
    importo,
    totaleScontato
  }
}

function testoPercento(valore) {
  return String(valore).replace(".", ",")
}

function scriviColonneStampa(conPrezzi) {
  const tabella = document.querySelector("#stampa-tabella")
  const testa = document.querySelector("#stampa-intestazione")
  tabella.classList.toggle("stampa-con-prezzi", conPrezzi)
  testa.replaceChildren()
  const descrizione = document.createElement("th")
  descrizione.textContent = "Contenuto dell'offerta"
  testa.append(descrizione)
  const unita = document.createElement("th")
  unita.textContent = "U.M."
  testa.append(unita)
  if (conPrezzi) {
    for (const nome of ["Qtà", "Prezzo", "Importo"]) {
      const th = document.createElement("th")
      th.textContent = nome
      testa.append(th)
    }
  } else {
    const nr = document.createElement("th")
    nr.textContent = "Nr"
    testa.append(nr)
  }
  const span = conPrezzi ? 4 : 2
  document.querySelector("#stampa-etichetta-preventivo").colSpan = span
  document.querySelector("#stampa-etichetta-sconto").colSpan = span
  document.querySelector("#stampa-etichetta-offerta").colSpan = span
}

function rigaStaccoCapitolo(colonne) {
  const tr = document.createElement("tr")
  tr.className = "stampa-stacco-capitolo"
  const cella = document.createElement("td")
  cella.colSpan = colonne
  tr.append(cella)
  return tr
}

function rigaStampaCapitolo(testo, colonne) {
  const tr = document.createElement("tr")
  tr.className = "stampa-capitolo"
  const cella = document.createElement("td")
  cella.colSpan = colonne
  cella.textContent = testo
  tr.append(cella)
  return tr
}

function rigaStampaTotaleCapitolo(capitolo, totale, colonne) {
  const tr = document.createElement("tr")
  tr.className = "stampa-totale-capitolo"
  const etichetta = document.createElement("td")
  etichetta.colSpan = Math.max(colonne - 1, 1)
  etichetta.textContent = `Totale ${capitolo}`
  const importo = document.createElement("td")
  importo.textContent = euro(arrotonda(totale))
  tr.append(etichetta, importo)
  return tr
}

function rigaStampaProdotto(riga, conPrezzi) {
  const tr = document.createElement("tr")
  const descrizione = document.createElement("td")
  descrizione.textContent = riga.descrizione || ""
  const unita = document.createElement("td")
  unita.textContent = String(riga.unita_misura || "").trim()
  const nr = document.createElement("td")
  nr.textContent = testoNr(riga)
  tr.append(descrizione, unita, nr)
  if (conPrezzi) {
    const prezzo = document.createElement("td")
    prezzo.textContent = euro(riga.prezzo_unitario)
    const importo = document.createElement("td")
    importo.textContent = euro(importoRiga(riga))
    tr.append(prezzo, importo)
  }
  return tr
}

function testoNr(riga) {
  if (riga.quantita_testo) return riga.quantita_testo
  if (riga.quantita == null || riga.quantita === "") return ""
  return quantita(riga.quantita)
}

function piedeDitta() {
  const pezzi = [DITTA.nome, indirizzoDitta()]
  if (DITTA.telefono) pezzi.push(`Tel. ${DITTA.telefono}`)
  if (DITTA.email) pezzi.push(`Email: ${DITTA.email}`)
  if (DITTA.pec) pezzi.push(`PEC: ${DITTA.pec}`)
  return pezzi.filter(Boolean).join(" · ")
}

function piedeFiscale() {
  const pezzi = []
  if (DITTA.partitaIva) pezzi.push(`Part. I.V.A. ${DITTA.partitaIva}`)
  if (DITTA.codiceFiscale) pezzi.push(`Cod. Fisc. ${DITTA.codiceFiscale}`)
  if (DITTA.iban) pezzi.push(`IBAN ${DITTA.iban}`)
  return pezzi.join(" – ")
}
