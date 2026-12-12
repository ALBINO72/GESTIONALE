// Agenda: un elenco di appunti per ogni giorno.
// Privato = solo tu. Selezionati = le persone che spunti. Tutti = chiunque entri in Albino.
import {
  aggiornaBadgeAgenda, avviso, chiedi, controlla, dataIt, entra, invioNonChiude, oggi, registraProfilo, spiegaErrore, supabase
} from "./comune.js"
import { aggiornaSuGoogle, idGooglePronto, mettiSuGoogle, togliDaGoogle } from "./google-agenda.js"

let giorno = oggi()
let vista = "giorno"
let appunti = []
let persone = []
let giorniConAppunto = new Set()
let giorniConEvidenzia = new Set()
let meseVista = { anno: 0, mese: 0 }
let calendarioAperto = false
let daEvidenziare = ""
let inSalvataggio = new Set()
let conOra = true
let conGoogle = true
let conEvidenzia = true

const MESI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"]
const GIORNI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"]

const sessione = await entra()
if (sessione) {
  await registraProfilo(sessione)
  prepara()
}

function prepara() {
  const utente = document.querySelector("#utente")
  const nome = sessione.user.email || ""
  utente.textContent = nome ? `Utente · ${nome}` : "Utente"

  document.querySelector("#ieri").addEventListener("click", () => vaiAlGiorno(passo(-1)))
  document.querySelector("#domani").addEventListener("click", () => vaiAlGiorno(passo(1)))
  document.querySelector("#oggi").addEventListener("click", () => vaiAlGiorno(oggi()))
  document.querySelector("#sett-prima").addEventListener("click", () => vaiAlGiorno(passo(-1)))
  document.querySelector("#sett-corrente").addEventListener("click", () => vaiAlGiorno(oggi()))
  document.querySelector("#sett-dopo").addEventListener("click", () => vaiAlGiorno(passo(1)))
  document.querySelectorAll("[data-vista]").forEach((bottone) => {
    bottone.addEventListener("click", () => {
      vista = bottone.dataset.vista
      document.querySelectorAll("[data-vista]").forEach((altro) => {
        altro.classList.toggle("attivo", altro === bottone)
      })
      vaiAlGiorno(giorno)
    })
  })
  document.querySelector("#data-lunga").addEventListener("click", toggleCalendario)
  document.querySelector("#cal-prima").addEventListener("click", () => cambiaMese(-1))
  document.querySelector("#cal-dopo").addEventListener("click", () => cambiaMese(1))
  document.querySelector("#cal-griglia").addEventListener("click", (evento) => {
    const bottone = evento.target.closest("[data-data]")
    if (bottone) vaiAlGiorno(bottone.dataset.data)
  })
  document.addEventListener("click", (evento) => {
    if (!calendarioAperto) return
    if (!evento.target.closest(".data-gruppo")) chiudiCalendario()
  })

  document.querySelector("#vuoto-apri").addEventListener("click", apriVuoto)
  document.querySelector("#vuoto-annulla").addEventListener("click", chiudiVuoto)
  document.querySelector("#modulo-nuovo").addEventListener("submit", salvaNuovo)
  invioNonChiude(document.querySelector("#modulo-nuovo"))
  document.querySelector("#modulo-nuovo").addEventListener("change", (evento) => {
    if (evento.target.name === "visibilita") mostraDestinatari()
  })

  document.querySelector("#nuovo-apri").addEventListener("click", apriAltraData)
  document.querySelector("#modulo-altro").addEventListener("submit", salvaAltraData)
  invioNonChiude(document.querySelector("#modulo-altro"))
  document.querySelector("#modulo-altro").addEventListener("change", (evento) => {
    if (evento.target.name === "visibilita-altro") mostraDestinatariAltro()
  })
  document.querySelector("#cerca-apri").addEventListener("click", () => {
    document.querySelector("#dialogo-cerca").showModal()
    document.querySelector("#cerca-testo").focus()
  })
  document.querySelector("#modulo-cerca").addEventListener("submit", cerca)

  document.querySelectorAll("[data-chiudi]").forEach((bottone) => {
    bottone.addEventListener("click", () => bottone.closest("dialog").close())
  })

  document.querySelector("#lista").addEventListener("click", alClickLista)
  document.querySelector("#lista").addEventListener("change", (evento) => {
    if (evento.target.classList.contains("fatto") || evento.target.classList.contains("ora") || evento.target.classList.contains("evidenzia")) {
      salvaRiga(evento.target.closest(".appunto"))
    }
  })
  document.querySelector("#lista").addEventListener("input", (evento) => {
    if (evento.target.classList.contains("testo")) adattaTesto(evento.target)
  })
  document.querySelector("#lista").addEventListener("focusout", (evento) => {
    if (evento.target.classList.contains("testo")) salvaRiga(evento.target.closest(".appunto"))
  })
  window.addEventListener("resize", () => adattaTesti())

  vaiAlGiorno(giornoIniziale())
  caricaPersone()
}

function giornoIniziale() {
  const parametri = new URLSearchParams(location.search)
  const richiesto = parametri.get("giorno") || ""
  const appunto = parametri.get("appunto") || ""
  if (appunto) daEvidenziare = appunto
  if (parametri.has("giorno") || parametri.has("appunto")) {
    history.replaceState(null, "", "agenda.html")
  }
  return /^\d{4}-\d{2}-\d{2}$/.test(richiesto) ? richiesto : oggi()
}

function sposta(iso, giorni) {
  const data = new Date(`${iso}T12:00:00`)
  data.setDate(data.getDate() + giorni)
  const mese = String(data.getMonth() + 1).padStart(2, "0")
  const giornoNum = String(data.getDate()).padStart(2, "0")
  return `${data.getFullYear()}-${mese}-${giornoNum}`
}

function giornoLungo(iso) {
  const data = new Date(`${iso}T12:00:00`)
  return `${GIORNI[data.getDay()]} ${data.getDate()} ${MESI[data.getMonth()]} ${data.getFullYear()}`
}

function lunediDi(iso) {
  const data = new Date(`${iso}T12:00:00`)
  return sposta(iso, -((data.getDay() + 6) % 7))
}

