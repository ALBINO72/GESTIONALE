// Modale Impostazioni. Oggi ha la scheda Dati azienda; altre schede si aggiungono qui.
import {
  applicaDatiAzienda, avviso, caricaDatiAzienda, controlla, DITTA, invioNonChiude,
  spiegaErrore, supabase, tabellaDatiAziendaMancante, vuoto
} from "./comune.js?v=12"
import { creaPannelloGoogle, riempiSchedaGoogle } from "./impostazioni-google.js?v=1"

const SCHEDE = [
  { id: "azienda", titolo: "Dati azienda" },
  { id: "google", titolo: "Google Calendar" }
]

export function preparaImpostazioni() {
  if (document.querySelector("#modale-impostazioni")) return
  mettiStile()
  const dialogo = creaModale()
  document.body.append(dialogo)
  const voce = document.querySelector("#menu .voce-impostazioni")
  if (voce) voce.addEventListener("click", () => apriImpostazioni())
}

async function apriImpostazioni() {
  const dialogo = document.querySelector("#modale-impostazioni")
  mostraScheda("azienda")
  document.body.classList.remove("menu-aperto")
  dialogo.showModal()
  await riempiDatiAzienda()
  await riempiSchedaGoogle()
}

function creaModale() {
  const dialogo = document.createElement("dialog")
  dialogo.id = "modale-impostazioni"
  dialogo.innerHTML = `
    <div class="corpo">
      <h2>Impostazioni</h2>
      <div class="raccoglitore" role="tablist" aria-label="Schede impostazioni"></div>
      <div id="impostazioni-pannello-azienda" class="scheda-pannello" role="tabpanel">
        <form id="modulo-dati-azienda" class="modulo">
          <label>Nome
            <input name="nome" required maxlength="200">
          </label>
          <label>Attività
            <input name="attivita" maxlength="200">
          </label>
          <div class="gruppo-via">
            <label>Indirizzo
              <input name="indirizzo" maxlength="200">
            </label>
            <label>Civico
              <input name="civico" maxlength="20">
            </label>
          </div>
          <div class="gruppo-luogo">
            <label>CAP
              <input name="cap" maxlength="10">
            </label>
            <label>Comune
              <input name="comune" maxlength="80">
            </label>
            <label>Provincia
              <input name="provincia" maxlength="50">
            </label>
          </div>
          <div class="gruppo-stretto">
            <label>Partita IVA
              <input name="partita_iva" maxlength="20">
            </label>
            <label>Codice fiscale
              <input name="codice_fiscale" maxlength="20">
            </label>
          </div>
          <div class="gruppo-stretto">
            <label>Telefono
              <input name="telefono" type="tel" maxlength="40">
            </label>
            <label>Email
              <input name="email" type="email" maxlength="200">
            </label>
          </div>
          <label>PEC
            <input name="pec" type="email" maxlength="200">
          </label>
          <label>IBAN
            <input name="iban" maxlength="34" autocomplete="off">
          </label>
          <p id="avviso-dati-azienda" class="avviso" hidden></p>
          <div class="azioni">
            <button type="submit">Salva dati azienda</button>
          </div>
        </form>
      </div>
      <div class="azioni">
        <button id="chiudi-impostazioni" class="secondario" type="button">Chiudi</button>
      </div>
    </div>
  `
  const raccoglitore = dialogo.querySelector(".raccoglitore")
  for (const scheda of SCHEDE) {
    const tab = document.createElement("button")
    tab.type = "button"
    tab.className = "scheda-tab"
    tab.role = "tab"
    tab.dataset.scheda = scheda.id
    tab.textContent = scheda.titolo
    tab.addEventListener("click", () => mostraScheda(scheda.id))
    raccoglitore.append(tab)
  }
  dialogo.querySelector(".corpo").insertBefore(
    creaPannelloGoogle(),
    dialogo.querySelector("#chiudi-impostazioni").parentElement
  )
  dialogo.querySelector("#chiudi-impostazioni").addEventListener("click", () => dialogo.close())
  dialogo.addEventListener("click", (evento) => {
    if (evento.target === dialogo) dialogo.close()
  })
  const form = dialogo.querySelector("#modulo-dati-azienda")
  form.addEventListener("submit", salvaDatiAzienda)
  invioNonChiude(form)
  invioNonChiude(dialogo.querySelector("#modulo-google-calendar"))
  return dialogo
}

