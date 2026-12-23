// Funzioni usate da tutte le pagine: accesso, menu, messaggi, date e soldi.
import { createClient } from "../vendor/supabase.js"
import { DITTA, SUPABASE_ANON_KEY, SUPABASE_URL, VERSIONE } from "./config.js"

export { DITTA, VERSIONE }

let mancaTabellaDatiAzienda = false

export function tabellaDatiAziendaMancante() {
  return mancaTabellaDatiAzienda
}

export function applicaDatiAzienda(riga) {
  if (!riga) return
  DITTA.nome = riga.nome || DITTA.nome
  DITTA.attivita = riga.attivita || ""
  DITTA.indirizzo = riga.indirizzo || ""
  DITTA.civico = riga.civico || ""
  DITTA.comune = riga.comune || ""
  DITTA.provincia = riga.provincia || ""
  DITTA.cap = riga.cap || ""
  DITTA.partitaIva = riga.partita_iva || ""
  DITTA.codiceFiscale = riga.codice_fiscale || ""
  DITTA.telefono = riga.telefono || ""
  DITTA.email = riga.email || ""
  DITTA.pec = riga.pec || ""
  DITTA.iban = riga.iban || ""
}

// Unisce via, civico, CAP, comune e provincia in una riga sola.
export function indirizzoDitta() {
  const via = [DITTA.indirizzo, DITTA.civico].filter(Boolean).join(" ")
  const luogo = [DITTA.cap, DITTA.comune].filter(Boolean).join(" ")
  const provincia = DITTA.provincia ? `(${DITTA.provincia})` : ""
  return [via, [luogo, provincia].filter(Boolean).join(" ")].filter(Boolean).join(", ")
}

let caricamentoDatiAzienda = null

export function caricaDatiAzienda() {
  if (!caricamentoDatiAzienda) caricamentoDatiAzienda = leggiDatiAzienda()
  return caricamentoDatiAzienda
}