function isoDa(data) {
  const mese = String(data.getMonth() + 1).padStart(2, "0")
  const num = String(data.getDate()).padStart(2, "0")
  return `${data.getFullYear()}-${mese}-${num}`
}

function spostaMese(iso, delta) {
  const data = new Date(`${iso}T12:00:00`)
  const giornoNum = data.getDate()
  data.setDate(1)
  data.setMonth(data.getMonth() + delta)
  const ultimo = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate()
  data.setDate(Math.min(giornoNum, ultimo))
  return isoDa(data)
}

function passo(direzione) {
  if (vista === "settimana") return sposta(giorno, direzione * 7)
  if (vista === "mese") return spostaMese(giorno, direzione)
  return sposta(giorno, direzione)
}

function periodoVista() {
  if (vista === "settimana") {
    const da = lunediDi(giorno)
    return { da, a: sposta(da, 6) }
  }
  if (vista === "mese") {
    const data = new Date(`${giorno}T12:00:00`)
    const ultimo = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate()
    const [anno, mese] = giorno.split("-")
    return { da: `${anno}-${mese}-01`, a: `${anno}-${mese}-${String(ultimo).padStart(2, "0")}` }
  }
  return { da: giorno, a: giorno }
}

function etichettaSettimana(iso) {
  const inizio = new Date(`${lunediDi(iso)}T12:00:00`)
  const fine = new Date(inizio)
  fine.setDate(inizio.getDate() + 6)
  if (inizio.getMonth() === fine.getMonth()) {
    return `${inizio.getDate()}–${fine.getDate()} ${MESI[inizio.getMonth()]} ${inizio.getFullYear()}`
  }
  return `${inizio.getDate()} ${MESI[inizio.getMonth()]} – ${fine.getDate()} ${MESI[fine.getMonth()]} ${fine.getFullYear()}`
}

function etichettaDalAl(iso) {
  const inizio = new Date(`${lunediDi(iso)}T12:00:00`)
  const fine = new Date(inizio)
  fine.setDate(inizio.getDate() + 6)
  const da = `${inizio.getDate()} ${MESI[inizio.getMonth()]}`
  const a = `${fine.getDate()} ${MESI[fine.getMonth()]}`
  if (inizio.getFullYear() === fine.getFullYear()) return `dal ${da} al ${a} ${fine.getFullYear()}`
  return `dal ${da} ${inizio.getFullYear()} al ${a} ${fine.getFullYear()}`
}

function etichettaDalAlMese(iso) {
  const data = new Date(`${iso}T12:00:00`)
  const ultimo = new Date(data.getFullYear(), data.getMonth() + 1, 0).getDate()
  const nome = MESI[data.getMonth()]
  return `dal 1 ${nome} al ${ultimo} ${nome} ${data.getFullYear()}`
}

function aggiornaEtichettaGiorno() {
  const titoli = {
    giorno: ["Promemoria del giorno", "Giorno precedente", "Giorno successivo"],
    settimana: ["Promemoria della settimana", "Settimana precedente", "Settimana successiva"],
    mese: ["Promemoria del mese", "Mese precedente", "Mese successivo"]
  }
  const [titolo, prima, dopo] = titoli[vista]
  const dataLunga = document.querySelector("#data-lunga")
  document.querySelector("#data-gruppo").hidden = vista !== "giorno"
  if (vista === "giorno") dataLunga.textContent = giornoLungo(giorno)
  document.querySelector("#titolo-elenco").textContent = titolo
  document.querySelector("#ieri").title = prima
  document.querySelector("#domani").title = dopo
  document.querySelector("#modulo-nuovo").hidden = vista !== "giorno"
  const periodo = vista === "settimana" || vista === "mese"
  document.querySelector("#lista-testa").classList.toggle("is-periodo", periodo)
  document.querySelector("#lista-testa").classList.toggle("is-giorno", vista === "giorno")
  document.querySelector("#intervallo-settimana").hidden = !periodo
  document.querySelector("#nav-settimana").hidden = !periodo
  if (vista === "settimana") {
    document.querySelector("#intervallo-settimana").textContent = etichettaDalAl(giorno)
    document.querySelector("#sett-prima").title = "Settimana precedente"
    document.querySelector("#sett-prima").setAttribute("aria-label", "Settimana precedente")
    document.querySelector("#sett-dopo").title = "Settimana successiva"
    document.querySelector("#sett-dopo").setAttribute("aria-label", "Settimana successiva")
  } else if (vista === "mese") {
    document.querySelector("#intervallo-settimana").textContent = etichettaDalAlMese(giorno)
    document.querySelector("#sett-prima").title = "Mese precedente"
    document.querySelector("#sett-prima").setAttribute("aria-label", "Mese precedente")
    document.querySelector("#sett-dopo").title = "Mese successivo"
    document.querySelector("#sett-dopo").setAttribute("aria-label", "Mese successivo")
  }
}

async function vaiAlGiorno(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return
  giorno = iso
  aggiornaEtichettaGiorno()
  chiudiCalendario()
  await caricaGiorno()
}

function campiAppunti() {
  const ora = conOra ? "ora, " : ""
  const google = conGoogle ? "google_event_id, " : ""
  const evidenzia = conEvidenzia ? "evidenzia, " : ""
  return `id, utente_id, data, ${ora}${google}${evidenzia}testo, fatto, ordine, visibilita, autore, creato_il, appunti_destinatari(utente_id), appunti_risposte(id)`
}

