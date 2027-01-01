import {
  avviso, cella, contesto, controlla, dataIt, entra, euro, importoScontato, oggi, parametro, quantita, rigaVuota, spiegaErrore, supabase, uno
} from "./comune.js?v=21"
import { arrotonda } from "./totali.js?v=2"
import { preparaPagamento, registraFatturaPassivaLibera, sincronizzaAvvisoPagato } from "./scadenze.js?v=13"

const cerca = document.querySelector("#cerca")
const corpo = document.querySelector("#righe")
const filtroAnno = /^\d{4}$/.test(parametro("anno")) ? parametro("anno") : ""
let tutte = []
let rataAperta = null

const modale = document.querySelector("#modale-fattura")
const form = document.querySelector("#modulo-fattura")
const campoImporto = document.querySelector("#fattura-importo")
const pagamento = preparaPagamento(document.querySelector("#pagamento"), () => Number(campoImporto.value), { dividiRate: true, giorniPagamento: true })

const sessione = await entra()
if (sessione) {
  if (filtroAnno) contesto(`Solo le fatture del ${filtroAnno}`, "fatture-passive.html")
  cerca.addEventListener("input", disegna)
  document.querySelector("#aggiungi").addEventListener("click", apriModale)
  document.querySelector("#chiudi-fattura").addEventListener("click", () => modale.close())
  campoImporto.addEventListener("input", () => pagamento.aggiorna())
  form.addEventListener("submit", salva)
  document.querySelector("#chiudi-prodotti").addEventListener("click", () => document.querySelector("#modale-prodotti").close())
  document.querySelector("#chiudi-rata").addEventListener("click", () => document.querySelector("#modale-rata").close())
  document.querySelector("#modulo-rata").addEventListener("submit", confermaPagamento)
  await carica()
}

function apriModale() {
  form.reset()
  document.querySelector("#fattura-data").value = oggi()
  pagamento.resetta()
  avvisoModale("")
  modale.showModal()
  document.querySelector("#voce-descrizione").focus()
}

async function salva(evento) {
  evento.preventDefault()
  const descrizione = document.querySelector("#voce-descrizione").value.trim()
  const fattura = leggiFattura()
  if (!descrizione) {
    avvisoModale("Scrivi cosa stai pagando, per esempio bolletta luce.")
    return
  }
  if (fattura.errore) {
    avvisoModale(fattura.errore)
    return
  }
  const piano = pagamento.leggi()
  if (piano.errore) {
    avvisoModale(piano.errore)
    return
  }
  const bottone = document.querySelector("#salva-fattura")
  bottone.disabled = true
  try {
    await registraFatturaPassivaLibera({ descrizione, fattura, piano })
    modale.close()
    await carica()
    avviso("Fattura salvata. L'avviso è in agenda.")
  } catch (errore) {
    avvisoModale(spiegaErrore(errore))
  } finally {
    bottone.disabled = false
  }
}

function leggiFattura() {
  const numero = document.querySelector("#fattura-numero").value.trim()
  const data = document.querySelector("#fattura-data").value
  const emettitore = document.querySelector("#fattura-emettitore").value.trim()
  const metodo = document.querySelector("#fattura-metodo").value
  const importo = Number(campoImporto.value)
  if (!numero) return { errore: "Scrivi il numero fattura." }
  if (!data) return { errore: "Indica la data fattura." }
  if (!emettitore) return { errore: "Scrivi chi ha emesso la fattura." }
  if (!metodo) return { errore: "Scegli la modalità di pagamento: contante, RiBa o bonifico." }
  if (!(importo > 0)) return { errore: "L'importo deve essere maggiore di zero." }
  return { numero, data, emettitore, metodo }
}

