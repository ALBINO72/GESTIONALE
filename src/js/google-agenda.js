// Collegamento a Google Calendar.
// Il pulsante Google crea l'evento e ne salva il numero.
// Se poi cambi o elimini l'appunto, lo stesso evento viene aggiornato o tolto.
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } from "./config.js?v=4"

const CHIAVE = "albino.google.calendar"
const CHIAVE_EMAIL = "albino.google.email"
const FUSO = "Europe/Rome"

export function idGooglePronto() {
  return typeof GOOGLE_CLIENT_ID === "string" && GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com")
}

export function secretGooglePronto() {
  return typeof GOOGLE_CLIENT_SECRET === "string" && GOOGLE_CLIENT_SECRET.trim().length > 8
}

export function googleNelProgramma() {
  return Boolean(window.__TAURI__?.core?.invoke)
}

export function googleCollegato() {
  const salvato = leggiToken()
  return Boolean(salvato?.access_token || salvato?.refresh_token)
}

export function googleProntoAutomatico() {
  return idGooglePronto() && secretGooglePronto() && googleNelProgramma() && googleCollegato()
}

export function emailGoogleSalvata() {
  return leggiEmailLocale()
}

export function salvaEmailGoogleLocale(email) {
  const pulita = pulisciEmail(email)
  if (!pulita) throw new Error("Scrivi un'email Google valida.")
  salvaEmailLocale(pulita)
  return pulita
}

export function pulisciEmailGoogle(valore) {
  return pulisciEmail(valore)
}

export async function collegaGoogle() {
  if (!idGooglePronto()) throw new Error("Manca l'ID di Google in js/config.js.")
  if (!secretGooglePronto()) throw new Error("Manca il secret di Google in js/config.js.")
  return collega()
}

export function scollegaGoogle() {
  localStorage.removeItem(CHIAVE)
}

export async function mettiSuGoogle(appunto) {
  const token = await tokenValido()
  if (appunto.google_event_id) {
    await aggiornaSuGoogle(appunto)
    return appunto.google_event_id
  }
  const creato = await chiama(token, "POST", "https://www.googleapis.com/calendar/v3/calendars/primary/events", corpoEvento(appunto))
  if (!creato.id) throw new Error("Google non ha restituito il numero dell'evento.")
  return creato.id
}

export async function mettiSuGoogleAutomatico(appunto) {
  if (!googleProntoAutomatico()) return ""
  return mettiSuGoogle(appunto)
}

export async function aggiornaSuGoogle(appunto) {
  if (!appunto.google_event_id) return
  const token = await tokenValido()
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(appunto.google_event_id)}`
  try {
    const corpo = corpoEvento(appunto)
    if (!corpo.recurrence) {
      try {
        const attuale = await chiama(token, "GET", url)
        if (attuale.recurrence) corpo.recurrence = attuale.recurrence
      } catch {
        // Se non riesco a rileggere l'evento, aggiorno comunque titolo e data.
      }
    }
    await chiama(token, "PATCH", url, corpo)
  } catch (errore) {
    if (errore.mancante) {
      const assente = new Error("Su Google questo evento non c'è più.")
      assente.mancante = true
      throw assente
    }
    throw errore
  }
}

export async function togliDaGoogle(eventId) {
  if (!eventId) return
  const token = await tokenValido()
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`
  const risposta = await fetch(url, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } })
  if (risposta.status === 404 || risposta.status === 410) return
  if (!risposta.ok) throw new Error(await testoErrore(risposta))
}

function corpoEvento(appunto) {
  const testo = String(appunto.testo || "Appunto").trim()
  const data = String(appunto.data || "").slice(0, 10)
  const ora = String(appunto.ora || "").slice(0, 5)
  const evento = {
    summary: testo.slice(0, 140) || "Appunto",
    description: testo
  }
  if (/^\d{2}:\d{2}$/.test(ora)) {
    const [ore, minuti] = ora.split(":").map(Number)
    const totale = ore * 60 + minuti + 60
    const fineOra = `${String(Math.floor(totale / 60) % 24).padStart(2, "0")}:${String(totale % 60).padStart(2, "0")}`
    const giornoFine = totale >= 24 * 60 ? spostaGiorno(data, 1) : data
    evento.start = { dateTime: `${data}T${ora}:00`, timeZone: FUSO }
    evento.end = { dateTime: `${giornoFine}T${fineOra}:00`, timeZone: FUSO }
  } else {
    evento.start = { date: data }
    evento.end = { date: spostaGiorno(data, 1) }
  }
  const fino = String(appunto.fino_a || "").slice(0, 10)
  if (appunto.ripeti && /^\d{4}-\d{2}-\d{2}$/.test(fino) && fino >= data) {
    evento.recurrence = [`RRULE:FREQ=DAILY;UNTIL=${fino.replaceAll("-", "")}`]
  }
  return evento
}

function spostaGiorno(iso, giorni) {
  const data = new Date(`${iso}T12:00:00`)
  data.setDate(data.getDate() + giorni)
  const mese = String(data.getMonth() + 1).padStart(2, "0")
  const giorno = String(data.getDate()).padStart(2, "0")
  return `${data.getFullYear()}-${mese}-${giorno}`
}

