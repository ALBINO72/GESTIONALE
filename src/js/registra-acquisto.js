// Lo stesso modulo «Registra acquisto» del Magazzino, riusato dalla computazione.
import {
  collegaCategoria, collegaMarca, controlla, euro, importoScontato, invioNonChiude, leggiAnno, leggiPercentuale, oggi, prezzoApplicato,
  quantita, riempiCategorie, riempiMarche, riempiSelect, spiegaErrore, supabase, vuoto
} from "./comune.js?v=21"
import { preparaOffertaProdotto } from "./offerte-prodotto.js?v=11"

function capitoloDelModulo(form) {
  return String(form?.capitolo?.value || "").trim()
}
import { preparaPagamento, salvaScadenze } from "./scadenze.js?v=13"

export function preparaAcquisto({
  dopoSalvataggio,
  dopoOfferta = null,
  conPagamento = true,
  registraMovimento = true,
  computazioneId = null
} = {}) {
  const modale = document.querySelector("#modale-acquisto")
  const form = document.querySelector("#modulo-acquisto")
  const modaleFornitore = document.querySelector("#modale-acquisto-fornitore")
  const formFornitore = document.querySelector("#modulo-acquisto-fornitore")
  const modaleProdotto = document.querySelector("#modale-acquisto-prodotto")
  const formProdotto = document.querySelector("#modulo-acquisto-prodotto")
  const categoriaAcquisto = collegaCategoria(document.querySelector("#acq-categoria"))
  const marcaAcquisto = collegaMarca(document.querySelector("#acq-marca"))
  const categoriaNuovo = collegaCategoria(document.querySelector("#acq-categoria-prodotto"))
  const salvaBottone = document.querySelector("#acq-salva")
  const bottoneNuovoProdotto = document.querySelector("#acq-nuovo-prodotto")
  let prodotti = []
  let fornitori = []
  let movimenti = []
  let pronto = false

  document.querySelector("#acq-chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#acq-chiudi-fornitore").addEventListener("click", () => modaleFornitore.close())
  document.querySelector("#acq-chiudi-prodotto").addEventListener("click", () => modaleProdotto.close())
  document.querySelector("#acq-nuovo-fornitore").addEventListener("click", apriFornitore)
  bottoneNuovoProdotto.addEventListener("click", apriProdotto)
  document.querySelector("#acq-nuova-marca").addEventListener("click", () => marcaAcquisto.nuova())
  for (const campo of [formProdotto.prezzo, formProdotto.maggiorazione, formProdotto.sconto, formProdotto.sconto_1, formProdotto.sconto_2]) {
    campo.addEventListener("input", aggiornaContiProdotto)
  }
  for (const campo of [form.prezzo, form.maggiorazione, form.sconto, form.sconto_1, form.sconto_2]) {
    campo.addEventListener("input", aggiornaContiAcquisto)
  }
  const pagamento = preparaPagamento(document.querySelector("#acq-pagamento"), () => {
    return Number(form.quantita.value || 0) * Number(form.prezzo_acquisto.value || 0)
  })
  form.quantita.addEventListener("input", () => pagamento.aggiorna())
  const offerte = preparaOffertaProdotto({
    alUsa: applicaOfferta,
    avvisa: avvisoModale,
    computazioneId,
    leggiQuantita: () => Number(form.quantita.value) || 1,
    dopoOfferta: dopoOfferta
      ? async (offerta, prodotto) => {
        const riga = await dopoOfferta({
          offerta,
          prodotto,
          quantita: Number(form.quantita.value) || 1,
          capitolo: capitoloDelModulo(form)
        })
        modale.close()
        return riga
      }
      : null
  })
  if (!conPagamento) pagamento.abilita(false)
  for (const dialogo of [modale, modaleFornitore, modaleProdotto]) {
    dialogo.addEventListener("click", (evento) => {
      if (evento.target === dialogo) dialogo.close()
    })
  }
  modale.addEventListener("close", () => {
    if (modaleFornitore.open) modaleFornitore.close()
    if (modaleProdotto.open) modaleProdotto.close()
    offerte.chiudi()
  })
  form.fornitore_id.addEventListener("change", cambiaFornitore)
  form.prodotto_id.addEventListener("change", cambiaProdotto)
  form.addEventListener("submit", salva)
  formFornitore.addEventListener("submit", salvaFornitore)
  formProdotto.addEventListener("submit", salvaProdotto)
  invioNonChiude(form)
  invioNonChiude(formFornitore)
  invioNonChiude(formProdotto)

  return { apri: apriNuovo }

  async function apriNuovo() {
    try {
      if (!pronto) await caricaDati()
      pronto = true
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
      if (!modale.open) modale.showModal()
      return
    }
    form.reset()
    form.data.value = oggi()
    form.quantita.value = "1"
    form.giacenza_minima.value = "5"
    pagamento.resetta()
    if (!conPagamento) pagamento.abilita(false)
    avvisoModale("")
    riempiFornitori()
    riempiProdotti()
    cambiaProdotto()
    modale.showModal()
    form.fornitore_id.focus()
  }

  async function caricaDati() {
    fornitori = controlla(await supabase.from("fornitori").select("*").order("nome")) || []
    prodotti = controlla(await supabase.from("prodotti").select("*, fornitori(nome)").order("descrizione")) || []
    movimenti = controlla(await supabase.from("movimenti_magazzino").select("prodotto_id, tipo, quantita")) || []
    aggiornaElenchiCategoria()
  }

  function aggiornaElenchiCategoria() {
    riempiCategorie(document.querySelector("#acq-categoria"), prodotti)
    riempiCategorie(document.querySelector("#acq-categoria-prodotto"), prodotti)
    riempiMarche(document.querySelector("#acq-marca"), prodotti)
  }

  function etichettaProdotto(prodotto) {
    const nome = prodotto.codice ? `${prodotto.codice} — ${prodotto.descrizione}` : prodotto.descrizione
    return prodotto.attivo === false ? `${nome} (non in uso)` : nome
  }

  function prodottiDelFornitore() {
    const id = form.fornitore_id.value
    if (!id) return []
    return prodotti.filter((prodotto) => prodotto.fornitore_id === id)
  }

  function prodottoScelto() {
    return prodotti.find((prodotto) => prodotto.id === form.prodotto_id.value) || null
  }

  function nomeFornitore(fornitoreId) {
    return fornitori.find((fornitore) => fornitore.id === fornitoreId)?.nome || ""
  }

  function giacenzaDi(prodottoId) {
    return movimenti
      .filter((movimento) => movimento.prodotto_id === prodottoId)
      .reduce((somma, movimento) => {
        const pezzi = Number(movimento.quantita)
        return somma + (movimento.tipo === "carico" ? pezzi : -pezzi)
      }, 0)
  }

  function riempiFornitori(selezionato = form.fornitore_id.value) {
    riempiSelect(form.fornitore_id, fornitori, (fornitore) => fornitore.nome, selezionato)
    if (selezionato) form.fornitore_id.value = selezionato
  }

  function riempiProdotti(selezionato = "") {
    const delFornitore = prodottiDelFornitore()
    const scelta = selezionato || (delFornitore.length === 1 ? delFornitore[0].id : "")
    riempiSelect(form.prodotto_id, delFornitore, etichettaProdotto, scelta)
    bottoneNuovoProdotto.disabled = !form.fornitore_id.value
  }

  function cambiaFornitore() {
    riempiProdotti()
    cambiaProdotto()
  }

  function cambiaProdotto() {
    const prodotto = prodottoScelto()
    if (prodotto) form.giacenza_minima.value = String(Number(prodotto.giacenza_minima ?? 5))
    else form.giacenza_minima.value = "5"
    compilaScheda(prodotto)
    aggiornaDisponibile()
  }

  function compilaScheda(prodotto) {
    categoriaAcquisto.mostra(prodotto?.categoria || "")
    marcaAcquisto.mostra(prodotto?.marca || "")
    form.serie.value = prodotto?.serie || ""
    form.anno.value = prodotto?.anno ?? ""
    form.prezzo.value = Number(prodotto?.prezzo || 0)
    form.maggiorazione.value = Number(prodotto?.maggiorazione || 0)
    form.sconto.value = Number(prodotto?.sconto || 0)
    form.sconto_1.value = Number(prodotto?.sconto_1 || 0)
    form.sconto_2.value = Number(prodotto?.sconto_2 || 0)
    aggiornaContiAcquisto()
    if (prodotto) offerte.apri(prodotto)
    else document.querySelector("#etichetta-da-acquistare").hidden = true
  }

  function applicaOfferta(offerta) {
    form.prezzo.value = Number(offerta.prezzo || 0)
    form.sconto.value = Number(offerta.sconto || 0)
    form.sconto_1.value = Number(offerta.sconto_1 || 0)
    form.sconto_2.value = Number(offerta.sconto_2 || 0)
    aggiornaContiAcquisto()
  }

  function aggiornaContiAcquisto() {
    const importo = importoScontato(
      form.prezzo.value,
      form.sconto.value,
      form.sconto_1.value,
      form.sconto_2.value
    )
    document.querySelector("#acq-importo").value = euro(importo)
    form.prezzo_acquisto.value = importo.toFixed(2)
    document.querySelector("#acq-prezzo-applicato").value = euro(prezzoApplicato(importo, form.maggiorazione.value))
    pagamento.aggiorna()
  }

  function aggiornaDisponibile() {
    const prodotto = prodottoScelto()
    const elemento = document.querySelector("#acq-disponibile")
    if (!prodotto) {
      elemento.textContent = form.fornitore_id.value
        ? "Questo fornitore non ha ancora prodotti. Premi Nuovo per aggiungerne uno."
        : ""
      return
    }
    elemento.textContent = `In magazzino: ${quantita(giacenzaDi(prodotto.id))} ${prodotto.unita_misura}`
  }

  function avvisoModale(testo, tipo = "errore") {
    const elemento = document.querySelector("#acq-avviso")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = `avviso ${tipo}`
    elemento.textContent = testo
  }

  function avvisoPopup(elemento, testo) {
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  function aggiornaContiProdotto() {
    const importo = importoScontato(
      formProdotto.prezzo.value,
      formProdotto.sconto.value,
      formProdotto.sconto_1.value,
      formProdotto.sconto_2.value
    )
    document.querySelector("#acq-importo-prodotto").value = euro(importo)
    document.querySelector("#acq-prezzo-applicato-prodotto").value = euro(prezzoApplicato(importo, formProdotto.maggiorazione.value))
  }

  function apriFornitore() {
    formFornitore.reset()
    avvisoPopup(document.querySelector("#acq-avviso-fornitore"), "")
    modaleFornitore.showModal()
    formFornitore.nome.focus()
  }

  function apriProdotto() {
    if (!form.fornitore_id.value) return
    formProdotto.reset()
    categoriaNuovo.aggiorna()
    formProdotto.attivo.checked = true
    formProdotto.prezzo.value = form.prezzo.value || "0"
    aggiornaContiProdotto()
    document.querySelector("#acq-fornitore-scelto").textContent = `Fornitore: ${nomeFornitore(form.fornitore_id.value)}`
    avvisoPopup(document.querySelector("#acq-avviso-prodotto"), "")
    modaleProdotto.showModal()
    formProdotto.descrizione.focus()
  }

  async function salvaFornitore(evento) {
    evento.preventDefault()
    const bottone = formFornitore.querySelector("button[type=submit]")
    const dati = {
      nome: formFornitore.nome.value.trim(),
      partita_iva: vuoto(formFornitore.partita_iva.value),
      telefono: vuoto(formFornitore.telefono.value),
      email: vuoto(formFornitore.email.value),
      pec: vuoto(formFornitore.pec.value),
      iban: vuoto(formFornitore.iban.value),
      indirizzo: vuoto(formFornitore.indirizzo.value),
      citta: vuoto(formFornitore.citta.value),
      note: vuoto(formFornitore.note.value)
    }
    bottone.disabled = true
    try {
      const creato = controlla(await supabase.from("fornitori").insert(dati).select("*").single())
      fornitori.push(creato)
      fornitori.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      riempiFornitori(creato.id)
      riempiProdotti()
      cambiaProdotto()
      modaleFornitore.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#acq-avviso-fornitore"), spiegaErroreFornitore(errore))
    } finally {
      bottone.disabled = false
    }
  }

  async function salvaProdotto(evento) {
    evento.preventDefault()
    const bottone = formProdotto.querySelector("button[type=submit]")
    const anno = leggiAnno(formProdotto.anno.value)
    if (anno === undefined) {
      avvisoPopup(document.querySelector("#acq-avviso-prodotto"), "L'anno va lasciato vuoto, oppure è un numero fra 1900 e 2100.")
      return
    }
    const sconto = leggiPercentuale(formProdotto.sconto.value)
    const sconto1 = leggiPercentuale(formProdotto.sconto_1.value)
    const sconto2 = leggiPercentuale(formProdotto.sconto_2.value)
    if (sconto === undefined || sconto1 === undefined || sconto2 === undefined) {
      avvisoPopup(document.querySelector("#acq-avviso-prodotto"), "Gli sconti sono percentuali da 0 a 100.")
      return
    }
    const dati = {
      fornitore_id: form.fornitore_id.value,
      codice: vuoto(formProdotto.codice.value),
      marca: vuoto(formProdotto.marca.value),
      categoria: categoriaNuovo.leggi(),
      serie: vuoto(formProdotto.serie.value),
      anno,
      descrizione: formProdotto.descrizione.value.trim(),
      unita_misura: formProdotto.unita_misura.value || "pz",
      prezzo: Number(formProdotto.prezzo.value || 0),
      maggiorazione: Number(formProdotto.maggiorazione.value || 0),
      sconto,
      sconto_1: sconto1,
      sconto_2: sconto2,
      giacenza_minima: Number(formProdotto.giacenza_minima.value || 0),
      note: vuoto(formProdotto.note.value),
      attivo: formProdotto.attivo.checked
    }
    bottone.disabled = true
    try {
      const creato = controlla(await supabase.from("prodotti")
        .insert(dati)
        .select("*, fornitori(nome)")
        .single())
      prodotti.push(creato)
      prodotti.sort((a, b) => a.descrizione.localeCompare(b.descrizione, "it"))
      aggiornaElenchiCategoria()
      riempiProdotti(creato.id)
      cambiaProdotto()
      form.giacenza_minima.value = String(Number(creato.giacenza_minima ?? 5))
      aggiornaDisponibile()
      modaleProdotto.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#acq-avviso-prodotto"), spiegaErrore(errore))
    } finally {
      bottone.disabled = false
    }
  }

  async function salva(evento) {
    evento.preventDefault()
    const pezzi = Number(form.quantita.value)
    if (!form.fornitore_id.value) {
      avvisoModale("Scegli il fornitore.")
      return
    }
    if (!form.prodotto_id.value) {
      avvisoModale("Scegli il prodotto.")
      return
    }
    const anno = leggiAnno(form.anno.value)
    if (anno === undefined) {
      avvisoModale("L'anno va lasciato vuoto, oppure è un numero fra 1900 e 2100.")
      return
    }
    const sconto = leggiPercentuale(form.sconto.value)
    const sconto1 = leggiPercentuale(form.sconto_1.value)
    const sconto2 = leggiPercentuale(form.sconto_2.value)
    if (sconto === undefined || sconto1 === undefined || sconto2 === undefined) {
      avvisoModale("Gli sconti sono percentuali da 0 a 100.")
      return
    }
    const maggiorazione = Number(form.maggiorazione.value || 0)
    if (!(maggiorazione >= 0) || Number.isNaN(maggiorazione)) {
      avvisoModale("La maggiorazione non è valida.")
      return
    }
    const listino = Number(form.prezzo.value || 0)
    if (!(listino >= 0) || Number.isNaN(listino)) {
      avvisoModale("Il prezzo di listino non è valido.")
      return
    }
    let piano = null
    if (conPagamento) {
      piano = pagamento.leggi()
      if (piano.errore) {
        avvisoModale(piano.errore)
        return
      }
    }
    salvaBottone.disabled = true
    try {
      const prodottoId = form.prodotto_id.value
      const minima = Number(form.giacenza_minima.value || 0)
      controlla(await supabase.from("prodotti").update({
        giacenza_minima: minima,
        categoria: categoriaAcquisto.leggi(),
        marca: marcaAcquisto.leggi(),
        serie: vuoto(form.serie.value),
        anno,
        prezzo: listino,
        maggiorazione,
        sconto,
        sconto_1: sconto1,
        sconto_2: sconto2
      }).eq("id", prodottoId))
      const prodotto = prodotti.find((voce) => voce.id === prodottoId) || prodottoScelto()
      if (prodotto) {
        prodotto.giacenza_minima = minima
        prodotto.categoria = categoriaAcquisto.leggi()
        prodotto.marca = marcaAcquisto.leggi()
        prodotto.serie = vuoto(form.serie.value)
        prodotto.anno = anno
        prodotto.prezzo = listino
        prodotto.maggiorazione = maggiorazione
        prodotto.sconto = sconto
        prodotto.sconto_1 = sconto1
        prodotto.sconto_2 = sconto2
      }
      if (dopoSalvataggio) {
        await dopoSalvataggio({
          prodotto,
          quantita: pezzi,
          prezzoAcquisto: Number(form.prezzo_acquisto.value),
          maggiorazione,
          listino,
          sconto,
          sconto1,
          sconto2,
          capitolo: capitoloDelModulo(form)
        })
      }
      if (registraMovimento) {
        const creato = controlla(await supabase.from("movimenti_magazzino").insert({
          prodotto_id: prodottoId,
          data: form.data.value,
          tipo: "carico",
          quantita: pezzi,
          prezzo_acquisto: Number(form.prezzo_acquisto.value),
          cantiere_id: null,
          lavoro_id: null,
          note: vuoto(form.note.value)
        }).select("id").single())
        if (piano) {
          try {
            await salvaScadenze({
              movimentoId: creato.id,
              fornitore: nomeFornitore(form.fornitore_id.value),
              prodotto: prodotto?.descrizione || "Prodotto",
              piano
            })
          } catch (erroreScadenze) {
            await supabase.from("movimenti_magazzino").delete().eq("id", creato.id)
            throw erroreScadenze
          }
        }
        movimenti.push({ prodotto_id: prodottoId, tipo: "carico", quantita: pezzi })
      }
      modale.close()
    } catch (errore) {
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

  function spiegaErroreFornitore(errore) {
    const testo = String(errore?.message || "")
    if (/pec|iban/i.test(testo) && /column|schema cache|could not find|does not exist/i.test(testo)) {
      return "Per salvare PEC e IBAN, in Supabase esegui una volta il file fornitori_iban_pec.sql."
    }
    return spiegaErrore(errore)
  }
}