function avvisoModale(testo) {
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

async function carica() {
  try {
    let risposta = await supabase.from("fatture_passive").select(
      "id, numero, data_fattura, emettitore, metodo, importo, descrizione"
    ).order("data_fattura", { ascending: false })
    if (risposta.error && /descrizione/i.test(risposta.error.message || "")) {
      risposta = await supabase.from("fatture_passive").select(
        "id, numero, data_fattura, emettitore, metodo, importo"
      ).order("data_fattura", { ascending: false })
    }
    const fatture = controlla(risposta) || []
    const ids = fatture.map((fattura) => fattura.id)
    const [prodotti, rate] = await Promise.all([caricaProdotti(ids), caricaRate(ids)])
    tutte = fatture.map((fattura) => ({
      ...fattura,
      prodotti: prodotti.get(fattura.id) || [],
      rate: rate.get(fattura.id) || []
    }))
    disegna()
  } catch (errore) {
    const testo = String(errore?.message || "")
    if (/fatture_passive|schema cache|could not find|does not exist/i.test(testo)) {
      avviso("Le fatture passive non sono ancora pronte. In Supabase esegui di nuovo il file fatture_passive.sql.", "errore")
      return
    }
    avviso(spiegaErrore(errore), "errore")
  }
}

async function caricaProdotti(ids) {
  const mappa = new Map()
  if (!ids.length) return mappa
  const risposta = await supabase.from("offerte_prodotto").select(
    "fattura_passiva_id, quantita, prezzo, sconto, sconto_1, sconto_2, prodotti (descrizione, unita_misura)"
  ).in("fattura_passiva_id", ids)
  if (risposta.error) return mappa
  for (const riga of risposta.data || []) {
    const elenco = mappa.get(riga.fattura_passiva_id) || []
    elenco.push(riga)
    mappa.set(riga.fattura_passiva_id, elenco)
  }
  return mappa
}

async function caricaRate(ids) {
  const mappa = new Map()
  if (!ids.length) return mappa
  let risposta = await supabase.from("scadenze").select(
    "id, fattura_passiva_id, numero, importo, data_scadenza, pagata, data_pagamento, appunto_id"
  ).in("fattura_passiva_id", ids).order("numero", { ascending: true })
  if (risposta.error && /data_pagamento/i.test(risposta.error.message || "")) {
    risposta = await supabase.from("scadenze").select(
      "id, fattura_passiva_id, numero, importo, data_scadenza, pagata, appunto_id"
    ).in("fattura_passiva_id", ids).order("numero", { ascending: true })
  }
  if (risposta.error) return mappa
  for (const rata of risposta.data || []) {
    const elenco = mappa.get(rata.fattura_passiva_id) || []
    elenco.push(rata)
    mappa.set(rata.fattura_passiva_id, elenco)
  }
  return mappa
}

function disegna() {
  const ago = cerca.value.trim().toLowerCase()
  const visibili = tutte.filter((fattura) => {
    if (filtroAnno && String(fattura.data_fattura || "").slice(0, 4) !== filtroAnno) return false
    if (!ago) return true
    return `${fattura.numero} ${fattura.emettitore} ${fattura.metodo} ${fattura.descrizione || ""} ${prodottiDi(fattura)}`.toLowerCase().includes(ago)
  })
  const quanteRate = Math.max(2, ...tutte.map((fattura) => {
    const n = rateOrdinate(fattura).length
    return n > 1 ? n : 0
  }))
  const colonne = preparaIntestazione(quanteRate)
  corpo.replaceChildren()
  disegnaPiede(visibili)
  if (!visibili.length) {
    rigaVuota(corpo, colonne, tutte.length
      ? (ago ? "Nessuna fattura corrisponde alla ricerca." : "Nessuna fattura in questo elenco.")
      : "Nessuna fattura passiva. Si crea quando in Scadenze segni un prodotto come acquistato.")
    return
  }
  for (const fattura of visibili) {
    const tr = document.createElement("tr")
    tr.className = String(fattura.descrizione || "").trim() ? "altra-spesa" : "da-preventivo"
    const rate = rateOrdinate(fattura)
    const unica = rate.length === 1
    const totale = cella(euro(fattura.importo))
    totale.classList.add("soldi")
    tr.append(
      cella(fattura.emettitore),
      cellaNumero(fattura),
      cella(dataIt(fattura.data_fattura)),
      cella(fattura.metodo),
      cellaRata(fattura, unica ? rate[0] : null, "Unica")
    )
    for (let indice = 0; indice < quanteRate; indice += 1) {
      tr.append(cellaRata(fattura, unica ? null : rate[indice], `Rata ${indice + 1}`))
    }
    tr.append(totale)
    corpo.append(tr)
  }
}

function pagatoFattura(fattura) {
  return arrotonda((fattura.rate || []).reduce((somma, rata) => {
    return somma + (rata.pagata ? Number(rata.importo || 0) : 0)
  }, 0))
}

function daPagareFattura(fattura) {
  return Math.max(arrotonda(Number(fattura.importo || 0) - pagatoFattura(fattura)), 0)
}

function disegnaPiede(visibili) {
  let totale = 0
  let pagato = 0
  let daPagare = 0
  for (const fattura of visibili) {
    totale += Number(fattura.importo || 0)
    pagato += pagatoFattura(fattura)
    daPagare += daPagareFattura(fattura)
  }
  document.querySelector("#piede-importo").textContent = euro(arrotonda(totale))
  document.querySelector("#piede-pagato").textContent = euro(arrotonda(pagato))
  document.querySelector("#piede-da-pagare").textContent = euro(arrotonda(daPagare))
}

function preparaIntestazione(quanteRate) {
  const riga = document.querySelector("#intestazione")
  const nomi = ["Emettitore", "Numero", "Data", "Modalità", "Unica"]
  for (let indice = 1; indice <= quanteRate; indice += 1) nomi.push(`Rata ${indice}`)
  nomi.push("Totale")
  riga.replaceChildren()
  for (const nome of nomi) {
    const th = document.createElement("th")
    th.textContent = nome
    if (nome === "Unica" || nome.startsWith("Rata") || nome === "Totale") th.classList.add("soldi")
    riga.append(th)
  }
  return nomi.length
}

function rateOrdinate(fattura) {
  return [...(fattura.rate || [])].sort((a, b) => Number(a.numero) - Number(b.numero))
}

function cellaNumero(fattura) {
  const td = cella(fattura.numero)
  td.classList.add("apre")
  td.title = "Mostra i prodotti di questa fattura"
  td.addEventListener("click", () => apriProdotti(fattura))
  return td
}

function cellaRata(fattura, rata, etichetta) {
  if (!rata) {
    const vuota = cella("—")
    vuota.classList.add("soldi")
    return vuota
  }
  const td = cella(euro(rata.importo))
  td.classList.add("soldi", "apre")
  if (rata.pagata) td.classList.add("gia-pagata")
  td.title = rata.pagata ? "Questa parte è già pagata" : "Segna questa parte come pagata"
  const data = document.createElement("div")
  data.className = "muted"
  const scadenza = dataIt(rata.data_scadenza)
  const pagataIl = rata.pagata && rata.data_pagamento ? ` · Pagata il ${dataIt(rata.data_pagamento)}` : ""
  data.textContent = rata.pagata ? `${scadenza}${pagataIl || " · Pagata"}` : scadenza
  td.append(data)
  td.addEventListener("click", () => apriRata(fattura, rata, etichetta))
  return td
}

function apriProdotti(fattura) {
  document.querySelector("#prodotti-titolo").textContent = fattura.numero
    ? `Fattura n. ${fattura.numero}`
    : "Prodotti"
  const corpoProdotti = document.querySelector("#prodotti-corpo")
  corpoProdotti.replaceChildren()
  corpoProdotti.append(elencoProdotti(fattura))
  document.querySelector("#modale-prodotti").showModal()
}

function elencoProdotti(fattura) {
  const box = document.createElement("div")
  box.className = "prodotti-fattura"
  const righe = [...(fattura.prodotti || [])].sort((a, b) => {
    const nomeA = uno(a.prodotti)?.descrizione || ""
    const nomeB = uno(b.prodotti)?.descrizione || ""
    return nomeA.localeCompare(nomeB, "it")
  })
  if (!righe.length) {
    const vuoto = document.createElement("p")
    vuoto.className = "muted"
    vuoto.textContent = fattura.descrizione || "Nessun prodotto collegato a questa fattura."
    box.append(vuoto)
    return box
  }
  const tabella = document.createElement("table")
  const testa = document.createElement("thead")
  const intestazione = document.createElement("tr")
  for (const testo of ["Prodotto", "Quantità", "Importo"]) {
    const th = document.createElement("th")
    th.textContent = testo
    intestazione.append(th)
  }
  testa.append(intestazione)
  const corpoTabella = document.createElement("tbody")
  for (const riga of righe) {
    const prodotto = uno(riga.prodotti)
    const pezzi = Number(riga.quantita) > 0 ? Number(riga.quantita) : 1
    const unita = prodotto?.unita_misura || "pz"
    const unitario = importoScontato(riga.prezzo, riga.sconto, riga.sconto_1, riga.sconto_2)
    const importo = Math.round(unitario * pezzi * 100) / 100
    const voce = document.createElement("tr")
    voce.append(
      cella(prodotto?.descrizione || "Prodotto"),
      cella(`${quantita(pezzi)} ${unita}`),
      cella(euro(importo))
    )
    corpoTabella.append(voce)
  }
  tabella.append(testa, corpoTabella)
  box.append(tabella)
  return box
}

function apriRata(fattura, rata, etichetta) {
  rataAperta = { fattura, rata, etichetta }
  const quante = rateOrdinate(fattura).length
  const nome = quante <= 1 ? "Unica" : `${etichetta} di ${quante}`
  document.querySelector("#rata-titolo").textContent = nome
  document.querySelector("#rata-testo").textContent =
    `${fattura.emettitore || "Fattura"} n. ${fattura.numero || "—"} · ${euro(rata.importo)} · scade il ${dataIt(rata.data_scadenza)}`
  const campoData = document.querySelector("#rata-data-campo")
  campoData.hidden = Boolean(rata.pagata)
  document.querySelector("#rata-data").value = rata.pagata ? (rata.data_pagamento || oggi()) : oggi()
  document.querySelector("#salva-rata").textContent = rata.pagata ? "Annulla pagamento" : "Segna pagata"
  avvisoRata("")
  document.querySelector("#modale-rata").showModal()
}

async function confermaPagamento(evento) {
  evento.preventDefault()
  if (!rataAperta?.rata?.id) return
  const pagata = !rataAperta.rata.pagata
  const dataPagamento = document.querySelector("#rata-data").value
  if (pagata && !dataPagamento) {
    avvisoRata("Indica la data del pagamento.")
    return
  }
  const bottone = document.querySelector("#salva-rata")
  bottone.disabled = true
  try {
    const aggiornamento = { pagata, data_pagamento: pagata ? dataPagamento : null }
    const risposta = await supabase.from("scadenze").update(aggiornamento).eq("id", rataAperta.rata.id)
    if (risposta.error && /data_pagamento/i.test(risposta.error.message || "")) {
      throw new Error("Per salvare la data del pagamento, in Supabase esegui di nuovo il file fatture_passive.sql.")
    }
    controlla(risposta)
    let testo = pagata
      ? "Pagamento registrato. Se c'era un avviso in agenda, si ferma."
      : "Pagamento annullato."
    if (rataAperta.rata.appunto_id) {
      const { error } = await supabase.from("appunti").update({ fatto: pagata }).eq("id", rataAperta.rata.appunto_id)
      if (error) testo = "L'elenco è aggiornato, ma l'avviso in agenda non è cambiato."
      else await sincronizzaAvvisoPagato(rataAperta.rata.appunto_id, pagata, rataAperta.rata.data_scadenza)
    }
    document.querySelector("#modale-rata").close()
    await carica()
    avviso(testo)
  } catch (errore) {
    avvisoRata(spiegaErrore(errore))
  } finally {
    bottone.disabled = false
  }
}

function avvisoRata(testo) {
  const elemento = document.querySelector("#avviso-rata")
  if (!testo) {
    elemento.hidden = true
    elemento.textContent = ""
    return
  }
  elemento.hidden = false
  elemento.className = "avviso errore"
  elemento.textContent = testo
}

function prodottiDi(fattura) {
  return (fattura.prodotti || []).map((riga) => uno(riga.prodotti)?.descrizione || "").join(" ")
}
