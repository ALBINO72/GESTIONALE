// Pagina Clienti: legge e scrive la tabella clienti.
import {
  avviso, bottone, cella, chiedi, collegamento, contesto, controlla, entra, indirizzo,
  parametro, rigaVuota, spiegaErrore, supabase, vuoto
} from "./comune.js"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const corpo = document.querySelector("#righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = form.querySelector("button[type=submit]")
  const bottoneNuovo = document.querySelector("#nuovo")
  const filtroTipo = parametro("tipo")
  let elenco = []

  bottoneNuovo.hidden = false
  bottoneNuovo.addEventListener("click", apriNuovo)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  modale.addEventListener("close", () => {
    pulisci()
    carica()
  })
  form.addEventListener("submit", salva)
  cerca.addEventListener("input", () => disegna(filtra(cerca.value)))
  if (filtroTipo === "privato" || filtroTipo === "azienda") {
    const titolo = document.querySelector("h1")
    titolo.textContent = filtroTipo === "azienda" ? "Clienti azienda" : "Clienti privati"
    document.title = `${titolo.textContent} · Albino`
    contesto(filtroTipo === "azienda" ? "Solo le aziende" : "Solo i privati", "clienti.html")
  }
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("clienti").select("*").order("nome")) || []
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    return elenco.filter((cliente) => {
      if (filtroTipo === "azienda" && cliente.tipo !== "azienda") return false
      if (filtroTipo === "privato" && cliente.tipo === "azienda") return false
      if (!ago) return true
      return [cliente.nome, cliente.citta, cliente.telefono, cliente.email]
        .join(" ")
        .toLowerCase()
        .includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 5, elenco.length
        ? "Nessun cliente corrisponde alla ricerca."
        : "Nessun cliente ancora. Premi Nuovo per aggiungerne uno.")
      return
    }
    corpo.replaceChildren()
    for (const cliente of righe) {
      const tr = document.createElement("tr")
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        bottone("Modifica", () => compila(cliente)),
        collegamento("Cantieri", `cantieri.html?cliente=${cliente.id}#cliente=${cliente.id}`),
        collegamento("Preventivi", indirizzo("offerte.html", { cliente: cliente.id })),
        bottone("Elimina", () => elimina(cliente), "pericolo")
      )
      tr.append(
        cella(cliente.nome),
        cella(cliente.tipo === "azienda" ? "Azienda" : "Privato"),
        cella(cliente.telefono),
        cella(cliente.citta),
        azioni
      )
      corpo.append(tr)
    }
  }

  function apriNuovo() {
    pulisci()
    modale.showModal()
    form.nome.focus()
  }

  function compila(cliente) {
    campoId.value = cliente.id
    form.nome.value = cliente.nome || ""
    form.tipo.value = cliente.tipo || "privato"
    form.codice_fiscale.value = cliente.codice_fiscale || ""
    form.partita_iva.value = cliente.partita_iva || ""
    form.telefono.value = cliente.telefono || ""
    form.email.value = cliente.email || ""
    form.indirizzo.value = cliente.indirizzo || ""
    form.cap.value = cliente.cap || ""
    form.citta.value = cliente.citta || ""
    form.note.value = cliente.note || ""
    titoloForm.textContent = "Modifica cliente"
    salvaBottone.textContent = "Aggiorna"
    modale.showModal()
    form.nome.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    titoloForm.textContent = "Nuovo cliente"
    salvaBottone.textContent = "Salva"
    avvisoModale("")
  }

  function avvisoModale(testo, tipo = "errore") {
    const elemento = document.querySelector("#avviso-modale")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = `avviso ${tipo}`
    elemento.textContent = testo
  }

  async function salva(evento) {
    evento.preventDefault()
    const dati = {
      nome: form.nome.value.trim(),
      tipo: form.tipo.value,
      codice_fiscale: vuoto(form.codice_fiscale.value),
      partita_iva: vuoto(form.partita_iva.value),
      telefono: vuoto(form.telefono.value),
      email: vuoto(form.email.value),
      indirizzo: vuoto(form.indirizzo.value),
      cap: vuoto(form.cap.value),
      citta: vuoto(form.citta.value),
      note: vuoto(form.note.value)
    }
    salvaBottone.disabled = true
    try {
      if (campoId.value) {
        controlla(await supabase.from("clienti").update(dati).eq("id", campoId.value))
        avviso("Cliente aggiornato.")
      } else {
        controlla(await supabase.from("clienti").insert(dati))
        avviso("Cliente salvato.")
      }
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

  async function elimina(cliente) {
    if (!chiedi(`Eliminare ${cliente.nome}? I cantieri collegati vengono eliminati. Se c'è una fattura, l'operazione viene rifiutata.`)) return
    try {
      controlla(await supabase.from("clienti").delete().eq("id", cliente.id))
      avviso("Cliente eliminato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