async function caricaGiorno() {
  const { da, a } = periodoVista()
  let richiesta = supabase.from("appunti").select(campiAppunti()).gte("data", da).lte("data", a)
  richiesta = richiesta.order("data")
  if (conOra) richiesta = richiesta.order("ora", { ascending: true, nullsFirst: false })
  const { data, error } = await richiesta.order("ordine").order("creato_il")
  if (error && conGoogle && /google_event_id/i.test(error.message || "")) {
    conGoogle = false
    return caricaGiorno()
  }
  if (error && conEvidenzia && /evidenzia/i.test(error.message || "")) {
    conEvidenzia = false
    return caricaGiorno()
  }
  if (error && conOra && /ora/i.test(error.message || "")) {
    conOra = false
    return caricaGiorno()
  }
  if (error) {
    appunti = []
    disegnaLista()
    const messaggio = error.message || ""
    if (/schema cache|PGRST204|PGRST205|does not exist|relation/i.test(messaggio)) {
      avviso("Manca la tabella degli appunti, oppure Supabase non l'ha ancora vista. In SQL Editor riesegui supabase/appunti.sql e premi Run. Dettaglio: " + messaggio, "errore")
    } else {
      avviso(spiegaErrore(error), "errore")
    }
    return
  }
  appunti = data || []
  document.querySelectorAll(".campo-ora").forEach((campo) => {
    campo.hidden = !conOra
  })
  const rigaEvidenzia = document.querySelector("#altro-evidenzia-riga")
  if (rigaEvidenzia) rigaEvidenzia.hidden = !conEvidenzia
  disegnaLista()
  if (!conGoogle) {
    avviso("Per aggiornare Google Calendar, in Supabase esegui supabase/appunti-google.sql e premi Run.", "info")
  } else if (!conOra) {
    avviso("Per salvare l'orario, in Supabase esegui il file supabase/appunti-ora.sql e premi Run.", "info")
  } else if (!conEvidenzia) {
    avviso("Per la spunta Evidenzia, in Supabase esegui supabase/appunti-evidenzia.sql e premi Run.", "info")
  } else if (!appunti.length && vista !== "giorno") {
    avviso("Nessun appunto in questo periodo", "ok")
  } else {
    avviso("")
  }
  if (daEvidenziare) {
    const trovato = document.querySelector(`[data-id="${CSS.escape(daEvidenziare)}"]`)
    if (trovato) {
      trovato.classList.add("is-trovato")
      trovato.scrollIntoView({ block: "center" })
    }
    daEvidenziare = ""
  }
  aggiornaBadgeAgenda()
}

function mio(appunto) {
  return appunto.utente_id === sessione.user.id
}

function nomeDi(id) {
  const persona = persone.find((voce) => voce.id === id)
  return persona?.nome || persona?.email || "Utente"
}

function etichettaVisibilita(valore) {
  if (valore === "tutti") return ["tutti", "Tutti"]
  if (valore === "selezionati") return ["selezionati", "Persone scelte"]
  return ["privato", "Solo io"]
}

function disegnaLista() {
  const lista = document.querySelector("#lista")
  document.querySelector("#conteggio").textContent = String(appunti.length)
  lista.className = "lista"
  lista.replaceChildren()
  if (vista === "settimana") {
    lista.classList.add("vista-settimana")
    disegnaSettimana(lista)
    return
  }
  if (vista === "mese") {
    lista.classList.add("vista-mese")
    disegnaMese(lista)
    return
  }
  for (const appunto of appunti) lista.append(rigaAppunto(appunto))
  adattaTesti(lista)
}

function adattaTesto(area) {
  area.style.height = "0px"
  area.style.height = `${area.scrollHeight}px`
}

function adattaTesti(radice = document) {
  radice.querySelectorAll(".appunto .testo").forEach(adattaTesto)
}

function appuntiPerGiorno() {
  const mappa = new Map()
  for (const appunto of appunti) {
    const data = String(appunto.data).slice(0, 10)
    if (!mappa.has(data)) mappa.set(data, [])
    mappa.get(data).push(appunto)
  }
  return mappa
}

function anteprima(appunto) {
  const ora = String(appunto.ora || "").slice(0, 5)
  const testo = String(appunto.testo || "").replace(/\s+/g, " ").trim()
  const corto = testo.length > 42 ? `${testo.slice(0, 42)}…` : testo
  return ora && /^\d{2}:\d{2}$/.test(ora) ? `${ora} ${corto}` : corto
}

function apriQuelGiorno(iso, id) {
  vista = "giorno"
  document.querySelectorAll("[data-vista]").forEach((bottone) => {
    bottone.classList.toggle("attivo", bottone.dataset.vista === "giorno")
  })
  if (id) daEvidenziare = id
  vaiAlGiorno(iso)
}

window.albinoApriAppunto = apriQuelGiorno

function disegnaSettimana(lista) {
  const gruppi = appuntiPerGiorno()
  const inizio = lunediDi(giorno)
  const oggiIso = oggi()
  for (let i = 0; i < 7; i++) {
    const iso = sposta(inizio, i)
    const data = new Date(`${iso}T12:00:00`)
    const colonna = document.createElement("section")
    colonna.className = "colonna-giorno"
    if (iso === oggiIso) colonna.classList.add("is-oggi")
    if (iso === giorno) colonna.classList.add("is-scelto")
    const titolo = document.createElement("button")
    titolo.type = "button"
    titolo.className = "titolo-giorno"
    titolo.textContent = `${GIORNI[data.getDay()]} ${data.getDate()}`
    titolo.addEventListener("click", () => apriQuelGiorno(iso))
    colonna.append(titolo)
    const delGiorno = gruppi.get(iso) || []
    if (!delGiorno.length) {
      const vuoto = document.createElement("p")
      vuoto.className = "muted"
      vuoto.textContent = "Nessuno"
      colonna.append(vuoto)
    }
    for (const appunto of delGiorno) {
      const chip = document.createElement("button")
      chip.type = "button"
      chip.className = `chip-appunto${appunto.fatto ? " is-fatto" : ""}`
      chip.textContent = anteprima(appunto)
      chip.addEventListener("click", () => apriQuelGiorno(iso, appunto.id))
      colonna.append(chip)
    }
    lista.append(colonna)
  }
}

