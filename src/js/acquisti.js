// Elenco degli acquisti, dal più recente.
// Uno stesso giorno e uno stesso fornitore formano un acquisto.
// Apri mostra i prodotti; da lì puoi correggere una riga digitata male.
import {
  avviso, bottone, cella, cellaFiltro, cercaCon, chiedi, contesto, controlla, dataIt, entra, euro, indirizzo, invioNonChiude, parametro,
  quantita, rigaVuota, spiegaErrore, supabase, uno, vuoto
} from "./comune.js"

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
  let movimenti = []
  let aperto = null
  let inModifica = null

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
  cerca.addEventListener("input", () => disegna(filtra(cerca.value)))
  await carica()

  async function carica(riapriId = "") {
    try {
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
