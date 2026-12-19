// Nel programma Windows, all'avvio, chiede se c'è una versione nuova.
// Non installa da sola: l'utente sceglie Aggiorna oppure Posticipa.
// Sul sito del telefono non fa nulla.
import { avviso } from "./comune.js?v=11"

export function preparaAggiornamenti() {
  const tauri = window.__TAURI__
  if (!tauri?.core?.invoke || !tauri.core.Channel) return
  controlla(tauri)
}

async function controlla(tauri) {
  try {
    const novita = await tauri.core.invoke("plugin:updater|check")
    if (!novita) return
    mostra(tauri, novita)
  } catch {
    // Se GitHub non risponde, il programma si apre lo stesso.
  }
}

function mostra(tauri, novita) {
  avviso("È disponibile un aggiornamento.")
  const modale = document.createElement("dialog")
  modale.id = "modale-aggiornamento"
  const corpo = document.createElement("div")
  corpo.className = "corpo"
  const titolo = document.createElement("h2")
  titolo.textContent = "È disponibile un aggiornamento"
  const versione = document.createElement("p")
  versione.textContent = `Passi dalla versione ${novita.currentVersion} alla ${novita.version}.`
  const riepilogo = document.createElement("p")
  riepilogo.className = "riepilogo"
  const note = String(novita.body || "").trim()
  riepilogo.textContent = note || "Non ci sono note scritte per questa versione."
  const esito = document.createElement("p")
  esito.className = "avviso errore"
  esito.hidden = true
  const azioni = document.createElement("div")
  azioni.className = "azioni"
  const aggiorna = document.createElement("button")
  aggiorna.type = "button"
  aggiorna.textContent = "Aggiorna"
  const posticipa = document.createElement("button")
  posticipa.type = "button"
  posticipa.className = "secondario"
  posticipa.textContent = "Posticipa"
  azioni.append(aggiorna, posticipa)
  corpo.append(titolo, versione, riepilogo, esito, azioni)
  modale.append(corpo)
  document.body.append(modale)

  function chiudi() {
    avviso("")
    modale.close()
    modale.remove()
  }

  posticipa.addEventListener("click", chiudi)
  modale.addEventListener("cancel", (evento) => {
    evento.preventDefault()
    chiudi()
  })
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) chiudi()
  })
  aggiorna.addEventListener("click", () => installa(tauri, novita, aggiorna, posticipa, esito))
  modale.showModal()
}

async function installa(tauri, novita, aggiorna, posticipa, esito) {
  aggiorna.disabled = true
  posticipa.disabled = true
  esito.hidden = true
  avviso("Installo l'aggiornamento. Il programma si chiuderà e si riaprirà.")
  try {
    const canale = new tauri.core.Channel()
    await tauri.core.invoke("plugin:updater|download_and_install", {
      onEvent: canale,
      rid: novita.rid
    })
    await tauri.core.invoke("plugin:process|restart")
  } catch (errore) {
    aggiorna.disabled = false
    posticipa.disabled = false
    esito.hidden = false
    esito.textContent = errore?.message || "Non sono riuscito a installare l'aggiornamento."
    avviso("Non sono riuscito a installare l'aggiornamento.", "errore")
  }
}
