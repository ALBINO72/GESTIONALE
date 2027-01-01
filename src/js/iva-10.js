// Foglio della richiesta IVA 10%. Si apre da un lavoro e si riempie con i dati già presenti.
import {
  avviso, entra, oggi, parametro, spiegaErrore, supabase, uno
} from "./comune.js?v=22"

const sessione = await entra()
const lavoroId = parametro("id")

document.querySelector("#stampa").addEventListener("click", () => window.print())
document.querySelector("#esporta-word").addEventListener("click", esportaWord)

if (sessione && !lavoroId) {
  avviso("Apri un lavoro e premi il pulsante IVA 10%.", "errore")
}

if (sessione && lavoroId) {
  await carica()
}

async function carica() {
  try {
    const lavoro = uno(await leggi())
    if (!lavoro) {
      avviso("Lavoro non trovato.", "errore")
      return
    }
    const unita = uno(lavoro.unita)
    const cantiere = uno(unita?.cantieri)
    const cliente = uno(cantiere?.clienti)
    riempi(cliente, cantiere, unita)
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

async function leggi() {
  const risposta = await supabase.from("lavori")
    .select("id, titolo, unita(id, nome, piano, cantieri(id, nome, indirizzo, cap, citta, clienti(*)))")
    .eq("id", lavoroId)
    .maybeSingle()
  if (risposta.error) throw risposta.error
  return risposta.data
}

function riempi(cliente, cantiere, unita) {
  const nome = testo(cliente?.nome)
  const natoA = luogoNascita(cliente)
  const natoIl = dataNascita(cliente)
  const codiceFiscale = testo(cliente?.codice_fiscale)
  const comune = comuneImmobile(cantiere)
  const via = viaImmobile(cantiere?.indirizzo) || testo(cantiere?.nome)
  const interno = testoInterno(unita?.nome)
  const piano = testoPiano(unita?.piano)
  const luogoData = [testo(cantiere?.citta), dataEstesa(oggi())].filter(Boolean).join(" ")

  scrivi("iva-nome", nome)
  scrivi("iva-nato-a", natoA)
  scrivi("iva-nato-il", natoIl)
  scrivi("iva-cf", codiceFiscale)
  scrivi("iva-comune", comune)
  scrivi("iva-via", via)
  scrivi("iva-interno", interno)
  nascondiSeVuoto("iva-interno", interno)
  scrivi("iva-piano", piano)
  document.querySelector("#iva-luogo-data").textContent = luogoData || dataEstesa(oggi())

  const mancanti = []
  if (!nome) mancanti.push("nome del cliente")
  if (!natoA) mancanti.push("luogo di nascita")
  if (!natoIl) mancanti.push("data di nascita")
  if (!codiceFiscale) mancanti.push("codice fiscale")
  if (!comune) mancanti.push("comune dell’immobile")
  if (!via) mancanti.push("indirizzo dell’immobile")
  mostraMancanti(mancanti)

  document.title = nome
    ? `IVA 10% · ${nome} · Albino`
    : "Richiesta IVA 10% · Albino"
}

function scrivi(id, valore) {
  const elemento = document.querySelector(`#${id}`)
  if (!elemento) return
  if (valore) {
    elemento.hidden = false
    elemento.textContent = valore
    elemento.classList.remove("manca")
    return
  }
  elemento.textContent = ""
  elemento.classList.add("manca")
}

// Se Interno è vuoto, nella dichiarazione non compare né la parola né la riga da completare.
function nascondiSeVuoto(id, valore) {
  const elemento = document.querySelector(`#${id}`)
  if (!elemento) return
  elemento.hidden = !valore
  if (!valore) elemento.classList.remove("manca")
}

function mostraMancanti(mancanti) {
  const nota = document.querySelector("#nota-mancanti")
  if (!mancanti.length) {
    nota.hidden = true
    nota.textContent = ""
    return
  }
  nota.hidden = false
  nota.textContent = `Mancano ancora questi dati: ${mancanti.join(", ")}. Sul foglio restano le righe da completare.`
}

function luogoNascita(cliente) {
  const luogo = testo(cliente?.nato_a || cliente?.luogo_nascita)
  const provincia = testo(cliente?.provincia_nascita)
  if (luogo && provincia) return `${luogo} (${provincia})`
  return luogo
}

function dataNascita(cliente) {
  const valore = testo(cliente?.data_nascita || cliente?.nato_il)
  return valore ? dataPunti(valore) : ""
}

function comuneImmobile(cantiere) {
  const citta = testo(cantiere?.citta)
  const provincia = testo(cantiere?.provincia)
  if (citta && provincia) return `${citta} (${provincia})`
  return citta
}

function viaImmobile(indirizzo) {
  return testo(indirizzo).replace(/^(via|viale|piazza|corso|largo|vicolo|strada)\s+/i, "")
}

function testoInterno(nome) {
  const valore = testo(nome)
  if (!valore) return ""
  if (/^interno\b/i.test(valore)) return valore
  return `interno ${valore}`
}

function testoPiano(piano) {
  const valore = testo(piano)
  if (!valore) return ""
  if (/piano/i.test(valore)) return valore
  if (/^\d+$/.test(valore)) return `${valore}° piano`
  return valore
}

function dataPunti(valore) {
  const [anno, mese, giorno] = String(valore || "").slice(0, 10).split("-")
  if (!giorno) return ""
  return `${giorno}.${mese}.${anno}`
}

// Data in fondo alla dichiarazione, con il mese scritto per esteso: 1 gennaio 2027.
function dataEstesa(valore) {
  const [anno, mese, giorno] = String(valore || "").slice(0, 10).split("-")
  const mesi = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
  const nomeMese = mesi[Number(mese) - 1]
  if (!giorno || !nomeMese) return ""
  return `${Number(giorno)} ${nomeMese} ${anno}`
}

function testo(valore) {
  return String(valore ?? "").trim()
}

function esportaWord() {
  try {
    const nomeCliente = testo(document.querySelector("#iva-nome")?.textContent) || "cliente"
    const blob = creaDocx(corpoWord())
    scaricaFile(blob, `Richiesta IVA 10% - ${nomeFile(nomeCliente)}.docx`)
    avviso("File Word salvato. Di solito lo trovi nella cartella Download.", "ok")
  } catch (errore) {
    avviso(errore?.message || "Non sono riuscito a creare il file Word.", "errore")
  }
}

function corpoWord() {
  const nome = datoWord("iva-nome")
  const natoA = datoWord("iva-nato-a")
  const natoIl = datoWord("iva-nato-il")
  const codiceFiscale = datoWord("iva-cf")
  const comune = datoWord("iva-comune")
  const via = datoWord("iva-via")
  const interno = testo(document.querySelector("#iva-interno")?.textContent)
  const piano = datoWord("iva-piano")
  const luogoData = testo(document.querySelector("#iva-luogo-data")?.textContent)

  return [
    paragrafoWord("Richiesta di applicazione dell’Iva ad aliquota ridotta", { align: "center", bold: true, size: 29 }),
    paragrafoWord(""),
    tabellaDestra([
      "Spett.le Ditta",
      "Impianti di riscaldamento",
      "Idraulica – condizionamento",
      "di",
      "Pozzoli Albino",
      "Via Molino Nuovo, 13",
      "20080 Moncucco di Vernate (Mi)"
    ]),
    paragrafoWord(""),
    paragrafoWord("Oggetto: Ristrutturazioni edilizia – richiesta di applicazione dell’Iva ad aliquota ridotta", { bold: true }),
    paragrafoWord(""),
    paragrafoMisto([
      { testo: "Il sottoscritto " },
      { testo: nome, bold: true },
      { testo: " nato a " },
      { testo: natoA, bold: true },
      { testo: " il " },
      { testo: natoIl, bold: true },
      { testo: " codice fiscale " },
      { testo: codiceFiscale, bold: true },
      { testo: " consapevole delle sanzioni penali richiamate dall’art. 76 del D.P.R. 28.12.2000 n.445, in caso di dichiarazioni mendaci e di formazione o uso di atti falsi." }
    ], { align: "both" }),
    paragrafoWord("DICHIARA", { align: "center", bold: true }),
    paragrafoMisto([
      { testo: "che i lavori eseguiti sull’immobile sito nel comune di " },
      { testo: comune, bold: true },
      { testo: " via " },
      { testo: via, bold: true },
      ...(interno ? [{ testo: " " }, { testo: interno, bold: true }] : []),
      { testo: " " },
      { testo: piano, bold: true },
      { testo: " rientrano tra gli interventi di “manutenzione ordinaria o straordinaria di cui all’articolo 31, primo comma, della legge 5 agosto 1978, n.457” su immobile a prevalente destinazione abitativa di cui all’articolo 7, comma 1, lettera b) della legge 488/99 e pertanto" }
    ], { align: "both" }),
    paragrafoWord("CHIEDE", { align: "center", bold: true }),
    paragrafoWord("L’applicazione dell’aliquota del 10% nei limiti ivi previsti.", { align: "both" }),
    paragrafoWord("Il sottoscritto si impegna a comunicare tempestivamente ogni eventuale fatto o circostanza che faccia a venir meno il diritto alla sopra indicata agevolazione, al fine di consentirVi l’emissione della fattura integrativa per la differenza di aliquota, secondo quanto previsto dall’articolo 26, 1°comma del DPR del 26 ottobre 1972, n.633 e successive modificazioni.", { align: "both" }),
    paragrafoWord(""),
    paragrafoWord(luogoData),
    paragrafoWord("Cordiali Saluti"),
    paragrafoWord(""),
    tabellaDestra(["Firma", "", "", "___________________________"])
  ].join("")
}

function datoWord(id) {
  const valore = testo(document.querySelector(`#${id}`)?.textContent)
  return valore || "______________"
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

function tabellaDestra(righe) {
  const celle = righe.map((riga) => paragrafoWord(riga)).join("")
  return `<w:tbl><w:tblPr><w:jc w:val="right"/><w:tblW w:w="0" w:type="auto"/><w:tblBorders><w:top w:val="nil"/><w:left w:val="nil"/><w:bottom w:val="nil"/><w:right w:val="nil"/><w:insideH w:val="nil"/><w:insideV w:val="nil"/></w:tblBorders></w:tblPr><w:tr><w:tc><w:tcPr><w:tcW w:w="0" w:type="auto"/></w:tcPr>${celle}</w:tc></w:tr></w:tbl>`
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