async function chiama(token, metodo, url, corpo) {
  const headers = { Authorization: `Bearer ${token}` }
  const richiesta = { method: metodo, headers }
  if (corpo) {
    headers["Content-Type"] = "application/json"
    richiesta.body = JSON.stringify(corpo)
  }
  const risposta = await fetch(url, richiesta)
  if (risposta.status === 404 || risposta.status === 410) {
    const errore = new Error("Evento non trovato su Google.")
    errore.mancante = true
    throw errore
  }
  if (risposta.status === 401) {
    localStorage.removeItem(CHIAVE)
    throw new Error("Il collegamento a Google è scaduto. Premi di nuovo Google sull'appunto.")
  }
  if (!risposta.ok) throw new Error(await testoErrore(risposta))
  if (risposta.status === 204) return {}
  return risposta.json()
}

async function testoErrore(risposta) {
  try {
    const dati = await risposta.json()
    return dati.error?.message || dati.error_description || "Google non ha risposto come previsto."
  } catch {
    return "Google non ha risposto come previsto."
  }
}

async function tokenValido() {
  if (!idGooglePronto()) {
    throw new Error("Manca l'ID di Google in js/config.js.")
  }
  if (!secretGooglePronto()) {
    throw new Error("Manca il secret di Google in js/config.js.")
  }
  const salvato = leggiToken()
  if (salvato?.access_token && salvato.scade > Date.now() + 60_000) return salvato.access_token
  if (salvato?.refresh_token) {
    const rinnovato = await chiediToken({
      grant_type: "refresh_token",
      refresh_token: salvato.refresh_token
    })
    salvaToken(rinnovato, salvato.refresh_token)
    return rinnovato.access_token
  }
  return collega()
}

async function collega() {
  const tauri = window.__TAURI__
  if (!tauri?.core?.invoke) {
    throw new Error("Il collegamento a Google funziona dall'app Albino, non dal browser.")
  }
  const verificatore = casuale(64)
  const sfida = await sfidaPkce(verificatore)
  const porta = await tauri.core.invoke("avvia_ascolto_google")
  const redirect = `http://127.0.0.1:${porta}`
  const indirizzo = new URL("https://accounts.google.com/o/oauth2/v2/auth")
  indirizzo.searchParams.set("client_id", GOOGLE_CLIENT_ID)
  indirizzo.searchParams.set("redirect_uri", redirect)
  indirizzo.searchParams.set("response_type", "code")
  indirizzo.searchParams.set("scope", "https://www.googleapis.com/auth/calendar.events")
  indirizzo.searchParams.set("code_challenge", sfida)
  indirizzo.searchParams.set("code_challenge_method", "S256")
  indirizzo.searchParams.set("access_type", "offline")
  indirizzo.searchParams.set("prompt", "consent")
  const email = leggiEmailLocale()
  if (email) indirizzo.searchParams.set("login_hint", email)
  await tauri.core.invoke("plugin:opener|open_url", { url: indirizzo.toString() })
  const codice = await tauri.core.invoke("leggi_codice_google")
  const token = await chiediToken({
    grant_type: "authorization_code",
    code: codice,
    code_verifier: verificatore,
    redirect_uri: redirect
  })
  salvaToken(token, token.refresh_token)
  return token.access_token
}

async function chiediToken(campi) {
  const corpo = {
    client_id: GOOGLE_CLIENT_ID,
    client_secret: GOOGLE_CLIENT_SECRET,
    ...campi
  }
  const risposta = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(corpo)
  })
  const dati = await risposta.json()
  if (!risposta.ok) throw new Error(dati.error_description || "Google non ha dato il permesso.")
  return dati
}

function leggiToken() {
  try {
    return JSON.parse(localStorage.getItem(CHIAVE) || "null")
  } catch {
    return null
  }
}

function salvaToken(token, refresh) {
  localStorage.setItem(CHIAVE, JSON.stringify({
    access_token: token.access_token,
    refresh_token: refresh || token.refresh_token || "",
    scade: Date.now() + (Number(token.expires_in) || 3600) * 1000
  }))
}

function chiaveEmail() {
  return CHIAVE_EMAIL
}

function leggiEmailLocale() {
  return pulisciEmail(localStorage.getItem(chiaveEmail()) || "")
}

function salvaEmailLocale(email) {
  localStorage.setItem(chiaveEmail(), email)
}

function pulisciEmail(valore) {
  const testo = String(valore || "").trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(testo)) return ""
  return testo
}

function casuale(lunghezza) {
  const bytes = new Uint8Array(lunghezza)
  crypto.getRandomValues(bytes)
  return base64url(bytes)
}

async function sfidaPkce(verificatore) {
  const dati = new TextEncoder().encode(verificatore)
  const firma = await crypto.subtle.digest("SHA-256", dati)
  return base64url(firma)
}

function base64url(buffer) {
  const bytes = new Uint8Array(buffer)
  let testo = ""
  for (const byte of bytes) testo += String.fromCharCode(byte)
  return btoa(testo).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "")
}