function disegnaMese(lista) {
  const nomi = ["Lun", "Mar", "Mer", "Gio", "Ven", "Sab", "Dom"]
  for (const nome of nomi) {
    const etichetta = document.createElement("p")
    etichetta.className = "nome-giorno"
    etichetta.textContent = nome
    lista.append(etichetta)
  }
  const gruppi = appuntiPerGiorno()
  const data = new Date(`${giorno}T12:00:00`)
  const primo = new Date(data.getFullYear(), data.getMonth(), 1)
  const offset = (primo.getDay() + 6) % 7
  const start = new Date(data.getFullYear(), data.getMonth(), 1 - offset)
  const oggiIso = oggi()
  for (let i = 0; i < 42; i++) {
    const cellaData = new Date(start)
    cellaData.setDate(start.getDate() + i)
    const iso = isoDa(cellaData)
    const bottone = document.createElement("button")
    bottone.type = "button"
    bottone.className = "cella-mese"
    if (cellaData.getMonth() !== data.getMonth()) bottone.classList.add("is-altro")
    if (iso === oggiIso) bottone.classList.add("is-oggi")
    if (iso === giorno) bottone.classList.add("is-scelto")
    const numero = document.createElement("strong")
    numero.textContent = String(cellaData.getDate())
    bottone.append(numero)
    const delGiorno = gruppi.get(iso) || []
    for (const appunto of delGiorno.slice(0, 3)) {
      const riga = document.createElement("span")
      riga.className = appunto.fatto ? "is-fatto" : ""
      riga.textContent = anteprima(appunto)
      bottone.append(riga)
    }
    if (delGiorno.length > 3) {
      const altri = document.createElement("span")
      altri.textContent = `+${delGiorno.length - 3}`
      bottone.append(altri)
    }
    bottone.addEventListener("click", () => apriQuelGiorno(iso))
    lista.append(bottone)
  }
}

function rigaAppunto(appunto) {
  const articolo = document.createElement("article")
  articolo.className = `appunto${appunto.fatto ? " is-fatto" : ""}${appunto.evidenzia ? " is-evidenzia" : ""}`
  articolo.dataset.id = appunto.id
  articolo.dataset.mio = mio(appunto) ? "1" : "0"

  const meta = document.createElement("div")
  meta.className = "meta"
  const [classe, testoVis] = etichettaVisibilita(appunto.visibilita)
  const badge = document.createElement("span")
  badge.className = `pill ${classe}`
  badge.textContent = testoVis
  meta.append(badge)
  if (!mio(appunto)) {
    const condiviso = document.createElement("span")
    condiviso.className = "pill condiviso"
    condiviso.textContent = "Condiviso"
    meta.append(condiviso)
  }
  const autore = document.createElement("span")
  autore.className = "autore"
  const destinatari = (appunto.appunti_destinatari || []).map((voce) => nomeDi(voce.utente_id))
  const verso = destinatari.length ? ` · a: ${destinatari.join(", ")}` : ""
  autore.textContent = `Da ${appunto.autore || nomeDi(appunto.utente_id)}${verso}`
  meta.append(autore)
  if (appunto.google_event_id) {
    const sulCalendario = document.createElement("span")
    sulCalendario.className = "pill tutti"
    sulCalendario.textContent = "Su Google"
    meta.append(sulCalendario)
  }

  const fatto = document.createElement("input")
  fatto.type = "checkbox"
  fatto.className = "fatto"
  fatto.checked = appunto.fatto === true
  fatto.disabled = !mio(appunto)
  fatto.title = "Segna come fatto"

  const ora = document.createElement("input")
  ora.type = "time"
  ora.className = "ora"
  ora.value = oraCorta(appunto.ora)
  ora.disabled = !mio(appunto)
  ora.title = "Orario dell'appunto"

  const testo = document.createElement("textarea")
  testo.className = "testo"
  testo.rows = 1
  testo.maxLength = 2000
  testo.value = appunto.testo || ""
  testo.readOnly = !mio(appunto)

  const colonnaEvidenzia = document.createElement("div")
  colonnaEvidenzia.className = "colonna-evidenzia"
  colonnaEvidenzia.title = "Evidenzia questo appunto"
  colonnaEvidenzia.hidden = !conEvidenzia
  const segno = document.createElement("span")
  segno.className = "segna-evidenzia"
  segno.textContent = "!"
  segno.setAttribute("aria-hidden", "true")
  const evidenzia = document.createElement("input")
  evidenzia.type = "checkbox"
  evidenzia.className = "evidenzia"
  evidenzia.checked = appunto.evidenzia === true
  evidenzia.disabled = !mio(appunto) || !conEvidenzia
  evidenzia.setAttribute("aria-label", "Evidenzia")
  colonnaEvidenzia.append(segno, evidenzia)

  const azioni = document.createElement("div")
  azioni.className = "azioni-appunto"
  azioni.append(bottoneAzione("Google Calendar", "google", "secondario"))
  if (mio(appunto)) {
    azioni.append(
      bottoneAzione("Copia", "copia", "secondario"),
      bottoneAzione("Sposta", "sposta", "secondario"),
      bottoneAzione("Elimina", "elimina", "pericolo")
    )
  }

  articolo.append(meta, fatto, ora, testo, colonnaEvidenzia, azioni)
  if (appunto.visibilita === "selezionati" || appunto.visibilita === "tutti") {
    articolo.append(bloccoChat(appunto))
  }
  return articolo
}

