// Catalogo prodotti a tutto schermo. Il prezzo salvato qui è il listino.
import {
  avviso, bottone, cellaFiltro, cercaCon, chiedi, collegaCategoria, contesto, controlla, entra, euro, invioNonChiude, leggiAnno, parametro,
  riempiCategorie, riempiSelect, rigaVuota, spiegaErrore, supabase, uno, vuoto
} from "./comune.js"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const corpo = document.querySelector("#righe")
  const campoId = document.querySelector("#id")
  const titoloForm = document.querySelector("#titolo-form")
  const titoloPagina = document.querySelector("h1")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = form.querySelector("button[type=submit]")
  const filtroFornitore = parametro("fornitore")
  let elenco = []
  let schede = []
  let fornitori = []
  let puoSalvare = true
  const categoria = collegaCategoria(document.querySelector("#categoria-scelta"))

  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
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
  await prepara()

  async function prepara() {
    try {
      fornitori = controlla(await supabase.from("fornitori").select("id, nome").order("nome")) || []
      riempiSelect(form.fornitore_id, fornitori, (fornitore) => fornitore.nome, filtroFornitore)
      if (!fornitori.length) {
        puoSalvare = false
        salvaBottone.disabled = true
        avviso("Prima inserisci un fornitore.", "info")
      }
      const fornitore = fornitori.find((voce) => voce.id === filtroFornitore)
      const torna = document.querySelector("#torna-fornitori")
      if (filtroFornitore) {
        titoloPagina.textContent = fornitore ? `Prodotti di ${fornitore.nome}` : "Prodotti del fornitore"
        document.title = `${titoloPagina.textContent} · Albino`
        if (torna) torna.hidden = false
      } else if (torna) {
        torna.hidden = true
      }
      aggiornaContesto()
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      let query = supabase.from("prodotti").select("*, fornitori(nome)").order("descrizione")
      if (filtroFornitore) query = query.eq("fornitore_id", filtroFornitore)
      elenco = controlla(await query) || []
      schede = controlla(await supabase.from("prodotti").select("categoria")) || []
      riempiCategorie(document.querySelector("#categoria-scelta"), schede)
      aggiornaContesto()
      disegna(filtra(cerca.value))
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function aggiornaContesto() {
    if (cerca.value.trim()) {
      contesto("Elenco filtrato", "prodotti.html")
      return
    }
    if (filtroFornitore) {
      contesto("Solo i prodotti di questo fornitore", "prodotti.html")
      return
    }
    contesto("")
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    if (!ago) return elenco
    return elenco.filter((prodotto) => {
      const fornitore = uno(prodotto.fornitori)
      return `${prodotto.codice || ""} ${prodotto.descrizione} ${prodotto.categoria || ""} ${prodotto.serie || ""} ${prodotto.anno ?? ""} ${fornitore?.nome || ""} ${euro(prodotto.prezzo)}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 8, elenco.length
        ? "Nessun prodotto corrisponde alla ricerca."
        : "Nessun prodotto ancora. Si aggiungono dal Magazzino.")
      return
    }
    corpo.replaceChildren()
    for (const prodotto of righe) {
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const fornitore = uno(prodotto.fornitori)?.nome
      const prezzo = euro(prodotto.prezzo)
      const descrizione = cellaFiltro(prodotto.descrizione, filtraTesto, attivo(prodotto.descrizione))
      if (!prodotto.attivo) {
        const spento = document.createElement("span")
        spento.className = "pill"
        spento.textContent = " Non in uso"
        descrizione.append(spento)
      }
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        bottone("Modifica", () => compila(prodotto)),
        bottone("Elimina", () => elimina(prodotto), "pericolo")
      )
      tr.append(
        cellaFiltro(prodotto.codice, filtraTesto, attivo(prodotto.codice)),
        descrizione,
        cellaFiltro(prodotto.categoria, filtraTesto, attivo(prodotto.categoria)),
        cellaFiltro(prodotto.serie, filtraTesto, attivo(prodotto.serie)),
        cellaFiltro(prodotto.anno, filtraTesto, attivo(prodotto.anno)),
        cellaFiltro(fornitore, filtraTesto, attivo(fornitore)),
        cellaFiltro(prezzo, filtraTesto, attivo(prezzo)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function compila(prodotto) {
    campoId.value = prodotto.id
    form.fornitore_id.value = prodotto.fornitore_id
    form.codice.value = prodotto.codice || ""
    riempiCategorie(document.querySelector("#categoria-scelta"), schede, prodotto.categoria)
    categoria.mostra(prodotto.categoria)
    form.serie.value = prodotto.serie || ""
    form.anno.value = prodotto.anno ?? ""
    form.descrizione.value = prodotto.descrizione || ""
    form.unita_misura.value = prodotto.unita_misura || "pz"
    form.prezzo.value = Number(prodotto.prezzo || 0)
    form.maggiorazione.value = Number(prodotto.maggiorazione || 0)
    form.giacenza_minima.value = Number(prodotto.giacenza_minima ?? 5)
    form.note.value = prodotto.note || ""
    form.attivo.checked = Boolean(prodotto.attivo)
    titoloForm.textContent = "Modifica prodotto"
    salvaBottone.textContent = "Aggiorna"
    avvisoModale("")
    modale.showModal()
    form.descrizione.focus()
  }

  function pulisci() {
    campoId.value = ""
    form.reset()
    form.attivo.checked = true
    form.prezzo.value = "0"
    form.maggiorazione.value = "0"
    form.giacenza_minima.value = "5"
    if (filtroFornitore) form.fornitore_id.value = filtroFornitore
    categoria.aggiorna()
    titoloForm.textContent = "Nuovo prodotto"
    salvaBottone.textContent = "Salva"
    salvaBottone.disabled = !puoSalvare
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
    if (!fornitori.length) {
      avvisoModale("Prima inserisci un fornitore.", "info")
      return
    }
    const anno = leggiAnno(form.anno.value)
    if (anno === undefined) {
      avvisoModale("L'anno va lasciato vuoto, oppure è un numero fra 1900 e 2100.")
      return
    }
    const dati = {
      fornitore_id: form.fornitore_id.value,
      codice: vuoto(form.codice.value),
      categoria: categoria.leggi(),
      serie: vuoto(form.serie.value),
      anno,
      descrizione: form.descrizione.value.trim(),
      unita_misura: form.unita_misura.value,
      prezzo: Number(form.prezzo.value || 0),
      maggiorazione: Number(form.maggiorazione.value || 0),
      giacenza_minima: Number(form.giacenza_minima.value || 0),
      note: vuoto(form.note.value),
      attivo: form.attivo.checked
    }
    salvaBottone.disabled = true
    try {
      if (!campoId.value) return
      controlla(await supabase.from("prodotti").update(dati).eq("id", campoId.value))
      avviso("Prodotto aggiornato.")
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = !puoSalvare
    }
  }

  async function elimina(prodotto) {
    if (!await chiedi(`Eliminare ${prodotto.descrizione}? I preventivi già fatti tengono il testo e il prezzo copiati.`)) return
    try {
      controlla(await supabase.from("prodotti").delete().eq("id", prodotto.id))
      avviso("Prodotto eliminato.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
