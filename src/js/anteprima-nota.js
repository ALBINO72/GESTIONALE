// Anteprima della ricevuta di una nota. Si apre da Note, dopo la domanda sulle Note extra.
import {
  avviso, controlla, dataIt, entra, euro, parametro, spiegaErrore, supabase
} from "./comune.js?v=22"

const sessione = await entra()
const notaId = parametro("id")
const mostraNote = parametro("note") === "1"

document.querySelector("#esporta-pdf").addEventListener("click", () => window.print())
document.querySelector("#esporta-word").addEventListener("click", esportaWord)

if (sessione && !notaId) {
  avviso("Apri una nota e premi Anteprima.", "errore")
}

if (sessione && notaId) {
  await carica()
}

async function carica() {
  try {
    const nota = await leggiNota()
    if (!nota) {
      avviso("Nota non trovata.", "errore")
      return
    }
    const cliente = await leggiCliente(nota.committente)
    riempi(nota, cliente)
  } catch (errore) {
    avviso(spiegaTabella(errore), "errore")
  }
}

async function leggiNota() {
  const risposta = await supabase.from("note").select("*").eq("id", notaId).maybeSingle()
  if (risposta.error) throw risposta.error
  return risposta.data
}

async function leggiCliente(nome) {
  const cercato = testo(nome).toLowerCase()
  if (!cercato) return null
  const elenco = controlla(await supabase.from("clienti").select("nome, codice_fiscale, partita_iva, telefono, email, indirizzo, citta, cap")) || []
  return elenco.find((cliente) => testo(cliente.nome).toLowerCase() === cercato) || null
}

function riempi(nota, cliente) {
  const nome = testo(cliente?.nome) || testo(nota.committente)
  scrivi("cliente-nome", nome)
  mostraRiga("cliente-indirizzo", testo(cliente?.indirizzo))
  mostraRiga("cliente-luogo", [testo(cliente?.cap), testo(cliente?.citta)].filter(Boolean).join(" "))
  mostraRiga("cliente-cf", testo(cliente?.codice_fiscale) ? `C.F. ${testo(cliente.codice_fiscale)}` : "")
  mostraRiga("cliente-piva", testo(cliente?.partita_iva) ? `P. IVA ${testo(cliente.partita_iva)}` : "")
  mostraRiga("cliente-telefono", testo(cliente?.telefono) ? `Tel. ${testo(cliente.telefono)}` : "")
  mostraRiga("cliente-email", testo(cliente?.email))

  scrivi("nota-data", dataIt(nota.data))
  scrivi("nota-lavoro", testo(nota.lavoro))
  scrivi("nota-somma", euro(nota.somma))

  const extra = testo(nota.note_extra)
  const blocco = document.querySelector("#blocco-note")
  blocco.hidden = !(mostraNote && extra)
  document.querySelector("#nota-extra").textContent = extra

  document.title = nome ? `Ricevuta · ${nome}` : "Ricevuta · Albino"
}

function scrivi(id, valore) {
  const elemento = document.querySelector(`#${id}`)
  if (elemento) elemento.textContent = valore || ""
}

function mostraRiga(id, valore) {
  const elemento = document.querySelector(`#${id}`)
  if (!elemento) return
  elemento.hidden = !valore
  elemento.textContent = valore || ""
}

function spiegaTabella(errore) {
  const messaggio = String(errore?.message || "")
  if (/could not find the table|schema cache|does not exist/i.test(messaggio) && /note/i.test(messaggio)) {
    return "Manca la tabella note. In Supabase esegui una volta il file supabase/note.sql."
  }
  return spiegaErrore(errore)
}

function testo(valore) {
  return String(valore ?? "").trim()
}

function esportaWord() {
  try {
    const nomeCliente = testo(document.querySelector("#cliente-nome")?.textContent) || "cliente"
    const blob = creaDocx(corpoWord())
    scaricaFile(blob, `Ricevuta - ${nomeFile(nomeCliente)}.docx`)
    avviso("File Word salvato. Di solito lo trovi nella cartella Download.", "ok")
  } catch (errore) {
    avviso(errore?.message || "Non sono riuscito a creare il file Word.", "errore")
  }
}

function corpoWord() {
  const nome = testo(document.querySelector("#cliente-nome")?.textContent)
  const indirizzo = rigaVisibile("cliente-indirizzo")
  const luogo = rigaVisibile("cliente-luogo")
  const codiceFiscale = rigaVisibile("cliente-cf")
  const partitaIva = rigaVisibile("cliente-piva")
  const telefono = rigaVisibile("cliente-telefono")
  const email = rigaVisibile("cliente-email")
  const data = testo(document.querySelector("#nota-data")?.textContent)
  const lavoro = testo(document.querySelector("#nota-lavoro")?.textContent)
  const somma = testo(document.querySelector("#nota-somma")?.textContent)
  const extra = testo(document.querySelector("#nota-extra")?.textContent)
  const mostraBloccoNote = !document.querySelector("#blocco-note")?.hidden && extra

  return [
    tabellaAlto(data, [nome, indirizzo, luogo, codiceFiscale, partitaIva, telefono, email].filter(Boolean)),
    paragrafoWord(""),
    paragrafoWord("RICEVUTA", { align: "center", bold: true, size: 32 }),
    paragrafoWord(""),
    paragrafoMisto([
      { testo: "Opere eseguite per vostro conto : ", bold: true },
      { testo: lavoro, bold: true }
    ]),
    mostraBloccoNote ? paragrafoWord("") : "",
    mostraBloccoNote ? paragrafoWord("Note aggiuntive :", { bold: true }) : "",
    mostraBloccoNote ? paragrafoWord(extra) : "",
    paragrafoWord(""),
    paragrafoMisto([
      { testo: "Totale a saldo di ogni avere: ", bold: true },
      { testo: somma, bold: true }
    ])
  ].join("")
}