async function leggiDatiAzienda() {
  if (!supabase) return
  try {
    const risposta = await supabase.from("dati_azienda").select("*").eq("id", 1).maybeSingle()
    if (risposta.error) {
      const testo = String(risposta.error.message || "")
      if (/dati_azienda|schema cache|does not exist|could not find/i.test(testo)) {
        mancaTabellaDatiAzienda = true
        return
      }
      throw risposta.error
    }
    mancaTabellaDatiAzienda = false
    if (risposta.data) applicaDatiAzienda(risposta.data)
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

const PAGINE = [
  ["agenda", "agenda.html", "Agenda"],
  ["home", "index.html", "Riepilogo gestione"],
  ["offerte", "offerte.html", "Preventivi"],
  ["scadenze", "scadenze.html", "Ordini materiale"],
  ["fatture", "fatture.html", "Fatture Attive"],
  ["storni", "storni.html", "Storni"],
  ["fatture-passive", "fatture-passive.html", "Fatture passive"],
  ["clienti", "clienti.html", "Clienti"],
  ["lavori", "lavori.html", "Lavori"],
  ["cantieri", "cantieri.html", "Cantieri"],
  ["fornitori", "fornitori.html", "Fornitori"],
  ["prodotti", "prodotti.html", "Prodotti"],
  ["magazzino", "magazzino.html", "Magazzino"]
  
]

export const STATI_CANTIERE = {
  da_fare: "Da fare",
  in_corso: "In corso",
  chiuso: "Chiuso"
}

export const STATI_LAVORO = {
  possibile: "Possibile",
  da_fare: "Da fare",
  in_corso: "In corso",
  ultimato: "Ultimato",
  annullato: "Annullato",
  sospeso: "Sospeso",
  rifiutato: "Rifiutato"
}

export const STATI_OFFERTA = {
  emessa: "Emessa",
  accettata: "Accettata",
  fatturato: "Fatturato",
  revisionata: "Revisionata",
  rifiutata: "Rifiutata",
  accettata_revisione: "Accettata revisione"
}

export function offertaAccettata(stato) {
  return stato === "accettata" || stato === "accettata_revisione"
}

export function statoPreventivo(offerta) {
  const fatture = Array.isArray(offerta?.fatture) ? offerta.fatture : null
  const fatturata = fatture?.some((voce) => voce && voce.stato !== "annullata")
  if (fatturata) return "fatturato"
  if (offerta?.stato === "fatturato" && fatture) {
    return Number(offerta.revisione) > 0 ? "accettata_revisione" : "accettata"
  }
  return offerta?.stato || ""
}

export const STATI_COMPUTAZIONE = {
  bozza: "Bozza",
  offerta: "Preventivo emesso",
  accettata: "Accettata",
  superata: "Superata"
}

export const STATI_FATTURA = {
  emessa: "Emessa",
  parziale: "Parziale",
  pagata: "Pagata",
  stornata: "Stornata",
  annullata: "Annullata"
}

export const METODI = {
  bonifico: "Bonifico",
  contanti: "Contanti",
  assegno: "Assegno",
  carta: "Carta",
  altro: "Altro"
}

export const TIPOLOGIE = {
  appartamento: "Appartamento",
  villa: "Villa",
  negozio: "Negozio",
  ufficio: "Ufficio",
  "centrale termica": "Centrale termica",
  altro: "Altro"
}

export function configurazionePronta() {
  return (
    typeof SUPABASE_URL === "string" &&
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("TUO-PROGETTO") &&
    typeof SUPABASE_ANON_KEY === "string" &&
    SUPABASE_ANON_KEY.length > 20 &&
    !SUPABASE_ANON_KEY.includes("INCOLLA_QUI")
  )
}

export const supabase = configurazionePronta()
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null

window.addEventListener("unhandledrejection", (evento) => {
  console.error(evento.reason)
  avviso(spiegaErrore(evento.reason), "errore")
})

export function controlla(risposta) {
  if (risposta.error) throw risposta.error
  return risposta.data
}

export function spiegaErrore(errore) {
  const messaggio = errore?.message || "Qualcosa non ha funzionato"
  if (/failed to fetch|network/i.test(messaggio)) {
    return "Non riesco a raggiungere Supabase. Controlla internet e l'indirizzo in js/config.js."
  }
  if (/invalid login|invalid credentials/i.test(messaggio)) {
    return "Email o password sbagliate."
  }
  if (/jwt expired|session/i.test(messaggio)) {
    return "La sessione è scaduta. Esci e entra di nuovo."
  }
  if (errore?.code === "23503" || /foreign key/i.test(messaggio)) {
    return "Non puoi eliminarlo: ci sono dati collegati."
  }
  if (errore?.code === "23505" || /duplicate key|unique/i.test(messaggio)) {
    return "Questo dato esiste già."
  }
  if (/nato_a|nato_il/i.test(messaggio)) {
    return "Mancano i campi di nascita. In Supabase esegui una volta il file clienti_nascita.sql."
  }
  return messaggio
}

export function avviso(testo, tipo = "ok") {
  const elemento = document.querySelector("#avviso")
  if (!elemento) return
  if (!testo) {
    elemento.hidden = true
    elemento.textContent = ""
    return
  }
  elemento.hidden = false
  elemento.className = `avviso ${tipo}`
  elemento.textContent = testo
}

export function parametro(nome) {
  const dallaQuery = new URLSearchParams(location.search).get(nome)
  if (dallaQuery) return dallaQuery
  const pezzo = location.hash.startsWith("#") ? location.hash.slice(1) : location.hash
  return new URLSearchParams(pezzo).get(nome) || ""
}

// Il server di prova a volte toglie il ?id= dall'indirizzo.
// Lo ripetiamo dopo il #, che invece resta.
export function indirizzo(pagina, parametri) {
  const query = new URLSearchParams(parametri).toString()
  return `${pagina}?${query}#${query}`
}

// Il server di prova a volte toglie .html dall'indirizzo: offerte.html diventa offerte.
function nomePagina(valore) {
  const testo = String(valore || "").trim().split(/[?#]/)[0]
  if (!testo || testo.includes("/") || testo.includes("\\") || testo.includes("..")) return ""
  const base = testo.replace(/\.html$/i, "")
  if (!/^[a-z0-9._-]+$/i.test(base)) return ""
  return `${base}.html`
}

// Indirizzo di questa videata, da rimettere nella freccia indietro.
export function paginaAttuale() {
  const pagina = nomePagina(location.pathname.split("/").pop()) || "index.html"
  const coda = location.search.length > 1
    ? location.search.slice(1)
    : (location.hash.startsWith("#") ? location.hash.slice(1) : "")
  return coda ? `${pagina}?${coda}` : pagina
}

export function conRitorno(pagina, parametri = {}) {
  return indirizzo(pagina, { ...parametri, ritorno: paginaAttuale() })
}

function ritornoSicuro(valore) {
  const testo = String(valore || "").trim()
  if (!testo || testo.includes("://") || testo.startsWith("//") || testo.includes("\\") || testo.includes("..")) return ""
  const taglio = testo.search(/[?#]/)
  const file = taglio === -1 ? testo : testo.slice(0, taglio)
  const coda = taglio === -1 ? "" : testo.slice(taglio)
  const pagina = nomePagina(file)
  if (!pagina) return ""
  return `${pagina}${coda}`
}

export function vuoto(valore) {
  const testo = String(valore ?? "").trim()
  return testo === "" ? null : testo
}

// Nelle finestre di modifica, Invio non salva e non chiude.
// Si salva con il pulsante. In un riquadro di note, Invio va a capo.
export function invioNonChiude(form) {
  form.addEventListener("keydown", (evento) => {
    if (evento.key !== "Enter") return
    if (evento.target.tagName === "TEXTAREA") return
    evento.preventDefault()
  })
}

// Mostra categoria, serie e anno del listino. Non salva nulla.
export function mostraSchedaProdotto(elemento, prodotto) {
  if (!elemento) return
  if (!prodotto) {
    elemento.hidden = true
    elemento.textContent = ""
    return
  }
  elemento.hidden = false
  const anno = prodotto.anno == null || prodotto.anno === "" ? "—" : String(prodotto.anno)
  elemento.textContent = `Categoria: ${prodotto.categoria || "—"} · Serie: ${prodotto.serie || "—"} · Anno: ${anno}`
}

export function leggiAnno(valore) {
  const testo = String(valore ?? "").trim()
  if (!testo) return null
  const numero = Number(testo)
  if (!Number.isInteger(numero) || numero < 1900 || numero > 2100) return undefined
  return numero
}

// Percentuale da 0 a 100. Il campo vuoto vale 0. Un numero fuori scala vale undefined.
export function leggiPercentuale(valore) {
  const testo = String(valore ?? "").trim().replace(",", ".")
  if (!testo) return 0
  const numero = Number(testo)
  if (!Number.isFinite(numero) || numero < 0 || numero > 100) return undefined
  return numero
}

const VOCE_NUOVA = "__nuova__"

function stessaVoce(a, b) {
  return a.localeCompare(b, "it", { sensitivity: "base" }) === 0
}

function nomiDaProdotti(prodotti, campo) {
  const nomi = []
  for (const prodotto of prodotti || []) {
    const nome = String(prodotto[campo] || "").trim()
    if (!nome || nomi.some((voce) => stessaVoce(voce, nome))) continue
    nomi.push(nome)
  }
  return nomi
}

// Elenco: Nessuna, i nomi già usati, poi «Nuova ...».
function riempiElenco(select, nomi, scelta, testoNuova) {
  const elenco = [...nomi]
  const attuale = String(scelta || "").trim()
  if (attuale && !elenco.some((voce) => stessaVoce(voce, attuale))) elenco.push(attuale)
  elenco.sort((a, b) => a.localeCompare(b, "it", { sensitivity: "base" }))
  select.replaceChildren()
  const vuota = document.createElement("option")
  vuota.value = ""
  vuota.textContent = "Nessuna"
  select.append(vuota)
  for (const nome of elenco) {
    const opzione = document.createElement("option")
    opzione.value = nome
    opzione.textContent = nome
    select.append(opzione)
  }
  if (testoNuova) {
    const nuova = document.createElement("option")
    nuova.value = VOCE_NUOVA
    nuova.textContent = testoNuova
    select.append(nuova)
  }
  if (attuale) {
    const trovata = [...select.options].find((opzione) => stessaVoce(opzione.value, attuale))
    if (trovata) select.value = trovata.value
  }
}

export function riempiCategorie(select, prodotti, scelta = "") {
  riempiElenco(select, nomiDaProdotti(prodotti, "categoria"), scelta, "Nuova categoria...")
}

export function riempiMarche(select, prodotti, scelta = "") {
  riempiElenco(select, nomiDaProdotti(prodotti, "marca"), scelta, "")
}

let risolviVoce = null
let messaggioVoceVuota = "Scrivi il nome."

function preparaDialogoVoce() {
  let dialogo = document.querySelector("#dialogo-categoria")
  if (dialogo) return dialogo
  dialogo = document.createElement("dialog")
  dialogo.id = "dialogo-categoria"
  const form = document.createElement("form")
  form.className = "modulo"
  const titolo = document.createElement("h2")
  const etichetta = document.createElement("label")
  etichetta.append("Nome")
  const campo = document.createElement("input")
  campo.maxLength = 80
  campo.required = true
  campo.autocomplete = "off"
  etichetta.append(campo)
  const avviso = document.createElement("p")
  avviso.className = "avviso errore"
  avviso.hidden = true
  const azioni = document.createElement("div")
  azioni.className = "azioni"
  const aggiungi = document.createElement("button")
  aggiungi.type = "submit"
  aggiungi.textContent = "Aggiungi"
  const annulla = document.createElement("button")
  annulla.type = "button"
  annulla.className = "secondario"
  annulla.textContent = "Annulla"
  azioni.append(aggiungi, annulla)
  form.append(titolo, etichetta, avviso, azioni)
  dialogo.append(form)
  annulla.addEventListener("click", () => dialogo.close())
  dialogo.addEventListener("click", (evento) => {
    if (evento.target === dialogo) dialogo.close()
  })
  form.addEventListener("submit", (evento) => {
    evento.preventDefault()
    const nome = campo.value.trim()
    if (!nome) {
      avviso.hidden = false
      avviso.textContent = messaggioVoceVuota
      return
    }
    dialogo.returnValue = nome
    dialogo.close()
  })
  dialogo.addEventListener("close", () => {
    const risolvi = risolviVoce
    risolviVoce = null
    const nome = dialogo.returnValue.trim()
    dialogo.returnValue = ""
    if (risolvi) risolvi(nome || null)
  })
  document.body.append(dialogo)
  return dialogo
}

function chiediVoce(titolo, messaggioVuoto) {
  const dialogo = preparaDialogoVoce()
  const campo = dialogo.querySelector("input")
  const avviso = dialogo.querySelector(".avviso")
  dialogo.querySelector("h2").textContent = titolo
  messaggioVoceVuota = messaggioVuoto
  campo.value = ""
  avviso.hidden = true
  if (dialogo.open) dialogo.close()
  return new Promise((resolve) => {
    risolviVoce = resolve
    dialogo.showModal()
    campo.focus()
  })
}

function aggiungiOpzione(select, nome) {
  const trovata = [...select.options].find((opzione) => opzione.value && opzione.value !== VOCE_NUOVA && stessaVoce(opzione.value, nome))
  if (trovata) return trovata.value
  const opzione = document.createElement("option")
  opzione.value = nome
  opzione.textContent = nome
  const dopo = [...select.options].find((voce) => {
    return voce.value && voce.value !== VOCE_NUOVA && voce.value.localeCompare(nome, "it", { sensitivity: "base" }) > 0
  })
  const voceNuova = [...select.options].find((voce) => voce.value === VOCE_NUOVA)
  select.insertBefore(opzione, dopo || voceNuova || null)
  return nome
}

// Scegliendo «Nuova ...» si apre un popup. Annulla torna alla scelta di prima.
function collegaElenco(select, titolo, messaggioVuoto) {
  let precedente = ""
  select.addEventListener("change", async () => {
    if (select.value !== VOCE_NUOVA) {
      precedente = select.value
      return
    }
    const nome = await chiediVoce(titolo, messaggioVuoto)
    if (!nome) {
      select.value = precedente
      return
    }
    select.value = aggiungiOpzione(select, nome)
    precedente = select.value
  })
  return {
    aggiorna() {
      if (select.value === VOCE_NUOVA) select.value = ""
      precedente = select.value
    },
    mostra(valore) {
      const nome = String(valore || "").trim()
      if (!nome) {
        select.value = ""
        precedente = ""
        return
      }
      select.value = aggiungiOpzione(select, nome)
      precedente = select.value
    },
    leggi() {
      if (!select.value || select.value === VOCE_NUOVA) return null
      return select.value.trim()
    },
    async nuova() {
      const nome = await chiediVoce(titolo, messaggioVuoto)
      if (!nome) return
      select.value = aggiungiOpzione(select, nome)
      precedente = select.value
    }
  }
}

export function collegaCategoria(select) {
  return collegaElenco(select, "Nuova categoria", "Scrivi il nome della categoria.")
}

export function collegaMarca(select) {
  return collegaElenco(select, "Nuova marca", "Scrivi il nome della marca.")
}

export function oggi() {
  const data = new Date()
  const mese = String(data.getMonth() + 1).padStart(2, "0")
  const giorno = String(data.getDate()).padStart(2, "0")
  return `${data.getFullYear()}-${mese}-${giorno}`
}

export function dataIt(valore) {
  if (!valore) return "—"
  const [anno, mese, giorno] = String(valore).slice(0, 10).split("-")
  if (!giorno) return String(valore)
  return `${giorno}/${mese}/${anno}`
}

export function euro(valore) {
  return new Intl.NumberFormat("it-IT", {
    style: "currency",
    currency: "EUR",
    useGrouping: true
  }).format(Number(valore) || 0)
}

// Dal prezzo si toglie lo sconto, poi lo sconto 1, poi lo sconto 2.
// Uno sconto a 0 (o vuoto) non cambia il risultato.
export function importoScontato(prezzo, sconto, sconto1, sconto2) {
  let importo = Number(prezzo) || 0
  for (const percentuale of [sconto, sconto1, sconto2]) {
    const valore = Number(String(percentuale ?? "").replace(",", "."))
    if (Number.isFinite(valore) && valore > 0) {
      importo = importo - (importo * valore / 100)
    }
  }
  return Math.round((importo + Number.EPSILON) * 100) / 100
}

// Prezzo applicato = importo + (importo × maggiorazione %).
export function prezzoApplicato(importo, maggiorazione) {
  const base = Number(importo) || 0
  const percentuale = Number(String(maggiorazione ?? "").replace(",", "."))
  const quota = Number.isFinite(percentuale) ? percentuale : 0
  const risultato = base + (base * quota / 100)
  return Math.round((risultato + Number.EPSILON) * 100) / 100
}

export function quantita(valore) {
  return new Intl.NumberFormat("it-IT", {
    maximumFractionDigits: 3,
    useGrouping: true
  }).format(Number(valore) || 0)
}

export function numeroOfferta(numero, revisione = 0) {
  const base = `OFF-${String(numero).padStart(4, "0")}`
  const giro = Number(revisione) || 0
  if (giro > 0) return `${base}/Rev ${giro}`
  return base
}

export function numeroFattura(numero, anno) {
  return `${numero}/${anno}`
}

export function uno(valore) {
  if (Array.isArray(valore)) return valore[0] || null
  return valore || null
}

// Se il preventivo è rifiutato, quel prodotto non va più comprato.
export function preventivoRifiutato(voce) {
  const computazione = uno(voce?.computazioni)
  const offerta = uno(computazione?.offerte)
  return offerta?.stato === "rifiutata"
}

let risolviConferma = null

function preparaConferma() {
  let dialogo = document.querySelector("#dialogo-conferma")
  if (dialogo) return dialogo
  dialogo = document.createElement("dialog")
  dialogo.id = "dialogo-conferma"
  const form = document.createElement("form")
  form.className = "conferma"
  form.method = "dialog"
  const titolo = document.createElement("h2")
  titolo.textContent = "Conferma"
  const testo = document.createElement("p")
  testo.className = "conferma-testo"
  const azioni = document.createElement("div")
  azioni.className = "azioni"
  const no = document.createElement("button")
  no.type = "submit"
  no.value = "no"
  no.className = "secondario"
  no.textContent = "No"
  const si = document.createElement("button")
  si.type = "submit"
  si.value = "si"
  si.className = "conferma-si"
  si.textContent = "Sì"
  azioni.append(no, si)
  form.append(titolo, testo, azioni)
  dialogo.append(form)
  dialogo.addEventListener("click", (evento) => {
    if (evento.target === dialogo) dialogo.close()
  })
  dialogo.addEventListener("close", () => {
    const risolvi = risolviConferma
    risolviConferma = null
    const accettato = dialogo.returnValue === "si"
    dialogo.returnValue = ""
    if (risolvi) risolvi(accettato)
  })
  document.body.append(dialogo)
  return dialogo
}

export function chiedi(messaggio, opzioni = {}) {
  const dialogo = preparaConferma()
  const testo = dialogo.querySelector(".conferma-testo")
  const si = dialogo.querySelector(".conferma-si")
  const no = dialogo.querySelector('[value="no"]')
  testo.textContent = String(messaggio ?? "")
  const frase = testo.textContent.trim()
  const distruttivo = opzioni.avviso === true || /^(eliminare|togliere|annullare)/i.test(frase)
  si.textContent = opzioni.ok || (/^togliere/i.test(frase) ? "Togli" : /^eliminare/i.test(frase) ? "Elimina" : "Sì")
  no.textContent = opzioni.esci || "No"
  testo.classList.toggle("avviso", opzioni.avviso === true)
  testo.classList.toggle("errore", opzioni.avviso === true)
  si.classList.toggle("pericolo", distruttivo)
  if (dialogo.open) dialogo.close()
  return new Promise((resolve) => {
    risolviConferma = resolve
    dialogo.showModal()
    ;(distruttivo ? no : si).focus()
  })
}

export function cella(testo) {
  const td = document.createElement("td")
  td.textContent = testo === null || testo === undefined || testo === "" ? "—" : String(testo)
  return td
}

// Doppio clic sul testo: la pagina mostra solo le righe uguali.
// Un secondo doppio clic sullo stesso testo toglie il filtro.
export function cellaFiltro(testo, alDoppioClic, attivo = false) {
  const td = cella(testo)
  const valore = td.textContent
  if (valore !== "—" && typeof alDoppioClic === "function") {
    agganciaFiltro(td, () => alDoppioClic(valore), attivo)
  }
  return td
}

export function agganciaFiltro(elemento, alDoppioClic, attivo = false) {
  elemento.classList.add("cella-filtro")
  if (attivo) elemento.classList.add("is-filtro")
  elemento.title = "Doppio clic per filtrare l'elenco. Un altro doppio clic mostra tutto."
  elemento.addEventListener("dblclick", (evento) => {
    evento.preventDefault()
    alDoppioClic()
  })
  return elemento
}

export function cercaCon(input) {
  return (testo) => {
    if (!input) return
    input.value = input.value.trim() === testo ? "" : testo
    input.dispatchEvent(new Event("input"))
  }
}

export function sceltaCon(select, valore) {
  return () => {
    if (!select || valore == null || valore === "") return
    const prossimo = select.value === valore ? "" : String(valore)
    if (![...select.options].some((opzione) => opzione.value === prossimo)) return
    select.value = prossimo
    select.dispatchEvent(new Event("change"))
  }
}

export function bottone(testo, alClick, classe = "secondario") {
  const elemento = document.createElement("button")
  elemento.type = "button"
  elemento.className = classe
  elemento.textContent = testo
  elemento.addEventListener("click", alClick)
  return elemento
}

export function collegamento(testo, href, classe = "secondario") {
  const elemento = document.createElement("a")
  elemento.className = `bottone ${classe}`.trim()
  elemento.href = href
  elemento.textContent = testo
  return elemento
}

export function pillola(chiave, mappa) {
  const elemento = document.createElement("span")
  elemento.className = `pill ${chiave || ""}`
  elemento.textContent = (mappa && mappa[chiave]) || chiave || "—"
  return elemento
}

export function rigaVuota(corpo, colonne, messaggio) {
  corpo.replaceChildren()
  const riga = document.createElement("tr")
  const cellaVuota = document.createElement("td")
  cellaVuota.colSpan = colonne
  cellaVuota.textContent = messaggio
  riga.append(cellaVuota)
  corpo.append(riga)
}

export function riempiSelect(select, righe, testo, selezionato = "") {
  select.replaceChildren()
  const vuota = document.createElement("option")
  vuota.value = ""
  vuota.textContent = "Scegli..."
  select.append(vuota)
  for (const riga of righe) {
    const opzione = document.createElement("option")
    opzione.value = riga.id
    opzione.textContent = testo(riga)
    select.append(opzione)
  }
  if (selezionato) select.value = selezionato
}

export function percorso(parti) {
  const elemento = document.querySelector("#percorso")
  if (!elemento) return
  elemento.replaceChildren()
  parti.filter((parte) => parte && parte.testo).forEach((parte, indice) => {
    if (indice > 0) {
      const separatore = document.createElement("span")
      separatore.textContent = "/"
      elemento.append(separatore)
    }
    if (parte.href) {
      const link = document.createElement("a")
      link.href = parte.href
      link.textContent = parte.testo
      elemento.append(link)
    } else {
      const span = document.createElement("span")
      span.textContent = parte.testo
      elemento.append(span)
    }
  })
}

export function contesto(testo, hrefTutti) {
  const elemento = document.querySelector("#contesto")
  if (!elemento) return
  elemento.replaceChildren()
  if (!testo) {
    elemento.hidden = true
    return
  }
  elemento.hidden = false
  const span = document.createElement("span")
  span.textContent = testo
  elemento.append(span)
  if (hrefTutti) {
    const link = document.createElement("a")
    link.href = hrefTutti
    link.textContent = "Mostra tutti"
    elemento.append(link)
  }
}

export function mostraConfigurazione() {
  const contenuto = document.querySelector("#contenuto")
  if (!contenuto) return
  contenuto.innerHTML = `
    <section class="scheda stack">
      <p class="occhiello">Primo avvio</p>
      <h1>Collega Albino a Supabase</h1>
      <p>Le pagine ci sono già. Manca solo il posto dove salvare i dati.</p>
      <ol class="passi">
        <li>Apri supabase.com e crea un progetto.</li>
        <li>Apri SQL Editor, incolla tutto il file <strong>supabase/schema.sql</strong> e premi Run.</li>
        <li>In Authentication aggiungi un utente con email e password. Spunta Auto Confirm.</li>
        <li>In Project Settings, API, copia Project URL e la chiave anon public.</li>
        <li>Apri <strong>src/js/config.js</strong> e incolla quei due valori al posto dei segnaposto.</li>
        <li>Ricarica questa pagina ed entra con email e password.</li>
      </ol>
      <p>La chiave anon può stare nel programma. Non copiare mai la chiave service_role: quella apre i dati senza chiedere la password.</p>
    </section>
  `
}

function preparaLogo() {
  const barra = document.querySelector(".barra")
  if (!barra || barra.querySelector(".logo-app")) return
  const link = document.createElement("a")
  link.className = "logo-app"
  link.href = "index.html"
  link.setAttribute("aria-label", "Albino, vai al riepilogo")
  const immagine = document.createElement("img")
  immagine.src = "LOGO.png?v=2"
  immagine.alt = ""
  link.append(immagine)
  barra.insertBefore(link, barra.querySelector("#menu"))
}

// Ctrl+Alt+N apre la videata Note, che non sta nel menu.
// Ctrl+Maiusc+N non si usa: il browser lo prende per la finestra anonima.
function preparaScorciatoiaNote() {
  if (document.body.dataset.scorciatoiaNote === "1") return
  document.body.dataset.scorciatoiaNote = "1"
  document.addEventListener("keydown", (evento) => {
    if (!evento.ctrlKey || !evento.altKey || evento.shiftKey || evento.metaKey) return
    if (evento.getModifierState?.("AltGraph")) return
    if (evento.code !== "KeyN" && evento.key !== "N" && evento.key !== "n") return
    evento.preventDefault()
    evento.stopPropagation()
    if (document.body.dataset.pagina === "note") return
    location.href = "note.html"
  }, true)
}

function preparaBarra(utenteDentro) {
  const menu = document.querySelector("#menu")
  if (!menu) return
  preparaLogo()
  const pagina = document.body.dataset.pagina
  menu.replaceChildren()
  for (const [id, href, testo] of PAGINE) {
    const link = document.createElement("a")
    link.href = href
    link.textContent = testo
    if (id === pagina) link.className = "attivo"
    menu.append(link)
  }
  if (utenteDentro) {
    const impostazioni = document.createElement("button")
    impostazioni.type = "button"
    impostazioni.className = "voce-impostazioni"
    impostazioni.textContent = "Impostazioni"
    menu.append(impostazioni)
  }
  aggiornaTitoloFinestra()
  aggiornaBadgeAgenda()
  aggiornaAvvisoOrdini()
  aggiornaAvvisoPreventivi()
  preparaPanino()
  const esci = document.querySelector("#esci")
  if (esci) {
    esci.hidden = !utenteDentro
    esci.onclick = async () => {
      if (supabase) {
        try { await supabase.auth.signOut() } catch { /* chiudi comunque */ }
      }
      const tauri = window.__TAURI__
      if (tauri?.core?.invoke) {
        try {
          await tauri.core.invoke("plugin:process|exit", { code: 0 })
          return
        } catch { /* se non chiude, torna al login */ }
      }
      location.href = "login.html"
    }
  }
}

function preparaPanino() {
  const barra = document.querySelector(".barra")
  if (!barra || document.querySelector("#panino")) return
  const bottone = document.createElement("button")
  bottone.id = "panino"
  bottone.type = "button"
  bottone.className = "panino"
  bottone.setAttribute("aria-label", "Apri il menu")
  bottone.setAttribute("aria-expanded", "false")
  bottone.innerHTML = "<span></span><span></span><span></span>"
  bottone.addEventListener("click", () => {
    const aperto = document.body.classList.toggle("menu-aperto")
    bottone.setAttribute("aria-expanded", aperto ? "true" : "false")
    bottone.setAttribute("aria-label", aperto ? "Chiudi il menu" : "Apri il menu")
  })
  barra.prepend(bottone)
  document.querySelector("#menu")?.addEventListener("click", (evento) => {
    if (!evento.target.closest("a")) return
    document.body.classList.remove("menu-aperto")
    bottone.setAttribute("aria-expanded", "false")
    bottone.setAttribute("aria-label", "Apri il menu")
  })
  document.addEventListener("click", (evento) => {
    if (!document.body.classList.contains("menu-aperto")) return
    if (evento.target.closest(".barra")) return
    document.body.classList.remove("menu-aperto")
    bottone.setAttribute("aria-expanded", "false")
    bottone.setAttribute("aria-label", "Apri il menu")
  })
  document.addEventListener("keydown", (evento) => {
    if (evento.key !== "Escape") return
    document.body.classList.remove("menu-aperto")
    bottone.setAttribute("aria-expanded", "false")
    bottone.setAttribute("aria-label", "Apri il menu")
  })
  window.addEventListener("resize", () => {
    if (window.innerWidth > 860) {
      document.body.classList.remove("menu-aperto")
      bottone.setAttribute("aria-expanded", "false")
      bottone.setAttribute("aria-label", "Apri il menu")
    }
  })
}

function aggiornaTitoloFinestra() {
  const titolo = `Albino - Termoidraulica · ${VERSIONE}`
  const tauri = window.__TAURI__
  if (!tauri?.core?.invoke) return
  const applica = () => tauri.core.invoke("plugin:window|set_title", {
    label: "main",
    value: titolo
  }).catch(() => {})
  applica()
  // Alcune pagine cambiano document.title dopo: ripristina la barra del programma.
  setTimeout(applica, 300)
}

export async function registraProfilo(sessione) {
  const utente = sessione?.user
  if (!utente || !supabase) return
  const email = utente.email || ""
  const nome = String(utente.user_metadata?.nome || email.split("@")[0] || "Utente").trim()
  const { error } = await supabase.from("profili").upsert({ id: utente.id, email, nome })
  if (error) console.warn("Profilo agenda non salvato:", error.message)
}

export async function aggiornaAvvisoOrdini() {
  const link = document.querySelector('#menu a[href="scadenze.html"]')
  if (!link || !supabase) return
  togliTriangolo(link)
  const { data, error } = await supabase
    .from("offerte_prodotto")
    .select("id, computazioni (offerte (stato))")
    .eq("stato", "da_acquistare")
  if (error) {
    const semplice = await supabase
      .from("offerte_prodotto")
      .select("id", { count: "exact", head: true })
      .eq("stato", "da_acquistare")
    if (semplice.error || !semplice.count) return
    link.append(iconaTriangolo("Ci sono prodotti da ordinare"))
    return
  }
  if (!data?.some((voce) => !preventivoRifiutato(voce))) return
  link.append(iconaTriangolo("Ci sono prodotti da ordinare"))
}

export async function aggiornaAvvisoPreventivi() {
  const link = document.querySelector('#menu a[href="offerte.html"]')
  if (!link || !supabase) return
  togliTriangolo(link)
  const { count, error } = await supabase
    .from("offerte")
    .select("id", { count: "exact", head: true })
    .eq("stato", "emessa")
  if (error || !count) return
  link.append(iconaTriangolo("Ci sono preventivi emessi"))
}

function togliTriangolo(link) {
  link.querySelector(".avviso-menu")?.remove()
}

function iconaTriangolo(titolo) {
  const icona = document.createElement("span")
  icona.className = "avviso-menu"
  icona.style.marginLeft = "auto"
  icona.style.display = "inline-flex"
  icona.style.flex = "0 0 auto"
  icona.title = titolo
  icona.setAttribute("role", "img")
  icona.setAttribute("aria-label", titolo)
  icona.append(triangoloPericolo())
  return icona
}

function triangoloPericolo() {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg")
  svg.setAttribute("viewBox", "0 0 24 24")
  svg.setAttribute("width", "18")
  svg.setAttribute("height", "18")
  svg.setAttribute("aria-hidden", "true")
  const triangolo = document.createElementNS("http://www.w3.org/2000/svg", "path")
  triangolo.setAttribute("fill", "#f6c445")
  triangolo.setAttribute("stroke", "#8a6208")
  triangolo.setAttribute("stroke-width", "1.2")
  triangolo.setAttribute("stroke-linejoin", "round")
  triangolo.setAttribute("d", "M12 3.2 2.6 20.4h18.8L12 3.2z")
  const punto = document.createElementNS("http://www.w3.org/2000/svg", "path")
  punto.setAttribute("fill", "#3d2b08")
  punto.setAttribute("d", "M11 9.1h2v5.4h-2zm0 6.6h2V18h-2z")
  svg.append(triangolo, punto)
  return svg
}

export async function aggiornaBadgeAgenda() {
  const link = document.querySelector('#menu a[href="agenda.html"]')
  if (!link || !supabase) return
  link.querySelector(".badge-agenda")?.remove()
  let { data, error } = await supabase
    .from("appunti")
    .select("id, data, ora, testo")
    .eq("evidenzia", true)
    .order("data")
  if (error && /ora/i.test(error.message || "") && !/evidenzia/i.test(error.message || "")) {
    const secondo = await supabase.from("appunti").select("id, data, testo").eq("evidenzia", true).order("data")
    data = secondo.data
    error = secondo.error
  }
  if (error || !data?.length) return
  const badge = document.createElement("span")
  badge.className = "badge-agenda"
  badge.textContent = String(data.length)
  badge.title = "Apri gli appunti evidenziati"
  badge.addEventListener("click", (evento) => {
    evento.preventDefault()
    evento.stopPropagation()
    document.body.classList.remove("menu-aperto")
    apriElencoEvidenziati(data)
  })
  link.append(badge)
}

function dataBella(valore) {
  const iso = String(valore || "").slice(0, 10)
  const data = new Date(`${iso}T12:00:00`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || Number.isNaN(data.getTime())) return dataIt(valore)
  const giorni = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"]
  const mesi = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
  return `${giorni[data.getDay()]} ${data.getDate()} ${mesi[data.getMonth()]} ${data.getFullYear()}`
}

function apriElencoEvidenziati(voci) {
  let dialogo = document.querySelector("#dialogo-evidenzia")
  if (!dialogo) {
    dialogo = document.createElement("dialog")
    dialogo.id = "dialogo-evidenzia"
    document.body.append(dialogo)
  }
  const box = document.createElement("div")
  box.className = "elenco-evidenzia"
  const titolo = document.createElement("h2")
  titolo.textContent = "Appunti evidenziati"
  box.append(titolo)
  for (const voce of voci) {
    const scheda = document.createElement("article")
    scheda.className = "voce-evidenzia"
    const quando = document.createElement("div")
    quando.className = "voce-quando"
    const data = document.createElement("span")
    data.className = "voce-data"
    data.textContent = dataBella(voce.data)
    quando.append(data)
    const ora = String(voce.ora || "").slice(0, 5)
    if (/^\d{2}:\d{2}$/.test(ora)) {
      const orario = document.createElement("span")
      orario.className = "voce-ora"
      orario.textContent = ora
      quando.append(orario)
    }
    const testo = document.createElement("p")
    testo.className = "voce-testo"
    testo.textContent = String(voce.testo || "").trim()
    scheda.append(quando, testo)
    scheda.tabIndex = 0
    scheda.setAttribute("role", "button")
    scheda.addEventListener("click", () => vaiAllAppunto(voce))
    scheda.addEventListener("keydown", (evento) => {
      if (evento.key !== "Enter" && evento.key !== " ") return
      evento.preventDefault()
      vaiAllAppunto(voce)
    })
    box.append(scheda)
  }
  const azioni = document.createElement("div")
  azioni.className = "azioni"
  const chiudi = document.createElement("button")
  chiudi.type = "button"
  chiudi.className = "secondario"
  chiudi.textContent = "Chiudi"
  chiudi.addEventListener("click", () => dialogo.close())
  azioni.append(chiudi)
  box.append(azioni)
  dialogo.replaceChildren(box)
  if (!dialogo.open) dialogo.showModal()
}

function vaiAllAppunto(voce) {
  const iso = String(voce.data || "").slice(0, 10)
  const dialogo = document.querySelector("#dialogo-evidenzia")
  if (dialogo?.open) dialogo.close()
  if (document.body.dataset.pagina === "agenda" && typeof window.albinoApriAppunto === "function") {
    window.albinoApriAppunto(iso, voce.id)
    return
  }
  const parametri = new URLSearchParams({ giorno: iso, appunto: voce.id })
  location.href = `agenda.html?${parametri.toString()}`
}

export async function entra() {
  if (!configurazionePronta()) {
    preparaBarra(false)
    mostraConfigurazione()
    return null
  }
  const { data, error } = await supabase.auth.getSession()
  if (error || !data.session) {
    location.href = "login.html"
    return null
  }
  // I dati azienda e il menu Impostazioni arrivano dopo: la tabella non deve aspettarli.
  caricaDatiAzienda()
  preparaBarra(true)
  preparaScorciatoiaNote()
  import("./impostazioni.js?v=13").then((modulo) => modulo.preparaImpostazioni())
  registraProfilo(data.session)
  const indietro = ritornoSicuro(parametro("ritorno"))
  if (indietro) mettiFreccia(indietro, "Torna alla videata precedente")
  else mostraTornaHome()
  return data.session
}

function mostraTornaHome() {
  if (parametro("da") !== "home") return
  mettiFreccia("index.html", "Torna alla home")
}

export function mostraFreccia(href, titolo) {
  mettiFreccia(href, titolo)
}

function mettiFreccia(href, titolo) {
  const gia = document.querySelector("main .torna-home")
  if (gia) {
    gia.href = href
    gia.title = titolo
    gia.setAttribute("aria-label", titolo)
    return
  }
  let sinistra = document.querySelector("main .testata")?.firstElementChild
  if (!sinistra) {
    const main = document.querySelector("main")
    if (!main) return
    const testata = document.createElement("div")
    testata.className = "testata torna-riga no-stampa"
    sinistra = document.createElement("div")
    testata.append(sinistra)
    main.prepend(testata)
  }
  if (sinistra.querySelector(".torna-home")) return
  const freccia = document.createElement("a")
  freccia.className = "torna-home no-stampa"
  freccia.href = href
  freccia.title = titolo
  freccia.setAttribute("aria-label", titolo)
  freccia.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true"><polygon points="16,32 50,12 50,52" fill="#111" stroke="#111" stroke-width="14" stroke-linejoin="round"/></svg>`
  const titoli = document.createElement("div")
  while (sinistra.firstChild) titoli.append(sinistra.firstChild)
  sinistra.classList.add("con-torna")
  sinistra.append(freccia, titoli)
}
