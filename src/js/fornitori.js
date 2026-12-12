// Pagina Fornitori: elenco a tutto schermo. Il modulo si apre nel riquadro.
import {
  avviso, bottone, cellaFiltro, cercaCon, chiedi, collegamento, contesto, controlla, entra, indirizzo, invioNonChiude,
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
  let elenco = []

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
  invioNonChiude(form)
  cerca.addEventListener("input", () => {
    aggiornaContesto()
    disegna(filtra(cerca.value))
  })
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("fornitori").select("*").order("nome")) || []
      aggiornaContesto()
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function aggiornaContesto() {
    if (!cerca.value.trim()) {
      contesto("")
      return
    }
    contesto("Elenco filtrato", "fornitori.html")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((fornitore) => {
      return `${fornitore.nome} ${fornitore.citta || ""} ${fornitore.telefono || ""} ${fornitore.email || ""}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 5, elenco.length
        ? "Nessun fornitore corrisponde alla ricerca."
        : "Nessun fornitore ancora. Si aggiungono da Registra acquisto nel Magazzino.")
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
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      tr.append(
        cellaFiltro(fornitore.nome, filtraTesto, attivo(fornitore.nome)),
        cellaFiltro(fornitore.telefono, filtraTesto, attivo(fornitore.telefono)),
        cellaFiltro(fornitore.email, filtraTesto, attivo(fornitore.email)),
        cellaFiltro(fornitore.citta, filtraTesto, attivo(fornitore.citta)),
        azioni
      )
      corpo.append(tr)
    }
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
    titoloForm.textContent = "Modifica fornitore"
    salvaBottone.textContent = "Aggiorna"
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
    if (!campoId.value) return
    salvaBottone.disabled = true
    try {
      controlla(await supabase.from("fornitori").update(dati).eq("id", campoId.value))
      avviso("Fornitore aggiornato.")
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

  async function elimina(fornitore) {
    if (!await chiedi(`Eliminare ${fornitore.nome}? Se ha dei prodotti, eliminali prima.`)) return
    try {
      controlla(await supabase.from("fornitori").delete().eq("id", fornitore.id))
      avviso("Fornitore eliminato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