function mostraScheda(nome) {
  const dialogo = document.querySelector("#modale-impostazioni")
  for (const tab of dialogo.querySelectorAll(".scheda-tab")) {
    const attiva = tab.dataset.scheda === nome
    tab.classList.toggle("attivo", attiva)
    tab.setAttribute("aria-selected", attiva ? "true" : "false")
  }
  dialogo.querySelector("#impostazioni-pannello-azienda").hidden = nome !== "azienda"
  dialogo.querySelector("#impostazioni-pannello-google").hidden = nome !== "google"
}

async function riempiDatiAzienda() {
  await caricaDatiAzienda()
  const form = document.querySelector("#modulo-dati-azienda")
  avvisoDatiAzienda("")
  if (tabellaDatiAziendaMancante()) {
    form.querySelector("button[type=submit]").disabled = true
    avvisoDatiAzienda("Per salvare i dati azienda, in Supabase esegui una volta il file dati_azienda.sql.")
  } else {
    form.querySelector("button[type=submit]").disabled = false
  }
  form.nome.value = DITTA.nome || ""
  form.attivita.value = DITTA.attivita || ""
  form.indirizzo.value = DITTA.indirizzo || ""
  form.civico.value = DITTA.civico || ""
  form.comune.value = DITTA.comune || ""
  form.provincia.value = DITTA.provincia || ""
  form.cap.value = DITTA.cap || ""
  form.partita_iva.value = DITTA.partitaIva || ""
  form.codice_fiscale.value = DITTA.codiceFiscale || ""
  form.telefono.value = DITTA.telefono || ""
  form.email.value = DITTA.email || ""
  form.pec.value = DITTA.pec || ""
  form.iban.value = DITTA.iban || ""
}

async function salvaDatiAzienda(evento) {
  evento.preventDefault()
  if (tabellaDatiAziendaMancante()) {
    avvisoDatiAzienda("Per salvare i dati azienda, in Supabase esegui una volta il file dati_azienda.sql.")
    return
  }
  const form = evento.currentTarget
  const nome = form.nome.value.trim()
  if (!nome) {
    avvisoDatiAzienda("Scrivi il nome dell'azienda.")
    return
  }
  const dati = {
    id: 1,
    nome,
    attivita: vuoto(form.attivita.value),
    indirizzo: vuoto(form.indirizzo.value),
    civico: vuoto(form.civico.value),
    comune: vuoto(form.comune.value),
    provincia: vuoto(form.provincia.value),
    cap: vuoto(form.cap.value),
    partita_iva: vuoto(form.partita_iva.value),
    codice_fiscale: vuoto(form.codice_fiscale.value),
    telefono: vuoto(form.telefono.value),
    email: vuoto(form.email.value),
    pec: vuoto(form.pec.value),
    iban: vuoto(form.iban.value),
    aggiornato_il: new Date().toISOString()
  }
  const bottone = form.querySelector("button[type=submit]")
  bottone.disabled = true
  try {
    controlla(await supabase.from("dati_azienda").upsert(dati))
    applicaDatiAzienda(dati)
    avviso("Dati azienda salvati.")
    document.querySelector("#modale-impostazioni").close()
    location.reload()
  } catch (errore) {
    const testo = String(errore?.message || "")
    avvisoDatiAzienda(/dati_azienda|schema cache|does not exist|could not find/i.test(testo)
      ? "Per salvare i dati azienda, in Supabase esegui una volta il file dati_azienda.sql."
      : spiegaErrore(errore))
  } finally {
    bottone.disabled = false
  }
}

function avvisoDatiAzienda(testo) {
  const elemento = document.querySelector("#avviso-dati-azienda")
  if (!testo) {
    elemento.hidden = true
    elemento.textContent = ""
    return
  }
  elemento.hidden = false
  elemento.className = "avviso errore"
  elemento.textContent = testo
}

function mettiStile() {
  if (document.querySelector("link[data-impostazioni]")) return
  const link = document.createElement("link")
  link.rel = "stylesheet"
  link.href = "css/impostazioni.css?v=4"
  link.dataset.impostazioni = "1"
  document.head.append(link)
}
