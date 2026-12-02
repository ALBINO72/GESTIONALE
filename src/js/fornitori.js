// Pagina Fornitori: elenco a tutto schermo. Il modulo si apre nel riquadro.
import {
  avviso, bottone, cella, chiedi, collegamento, controlla, entra, indirizzo,
  rigaVuota, spiegaErrore, supabase, vuoto
} from "./comune.js"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const scheda = document.querySelector("#scheda")
  const corpo = document.querySelector("#righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = form.querySelector("button[type=submit]")
  const bottoneNuovo = document.querySelector("#nuovo")
  let elenco = []

  bottoneNuovo.hidden = false
  bottoneNuovo.addEventListener("click", apriNuovo)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#chiudi-scheda").addEventListener("click", () => scheda.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  scheda.addEventListener("click", (evento) => {
    if (evento.target === scheda) scheda.close()
  })
  modale.addEventListener("close", () => {
    pulisci()
    carica()
  })
  form.addEventListener("submit", salva)
  cerca.addEventListener("input", () => disegna(filtra(cerca.value)))
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("fornitori").select("*").order("nome")) || []
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((fornitore) => `${fornitore.nome} ${fornitore.citta || ""}`.toLowerCase().includes(ago))
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 5, elenco.length
        ? "Nessun fornitore corrisponde alla ricerca."
        : "Nessun fornitore ancora. Premi Nuovo per aggiungerne uno.")
      return
    }
    corpo.replaceChildren()
    for (const fornitore of righe) {
      const tr = document.createElement("tr")
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        bottone("Visualizza", () => visualizza(fornitore)),
        bottone("Modifica", () => compila(fornitore)),
        collegamento("Prodotti", indirizzo("prodotti.html", { fornitore: fornitore.id })),
        bottone("Elimina", () => elimina(fornitore), "pericolo")
      )
      tr.append(
        cella(fornitore.nome),
        cella(fornitore.telefono),
        cella(fornitore.email),
        cella(fornitore.citta),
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

  function visualizza(fornitore) {
    document.querySelector("#scheda-titolo").textContent = fornitore.nome || "Fornitore"
    const dati = document.querySelector("#scheda-dati")
    dati.replaceChildren()
    voce(dati, "Nome", fornitore.nome)
    voce(dati, "Partita IVA", fornitore.partita_iva)
    voce(dati, "Telefono", fornitore.telefono)
    voce(dati, "Email", fornitore.email)
    voce(dati, "Indirizzo", fornitore.indirizzo)
    voce(dati, "Città", fornitore.citta)
    voce(dati, "Note", fornitore.note)
    scheda.showModal()
  }

  function voce(dati, etichetta, valore) {
    const titolo = document.createElement("dt")
    titolo.textContent = etichetta
    const testo = document.createElement("dd")
    testo.textContent = valore || "—"
    dati.append(titolo, testo)
  }

  function compila(fornitore) {
    campoId.value = fornitore.id
    form.nome.value = fornitore.nome || ""
    form.partita_iva.value = fornitore.partita_iva || ""
    form.telefono.value = fornitore.telefono || ""
    form.email.value = fornitore.email || ""
    form.indirizzo.value = fornitore.indirizzo || ""
    form.citta.value = fornitore.citta || ""
    form.note.value = fornitore.note || ""
    titoloForm.textContent = "Modifica fornitore"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.nome.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    titoloForm.textContent = "Nuovo fornitore"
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
      partita_iva: vuoto(form.partita_iva.value),
      telefono: vuoto(form.telefono.value),
      email: vuoto(form.email.value),
      indirizzo: vuoto(form.indirizzo.value),
      citta: vuoto(form.citta.value),
      note: vuoto(form.note.value)
    }
    salvaBottone.disabled = true
    try {
      if (campoId.value) {
        controlla(await supabase.from("fornitori").update(dati).eq("id", campoId.value))
        avviso("Fornitore aggiornato.")
      } else {
        controlla(await supabase.from("fornitori").insert(dati))
        avviso("Fornitore salvato.")
      }
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

  async function elimina(fornitore) {
    if (!chiedi(`Eliminare ${fornitore.nome}? Se ha dei prodotti, eliminali prima.`)) return
    try {
      controlla(await supabase.from("fornitori").delete().eq("id", fornitore.id))
      avviso("Fornitore eliminato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
