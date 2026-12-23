// Elenco degli acquisti, dal più recente.
// Uno stesso giorno e uno stesso fornitore formano un acquisto.
// Apri mostra i prodotti; da lì puoi correggere una riga digitata male.
import {
  aggiornaAvvisoOrdini, avviso, bottone, cella, cellaFiltro, cercaCon, chiedi, contesto, controlla, dataIt, entra, euro, importoScontato, indirizzo, invioNonChiude, oggi, parametro,
  pillola, preventivoRifiutato, quantita, rigaVuota, spiegaErrore, STATI_COMPUTAZIONE, supabase, uno, vuoto
} from "./comune.js?v=21"
import { preparaPagamento, registraAcquistiPagati } from "./scadenze.js?v=13"

const sessione = await entra()
if (sessione) {
  const corpo = document.querySelector("#righe")
  const cerca = document.querySelector("#cerca")
  const scheda = document.querySelector("#scheda")
  const modale = document.querySelector("#modale")
  const form = document.querySelector("#modulo")
  const filtroProdotto = parametro("prodotto")
  const filtroMovimento = parametro("movimento")
  const daMagazzino = parametro("da") === "magazzino"
  const corpoAcquistare = document.querySelector("#righe-acquistare")
  const modalePagamento = document.querySelector("#modale-pagamento")
  const salvaPagamentoBottone = document.querySelector("#salva-pagamento")
  const casellaCumulativi = document.querySelector("#acquisti-cumulativi")
  const bottoneCumulativi = document.querySelector("#segna-cumulativi")
  const totaleCumulativi = document.querySelector("#totale-cumulativi")
  let vocePagamentoAperta = []
  let cumulativo = false
  let scelti = new Set()
  const pagamento = preparaPagamento(document.querySelector("#pagamento-acquisto"), () => {
    return vocePagamentoAperta.reduce((somma, voce) => somma + Number(voce.importo || 0), 0)
  }, { dividiRate: true, giorniPagamento: true })
  let movimenti = []
  let fabbisogni = []
  let aperto = null
  let inModifica = null

  casellaCumulativi.addEventListener("change", () => {
    cumulativo = casellaCumulativi.checked
    if (!cumulativo) scelti = new Set()
    aggiornaBarraCumulativi()
    disegnaFabbisogno()
  })
  bottoneCumulativi.addEventListener("click", () => {
    const voci = fabbisogni.filter((voce) => scelti.has(voce.id)).map(voceAcquisto).filter(Boolean)
    if (!voci.length) {
      avviso("Spunta i prodotti da acquistare insieme.", "info")
      return
    }
    apriPagamento(voci)
  })
  corpoAcquistare.addEventListener("change", (evento) => {
    if (!evento.target.classList.contains("scegli-cumulo")) return
    const id = evento.target.dataset.id
    if (evento.target.checked) scelti.add(id)
    else scelti.delete(id)
    aggiornaBarraCumulativi()
  })
  document.querySelector("#chiudi-pagamento").addEventListener("click", () => modalePagamento.close())
  document.querySelector("#modulo-pagamento").addEventListener("submit", salvaPagamento)
  modalePagamento.addEventListener("click", (evento) => {
    if (evento.target === modalePagamento) modalePagamento.close()
  })
  document.querySelector("#chiudi-scheda").addEventListener("click", () => scheda.close())
  scheda.addEventListener("close", () => {
    if (daMagazzino) location.href = "magazzino.html"
  })
  document.querySelector("#elimina-movimento").addEventListener("click", () => {
    if (aperto) elimina(aperto)
  })
  document.querySelector("#chiudi-modale").addEventListener("click", () => modale.close())
  form.addEventListener("submit", salvaRiga)
  invioNonChiude(form)
  cerca.addEventListener("input", () => {
    disegna(filtra(cerca.value))
    disegnaFabbisogno()
  })
  await carica()

  async function carica(riapriId = "") {
    try {
      await caricaFabbisogno()
      movimenti = controlla(await supabase.from("movimenti_magazzino").select(`
        *,
        prodotti (descrizione, codice, unita_misura, fornitori (id, nome))
      `).eq("tipo", "carico").order("data", { ascending: false }).order("creato_il", { ascending: false })) || []
      preparaTitolo()
      const elenco = filtra(cerca.value)
      disegna(elenco)
      const daAprire = riapriId || filtroMovimento
      if (daAprire) {
        const acquisto = trovaAcquisto(daAprire)
        if (acquisto) apri(acquisto)
        else if (filtroMovimento && !riapriId) avviso("Acquisto non trovato.", "errore")
        else if (scheda.open) scheda.close()
      }
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function caricaFabbisogno() {
    let risposta = await supabase.from("offerte_prodotto").select(`
      id, quantita, prezzo, sconto, sconto_1, sconto_2, computazione_riga_id,
      prodotti (id, descrizione, unita_misura, fornitori (nome)),
      computazione_righe (quantita),
      computazioni (id, titolo, stato, lavori (titolo), offerte (stato))
    `).eq("stato", "da_acquistare").order("creato_il", { ascending: true })
    if (risposta.error && /computazione_righe|computazione_riga_id/i.test(risposta.error.message || "")) {
      risposta = await supabase.from("offerte_prodotto").select(`
        id, quantita, prezzo, sconto, sconto_1, sconto_2,
        prodotti (id, descrizione, unita_misura, fornitori (nome)),
        computazioni (id, titolo, stato, lavori (titolo), offerte (stato))
      `).eq("stato", "da_acquistare").order("creato_il", { ascending: true })
    }
    const { data, error } = risposta
    if (error) {
      fabbisogni = []
      const testo = String(error.message || "")
      if (/computazione_id|quantita|schema cache|could not find|does not exist/i.test(testo)) {
        avviso("Per dividere i prodotti da acquistare per computazione, esegui una volta il file offerte_prodotto_computazione.sql.", "info")
      } else {
        avviso(spiegaErrore(error), "errore")
      }
      disegnaFabbisogno()
      aggiornaBarraCumulativi()
      return
    }
    fabbisogni = (data || []).filter((voce) => !preventivoRifiutato(voce))
    await allineaQuantitaDaAcquistare(fabbisogni)
    const presenti = new Set(fabbisogni.map((voce) => voce.id))
    scelti = new Set([...scelti].filter((id) => presenti.has(id)))
    disegnaFabbisogno()
    aggiornaBarraCumulativi()
  }

  function quantitaDaAcquistare(voce) {
    const daComputazione = Number(uno(voce?.computazione_righe)?.quantita)
    if (daComputazione > 0) return daComputazione
    const daOfferta = Number(voce?.quantita)
    return daOfferta > 0 ? daOfferta : 1
  }

  async function allineaQuantitaDaAcquistare(righe) {
    for (const voce of righe) {
      const giusta = quantitaDaAcquistare(voce)
      if (!(giusta > 0) || Number(voce.quantita) === giusta) continue
      const { error } = await supabase.from("offerte_prodotto").update({ quantita: giusta }).eq("id", voce.id)
      if (!error) voce.quantita = giusta
    }
  }

  function disegnaFabbisogno() {
    const ago = cerca.value.trim().toLowerCase()
    const visibili = fabbisogni.filter((voce) => {
      if (!ago) return true
      const prodotto = uno(voce.prodotti)
      const fornitore = uno(prodotto?.fornitori)
      const computazione = uno(voce.computazioni)
      const lavoro = uno(computazione?.lavori)
      const testo = `${prodotto?.descrizione || ""} ${fornitore?.nome || ""} ${lavoro?.titolo || ""} ${computazione?.titolo || ""}`
      return testo.toLowerCase().includes(ago)
    })
    if (!visibili.length) {
      rigaVuota(corpoAcquistare, 5, fabbisogni.length
        ? "Nessun prodotto da acquistare corrisponde alla ricerca."
        : "Nessun prodotto da acquistare. Si aggiungono quando metti un prodotto in un preventivo.")
      return
    }
    const raccolti = new Map()
    for (const voce of visibili) {
      const computazione = uno(voce.computazioni)
      const chiave = computazione?.id || "nessuna"
      if (!raccolti.has(chiave)) raccolti.set(chiave, { computazione, righe: [] })
      raccolti.get(chiave).righe.push(voce)
    }
    const ordine = { accettata: 0, offerta: 1, bozza: 2, superata: 3 }
    const elenco = [...raccolti.values()].sort((a, b) => {
      const statoA = ordine[a.computazione?.stato] ?? 4
      const statoB = ordine[b.computazione?.stato] ?? 4
      if (statoA !== statoB) return statoA - statoB
      const nomeA = uno(a.computazione?.lavori)?.titolo || ""
      const nomeB = uno(b.computazione?.lavori)?.titolo || ""
      return nomeA.localeCompare(nomeB, "it")
    })
    corpoAcquistare.replaceChildren()
    for (const gruppo of elenco) {
      const testata = document.createElement("tr")
      testata.className = "gruppo-computazione"
      const cellaGruppo = document.createElement("td")
      cellaGruppo.colSpan = 5
      const computazione = gruppo.computazione
      const lavoro = uno(computazione?.lavori)
      cellaGruppo.textContent = computazione
        ? `${lavoro?.titolo || "Lavoro"} — ${computazione.titolo || "Computazione"}`
        : "Senza computazione"
      if (computazione?.stato) cellaGruppo.append(pillola(computazione.stato, STATI_COMPUTAZIONE))
      testata.append(cellaGruppo)
      corpoAcquistare.append(testata)
      const righe = [...gruppo.righe].sort((a, b) => {
        const nomeA = uno(a.prodotti)?.descrizione || ""
        const nomeB = uno(b.prodotti)?.descrizione || ""
        return nomeA.localeCompare(nomeB, "it")
      })
      for (const voce of righe) {
        const prodotto = uno(voce.prodotti)
        const fornitore = uno(prodotto?.fornitori)
        const pezzi = quantitaDaAcquistare(voce)
        const unitario = importoScontato(voce.prezzo, voce.sconto, voce.sconto_1, voce.sconto_2)
        const azioni = document.createElement("td")
        azioni.className = "azioni-riga"
        if (!cumulativo) azioni.append(bottone("Segna acquistata", () => segnaAcquistata(voce), "secondario"))
        const tr = document.createElement("tr")
        const nome = document.createElement("td")
        if (cumulativo) {
          const scelta = document.createElement("label")
          scelta.className = "scegli-riga"
          const casella = document.createElement("input")
          casella.type = "checkbox"
          casella.className = "scegli-cumulo"
          casella.dataset.id = voce.id
          casella.checked = scelti.has(voce.id)
          const testo = document.createElement("span")
          testo.textContent = prodotto?.descrizione || ""
          scelta.append(casella, testo)
          nome.append(scelta)
        } else {
          nome.textContent = prodotto?.descrizione || ""
        }
        tr.append(
          nome,
          cella(fornitore?.nome || "Senza fornitore"),
          cella(`${quantita(pezzi)} ${prodotto?.unita_misura || "pz"}`),
          cella(euro(Math.round(unitario * pezzi * 100) / 100)),
          azioni
        )
        corpoAcquistare.append(tr)
      }
    }
  }

  function voceAcquisto(voce) {
    const prodotto = uno(voce.prodotti)
    const fornitore = uno(prodotto?.fornitori)
    const pezzi = quantitaDaAcquistare(voce)
    const unitario = importoScontato(voce.prezzo, voce.sconto, voce.sconto_1, voce.sconto_2)
    if (!prodotto?.id) return null
    return {
      id: voce.id,
      prodottoId: prodotto.id,
      prodotto: prodotto.descrizione || "Prodotto",
      fornitore: fornitore?.nome || "Senza fornitore",
      pezzi,
      prezzoUnitario: unitario,
      importo: Math.round(unitario * pezzi * 100) / 100
    }
  }

  function aggiornaBarraCumulativi() {
    bottoneCumulativi.hidden = !cumulativo
    const selezionate = fabbisogni.filter((voce) => scelti.has(voce.id)).map(voceAcquisto).filter(Boolean)
    const totale = selezionate.reduce((somma, voce) => somma + Number(voce.importo || 0), 0)
    totaleCumulativi.hidden = !cumulativo
    totaleCumulativi.textContent = selezionate.length
      ? `Totale selezionato: ${euro(totale)}`
      : "Spunta i prodotti da mettere nello stesso pagamento."
  }

  function segnaAcquistata(voce) {
    const preparata = voceAcquisto(voce)
    if (!preparata) {
      avviso("Non trovo il prodotto di questa riga.", "errore")
      return
    }
    apriPagamento([preparata])
  }

  function apriPagamento(voci) {
    vocePagamentoAperta = voci
    const totale = voci.reduce((somma, voce) => somma + Number(voce.importo || 0), 0)
    document.querySelector("#pagamento-prodotto").textContent = `${voci.map((voce) => voce.prodotto).join(", ")} · ${euro(totale)}`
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
    if (!vocePagamentoAperta.length) return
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
      await registraAcquistiPagati({ voci: vocePagamentoAperta, piano, fattura })
      scelti = new Set()
      modalePagamento.close()
      await carica()
      aggiornaBarraCumulativi()
      aggiornaAvvisoOrdini()
    } catch (errore) {
      const testo = String(errore?.message || "")
      avvisoPagamento(/movimento_id|schema cache|could not find/i.test(testo)
        ? "Per salvare il pagamento, in Supabase esegui di nuovo il file offerte_prodotto_computazione.sql."
        : spiegaErrore(errore))
    } finally {
      salvaPagamentoBottone.disabled = false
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

  function trovaAcquisto(movimentoId) {
    return gruppi().find((gruppo) => gruppo.righe.some((riga) => riga.id === movimentoId)) || null
  }

  function preparaTitolo() {
    const titolo = document.querySelector("h1")
    const prodottoId = filtroProdotto || prodottoDelMovimento()
    if (prodottoId) {
      const esempio = movimenti.find((movimento) => movimento.prodotto_id === prodottoId)
      const nome = uno(esempio?.prodotti)?.descrizione
      titolo.textContent = nome ? `Acquisti di ${nome}` : "Acquisti del prodotto"
      document.title = `${titolo.textContent} · Albino`
      contesto("Solo gli acquisti di questo prodotto", "acquisti.html")
      return
    }
    titolo.textContent = "Acquisti"
    document.title = "Acquisti · Albino"
    contesto("")
  }

  function prodottoDelMovimento() {
    return movimenti.find((movimento) => movimento.id === filtroMovimento)?.prodotto_id || ""
  }

  function gruppi() {
    const raccolti = new Map()
    for (const movimento of movimenti) {
      const prodotto = uno(movimento.prodotti)
      const fornitore = uno(prodotto?.fornitori)
      const chiave = `${String(movimento.data).slice(0, 10)}|${fornitore?.id || ""}`
      if (!raccolti.has(chiave)) {
        raccolti.set(chiave, {
          chiave,
          data: movimento.data,
          fornitore: fornitore?.nome || "Senza fornitore",
          righe: []
        })
      }
      raccolti.get(chiave).righe.push(movimento)
    }
    return [...raccolti.values()]
  }

  function spesaDi(acquisto) {
    return acquisto.righe.reduce((somma, riga) => {
      return somma + Number(riga.quantita) * Number(riga.prezzo_acquisto || 0)
    }, 0)
  }

  function filtra(testo) {
    const ago = testo.trim().toLowerCase()
    const prodottoId = filtroProdotto || prodottoDelMovimento()
    return gruppi().filter((acquisto) => {
      if (prodottoId && !acquisto.righe.some((riga) => riga.prodotto_id === prodottoId)) return false
      if (!ago) return true
      const nomi = acquisto.righe.map((riga) => {
        const prodotto = uno(riga.prodotti)
        return `${prodotto?.descrizione || ""} ${prodotto?.codice || ""}`
      }).join(" ")
      return `${acquisto.fornitore} ${nomi} ${dataIt(acquisto.data)} ${euro(spesaDi(acquisto))}`.toLowerCase().includes(ago)
    })
  }

  function disegna(righe) {
    if (!righe.length) {
      const vuotoPerRicerca = cerca.value.trim() && gruppi().length
      rigaVuota(corpo, 4, vuotoPerRicerca
        ? "Nessun acquisto corrisponde alla ricerca."
        : "Nessun acquisto. Li registri in Magazzino, con Nuovo.")
      return
    }
    corpo.replaceChildren()
    for (const acquisto of righe) {
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(
        bottone("Apri", () => apri(acquisto)),
        bottone("Elimina", () => elimina(acquisto), "pericolo")
      )
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const data = dataIt(acquisto.data)
      const spesa = euro(spesaDi(acquisto))
      tr.append(
        cellaFiltro(data, filtraTesto, attivo(data)),
        cellaFiltro(acquisto.fornitore, filtraTesto, attivo(acquisto.fornitore)),
        cellaFiltro(spesa, filtraTesto, attivo(spesa)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function apri(acquisto) {
    aperto = acquisto
    document.querySelector("#scheda-titolo").textContent = acquisto.fornitore
    document.querySelector("#scheda-sommario").textContent =
      `${dataIt(acquisto.data)} · Spesa complessiva ${euro(spesaDi(acquisto))}`
    const righe = document.querySelector("#scheda-righe")
    righe.replaceChildren()
    const ordinati = [...acquisto.righe].sort((a, b) => {
      const nomeA = uno(a.prodotti)?.descrizione || ""
      const nomeB = uno(b.prodotti)?.descrizione || ""
      return nomeA.localeCompare(nomeB, "it")
    })
    for (const riga of ordinati) {
      const prodotto = uno(riga.prodotti)
      const prezzo = Number(riga.prezzo_acquisto || 0)
      const importo = Number(riga.quantita) * prezzo
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(bottone("Modifica", () => modificaRiga(riga)))
      const tr = document.createElement("tr")
      tr.append(
        cella(prodotto?.descrizione),
        cella(`${quantita(riga.quantita)} ${prodotto?.unita_misura || ""}`.trim()),
        cella(euro(prezzo)),
        cella(euro(importo)),
        azioni
      )
      righe.append(tr)
    }
    if (!scheda.open) scheda.showModal()
  }

  function modificaRiga(riga) {
    inModifica = riga
    const prodotto = uno(riga.prodotti)
    document.querySelector("#prodotto-nome").textContent = prodotto?.descrizione || "Prodotto"
    form.data.value = String(riga.data).slice(0, 10)
    form.quantita.value = Number(riga.quantita)
    form.prezzo_acquisto.value = Number(riga.prezzo_acquisto || 0).toFixed(2)
    form.note.value = riga.note || ""
    avvisoModale("")
    modale.showModal()
    form.quantita.focus()
  }

  function avvisoModale(testo, tipo = "") {
    const elemento = document.querySelector("#avviso-modale")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = `avviso ${tipo}`.trim()
    elemento.textContent = testo
  }

  async function salvaRiga(evento) {
    evento.preventDefault()
    if (!inModifica) return
    const pezzi = Number(form.quantita.value)
    const prezzo = Number(form.prezzo_acquisto.value)
    if (!(pezzi > 0)) {
      avvisoModale("La quantità deve essere maggiore di zero.", "errore")
      return
    }
    if (!(prezzo >= 0)) {
      avvisoModale("Il prezzo non può essere negativo.", "errore")
      return
    }
    try {
      controlla(await supabase.from("movimenti_magazzino").update({
        data: form.data.value,
        quantita: pezzi,
        prezzo_acquisto: prezzo,
        note: vuoto(form.note.value)
      }).eq("id", inModifica.id))
      const idSalvato = inModifica.id
      inModifica = null
      modale.close()
      avviso("Movimento aggiornato.")
      await carica(idSalvato)
    } catch (errore) {
      avvisoModale(spiegaErrore(errore), "errore")
    }
  }

  async function elimina(acquisto) {
    const quanti = acquisto.righe.length
    const cosa = quanti === 1 ? "questo acquisto" : `questo acquisto e i suoi ${quanti} prodotti`
    if (!await chiedi(`Eliminare ${cosa} di ${acquisto.fornitore} del ${dataIt(acquisto.data)}?`)) return
    try {
      controlla(await supabase.from("movimenti_magazzino").delete().in("id", acquisto.righe.map((riga) => riga.id)))
      avviso("Acquisto eliminato.")
      if (scheda.open) scheda.close()
      if (acquisto.righe.some((riga) => riga.id === filtroMovimento)) {
        const prodottoId = prodottoDelMovimento()
        location.href = prodottoId ? indirizzo("acquisti.html", { prodotto: prodottoId }) : "acquisti.html"
        return
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