function rigaVisibile(id) {
  const elemento = document.querySelector(`#${id}`)
  if (!elemento || elemento.hidden) return ""
  return testo(elemento.textContent)
}

function tabellaAlto(data, righeCliente) {
  const sinistra = paragrafoWord(data, { bold: true })
  const destra = righeCliente.map((riga, indice) => paragrafoWord(riga, {
    align: "right",
    bold: indice === 0,
    size: indice === 0 ? 28 : 25
  })).join("")
  return `<w:tbl><w:tblPr><w:tblW w:w="5000" w:type="pct"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:tcW w:w="2000" w:type="pct"/></w:tcPr>${sinistra}</w:tc><w:tc><w:tcPr><w:tcW w:w="3000" w:type="pct"/></w:tcPr>${destra}</w:tc></w:tr></w:tbl>`
}

function paragrafoWord(testoRiga, opzioni = {}) {
  return paragrafoMisto([{ testo: testoRiga, bold: opzioni.bold }], opzioni)
}

function paragrafoMisto(pezzi, opzioni = {}) {
  const align = opzioni.align ? `<w:jc w:val="${opzioni.align}"/>` : ""
  const size = opzioni.size || 25
  const runs = pezzi.map((pezzo) => {
    const bold = pezzo.bold ? "<w:b/>" : ""
    return `<w:r><w:rPr>${bold}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/></w:rPr><w:t xml:space="preserve">${escapeXml(pezzo.testo || "")}</w:t></w:r>`
  }).join("")
  return `<w:p><w:pPr>${align}<w:spacing w:after="120"/></w:pPr>${runs}</w:p>`
}

function creaDocx(corpo) {
  const documento = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${corpo}
    <w:sectPr>
      <w:pgSz w:w="11906" w:h="16838"/>
      <w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/>
    </w:sectPr>
  </w:body>
</w:document>`
  const tipi = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`
  const relazioni = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`
  return new Blob([zipStore([
    { nome: "[Content_Types].xml", testo: tipi },
    { nome: "_rels/.rels", testo: relazioni },
    { nome: "word/document.xml", testo: documento }
  ])], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" })
}

function zipStore(file) {
  const encoder = new TextEncoder()
  const pezzi = []
  const centrali = []
  let offset = 0
  for (const voce of file) {
    const nome = encoder.encode(voce.nome)
    const dati = encoder.encode(voce.testo)
    const crc = crc32(dati)
    const locale = new Uint8Array(30 + nome.length)
    const vista = new DataView(locale.buffer)
    vista.setUint32(0, 0x04034b50, true)
    vista.setUint16(4, 20, true)
    vista.setUint16(8, 0, true)
    vista.setUint32(14, crc, true)
    vista.setUint32(18, dati.length, true)
    vista.setUint32(22, dati.length, true)
    vista.setUint16(26, nome.length, true)
    locale.set(nome, 30)
    pezzi.push(locale, dati)

    const centrale = new Uint8Array(46 + nome.length)
    const vistaCentrale = new DataView(centrale.buffer)
    vistaCentrale.setUint32(0, 0x02014b50, true)
    vistaCentrale.setUint16(4, 20, true)
    vistaCentrale.setUint16(6, 20, true)
    vistaCentrale.setUint32(16, crc, true)
    vistaCentrale.setUint32(20, dati.length, true)
    vistaCentrale.setUint32(24, dati.length, true)
    vistaCentrale.setUint16(28, nome.length, true)
    vistaCentrale.setUint32(42, offset, true)
    centrale.set(nome, 46)
    centrali.push(centrale)
    offset += locale.length + dati.length
  }
  const inizioCentrali = offset
  let lunghezzaCentrali = 0
  for (const centrale of centrali) {
    pezzi.push(centrale)
    lunghezzaCentrali += centrale.length
  }
  const fine = new Uint8Array(22)
  const vistaFine = new DataView(fine.buffer)
  vistaFine.setUint32(0, 0x06054b50, true)
  vistaFine.setUint16(8, file.length, true)
  vistaFine.setUint16(10, file.length, true)
  vistaFine.setUint32(12, lunghezzaCentrali, true)
  vistaFine.setUint32(16, inizioCentrali, true)
  pezzi.push(fine)
  return new Blob(pezzi)
}

function crc32(dati) {
  let crc = 0xffffffff
  for (const byte of dati) {
    crc ^= byte
    for (let i = 0; i < 8; i++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function scaricaFile(blob, nome) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = nome
  document.body.append(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function nomeFile(valore) {
  return testo(valore).replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ") || "cliente"
}

function escapeXml(valore) {
  return String(valore ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}
