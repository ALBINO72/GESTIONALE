// Fattura nata dall'offerta accettata. Gli extra e i pagamenti si aggiungono qui.
import {
  avviso, bottone, chiedi, controlla, dataIt, entra, euro, indirizzo, invioNonChiude, METODI, mostraSchedaProdotto, numeroFattura,
  numeroOfferta, oggi, parametro, pillola, riempiSelect, spiegaErrore,
  STATI_FATTURA, supabase, uno, vuoto
} from "./comune.js"
import { disegnaRigheDocumento, scriviCliente, scriviContesto, scriviTotali } from "./documenti.js"
import { annullaFattura } from "./flusso.js"
import { arrotonda } from "./totali.js"

const sessione = await entra()
const fatturaId = parametro("id")

if (sessione && !fatturaId) avviso("Manca la fattura.", "errore")

if (sessione && fatturaId) {
  document.querySelector("#data-pagamento").value = oggi()
  const modaleExtra = document.querySelector("#modale-extra")
  document.querySelector("#apri-extra").addEventListener("click", apriExtra)
  document.querySelector("#chiudi-extra").addEventListener("click", () => modaleExtra.close())
  modaleExtra.addEventListener("click", (evento) => {
    if (evento.target === modaleExtra) modaleExtra.close()
  })
  document.querySelector("#modulo-extra").addEventListener("submit", aggiungiExtra)
  invioNonChiude(document.querySelector("#modulo-extra"))
  document.querySelector("#modulo-pagamento").addEventListener("submit", registraPagamento)
  document.querySelector("#annulla").addEventListener("click", annulla)
  document.querySelector("#stampa").addEventListener("click", () => window.print())
  document.querySelector("#fornitore").addEventListener("change", caricaProdotti)
  document.querySelector("#prodotto").addEventListener("change", compilaProdotto)
  for (const tab of document.querySelectorAll(".scheda-tab")) {
    tab.addEventListener("click", () => apriScheda(tab.dataset.scheda))
  }
  let fattura = null
  let prodotti = []
  let conto = null

  await prepara()

  function apriScheda(nome) {
    for (const tab of document.querySelectorAll(".scheda-tab")) {
      const attiva = tab.dataset.scheda === nome
      tab.classList.toggle("attivo", attiva)
      tab.setAttribute("aria-selected", attiva ? "true" : "false")
    }
    document.querySelector("#scheda-fattura").hidden = nome !== "fattura"
    document.querySelector("#scheda-pagamenti").hidden = nome !== "pagamenti"
  }

  async function prepara() {
    try {
      const fornitori = controlla(await supabase.from("fornitori").select("id, nome").order("nome")) || []
      riempiSelect(document.querySelector("#fornitore"), fornitori, (voce) => voce.nome)
      riempiSelect(document.querySelector("#prodotto"), [], () => "")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    fattura = controlla(await supabase.from("fatture").select(`
      *,
      fattura_righe (*),
      pagamenti (*),
      offerte (numero, revisione),
      lavori (
        id, titolo,
        unita (
          nome,
          cantieri (
            nome,
            clienti (*)
          )
        )
      )
    `).eq("id", fatturaId).maybeSingle())

    if (!fattura) {
      avviso("Fattura non trovata.", "errore")
      return
    }

    const lavoro = uno(fattura.lavori)
    const unita = uno(lavoro?.unita)
    const cantiere = uno(unita?.cantieri)
    const cliente = uno(cantiere?.clienti)
    const offerta = uno(fattura.offerte)
    const righe = [...(fattura.fattura_righe || [])].sort((a, b) => a.ordine - b.ordine)
    const pagamenti = [...(fattura.pagamenti || [])].sort((a, b) => String(a.data).localeCompare(String(b.data)))
    const chiusa = fattura.stato === "annullata"

    document.querySelector("#numero").textContent = numeroFattura(fattura.numero, fattura.anno)
    document.querySelector("#data").textContent = dataIt(fattura.data)
    document.querySelector("#da-offerta").textContent = offerta ? numeroOfferta(offerta.numero, offerta.revisione) : "—"
    document.querySelector("#stato").replaceChildren(pillola(fattura.stato, STATI_FATTURA))
    scriviCliente(document.querySelector("#cliente"), cliente)
    scriviContesto(document.querySelector("#contesto"), { cantiere, unita, lavoro })
    disegnaRighe(righe)
    conto = scriviTotali(document.querySelector("#totali"), righe, fattura.iva_percentuale)
    const pagato = arrotonda(pagamenti.reduce((somma, pagamento) => somma + Number(pagamento.importo), 0))
    const resta = arrotonda(conto.totale - pagato)
    document.querySelector("#importo").value = resta > 0 ? resta.toFixed(2) : ""
    document.querySelector("#resta").textContent = chiusa
      ? "Fattura annullata"
      : `Pagato ${euro(pagato)} · Resta ${euro(Math.max(resta, 0))}`
    document.title = `Fattura ${numeroFattura(fattura.numero, fattura.anno)} · Albino`

    // La fattura nasce già numerata: non si aggiungono più extra, solo i pagamenti.
    document.querySelector("#blocco-extra").hidden = true
    document.querySelector("#modulo-pagamento").hidden = chiusa || fattura.stato === "pagata"
    document.querySelector("#annulla").hidden = chiusa || pagamenti.length > 0
    disegnaPagamenti(pagamenti, chiusa)
  }

  function disegnaRighe(righe) {
    disegnaRigheDocumento(document.querySelector("#righe"), righe)
  }

  function disegnaPagamenti(pagamenti, chiusa) {
    const box = document.querySelector("#elenco-pagamenti")
    box.replaceChildren()
    if (!pagamenti.length) {
      const vuotoElenco = document.createElement("p")
      vuotoElenco.className = "muted"
      vuotoElenco.textContent = "Nessun pagamento registrato."
      box.append(vuotoElenco)
      return
    }
    for (const pagamento of pagamenti) {
      const riga = document.createElement("div")
      riga.className = "azioni-riga"
      const testo = document.createElement("span")
      testo.textContent = `${dataIt(pagamento.data)} · ${euro(pagamento.importo)} · ${METODI[pagamento.metodo] || pagamento.metodo}`
      riga.append(testo)
      if (!chiusa) riga.append(bottone("Togli", () => togliPagamento(pagamento), "pericolo"))
      box.append(riga)
    }
  }

  async function caricaProdotti() {
    const fornitoreId = document.querySelector("#fornitore").value
    if (!fornitoreId) {
      prodotti = []
      riempiSelect(document.querySelector("#prodotto"), [], () => "")
      mostraSchedaProdotto(document.querySelector("#scheda-prodotto"), null)
      return
    }
    prodotti = controlla(await supabase.from("prodotti").select("*").eq("fornitore_id", fornitoreId).eq("attivo", true).order("descrizione")) || []
    riempiSelect(document.querySelector("#prodotto"), prodotti, (prodotto) => prodotto.descrizione)
    compilaProdotto()
  }

  function compilaProdotto() {
    const prodotto = prodotti.find((voce) => voce.id === document.querySelector("#prodotto").value)
    mostraSchedaProdotto(document.querySelector("#scheda-prodotto"), prodotto)
    if (!prodotto) return
    document.querySelector("#descrizione").value = prodotto.descrizione
    document.querySelector("#prezzo").value = Number(prodotto.prezzo || 0)
  }

  function apriExtra() {
    avvisoExtra("")
    document.querySelector("#modulo-extra").reset()
    prodotti = []
    riempiSelect(document.querySelector("#prodotto"), [], () => "")
    mostraSchedaProdotto(document.querySelector("#scheda-prodotto"), null)
    modaleExtra.showModal()
    document.querySelector("#descrizione").focus()
  }

  function avvisoExtra(testo) {
    const elemento = document.querySelector("#avviso-extra")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  function leggiQuantita(valore) {
    const scritto = String(valore || "").trim()
    if (!scritto) return { quantita: null, testo: null }
    const normalizzato = scritto.replace(",", ".")
    if (/^\d+(\.\d+)?$/.test(normalizzato)) {
      const numero = Number(normalizzato)
      if (numero <= 0) {
        throw new Error("Se scrivi un numero, deve essere maggiore di zero. Altrimenti scrivi una frase o lascia vuoto.")
      }
      return { quantita: numero, testo: null }
    }
    return { quantita: null, testo: scritto }
  }

  async function aggiungiExtra(evento) {
    evento.preventDefault()
    const descrizione = document.querySelector("#descrizione").value.trim()
    if (!descrizione) {
      avvisoExtra("Scrivi la descrizione.")
      return
    }
    let quantitaSalvata
    try {
      quantitaSalvata = leggiQuantita(document.querySelector("#quantita").value)
    } catch (errore) {
      avvisoExtra(errore.message)
      return
    }
    const prodotto = prodotti.find((voce) => voce.id === document.querySelector("#prodotto").value)
    const salva = evento.target.querySelector("button[type=submit]")
    salva.disabled = true
    try {
      controlla(await supabase.from("fattura_righe").insert({
        fattura_id: fatturaId,
        prodotto_id: prodotto?.id || null,
        descrizione,
        quantita: quantitaSalvata.quantita,
        quantita_testo: quantitaSalvata.testo,
        prezzo_unitario: Number(document.querySelector("#prezzo").value),
        unita_misura: prodotto && quantitaSalvata.quantita != null ? prodotto.unita_misura : (quantitaSalvata.quantita != null ? "pz" : ""),
        extra: true,
        ordine: (fattura?.fattura_righe || []).length + 100
      }))
      avviso("Extra aggiunto.")
      modaleExtra.close()
      await carica()
    } catch (errore) {
      avvisoExtra(spiegaErrore(errore))
    } finally {
      salva.disabled = false
    }
  }

  async function togliExtra(riga) {
    try {
      controlla(await supabase.from("fattura_righe").delete().eq("id", riga.id))
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function registraPagamento(evento) {
    evento.preventDefault()
    const importo = Number(document.querySelector("#importo").value)
    const pagato = arrotonda((fattura.pagamenti || []).reduce((somma, pagamento) => somma + Number(pagamento.importo), 0))
    const resta = arrotonda((conto?.totale || 0) - pagato)
    if (importo > resta + 0.009 && !await chiedi(`L'importo è maggiore del resto (${euro(resta)}). Registrarlo lo stesso?`)) return
    try {
      controlla(await supabase.from("pagamenti").insert({
        fattura_id: fatturaId,
        data: document.querySelector("#data-pagamento").value,
        importo,
        metodo: document.querySelector("#metodo").value,
        note: vuoto(document.querySelector("#note-pagamento").value)
      }))
      avviso("Pagamento registrato.")
      document.querySelector("#importo").value = ""
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function togliPagamento(pagamento) {
    if (!await chiedi("Togliere questo pagamento?")) return
    try {
      controlla(await supabase.from("pagamenti").delete().eq("id", pagamento.id))
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function annulla() {
    if (!await chiedi("Annullare la fattura? Il numero resta occupato e non si riusa.")) return
    try {
      await annullaFattura(fatturaId)
      avviso("Fattura annullata.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