const ICONE_AZIONE = {
  google: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="3.5" width="19" height="17" rx="2.5" fill="#fff"/><path fill="#4285F4" d="M5 3.5h7.5V8H2.5V6A2.5 2.5 0 0 1 5 3.5z"/><path fill="#EA4335" d="M12.5 3.5H19a2.5 2.5 0 0 1 2.5 2.5V8h-9V3.5z"/><path fill="#34A853" d="M2.5 16.5V18a2.5 2.5 0 0 0 2.5 2.5H10v-4H2.5z"/><path fill="#FBBC04" d="M14 16.5h7.5V18a2.5 2.5 0 0 1-2.5 2.5H14v-4z"/><circle cx="7" cy="5.7" r="0.7" fill="#fff"/><circle cx="17" cy="5.7" r="0.7" fill="#fff"/><text x="12" y="15" text-anchor="middle" font-size="6.5" font-weight="700" fill="#4285F4" font-family="Arial,sans-serif">31</text></svg>`,
  copia: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5 15V6a2 2 0 0 1 2-2h8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  sposta: `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="6" width="10" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 12h6M18 9l3 3-3 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  elimina: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`
}

function bottoneAzione(etichetta, azione, classe) {
  const bottone = document.createElement("button")
  bottone.type = "button"
  bottone.className = classe
  bottone.dataset.azione = azione
  bottone.title = etichetta
  bottone.setAttribute("aria-label", etichetta)
  const icona = ICONE_AZIONE[azione]
  if (icona) {
    bottone.classList.add("solo-icona")
    bottone.innerHTML = icona
  } else {
    bottone.textContent = etichetta
  }
  return bottone
}

function bloccoChat(appunto) {
  const n = (appunto.appunti_risposte || []).length
  const box = document.createElement("div")
  box.className = "chat"
  const toggle = document.createElement("button")
  toggle.type = "button"
  toggle.className = "chat-toggle"
  toggle.dataset.azione = "chat"
  toggle.textContent = `Risposte (${n})`
  const corpo = document.createElement("div")
  corpo.className = "chat-corpo"
  corpo.hidden = true
  const messaggi = document.createElement("div")
  messaggi.className = "chat-lista"
  const nuova = document.createElement("div")
  nuova.className = "chat-nuova"
  const input = document.createElement("textarea")
  input.className = "chat-input"
  input.rows = 1
  input.maxLength = 2000
  input.placeholder = "Scrivi una risposta…"
  const invia = document.createElement("button")
  invia.type = "button"
  invia.dataset.azione = "rispondi"
  invia.textContent = "Invia"
  nuova.append(input, invia)
  corpo.append(messaggi, nuova)
  box.append(toggle, corpo)
  return box
}

function alClickLista(evento) {
  const articolo = evento.target.closest(".appunto")
  if (!articolo) return
  const azione = evento.target.closest("[data-azione]")?.dataset.azione
  if (azione === "elimina") elimina(articolo)
  if (azione === "google") apriGoogle(articolo)
  if (azione === "copia") copia(articolo)
  if (azione === "sposta") spostaData(articolo)
  if (azione === "chat") apriChat(articolo)
  if (azione === "rispondi") inviaRisposta(articolo)
  if (azione === "togli-risposta") togliRisposta(evento.target.closest("[data-risposta]"), articolo)
}

async function caricaPersone() {
  const { data, error } = await supabase.from("profili").select("id, nome, email").order("nome")
  if (error) {
    console.warn(error)
    return
  }
  persone = data || []
  disegnaDestinatari()
  if (appunti.length) disegnaLista()
}

function disegnaDestinatari() {
  document.querySelectorAll(".destinatari").forEach((lista) => {
    lista.replaceChildren()
    const altri = persone.filter((persona) => persona.id !== sessione.user.id)
    if (!altri.length) {
      const vuoto = document.createElement("p")
      vuoto.className = "muted"
      vuoto.textContent = "Nessun altro utente. Quando un collega entra in Albino, il suo nome compare qui."
      lista.append(vuoto)
      return
    }
    for (const persona of altri) {
      const label = document.createElement("label")
      label.className = "casella"
      const input = document.createElement("input")
      input.type = "checkbox"
      input.value = persona.id
      label.append(input, document.createTextNode(persona.nome || persona.email))
      lista.append(label)
    }
  })
}

function mostraDestinatari() {
  const scelta = document.querySelector('input[name="visibilita"]:checked')?.value
  document.querySelector("#destinatari").hidden = scelta !== "selezionati"
}

function mostraDestinatariAltro() {
  const scelta = document.querySelector('input[name="visibilita-altro"]:checked')?.value
  document.querySelector("#altro-destinatari").hidden = scelta !== "selezionati"
}

function apriAltraData() {
  document.querySelector("#modulo-altro").reset()
  avvisoAltro("")
  mostraDestinatariAltro()
  document.querySelector("#dialogo-nuovo").showModal()
  document.querySelector("#altro-ora").focus()
}

function avvisoAltro(testo, tipo = "errore") {
  const elemento = document.querySelector("#altro-avviso")
  if (!testo) {
    elemento.hidden = true
    elemento.textContent = ""
    return
  }
  elemento.hidden = false
  elemento.className = `avviso ${tipo}`
  elemento.textContent = testo
}

async function prossimoOrdine(data) {
  const { data: righe } = await supabase.from("appunti").select("ordine").eq("data", data)
  const numeri = (righe || []).map((voce) => Number(voce.ordine) || 0)
  return numeri.length ? Math.max(...numeri) + 1 : 1
}

async function creaAppunto({ data, testo, ora, visibilita, destinatari, ordine, evidenzia = false }) {
  const { data: utenteVivo, error: erroreUtente } = await supabase.auth.getUser()
  if (erroreUtente || !utenteVivo.user) throw new Error("La sessione è scaduta. Esci e entra di nuovo.")
  const dati = {
    utente_id: utenteVivo.user.id,
    data,
    testo,
    fatto: false,
    ordine,
    visibilita,
    autore: nomeDi(sessione.user.id)
  }
  if (conOra) dati.ora = ora || null
  if (conEvidenzia) dati.evidenzia = evidenzia === true
  const inserisci = async () => {
    const creato = controlla(await supabase.from("appunti").insert(dati).select("id").single())
    if (destinatari.length) {
      controlla(await supabase.from("appunti_destinatari").insert(
        destinatari.map((utente_id) => ({ appunto_id: creato.id, utente_id }))
      ))
    }
    return creato
  }
  try {
    return await inserisci()
  } catch (errore) {
    const messaggio = errore?.message || ""
    if (!(conOra && /ora/i.test(messaggio))) throw errore
    conOra = false
    delete dati.ora
    const creato = await inserisci()
    creato.senzaOra = true
    return creato
  }
}

function apriVuoto() {
  document.querySelector("#vuoto-apri").hidden = true
  document.querySelector("#vuoto-corpo").hidden = false
  document.querySelector("#nuovo-ora").focus()
  document.querySelector("#modulo-nuovo").scrollIntoView({ block: "nearest" })
}

function chiudiVuoto() {
  document.querySelector("#modulo-nuovo").reset()
  document.querySelector("#vuoto-corpo").hidden = true
  document.querySelector("#vuoto-apri").hidden = false
  mostraDestinatari()
}

function oraCorta(valore) {
  const trovato = String(valore || "").match(/^(\d{2}:\d{2})/)
  return trovato ? trovato[1] : ""
}

function datiRiga(articolo, precedente = {}) {
  return {
    testo: articolo.querySelector(".testo")?.value || precedente.testo,
    ora: oraCorta(articolo.querySelector(".ora")?.value || precedente.ora),
    data: precedente.data || giorno,
    google_event_id: precedente.google_event_id || ""
  }
}

async function salvaIdGoogle(id, eventId) {
  controlla(await supabase.from("appunti").update({ google_event_id: eventId }).eq("id", id))
  const voce = trova(id)
  if (voce) voce.google_event_id = eventId
}

async function apriGoogle(articolo) {
  if (!conGoogle) {
    avviso("In Supabase esegui supabase/appunti-google.sql e premi Run, poi riprova.", "errore")
    return
  }
  if (!idGooglePronto()) {
    avviso("Manca l'ID di Google in js/config.js. Senza quello non posso aggiornare il calendario.", "errore")
    return
  }
  const precedente = trova(articolo.dataset.id) || {}
  const appunto = datiRiga(articolo, precedente)
  try {
    avviso(appunto.google_event_id ? "Aggiorno Google Calendar…" : "Metto l'appunto su Google Calendar…", "info")
    const idEvento = await mettiSuGoogle(appunto)
    if (!appunto.google_event_id) await salvaIdGoogle(articolo.dataset.id, idEvento)
    await caricaGiorno()
    avviso(appunto.google_event_id ? "Calendario aggiornato" : "Messo su Google Calendar. Se lo modifichi o lo elimini, si aggiorna anche lì.", "ok")
  } catch (errore) {
    avviso(errore?.message || spiegaErrore(errore), "errore")
  }
}

async function sincronizzaGoogle(appunto) {
  if (!appunto?.google_event_id || !conGoogle || !idGooglePronto()) return ""
  try {
    await aggiornaSuGoogle(appunto)
    return " Calendario aggiornato."
  } catch (errore) {
    if (errore?.mancante) {
      await salvaIdGoogle(appunto.id, null)
      return " Su Google l'evento non c'era più: l'ho scollegato."
    }
    return ` Il calendario non si è aggiornato: ${errore?.message || "errore"}.`
  }
}

async function salvaNuovo(evento) {
  evento.preventDefault()
  const testo = document.querySelector("#nuovo-testo").value.trim()
  if (!testo) return
  const visibilita = document.querySelector('input[name="visibilita"]:checked')?.value || "privato"
  const destinatari = visibilita === "selezionati"
    ? [...document.querySelectorAll("#destinatari-lista input:checked")].map((input) => input.value)
    : []
  if (visibilita === "selezionati" && !destinatari.length) {
    avviso("Scegli almeno una persona, oppure «Solo io» o «Tutti».", "errore")
    return
  }
  const ora = oraCorta(document.querySelector("#nuovo-ora").value)
  const ordini = appunti.map((voce) => Number(voce.ordine) || 0)
  const ordine = ordini.length ? Math.max(...ordini) + 1 : 1
  try {
    const creato = await creaAppunto({ data: giorno, testo, ora, visibilita, destinatari, ordine })
    chiudiVuoto()
    await caricaGiorno()
    avviso(creato.senzaOra ? "Appunto salvato. L'orario si attiva dopo supabase/appunti-ora.sql." : "Appunto aggiunto", creato.senzaOra ? "info" : "ok")
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

async function salvaAltraData(evento) {
  evento.preventDefault()
  const data = document.querySelector("#altro-data").value
  const testo = document.querySelector("#altro-testo").value.trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || !testo) return
  const visibilita = document.querySelector('input[name="visibilita-altro"]:checked')?.value || "privato"
  const destinatari = visibilita === "selezionati"
    ? [...document.querySelectorAll("#altro-destinatari-lista input:checked")].map((input) => input.value)
    : []
  if (visibilita === "selezionati" && !destinatari.length) {
    avvisoAltro("Scegli almeno una persona, oppure «Solo io» o «Tutti».")
    return
  }
  const ora = oraCorta(document.querySelector("#altro-ora").value)
  try {
    avvisoAltro("")
    const ordine = await prossimoOrdine(data)
    const evidenzia = document.querySelector("#altro-evidenzia").checked
    const creato = await creaAppunto({ data, testo, ora, visibilita, destinatari, ordine, evidenzia })
    document.querySelector("#dialogo-nuovo").close()
    const { da, a } = periodoVista()
    if (data >= da && data <= a) await caricaGiorno()
    avviso(creato.senzaOra ? "Appunto salvato. L'orario si attiva dopo supabase/appunti-ora.sql." : "Appunto aggiunto", creato.senzaOra ? "info" : "ok")
  } catch (errore) {
    avvisoAltro(spiegaErrore(errore))
  }
}

function trova(id) {
  return appunti.find((voce) => voce.id === id)
}

async function salvaRiga(articolo) {
  if (!articolo || articolo.dataset.mio !== "1") return
  const id = articolo.dataset.id
  const precedente = trova(id)
  if (!precedente || inSalvataggio.has(id)) return
  const testo = articolo.querySelector(".testo").value.trim()
  const fatto = articolo.querySelector(".fatto").checked
  const evidenzia = articolo.querySelector(".evidenzia")?.checked === true
  const ora = oraCorta(articolo.querySelector(".ora")?.value)
  const oraPrima = oraCorta(precedente.ora)
  const evidenziaPrima = precedente.evidenzia === true
  if (testo === (precedente.testo || "").trim() && fatto === (precedente.fatto === true) && ora === oraPrima && evidenzia === evidenziaPrima) return
  if (!testo) {
    avviso("Il testo non può essere vuoto.", "errore")
    articolo.querySelector(".testo").value = precedente.testo || ""
    return
  }
  inSalvataggio.add(id)
  try {
    const dati = {
      testo,
      fatto,
      aggiornato_il: new Date().toISOString()
    }
    if (conOra) dati.ora = ora || null
    if (conEvidenzia) dati.evidenzia = evidenzia
    controlla(await supabase.from("appunti").update(dati).eq("id", id))
    const testoCambiato = testo !== (precedente.testo || "").trim()
    const oraCambiata = ora !== oraPrima
    precedente.testo = testo
    precedente.fatto = fatto
    precedente.evidenzia = evidenzia
    precedente.ora = ora || null
    articolo.classList.toggle("is-fatto", fatto)
    articolo.classList.toggle("is-evidenzia", evidenzia)
    aggiornaBadgeAgenda()
    let extra = ""
    if (testoCambiato || oraCambiata) extra = await sincronizzaGoogle(precedente)
    avviso(`Appunto aggiornato.${extra}`, extra.startsWith(" Il calendario") ? "errore" : "ok")
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  } finally {
    inSalvataggio.delete(id)
  }
}

async function elimina(articolo) {
  if (articolo.dataset.mio !== "1") return
  const precedente = trova(articolo.dataset.id)
  const sulCalendario = Boolean(precedente?.google_event_id)
  const domanda = sulCalendario
    ? "Eliminare questo appunto? Lo tolgo anche da Google Calendar."
    : "Eliminare questo appunto? Non si può annullare."
  if (!await chiedi(domanda)) return
  try {
    if (sulCalendario) {
      try {
        await togliDaGoogle(precedente.google_event_id)
      } catch (errore) {
        avviso(`L'appunto è ancora qui. Non sono riuscito a toglierlo da Google: ${errore?.message || spiegaErrore(errore)}`, "errore")
        return
      }
    }
    controlla(await supabase.from("appunti").delete().eq("id", articolo.dataset.id))
    await caricaGiorno()
    avviso(sulCalendario ? "Appunto eliminato anche da Google Calendar" : "Appunto eliminato", "ok")
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

