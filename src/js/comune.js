// Funzioni usate da tutte le pagine: accesso, menu, messaggi, date e soldi.
import { createClient } from "../vendor/supabase.js"
import { DITTA, SUPABASE_ANON_KEY, SUPABASE_URL, VERSIONE } from "./config.js"

export { DITTA, VERSIONE }

const PAGINE = [
  ["home", "index.html", "Home"],
  ["fornitori", "fornitori.html", "Fornitori"],
  ["prodotti", "prodotti.html", "Prodotti"],
  ["acquisti", "acquisti.html", "Acquisti"],
  ["magazzino", "magazzino.html", "Magazzino"],
  ["clienti", "clienti.html", "Clienti"],
  ["cantieri", "cantieri.html", "Cantieri"],
  ["lavori", "lavori.html", "Lavori"],
  ["offerte", "offerte.html", "Preventivi"],
  ["fatture", "fatture.html", "Fatture"]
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
  ultimato: "Ultimato"
}

export const STATI_OFFERTA = {
  emessa: "Emessa",
  accettata: "Accettata",
  revisionata: "Revisionata",
  rifiutata: "Rifiutata",
  accettata_revisione: "Accettata revisione"
}

export function offertaAccettata(stato) {
  return stato === "accettata" || stato === "accettata_revisione"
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

export function vuoto(valore) {
  const testo = String(valore ?? "").trim()
  return testo === "" ? null : testo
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
    currency: "EUR"
  }).format(Number(valore) || 0)
}

export function quantita(valore) {
  return new Intl.NumberFormat("it-IT", {
    maximumFractionDigits: 3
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

export function chiedi(messaggio) {
  return confirm(messaggio)
}

export function cella(testo) {
  const td = document.createElement("td")
  td.textContent = testo === null || testo === undefined || testo === "" ? "—" : String(testo)
  return td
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

function preparaBarra(utenteDentro) {
  const menu = document.querySelector("#menu")
  if (!menu) return
  const pagina = document.body.dataset.pagina
  menu.replaceChildren()
  for (const [id, href, testo] of PAGINE) {
    const link = document.createElement("a")
    link.href = href
    link.textContent = testo
    if (id === pagina) link.className = "attivo"
    menu.append(link)
  }
  aggiornaTitoloFinestra()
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
  preparaBarra(true)
  return data.session
}
