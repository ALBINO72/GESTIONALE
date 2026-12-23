// Elenco delle rate da pagare. Lo vedono tutti gli utenti della ditta.
import {
  aggiornaAvvisoOrdini, avviso, cella, chiedi, controlla, dataIt, entra, euro, importoScontato, oggi, preventivoRifiutato, quantita, rigaVuota, spiegaErrore, supabase, uno
} from "./comune.js?v=21"
import { annullaMovimentiAcquisto, preparaPagamento, registraAcquistiPagati, sincronizzaAvvisoPagato } from "./scadenze.js?v=13"
import { arrotonda } from "./totali.js"

const ICONA = {
  acquistata: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 7h15l-1.5 8.5H8L6 7zM6 7L5 4H2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="9" cy="19" r="1.5" fill="currentColor"/><circle cx="17" cy="19" r="1.5" fill="currentColor"/></svg>`,
  saldata: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l5 5 9-10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  annulla: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 14L4 9l5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 9h9a6 6 0 1 1 0 12h-3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
}

const sessione = await entra()
if (sessione) {
  const corpo = document.querySelector("#righe")
  const intestazione = document.querySelector("thead tr")
  const cerca = document.querySelector("#cerca")
  const modalePagamento = document.querySelector("#modale-pagamento")
  const salvaPagamentoBottone = document.querySelector("#salva-pagamento")
  const casellaCumulativi = document.querySelector("#acquisti-cumulativi")
  const bottoneCumulativi = document.querySelector("#segna-cumulativi")
  const totaleCumulativi = document.querySelector("#totale-cumulativi")
  const barraCumulativi = document.querySelector("#cumulativo")
  let tutte = []
  let filtro = "acquistare"
  let cumulativo = false
  let scelti = new Set()
  let vociPagamento = []
  const pagamento = preparaPagamento(document.querySelector("#pagamento"), () => {
    return vociPagamento.reduce((somma, voce) => somma + Number(voce.importo || 0), 0)
  }, { dividiRate: true, giorniPagamento: true })

  document.querySelector("#chiudi-pagamento").addEventListener("click", () => modalePagamento.close())
  document.querySelector("#modulo-pagamento").addEventListener("submit", salvaPagamento)
  modalePagamento.addEventListener("click", (evento) => {
    if (evento.target === modalePagamento) modalePagamento.close()
  })
  casellaCumulativi.addEventListener("change", () => {
    cumulativo = casellaCumulativi.checked
    if (!cumulativo) scelti = new Set()
    aggiornaBarraCumulativi()
    disegna()
  })
  bottoneCumulativi.addEventListener("click", () => {
    const voci = tutte.filter((voce) => scelti.has(voce.id) && voce.tipo === "acquisto" && !voce.acquistata)
    if (!voci.length) {
      avviso("Spunta i prodotti da acquistare insieme.", "info")
      return
    }
    apriPagamento(voci)
  })
  corpo.addEventListener("change", (evento) => {
    if (!evento.target.classList.contains("scegli-cumulo")) return
    const id = evento.target.dataset.id
    if (evento.target.checked) scelti.add(id)
    else scelti.delete(id)
    aggiornaBarraCumulativi()
  })
  cerca.addEventListener("input", disegna)
  for (const bottoneFiltro of document.querySelectorAll("#filtri button")) {
    bottoneFiltro.addEventListener("click", () => {
      filtro = bottoneFiltro.dataset.filtro
      for (const altro of document.querySelectorAll("#filtri button")) {
        altro.classList.toggle("attivo", altro === bottoneFiltro)
      }
      disegna()
      aggiornaBarraCumulativi()
    })
  }
  aggiornaBarraCumulativi()
  await carica()

  async function carica() {
    try {
      const campiPagamenti = `
        id, movimento_id, numero, importo, data_scadenza, avviso_giorni, pagata, appunto_id,
        movimenti_magazzino (
          prodotti (descrizione, fornitori (nome))
        )
      `
      let rispostaPagamenti = await supabase.from("scadenze").select(`
        fattura_passiva_id,
        fatture_passive (emettitore, descrizione),
        ${campiPagamenti}
      `).order("data_scadenza", { ascending: true }).order("numero", { ascending: true })
      if (rispostaPagamenti.error && /fattura_passiva|descrizione/i.test(rispostaPagamenti.error.message || "")) {
        rispostaPagamenti = await supabase.from("scadenze").select(campiPagamenti).order("data_scadenza", { ascending: true }).order("numero", { ascending: true })
      }
      // Le bollette e le altre spese restano in Fatture passive: qui ci sono solo gli acquisti di materiale.
      const pagamenti = (controlla(rispostaPagamenti) || []).filter((voce) => voce.movimento_id)
      const offerte = await caricaOfferte()
      tutte = [...pagamenti.map((voce) => vocePagamento(voce, pagamenti)), ...offerte]
      tutte.sort((a, b) => String(a.data).localeCompare(String(b.data)) || a.prodotto.localeCompare(b.prodotto, "it"))
      const presenti = new Set(tutte.map((voce) => voce.id))
      scelti = new Set([...scelti].filter((id) => presenti.has(id)))
      disegna()
      aggiornaBarraCumulativi()
      aggiornaAvvisoOrdini()
    } catch (errore) {
      const testo = String(errore?.message || "")
      if (/schema cache|could not find the table|does not exist/i.test(testo)) {
        avviso("Le scadenze non sono ancora pronte. In Supabase esegui una volta il file scadenze.sql.", "errore")
        return
      }
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function caricaOfferte() {
    let campi = `
      id, data_offerta, prezzo, sconto, sconto_1, sconto_2, stato, quantita, computazione_riga_id,
      prodotti (id, descrizione, unita_misura, fornitori (nome)),
      computazione_righe (quantita),
      computazioni (titolo, lavori (titolo, unita (cantieri (clienti (nome)))), offerte (stato))
    `
    const chiediOfferte = (conFattura, conMovimento) => {
      const extra = [
        conMovimento ? "movimento_id" : "",
        conFattura ? "fattura_passiva_id" : ""
      ].filter(Boolean).join(", ")
      const select = extra ? `${extra}, ${campi}` : campi
      return supabase.from("offerte_prodotto").select(select).order("data_offerta", { ascending: true })
    }
    let risposta = await chiediOfferte(true, true)
    if (risposta.error && /fatture_passive|fattura_passiva/i.test(risposta.error.message || "")) {
      avviso("Per vedere numero, data ed emittente, in Supabase esegui una volta il file fatture_passive.sql.", "info")
      risposta = await chiediOfferte(false, true)
    }
    if (risposta.error && /movimento_id/i.test(risposta.error.message || "")) {
      avviso("Per salvare le rate, esegui di nuovo il file offerte_prodotto_computazione.sql.", "info")
      risposta = await chiediOfferte(false, false)
    }
    if (risposta.error && /unita|clienti|cantieri/i.test(risposta.error.message || "")) {
      campi = `
        id, data_offerta, prezzo, sconto, sconto_1, sconto_2, stato, quantita, computazione_riga_id,
        prodotti (id, descrizione, unita_misura, fornitori (nome)),
        computazione_righe (quantita),
        computazioni (titolo, lavori (titolo), offerte (stato))
      `
      risposta = await chiediOfferte(true, true)
    }
    if (risposta.error && /computazione_righe|computazione_riga_id/i.test(risposta.error.message || "")) {
      campi = `
        id, data_offerta, prezzo, sconto, sconto_1, sconto_2, stato, quantita,
        prodotti (id, descrizione, unita_misura, fornitori (nome)),
        computazioni (titolo, lavori (titolo), offerte (stato))
      `
      risposta = await chiediOfferte(true, true)
    }
    if (risposta.error) {
      const testo = String(risposta.error.message || "")
      if (/computazione_id|quantita|schema cache|could not find|does not exist/i.test(testo)) {
        avviso("Per vedere i prodotti da acquistare divisi per computazione, esegui una volta il file offerte_prodotto_computazione.sql.", "info")
        return []
      }
      throw risposta.error
    }
    const righe = (risposta.data || []).filter((voce) => voce.stato !== "da_acquistare" || !preventivoRifiutato(voce))
    await allineaQuantitaDaAcquistare(righe)
    const fatture = await mappaFatture(righe)
    return righe.map((voce) => voceOfferta(voce, fatture.get(voce.fattura_passiva_id)))
  }

  async function mappaFatture(righe) {
    const mappa = new Map()
    const ids = [...new Set(righe.map((voce) => voce.fattura_passiva_id).filter(Boolean))]
    if (!ids.length) return mappa
    const risposta = await supabase.from("fatture_passive").select("id, numero, data_fattura, emettitore").in("id", ids)
    if (risposta.error) return mappa
    for (const fattura of risposta.data || []) mappa.set(fattura.id, fattura)
    return mappa
  }

  function leggiFatturaRiga(fattura) {
    return {
      numeroFattura: fattura?.numero || "",
      dataFattura: fattura?.data_fattura ? String(fattura.data_fattura).slice(0, 10) : "",
      emettitoreFattura: fattura?.emettitore || ""
    }
  }

  function stessaPratica(a, b) {
    if (a.movimento_id && a.movimento_id === b.movimento_id) return true
    return !a.movimento_id && a.fattura_passiva_id && a.fattura_passiva_id === b.fattura_passiva_id
  }

  function vocePagamento(voce, elenco) {
    const movimento = uno(voce.movimenti_magazzino)
    const prodotto = uno(movimento?.prodotti)
    const fornitore = uno(prodotto?.fornitori)
    const fattura = uno(voce.fatture_passive)
    const quante = elenco.filter((altra) => stessaPratica(altra, voce)).length
    return {
      tipo: "pagamento",
      id: voce.id,
      data: String(voce.data_scadenza).slice(0, 10),
      fornitore: fornitore?.nome || fattura?.emettitore || "Senza fornitore",
      prodotto: prodotto?.descrizione || fattura?.descrizione || "",
      rata: quante <= 1 ? "Unica" : `${voce.numero} di ${quante}`,
      importo: Number(voce.importo),
      avviso: `${Number(voce.avviso_giorni)} gg prima`,
      pagata: Boolean(voce.pagata),
      appunto_id: voce.appunto_id
    }
  }

  function voceOfferta(voce, fattura) {
    const prodotto = uno(voce.prodotti)
    const fornitore = uno(prodotto?.fornitori)
    const computazione = uno(voce.computazioni)
    const lavoro = uno(computazione?.lavori)
    const pezzi = voce.stato === "da_acquistare"
      ? quantitaDaAcquistare(voce)
      : (Number(voce.quantita) > 0 ? Number(voce.quantita) : 1)
    const unita = prodotto?.unita_misura || "pz"
    const unitario = importoScontato(voce.prezzo, voce.sconto, voce.sconto_1, voce.sconto_2)
    const dove = computazione
      ? `${lavoro?.titolo || "Lavoro"} — ${computazione.titolo || "Computazione"}`
      : "Senza computazione"
    return {
      tipo: "acquisto",
      id: voce.id,
      data: String(voce.data_offerta).slice(0, 10),
      fornitore: fornitore?.nome || "Senza fornitore",
      prodotto: prodotto?.descrizione || "",
      dettaglio: dove,
      lavoro: lavoro?.titolo || "",
      cliente: nomeClienteLavoro(lavoro),
      computazione: computazione?.titolo || "",
      quantitaOrdine: `${quantita(pezzi)} ${unita}`,
      rata: `${quantita(pezzi)} ${unita}`,
      importo: Math.round(unitario * pezzi * 100) / 100,
      avviso: "—",
      pagata: false,
      ...leggiFatturaRiga(fattura),
      acquistata: voce.stato === "acquistata",
      prodottoId: prodotto?.id || "",
      pezzi,
      prezzoUnitario: unitario,
      movimentoId: voce.movimento_id || ""
    }
  }

  function quantitaDaAcquistare(voce) {
    const daComputazione = Number(uno(voce?.computazione_righe)?.quantita)
    if (daComputazione > 0) return daComputazione
    const daOfferta = Number(voce?.quantita)
    return daOfferta > 0 ? daOfferta : 1
  }

  async function allineaQuantitaDaAcquistare(righe) {
    for (const voce of righe) {
      if (voce.stato !== "da_acquistare") continue
      const giusta = quantitaDaAcquistare(voce)
      if (!(giusta > 0) || Number(voce.quantita) === giusta) continue
      const { error } = await supabase.from("offerte_prodotto").update({ quantita: giusta }).eq("id", voce.id)
      if (!error) voce.quantita = giusta
    }
  }

  function nomeClienteLavoro(lavoro) {
    const unita = uno(lavoro?.unita)
    const cantiere = uno(unita?.cantieri)
    const cliente = uno(cantiere?.clienti)
    return cliente?.nome || ""
  }

  function vistaAcquistare() {
    return filtro === "acquistare"
  }

  function disegnaIntestazione() {
    const titoli = vistaAcquistare()
      ? ["Data", "Fornitore", "Prodotto", "Lavoro", "Cliente", "Quantità", "Importo", "Avviso", "Stato", ""]
      : ["Data", "Fornitore", "Prodotto", "N. fattura", "Data fattura", "Emettitore", "Rata / quantità", "Importo", "Avviso", "Stato", ""]
    intestazione.replaceChildren()
    for (const titolo of titoli) {
      const th = document.createElement("th")
      th.textContent = titolo
      intestazione.append(th)
    }
  }

  function disegna() {
    const ago = cerca.value.trim().toLowerCase()
    const oggiIso = oggi()
    disegnaIntestazione()
    const visibili = tutte.filter((voce) => {
      if (filtro === "acquistare" && !(voce.tipo === "acquisto" && !voce.acquistata)) return false
      if (filtro === "aperte" && !(voce.tipo === "acquisto" && voce.acquistata)) return false
      if (filtro === "saldate" && (voce.tipo === "acquisto" || !voce.pagata)) return false
      if (!ago) return true
      return `${voce.fornitore} ${voce.prodotto} ${voce.dettaglio || ""} ${voce.lavoro || ""} ${voce.cliente || ""} ${voce.rata} ${dataIt(voce.data)} ${voce.numeroFattura || ""} ${voce.emettitoreFattura || ""}`.toLowerCase().includes(ago)
    })
    disegnaPiede(visibili)
    if (!visibili.length) {
      const testoVuoto = filtro === "acquistare"
        ? "Nessun prodotto da acquistare."
        : (filtro === "aperte"
          ? "Nessun prodotto segnato come acquistato."
          : "Nessuna scadenza corrisponde al filtro.")
      rigaVuota(corpo, vistaAcquistare() ? 10 : 11, tutte.length
        ? testoVuoto
        : "Nessuna scadenza. Si creano quando registri un acquisto o un'offerta da acquistare.")
      return
    }
    corpo.replaceChildren()
    for (const voce of visibili) {
      const inRitardo = voce.tipo === "pagamento" && !voce.pagata && voce.data < oggiIso
      const stato = document.createElement("td")
      const pill = document.createElement("span")
      if (voce.tipo === "acquisto" && voce.acquistata) {
        pill.className = "pill saldata"
        pill.textContent = "Acquistata"
      } else if (voce.tipo === "acquisto") {
        pill.className = "pill acquistare"
        pill.textContent = "Da acquistare"
      } else if (voce.pagata) {
        pill.className = "pill saldata"
        pill.textContent = "Saldata"
      } else if (inRitardo) {
        pill.className = "pill ritardo"
        pill.textContent = "In ritardo"
      } else {
        pill.className = "pill aperta"
        pill.textContent = "Da saldare"
      }
      stato.append(pill)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      if (voce.tipo === "acquisto" && voce.acquistata) {
        azioni.append(azioneIcona("Annulla acquisto", ICONA.annulla, () => segnaAcquistata(voce), "secondario"))
      } else if (voce.tipo === "acquisto" && filtro !== "aperte" && !cumulativo) {
        azioni.append(azioneIcona("Segna acquistata", ICONA.acquistata, () => segnaAcquistata(voce), "secondario"))
      } else if (voce.tipo !== "acquisto") {
        azioni.append(azioneIcona(
          voce.pagata ? "Annulla saldo" : "Segna saldata",
          voce.pagata ? ICONA.annulla : ICONA.saldata,
          () => segna(voce),
          voce.pagata ? "secondario" : ""
        ))
      }
      const tr = document.createElement("tr")
      if (inRitardo) tr.className = "ritardo"
      const nome = document.createElement("td")
      if (cumulativo && filtro === "acquistare" && voce.tipo === "acquisto" && !voce.acquistata) {
        const scelta = document.createElement("label")
        scelta.className = "scegli-riga"
        const casella = document.createElement("input")
        casella.type = "checkbox"
        casella.className = "scegli-cumulo"
        casella.dataset.id = voce.id
        casella.checked = scelti.has(voce.id)
        const testo = document.createElement("span")
        testo.textContent = voce.prodotto
        scelta.append(casella, testo)
        nome.append(scelta)
      } else {
        nome.textContent = voce.prodotto
      }
      const sotto = vistaAcquistare() ? voce.computazione : voce.dettaglio
      if (sotto) {
        const piccolo = document.createElement("div")
        piccolo.className = "muted"
        piccolo.textContent = sotto
        nome.append(piccolo)
      }
      if (vistaAcquistare()) {
        tr.append(
          cella(dataIt(voce.data)),
          cella(voce.fornitore),
          nome,
          cella(voce.lavoro),
          cella(voce.cliente),
          cella(voce.quantitaOrdine),
          cella(euro(voce.importo)),
          cella(voce.avviso),
          stato,
          azioni
        )
      } else {
        tr.append(
          cella(dataIt(voce.data)),
          cella(voce.fornitore),
          nome,
          cella(voce.numeroFattura || "—"),
          cella(voce.dataFattura ? dataIt(voce.dataFattura) : "—"),
          cella(voce.emettitoreFattura || "—"),
          cella(voce.rata),
          cella(euro(voce.importo)),
          cella(voce.avviso),
          stato,
          azioni
        )
      }
      corpo.append(tr)
    }
  }

  function disegnaPiede(visibili) {
    const somma = arrotonda(visibili.reduce((totale, voce) => totale + (Number(voce.importo) || 0), 0))
    document.querySelector("#piede-importo").textContent = euro(somma)
  }

  function azioneIcona(etichetta, svg, alClick, classe = "secondario") {
    const elemento = document.createElement("button")
    elemento.type = "button"
    elemento.className = `${classe} con-tooltip`.trim()
    elemento.title = etichetta
    elemento.dataset.tooltip = etichetta
    elemento.setAttribute("aria-label", etichetta)
    elemento.innerHTML = svg
    elemento.addEventListener("click", alClick)
    return elemento
  }

  async function segna(voce) {
    if (voce.pagata) {
      const cosa = voce.prodotto ? ` di ${voce.prodotto}` : ""
      const conferma = await chiedi(
        `Annullare il saldo${cosa}? La riga torna da saldare e l'avviso in agenda si riapre.`,
        { ok: "OK", esci: "ESCI", avviso: true }
      )
      if (!conferma) return
    }
    const pagata = !voce.pagata
    try {
      controlla(await supabase.from("scadenze").update({ pagata }).eq("id", voce.id))
      if (voce.appunto_id) {
        const { error } = await supabase.from("appunti").update({ fatto: pagata }).eq("id", voce.appunto_id)
        if (error) {
          avviso("Scadenza aggiornata. L'avviso in agenda non è cambiato: esegui scadenze.sql se non l'hai già fatto.", "info")
          await carica()
          return
        }
        await sincronizzaAvvisoPagato(voce.appunto_id, pagata, voce.data)
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function aggiornaBarraCumulativi() {
    const mostra = filtro === "acquistare"
    barraCumulativi.hidden = !mostra
    bottoneCumulativi.hidden = !mostra || !cumulativo
    const selezionate = tutte.filter((voce) => scelti.has(voce.id) && voce.tipo === "acquisto" && !voce.acquistata)
    const totale = selezionate.reduce((somma, voce) => somma + Number(voce.importo || 0), 0)
    totaleCumulativi.hidden = !mostra || !cumulativo
    totaleCumulativi.textContent = selezionate.length
      ? `Totale selezionato: ${euro(totale)}`
      : "Spunta i prodotti da mettere nello stesso pagamento."
  }

  function segnaAcquistata(voce) {
    if (voce.acquistata) {
      annullaAcquisto(voce)
      return
    }
    if (!voce.prodottoId) {
      avviso("Non trovo il prodotto di questa riga.", "errore")
      return
    }
    apriPagamento([voce])
  }

  function apriPagamento(voci) {
    vociPagamento = voci
    const totale = voci.reduce((somma, voce) => somma + Number(voce.importo || 0), 0)
    const nomi = voci.map((voce) => voce.prodotto).join(", ")
    document.querySelector("#pagamento-prodotto").textContent = `${nomi} · ${euro(totale)}`
    document.querySelector("#fattura-numero").value = ""
    document.querySelector("#fattura-data").value = oggi()
    document.querySelector("#fattura-emettitore").value = ""
    document.querySelector("#fattura-metodo").value = ""
    avvisoPagamento("")
    pagamento.resetta()
    modalePagamento.showModal()
  }

  function leggiFattura() {
    const numero = document.querySelector("#fattura-numero").value.trim()
    const data = document.querySelector("#fattura-data").value
    const emettitore = document.querySelector("#fattura-emettitore").value.trim()
    const metodo = document.querySelector("#fattura-metodo").value
    if (!numero) return { errore: "Scrivi il numero fattura." }
    if (!data) return { errore: "Indica la data fattura." }
    if (!emettitore) return { errore: "Scrivi chi ha emesso la fattura." }
    if (!metodo) return { errore: "Scegli la modalità di pagamento: contante, RiBa o bonifico." }
    return { numero, data, emettitore, metodo }
  }

  async function salvaPagamento(evento) {
    evento.preventDefault()
    if (!vociPagamento.length) return
    const fattura = leggiFattura()
    if (fattura.errore) {
      avvisoPagamento(fattura.errore)
      return
    }
    const piano = pagamento.leggi()
    if (piano.errore) {
      avvisoPagamento(piano.errore)
      return
    }
    salvaPagamentoBottone.disabled = true
    try {
      await registraAcquistiPagati({ voci: vociPagamento, piano, fattura })
      scelti = new Set()
      modalePagamento.close()
      await carica()
      aggiornaBarraCumulativi()
    } catch (errore) {
      const testo = String(errore?.message || "")
      avvisoPagamento(/movimento_id|schema cache|could not find/i.test(testo)
        ? "Per salvare il pagamento, in Supabase esegui di nuovo il file offerte_prodotto_computazione.sql."
        : spiegaErrore(errore))
    } finally {
      salvaPagamentoBottone.disabled = false
    }
  }

  async function annullaAcquisto(voce) {
    const testo = voce.movimentoId
      ? "Annullare l'acquisto? Se faceva parte di un pagamento unico, si tolgono anche gli altri prodotti, le rate e gli avvisi in agenda."
      : "Annullare l'acquisto? Il prodotto torna tra quelli da acquistare."
    if (!await chiedi(testo, { ok: "OK", esci: "ESCI", avviso: true })) return
    try {
      if (voce.movimentoId) await annullaMovimentiAcquisto(voce.movimentoId)
      else {
        controlla(await supabase.from("offerte_prodotto").update({
          stato: "da_acquistare",
          movimento_id: null
        }).eq("id", voce.id))
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function avvisoPagamento(testo) {
    const elemento = document.querySelector("#avviso-pagamento")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }
}