function chiediData(titolo, iniziale) {
  const dialogo = document.querySelector("#dialogo-data")
  const modulo = document.querySelector("#modulo-data")
  document.querySelector("#data-titolo").textContent = titolo
  document.querySelector("#data-scelta").value = iniziale || giorno
  let scelto = null
  dialogo.showModal()
  return new Promise((resolve) => {
    const suOk = (evento) => {
      evento.preventDefault()
      const valore = document.querySelector("#data-scelta").value
      scelto = /^\d{4}-\d{2}-\d{2}$/.test(valore) ? valore : null
      dialogo.close()
    }
    const suChiudi = () => {
      modulo.removeEventListener("submit", suOk)
      dialogo.removeEventListener("close", suChiudi)
      resolve(scelto)
    }
    modulo.addEventListener("submit", suOk)
    dialogo.addEventListener("close", suChiudi)
  })
}

async function copia(articolo) {
  const precedente = trova(articolo.dataset.id)
  if (!precedente) return
  const nuovaData = await chiediData("Copia appunto su un altro giorno", giorno)
  if (!nuovaData) return
  try {
    const datiCopia = {
      utente_id: sessione.user.id,
      data: nuovaData,
      testo: articolo.querySelector(".testo").value.trim() || precedente.testo,
      fatto: false,
      ordine: precedente.ordine || 1,
      visibilita: precedente.visibilita,
      autore: precedente.autore || nomeDi(sessione.user.id)
    }
    if (conOra) datiCopia.ora = oraCorta(articolo.querySelector(".ora")?.value) || oraCorta(precedente.ora) || null
    const creato = controlla(await supabase.from("appunti").insert(datiCopia).select("id").single())
    const destinatari = (precedente.appunti_destinatari || []).map((voce) => voce.utente_id)
    if (precedente.visibilita === "selezionati" && destinatari.length) {
      controlla(await supabase.from("appunti_destinatari").insert(
        destinatari.map((utente_id) => ({ appunto_id: creato.id, utente_id }))
      ))
    }
    if (await chiedi(`Appunto copiato sul ${dataIt(nuovaData)}. Aprire quel giorno?`)) {
      await vaiAlGiorno(nuovaData)
    }
    avviso("Appunto copiato", "ok")
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

async function spostaData(articolo) {
  const nuovaData = await chiediData("Cambia data dell'appunto", giorno)
  if (!nuovaData || nuovaData === giorno) return
  try {
    const precedente = trova(articolo.dataset.id) || {}
    controlla(await supabase.from("appunti").update({
      data: nuovaData,
      aggiornato_il: new Date().toISOString()
    }).eq("id", articolo.dataset.id))
    const extra = await sincronizzaGoogle({ ...precedente, ...datiRiga(articolo, precedente), data: nuovaData, id: articolo.dataset.id })
    if (await chiedi(`Appunto spostato al ${dataIt(nuovaData)}.${extra} Aprire quel giorno?`)) {
      await vaiAlGiorno(nuovaData)
    } else {
      await caricaGiorno()
    }
    avviso("Appunto spostato", "ok")
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

async function apriChat(articolo) {
  const corpo = articolo.querySelector(".chat-corpo")
  corpo.hidden = !corpo.hidden
  if (!corpo.hidden) await caricaRisposte(articolo)
}

async function caricaRisposte(articolo) {
  const lista = articolo.querySelector(".chat-lista")
  const { data, error } = await supabase
    .from("appunti_risposte")
    .select("id, utente_id, autore, testo, creato_il")
    .eq("appunto_id", articolo.dataset.id)
    .order("creato_il")
  if (error) {
    avviso(spiegaErrore(error), "errore")
    return
  }
  const risposte = data || []
  const toggle = articolo.querySelector(".chat-toggle")
  toggle.textContent = `Risposte (${risposte.length})`
  const appunto = trova(articolo.dataset.id)
  if (appunto) appunto.appunti_risposte = risposte.map((voce) => ({ id: voce.id }))
  lista.replaceChildren()
  if (!risposte.length) {
    const vuoto = document.createElement("p")
    vuoto.className = "muted"
    vuoto.textContent = "Nessuna risposta ancora."
    lista.append(vuoto)
    return
  }
  const sonoAutore = articolo.dataset.mio === "1"
  for (const risposta of risposte) {
    const msg = document.createElement("div")
    msg.className = "chat-msg"
    msg.dataset.risposta = risposta.id
    const testa = document.createElement("div")
    testa.className = "chat-testa"
    const chi = document.createElement("strong")
    chi.textContent = risposta.autore || nomeDi(risposta.utente_id)
    const quando = document.createElement("span")
    quando.textContent = new Date(risposta.creato_il).toLocaleString("it-IT", {
      day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit"
    })
    testa.append(chi, quando)
    if (risposta.utente_id === sessione.user.id || sonoAutore) {
      const togli = document.createElement("button")
      togli.type = "button"
      togli.className = "secondario"
      togli.dataset.azione = "togli-risposta"
      togli.textContent = "Elimina"
      testa.append(togli)
    }
    const corpo = document.createElement("div")
    corpo.textContent = risposta.testo || ""
    msg.append(testa, corpo)
    lista.append(msg)
  }
}

async function inviaRisposta(articolo) {
  const input = articolo.querySelector(".chat-input")
  const testo = input.value.trim()
  if (!testo) return
  try {
    controlla(await supabase.from("appunti_risposte").insert({
      appunto_id: articolo.dataset.id,
      utente_id: sessione.user.id,
      autore: nomeDi(sessione.user.id),
      testo
    }))
    input.value = ""
    await caricaRisposte(articolo)
    avviso("Risposta inviata", "ok")
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

async function togliRisposta(msg, articolo) {
  if (!msg || !await chiedi("Eliminare questa risposta?")) return
  try {
    controlla(await supabase.from("appunti_risposte").delete().eq("id", msg.dataset.risposta))
    await caricaRisposte(articolo)
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

async function cerca(evento) {
  evento.preventDefault()
  const testo = document.querySelector("#cerca-testo").value.trim()
  const esatto = document.querySelector('input[name="modo"]:checked')?.value === "esatto"
  if (esatto ? !testo : testo.length < 2) {
    avviso(esatto ? "Scrivi il testo esatto dell'appunto." : "Scrivi almeno 2 lettere.", "errore")
    return
  }
  const sicuro = testo.replace(/[%_]/g, "")
  const { data, error } = await supabase
    .from("appunti")
    .select("id, data, testo, visibilita, autore")
    .ilike("testo", `%${sicuro}%`)
    .order("data", { ascending: false })
    .limit(40)
  if (error) {
    avviso(spiegaErrore(error), "errore")
    return
  }
  let trovati = data || []
  if (esatto) {
    const atteso = testo.toLocaleLowerCase("it-IT")
    trovati = trovati.filter((voce) => voce.testo.trim().toLocaleLowerCase("it-IT") === atteso)
  }
  const box = document.querySelector("#risultati")
  box.hidden = false
  box.replaceChildren()
  if (!trovati.length) {
    const vuoto = document.createElement("p")
    vuoto.className = "muted"
    vuoto.textContent = "Nessun appunto trovato tra i tuoi e quelli condivisi con te."
    box.append(vuoto)
    return
  }
  for (const voce of trovati) {
    const bottone = document.createElement("button")
    bottone.type = "button"
    const anteprima = voce.testo.length > 80 ? `${voce.testo.slice(0, 80)}…` : voce.testo
    bottone.textContent = `${dataIt(voce.data)} · ${anteprima}`
    bottone.addEventListener("click", () => {
      daEvidenziare = voce.id
      document.querySelector("#dialogo-cerca").close()
      vaiAlGiorno(String(voce.data).slice(0, 10))
    })
    box.append(bottone)
  }
}

function toggleCalendario() {
  if (calendarioAperto) chiudiCalendario()
  else apriCalendario()
}

function apriCalendario() {
  const data = new Date(`${giorno}T12:00:00`)
  meseVista = { anno: data.getFullYear(), mese: data.getMonth() }
  calendarioAperto = true
  document.querySelector("#calendario").hidden = false
  disegnaCalendario()
}

function chiudiCalendario() {
  calendarioAperto = false
  document.querySelector("#calendario").hidden = true
}

async function cambiaMese(delta) {
  const data = new Date(meseVista.anno, meseVista.mese + delta, 1)
  meseVista = { anno: data.getFullYear(), mese: data.getMonth() }
  await disegnaCalendario()
}

async function disegnaCalendario() {
  document.querySelector("#cal-mese").textContent = `${MESI[meseVista.mese]} ${meseVista.anno}`
  const da = `${meseVista.anno}-${String(meseVista.mese + 1).padStart(2, "0")}-01`
  const ultimo = new Date(meseVista.anno, meseVista.mese + 1, 0).getDate()
  const a = `${meseVista.anno}-${String(meseVista.mese + 1).padStart(2, "0")}-${String(ultimo).padStart(2, "0")}`
  giorniConAppunto = new Set()
  giorniConEvidenzia = new Set()
  const campi = conEvidenzia ? "data, evidenzia" : "data"
  let { data, error } = await supabase.from("appunti").select(campi).gte("data", da).lte("data", a)
  if (error && conEvidenzia && /evidenzia/i.test(error.message || "")) {
    conEvidenzia = false
    ;({ data } = await supabase.from("appunti").select("data").gte("data", da).lte("data", a))
  }
  for (const voce of data || []) {
    const iso = String(voce.data).slice(0, 10)
    giorniConAppunto.add(iso)
    if (voce.evidenzia === true) giorniConEvidenzia.add(iso)
  }

  const griglia = document.querySelector("#cal-griglia")
  griglia.replaceChildren()
  const primo = new Date(meseVista.anno, meseVista.mese, 1)
  const offset = (primo.getDay() + 6) % 7
  const start = new Date(meseVista.anno, meseVista.mese, 1 - offset)
  const oggiIso = oggi()
  for (let i = 0; i < 42; i++) {
    const cella = new Date(start)
    cella.setDate(start.getDate() + i)
    const iso = `${cella.getFullYear()}-${String(cella.getMonth() + 1).padStart(2, "0")}-${String(cella.getDate()).padStart(2, "0")}`
    const bottone = document.createElement("button")
    bottone.type = "button"
    bottone.className = "cal-giorno"
    bottone.dataset.data = iso
    bottone.textContent = String(cella.getDate())
    if (cella.getMonth() !== meseVista.mese) bottone.classList.add("is-altro-mese")
    if (giorniConAppunto.has(iso)) bottone.classList.add("has-appunto")
    if (giorniConEvidenzia.has(iso)) bottone.classList.add("has-evidenzia")
    if (iso === oggiIso) bottone.classList.add("is-oggi")
    if (iso === giorno) bottone.classList.add("is-selezionato")
    griglia.append(bottone)
  }
}
