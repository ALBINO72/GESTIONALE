// Scheda Impostazioni: email e collegamento a Google Calendar.
import { spiegaErrore, supabase } from "./comune.js?v=12"
import {
  collegaGoogle, emailGoogleSalvata, googleCollegato, googleNelProgramma,
  idGooglePronto, pulisciEmailGoogle, salvaEmailGoogleLocale, scollegaGoogle, secretGooglePronto
} from "./google-agenda.js?v=2"

export function creaPannelloGoogle() {
  const pannello = document.createElement("div")
  pannello.id = "impostazioni-pannello-google"
  pannello.className = "scheda-pannello"
  pannello.hidden = true
  pannello.innerHTML = `
    <p class="intro-google">Ogni persona sceglie il proprio calendario. L'email da sola non basta: Google deve autorizzare l'account.</p>
    <form id="modulo-google-calendar" class="modulo">
      <label>Email del calendario Google
        <input name="google_email" type="email" maxlength="200" autocomplete="email" placeholder="nome@gmail.com">
      </label>
      <p id="stato-google" class="stato-google">Non collegato</p>
      <p id="avviso-google" class="avviso" hidden></p>
      <div class="azioni">
        <button type="submit">Salva email</button>
        <button id="collega-google" class="secondario" type="button">Collega Google Calendar</button>
        <button id="scollega-google" class="secondario" type="button">Scollega</button>
      </div>
    </form>
  `
  const form = pannello.querySelector("#modulo-google-calendar")
  form.addEventListener("submit", salvaEmail)
  pannello.querySelector("#collega-google").addEventListener("click", collega)
  pannello.querySelector("#scollega-google").addEventListener("click", scollega)
  return pannello
}

export async function riempiSchedaGoogle() {
  const form = document.querySelector("#modulo-google-calendar")
  if (!form) return
  avvisoGoogle("")
  const email = await caricaEmailGoogle()
  form.google_email.value = email || ""
  aggiornaStato()
}

async function caricaEmailGoogle() {
  const locale = emailGoogleSalvata()
  if (!supabase) return locale
  try {
    const { data: sessione } = await supabase.auth.getSession()
    const id = sessione.session?.user?.id
    if (!id) return locale
    const { data, error } = await supabase.from("profili").select("google_email").eq("id", id).maybeSingle()
    if (error) return locale
    const dalProfilo = pulisciEmailGoogle(data?.google_email)
    if (dalProfilo) {
      salvaEmailGoogleLocale(dalProfilo)
      return dalProfilo
    }
  } catch {
    return locale
  }
  return locale
}

async function salvaEmailGoogle(email) {
  const pulita = salvaEmailGoogleLocale(email)
  if (!supabase) return pulita
  const { data: sessione } = await supabase.auth.getSession()
  const id = sessione.session?.user?.id
  if (!id) return pulita
  const { error } = await supabase.from("profili").update({ google_email: pulita }).eq("id", id)
  if (error && /google_email/i.test(error.message || "")) {
    const manca = new Error("Email salvata su questo computer. Per salvarla anche sul profilo, in Supabase esegui una volta il file profili_google_email.sql.")
    manca.mancaColonna = true
    throw manca
  }
  if (error) throw error
  return pulita
}

async function salvaEmail(evento) {
  evento.preventDefault()
  const form = evento.currentTarget
  const bottone = form.querySelector("button[type=submit]")
  bottone.disabled = true
  try {
    await salvaEmailGoogle(form.google_email.value)
    aggiornaStato()
    avvisoGoogle("Email salvata. Ora premi Collega Google Calendar.", "ok")
  } catch (errore) {
    avvisoGoogle(errore?.mancaColonna ? errore.message : (errore?.message || spiegaErrore(errore)), errore?.mancaColonna ? "info" : "errore")
    if (errore?.mancaColonna) aggiornaStato()
  } finally {
    bottone.disabled = false
  }
}

async function collega() {
  const form = document.querySelector("#modulo-google-calendar")
  const bottone = document.querySelector("#collega-google")
  bottone.disabled = true
  try {
    await salvaEmailGoogle(form.google_email.value).catch((errore) => {
      if (!errore?.mancaColonna) throw errore
    })
    if (!idGooglePronto() || !secretGooglePronto()) {
      throw new Error("Manca l'ID o il secret di Google in js/config.js. Prima va creato il progetto su Google Cloud.")
    }
    if (!googleNelProgramma()) {
      throw new Error("Il collegamento a Google si fa dal programma Albino sul PC, non dal browser.")
    }
    avvisoGoogle("Si apre Google. Scegli l'account e premi Consenti.", "ok")
    await collegaGoogle()
    aggiornaStato()
    avvisoGoogle("Google Calendar collegato su questo computer.", "ok")
  } catch (errore) {
    avvisoGoogle(errore?.message || spiegaErrore(errore))
  } finally {
    bottone.disabled = false
    aggiornaStato()
  }
}

function scollega() {
  scollegaGoogle()
  aggiornaStato()
  avvisoGoogle("Google Calendar scollegato da questo computer.", "ok")
}

function aggiornaStato() {
  const stato = document.querySelector("#stato-google")
  const scollegaBottone = document.querySelector("#scollega-google")
  if (!stato) return
  const collegato = googleCollegato()
  stato.textContent = collegato
    ? "Collegato su questo computer"
    : "Non collegato"
  stato.classList.toggle("ok", collegato)
  if (scollegaBottone) scollegaBottone.hidden = !collegato
}

function avvisoGoogle(testo, tipo = "errore") {
  const elemento = document.querySelector("#avviso-google")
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
