// Fattura nata dall'offerta accettata. Gli extra e i pagamenti si aggiungono qui.
import {
  avviso, bottone, chiedi, controlla, dataIt, entra, euro, indirizzo, invioNonChiude, METODI, mostraSchedaProdotto, numeroFattura,
  numeroOfferta, oggi, parametro, pillola, quantita, riempiSelect, spiegaErrore,
  STATI_FATTURA, supabase, uno, vuoto
} from "./comune.js?v=12"
import { disegnaRigheDocumento, scriviCliente, scriviContesto, scriviTotali } from "./documenti.js?v=10"
import { annullaFattura, stornaFattura, togliStorno } from "./flusso.js?v=6"
import { arrotonda, importoRiga, totaliDopoStorno } from "./totali.js?v=2"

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
  const modaleStorno = document.querySelector("#modale-storno")
  document.querySelector("#storna-parte").addEventListener("click", () => apriStorno(false))
  document.querySelector("#storna-tutto").addEventListener("click", () => apriStorno(true))
  document.querySelector("#chiudi-storno").addEventListener("click", () => modaleStorno.close())
  modaleStorno.addEventListener("click", (evento) => {
    if (evento.target === modaleStorno) modaleStorno.close()
  })
  document.querySelector("#modulo-storno").addEventListener("submit", registraStorno)
  invioNonChiude(document.querySelector("#modulo-storno"))
  document.querySelector("#fornitore").addEventListener("change", caricaProdotti)
  document.querySelector("#prodotto").addEventListener("change", compilaProdotto)
  for (const tab of document.querySelectorAll(".scheda-tab")) {
    tab.addEventListener("click", () => apriScheda(tab.dataset.scheda))
  }
  let fattura = null
  let prodotti = []
  let conto = null
  let storni = []
  let tabellaStornoMancante = false
  let stornoTotale = false

  await prepara()

  function apriScheda(nome) {
    for (const tab of document.querySelectorAll(".scheda-tab")) {
      const attiva = tab.dataset.scheda === nome
      tab.classList.toggle("attivo", attiva)
      tab.setAttribute("aria-selected", attiva ? "true" : "false")
    }
    document.querySelector("#scheda-fattura").hidden = nome !== "fattura"
    document.querySelector("#scheda-pagamenti").hidden = nome !== "pagamenti"
    document.querySelector("#scheda-storno").hidden = nome !== "storno"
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
    const caricati = await leggiStorni()
    storni = caricati.storni
    tabellaStornoMancante = caricati.mancante
    const chiusa = fattura.stato === "annullata"
    const netto = totaliDopoStorno(righe, fattura.iva_percentuale, storni)

    document.querySelector("#numero").textContent = numeroFattura(fattura.numero, fattura.anno)
    document.querySelector("#data").textContent = dataIt(fattura.data)
    document.querySelector("#da-offerta").textContent = offerta
      ? numeroOfferta(offerta.numero, offerta.revisione)
      : "Senza preventivo"
    document.querySelector("#stato").replaceChildren(pillola(fattura.stato, STATI_FATTURA))
    scriviCliente(document.querySelector("#cliente"), cliente)
    scriviContesto(document.querySelector("#contesto"), { cantiere, unita, lavoro })
    disegnaRighe(righe)
    scriviTotali(document.querySelector("#totali"), righe, fattura.iva_percentuale)
    conto = netto
    if (storni.length) {
      aggiungiRigaTotale("Stornato", euro(netto.stornato))
      aggiungiRigaTotale("Da pagare", euro(netto.totale), true)
    }
    disegnaStornoFoglio(storni)
    const pagato = arrotonda(pagamenti.reduce((somma, pagamento) => somma + Number(pagamento.importo), 0))
    const resta = arrotonda(netto.totale - pagato)
    document.querySelector("#importo").value = resta > 0 ? resta.toFixed(2) : ""
    document.querySelector("#resta").textContent = testoResta(chiusa, pagato, resta)
    document.title = `Fattura ${numeroFattura(fattura.numero, fattura.anno)} · Albino`

    // La fattura nasce già numerata: non si aggiungono più extra, solo i pagamenti.
    document.querySelector("#blocco-extra").hidden = true
    document.querySelector("#modulo-pagamento").hidden = chiusa || resta <= 0.009
    document.querySelector("#annulla").hidden = chiusa || pagamenti.length > 0 || storni.length > 0
    disegnaPagamenti(pagamenti, chiusa)
    disegnaStorni(righe, chiusa)
  }

  function testoResta(chiusa, pagato, resta) {
    if (chiusa) return "Fattura annullata"
    if (resta < -0.009) return `Pagato ${euro(pagato)} · Da restituire ${euro(Math.abs(resta))}`
    return `Pagato ${euro(pagato)} · Resta ${euro(Math.max(resta, 0))}`
  }

  function aggiungiRigaTotale(etichetta, valore, forte = false) {
    const riga = document.createElement("div")
    riga.className = forte ? "riga-totale totale-finale" : "riga-totale"
    const label = document.createElement("span")
    label.textContent = etichetta
    const cifra = document.createElement("strong")
    cifra.textContent = valore
    riga.append(label, cifra)
    document.querySelector("#totali").append(riga)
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
    let ultima = false
    try {
      ultima = await eUltimaFattura()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
      return
    }
    const conferma = ultima
      ? await chiedi("Se confermi di non aver già consegnato la fattura, la possiamo annullare e riusare il numero.", {
        ok: "Conferma",
        esci: "Annulla",
        avviso: true
      })
      : await chiedi("Annullare la fattura? Il numero resta occupato e non si riusa.", {
        ok: "Conferma",
        esci: "Annulla"
      })
    if (!conferma) return
    try {
      const esito = await annullaFattura(fatturaId)
      if (esito === "riusata") {
        location.href = fattura.offerta_id
          ? indirizzo("offerta.html", { id: fattura.offerta_id })
          : "fatture.html"
        return
      }
      avviso(esito === "tenuta"
        ? "Fattura annullata. Il numero resta occupato."
        : "Fattura annullata. Per riusare il numero dell'ultima, in Supabase esegui una volta il file annulla_ultima_fattura.sql.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function eUltimaFattura() {
    const altre = controlla(await supabase
      .from("fatture")
      .select("id")
      .eq("anno", fattura.anno)
      .gt("numero", fattura.numero)
      .limit(1)) || []
    return altre.length === 0
  }

  async function leggiStorni() {
    const risposta = await supabase.from("storni").select(`
      id, data, motivo, creato_il,
      storno_righe (id, fattura_riga_id, descrizione, quantita, prezzo_unitario, importo, unita_misura)
    `).eq("fattura_id", fatturaId).order("data")
    if (risposta.error && /storni|schema cache|could not find|does not exist/i.test(risposta.error.message || "")) {
      return { mancante: true, storni: [] }
    }
    const elenco = controlla(risposta) || []
    elenco.sort((a, b) => String(a.data).localeCompare(String(b.data)) || String(a.creato_il).localeCompare(String(b.creato_il)))
    return { mancante: false, storni: elenco }
  }

  function disegnaStornoFoglio(elenco) {
    const box = document.querySelector("#storni-foglio")
    box.replaceChildren()
    if (!elenco.length) {
      box.hidden = true
      return
    }
    box.hidden = false
    for (const storno of elenco) {
      const blocco = document.createElement("section")
      blocco.className = "storno-foglio"
      const titolo = document.createElement("p")
      const forte = document.createElement("strong")
      forte.textContent = `Storno del ${dataIt(storno.data)}`
      titolo.append(forte, document.createTextNode(` · ${storno.motivo}`))
      blocco.append(titolo)
      for (const riga of storno.storno_righe || []) {
        const voce = document.createElement("p")
        voce.className = "riga-storno-foglio"
        const nome = document.createElement("span")
        nome.textContent = riga.quantita == null
          ? riga.descrizione
          : `${riga.descrizione} · ${quantita(riga.quantita)} ${riga.unita_misura || ""}`.trim()
        const cifra = document.createElement("span")
        cifra.textContent = euro(riga.importo)
        voce.append(nome, cifra)
        blocco.append(voce)
      }
      box.append(blocco)
    }
  }

  function disegnaStorni(righe, chiusa) {
    const box = document.querySelector("#elenco-storni")
    const manca = document.querySelector("#manca-storno")
    const azioni = document.querySelector("#azioni-storno")
    manca.hidden = !tabellaStornoMancante
    box.replaceChildren()
    if (!storni.length) {
      const vuotoElenco = document.createElement("p")
      vuotoElenco.className = "muted"
      vuotoElenco.textContent = tabellaStornoMancante ? "Lo storno non è ancora pronto." : "Nessuno storno."
      box.append(vuotoElenco)
    }
    for (const storno of storni) {
      const riga = document.createElement("div")
      riga.className = "azioni-riga"
      const testo = document.createElement("span")
      const somma = arrotonda((storno.storno_righe || []).reduce((totale, voce) => totale + Number(voce.importo), 0))
      testo.textContent = `${dataIt(storno.data)} · ${euro(somma)} · ${storno.motivo}`
      riga.append(testo)
      if (!chiusa) riga.append(bottone("Togli", () => cancellaStorno(storno), "pericolo"))
      box.append(riga)
    }
    const restaQualcosa = righe.some((riga) => restoRiga(riga).importo > 0.009)
    azioni.hidden = chiusa || tabellaStornoMancante || !restaQualcosa
  }

  function restoRiga(riga) {
    const gia = storni.flatMap((storno) => storno.storno_righe || []).filter((voce) => voce.fattura_riga_id === riga.id)
    const tolto = arrotonda(gia.reduce((somma, voce) => somma + Number(voce.importo), 0))
    const importo = arrotonda(importoRiga(riga) - tolto)
    if (riga.quantita == null || riga.quantita === "") return { quantita: null, importo }
    const pezzi = gia.reduce((somma, voce) => somma + Number(voce.quantita || 0), 0)
    return { quantita: Math.round((Number(riga.quantita) - pezzi) * 1000) / 1000, importo }
  }

  function apriStorno(tutto) {
    avvisoStorno("")
    stornoTotale = tutto
    document.querySelector("#titolo-storno").textContent = tutto ? "Storna tutta la fattura" : "Storna una parte"
    document.querySelector("#testo-tutto").hidden = !tutto
    document.querySelector("#scelta-righe").hidden = tutto
    document.querySelector("#data-storno").value = oggi()
    document.querySelector("#motivo-storno").value = ""
    disegnaSceltaStorno()
    modaleStorno.showModal()
    document.querySelector("#motivo-storno").focus()
  }

  function disegnaSceltaStorno() {
    const box = document.querySelector("#scelta-righe")
    box.replaceChildren()
    const righe = [...(fattura?.fattura_righe || [])].sort((a, b) => a.ordine - b.ordine)
    for (const riga of righe) {
      const resto = restoRiga(riga)
      if (resto.importo <= 0.009) continue
      const etichetta = document.createElement("label")
      etichetta.className = "riga-scelta-storno"
      const nome = document.createElement("span")
      const campo = document.createElement("input")
      campo.dataset.riga = riga.id
      if (resto.quantita == null) {
        nome.textContent = `${riga.descrizione} · ancora ${euro(resto.importo)} senza IVA`
        campo.dataset.tipo = "importo"
        campo.dataset.max = String(resto.importo)
        campo.type = "number"
        campo.min = "0.01"
        campo.step = "0.01"
        campo.placeholder = "Euro da togliere, senza IVA"
      } else {
        nome.textContent = `${riga.descrizione} · ancora ${quantita(resto.quantita)} ${riga.unita_misura || ""}`.trim()
        campo.dataset.tipo = "quantita"
        campo.dataset.max = String(resto.quantita)
        campo.type = "number"
        campo.min = "0.001"
        campo.step = "0.001"
        campo.placeholder = "Quantità da togliere"
      }
      etichetta.append(nome, campo)
      box.append(etichetta)
    }
  }

  function avvisoStorno(testo) {
    const elemento = document.querySelector("#avviso-storno")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  async function registraStorno(evento) {
    evento.preventDefault()
    const motivo = document.querySelector("#motivo-storno").value.trim()
    const data = document.querySelector("#data-storno").value
    if (!data || !motivo) {
      avvisoStorno("Scrivi la data e perché storni.")
      return
    }
    let righe = null
    if (!stornoTotale) {
      righe = []
      for (const campo of document.querySelectorAll("#scelta-righe input")) {
        const scritto = campo.value.trim()
        if (!scritto) continue
        const numero = Number(scritto.replace(",", "."))
        if (!(numero > 0)) {
          avvisoStorno("Scrivi un numero maggiore di zero, oppure lascia la riga vuota.")
          return
        }
        if (numero > Number(campo.dataset.max) + 0.0001) {
          avvisoStorno("Non puoi togliere più di quello che resta sulla riga.")
          return
        }
        righe.push(campo.dataset.tipo === "importo"
          ? { id: campo.dataset.riga, importo: numero }
          : { id: campo.dataset.riga, quantita: numero })
      }
      if (!righe.length) {
        avvisoStorno("Scrivi la quantità o l'importo di almeno una riga.")
        return
      }
    }
    const salva = evento.target.querySelector("button[type=submit]")
    salva.disabled = true
    try {
      await stornaFattura(fatturaId, data, motivo, righe)
      avviso(stornoTotale ? "Fattura stornata per intero." : "Storno registrato.")
      modaleStorno.close()
      await carica()
    } catch (errore) {
      avvisoStorno(spiegaErrore(errore))
    } finally {
      salva.disabled = false
    }
  }

  async function cancellaStorno(storno) {
    if (!await chiedi("Togliere questo storno? La fattura torna all'importo di prima.")) return
    try {
      await togliStorno(storno.id)
      avviso("Storno tolto.")
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
