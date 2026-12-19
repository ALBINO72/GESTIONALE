import { avviso, entra, euro, indirizzo, offertaAccettata, spiegaErrore, supabase, uno } from "./comune.js?v=11"
import { preparaAggiornamenti } from "./aggiornamenti.js"
import { arrotonda, totaliDopoStorno } from "./totali.js?v=2"

const sessione = await entra()
const selettoreAnno = document.querySelector("#anno")
let archivio = null

if (sessione) {
  preparaAggiornamenti()
  selettoreAnno.addEventListener("change", disegna)
  await carica()
}

async function carica() {
  try {
    const [clienti, cantieri, lavori, offerte, fatture, prodotti, movimenti, passive] = await Promise.all([
      leggi("clienti", "id, tipo"),
      leggi("cantieri", "id, stato"),
      leggi("lavori", "id, stato"),
      leggi("offerte", `
        id, stato, data,
        computazioni (
          lavori (
            id,
            unita (
              cantieri (
                id,
                clienti ( id )
              )
            )
          )
        )
      `),
      leggiFatture(),
      leggi("prodotti", "id, giacenza_minima"),
      leggi("movimenti_magazzino", "prodotto_id, tipo, quantita"),
      leggiFatturePassive()
    ])
    archivio = { clienti, cantieri, lavori, offerte, fatture, prodotti, movimenti, passive }
    riempiAnni()
    disegna()
  } catch (errore) {
    avviso(spiegaErrore(errore), "errore")
  }
}

function riempiAnni() {
  const corrente = String(new Date().getFullYear())
  const trovati = new Set([corrente])
  for (const offerta of archivio.offerte) trovati.add(annoDi(offerta.data))
  for (const fattura of archivio.passive || []) trovati.add(annoDi(fattura.data_fattura))
  trovati.delete("")
  const scelto = selettoreAnno.dataset.pronto === "1" ? selettoreAnno.value : corrente
  selettoreAnno.replaceChildren()
  const tutti = document.createElement("option")
  tutti.value = ""
  tutti.textContent = "Tutti"
  selettoreAnno.append(tutti)
  for (const anno of [...trovati].sort((a, b) => b.localeCompare(a))) {
    const opzione = document.createElement("option")
    opzione.value = anno
    opzione.textContent = anno
    selettoreAnno.append(opzione)
  }
  selettoreAnno.value = trovati.has(scelto) || scelto === "" ? scelto : corrente
  selettoreAnno.dataset.pronto = "1"
}

function disegna() {
  if (!archivio) return
  const anno = selettoreAnno.value
  const scelta = perAnno(anno)
  const { clienti, cantieri, lavori, offerte, fatture } = scelta
  const valide = fatture.filter((fattura) => fattura.stato !== "annullata")
  const daPagare = valide.filter((fattura) => fattura.stato === "emessa" || fattura.stato === "parziale")
  const fatturate = new Set(valide.map((fattura) => fattura.offerta_id))
  const passive = (archivio.passive || []).filter((fattura) => nelAnno(fattura.data_fattura, anno))
  const scorte = scorteMagazzino()
  document.querySelector("#conteggi").replaceChildren(
    riga("Clienti", "due", [
      scheda(indirizzo("clienti.html", { tipo: "privato" }), "Clienti privati", conta(clienti, (cliente) => cliente.tipo !== "azienda")),
      scheda(indirizzo("clienti.html", { tipo: "azienda" }), "Clienti azienda", conta(clienti, (cliente) => cliente.tipo === "azienda"))
    ]),
    riga("Cantieri", "tre", [
      scheda(indirizzo("cantieri.html", { stato: "da_fare" }), "Cantieri da aprire", conta(cantieri, (cantiere) => cantiere.stato === "da_fare")),
      scheda(indirizzo("cantieri.html", { stato: "in_corso" }), "Cantieri aperti", conta(cantieri, (cantiere) => cantiere.stato === "in_corso")),
      scheda(indirizzo("cantieri.html", { stato: "chiuso" }), "Cantieri chiusi", conta(cantieri, (cantiere) => cantiere.stato === "chiuso"))
    ]),
    riga("Lavori", "quattro", [
      scheda(indirizzo("lavori.html", { stato: "ultimato" }), "Lavori chiusi", conta(lavori, (lavoro) => lavoro.stato === "ultimato")),
      scheda(indirizzo("lavori.html", { stato: "possibile" }), "Lavori possibili", conta(lavori, (lavoro) => lavoro.stato === "possibile")),
      scheda(indirizzo("lavori.html", { stato: "da_fare" }), "Lavori da fare", conta(lavori, (lavoro) => lavoro.stato === "da_fare")),
      scheda(indirizzo("lavori.html", { stato: "in_corso" }), "Lavori in corso", conta(lavori, (lavoro) => lavoro.stato === "in_corso"))
    ]),
    riga("Preventivi", "tre", [
      scheda(indirizzo("offerte.html", { stato: "emessa" }), "Preventivi emessi", conta(offerte, (offerta) => offerta.stato === "emessa")),
      scheda(indirizzo("offerte.html", { stato: "accettate" }), "Preventivi accettati", conta(offerte, (offerta) => offertaAccettata(offerta.stato) && !fatturate.has(offerta.id))),
      scheda(indirizzo("offerte.html", { stato: "rifiutata" }), "Preventivi rifiutati", conta(offerte, (offerta) => offerta.stato === "rifiutata"))
    ]),
    riga("Fatture attive", "tre", [
      scheda(indirizzo("fatture.html", { situazione: "emesse", anno: "tutti" }), "Emesso", euro(somma(valide, contoFattura))),
      scheda(indirizzo("fatture.html", { situazione: "pagata", anno: "tutti" }), "Pagate", euro(somma(valide, pagatoFattura))),
      scheda(indirizzo("fatture.html", { situazione: "aperte", anno: "tutti" }), "Da pagare", euro(somma(daPagare, restoFattura)))
    ]),
    riga("Fatture passive", "tre", [
      scheda(indirizzo("fatture-passive.html"), "Ricevute", euro(somma(passive, importoPassiva))),
      scheda(indirizzo("fatture-passive.html"), "Pagate", euro(somma(passive, pagatoPassiva))),
      scheda(indirizzo("fatture-passive.html"), "Da pagare", euro(somma(passive, restoPassiva)))
    ]),
    riga("Magazzino", "tre", [
      scheda(indirizzo("magazzino.html", { scorta: "minima" }), "Giacenza = minima", conta(scorte, (voce) => quasiUguale(voce.pezzi, voce.minima))),
      scheda(indirizzo("magazzino.html", { scorta: "sotto" }), "Giacenza sotto minima", conta(scorte, (voce) => voce.pezzi < voce.minima - 0.0001)),
      scheda(indirizzo("magazzino.html", { scorta: "esaurita" }), "Giacenza esaurita", conta(scorte, (voce) => voce.pezzi <= 0.0001))
    ])
  )
}

function scorteMagazzino() {
  const pezzi = new Map()
  for (const movimento of archivio.movimenti || []) {
    const delta = movimento.tipo === "carico" ? Number(movimento.quantita) : -Number(movimento.quantita)
    pezzi.set(movimento.prodotto_id, (pezzi.get(movimento.prodotto_id) || 0) + delta)
  }
  return (archivio.prodotti || [])
    .filter((prodotto) => pezzi.has(prodotto.id))
    .map((prodotto) => ({
      pezzi: pezzi.get(prodotto.id) || 0,
      minima: Number(prodotto.giacenza_minima ?? 5)
    }))
}

function quasiUguale(a, b) {
  return Math.abs(Number(a) - Number(b)) < 0.0001
}

function perAnno(anno) {
  if (!anno) {
    return {
      clienti: archivio.clienti,
      cantieri: archivio.cantieri,
      lavori: archivio.lavori,
      offerte: archivio.offerte,
      fatture: archivio.fatture
    }
  }
  const offerte = archivio.offerte.filter((offerta) => nelAnno(offerta.data, anno))
  const lavoriIds = new Set()
  const cantieriIds = new Set()
  const clientiIds = new Set()
  const offerteIds = new Set()
  for (const offerta of offerte) {
    offerteIds.add(offerta.id)
    const legame = legami(offerta)
    if (legame.lavoro) lavoriIds.add(legame.lavoro)
    if (legame.cantiere) cantieriIds.add(legame.cantiere)
    if (legame.cliente) clientiIds.add(legame.cliente)
  }
  return {
    offerte,
    clienti: archivio.clienti.filter((cliente) => clientiIds.has(cliente.id)),
    cantieri: archivio.cantieri.filter((cantiere) => cantieriIds.has(cantiere.id)),
    lavori: archivio.lavori.filter((lavoro) => lavoriIds.has(lavoro.id)),
    fatture: archivio.fatture.filter((fattura) => offerteIds.has(fattura.offerta_id))
  }
}

function legami(offerta) {
  const computazione = uno(offerta.computazioni)
  const lavoro = uno(computazione?.lavori)
  const unita = uno(lavoro?.unita)
  const cantiere = uno(unita?.cantieri)
  const cliente = uno(cantiere?.clienti)
  return {
    lavoro: lavoro?.id || "",
    cantiere: cantiere?.id || "",
    cliente: cliente?.id || ""
  }
}

function annoDi(valore) {
  if (valore == null || valore === "") return ""
  return String(valore).slice(0, 4)
}

function nelAnno(valore, anno) {
  if (!anno) return true
  return annoDi(valore) === anno
}

function riga(titolo, classe, carte) {
  const blocco = document.createElement("section")
  blocco.className = "blocco"
  const testa = document.createElement("header")
  testa.className = "blocco-testa"
  const nome = document.createElement("h2")
  nome.textContent = titolo
  const linea = document.createElement("span")
  linea.className = "blocco-linea"
  linea.setAttribute("aria-hidden", "true")
  testa.append(nome, linea)
  const griglia = document.createElement("div")
  griglia.className = `riga ${classe}`
  griglia.append(...carte)
  blocco.append(testa, griglia)
  return blocco
}

function conRitornoHome(href) {
  const [pagina, hash = ""] = href.split("#")
  const unisci = (base) => base.includes("da=home") ? base : `${base}${base.includes("?") ? "&" : "?"}da=home`
  const query = unisci(pagina)
  const ancora = hash ? unisci(hash.includes("?") ? hash : `?${hash}`) : ""
  return ancora ? `${query}#${ancora.replace(/^\?/, "")}` : query
}

function scheda(href, etichetta, valore) {
  const link = document.createElement("a")
  link.className = "carta"
  link.href = conRitornoHome(href)
  const testo = document.createElement("span")
  testo.textContent = etichetta
  const forte = document.createElement("strong")
  forte.textContent = String(valore)
  link.append(testo, forte)
  return link
}

function conta(lista, predicato) {
  return lista.filter(predicato).length
}

function somma(lista, valore) {
  return arrotonda(lista.reduce((totale, voce) => totale + valore(voce), 0))
}

function contoFattura(fattura) {
  return totaliDopoStorno(fattura.fattura_righe || [], fattura.iva_percentuale, fattura.storni || []).totale
}

function pagatoFattura(fattura) {
  return arrotonda((fattura.pagamenti || []).reduce((totale, pagamento) => totale + Number(pagamento.importo), 0))
}

function restoFattura(fattura) {
  return Math.max(arrotonda(contoFattura(fattura) - pagatoFattura(fattura)), 0)
}

function importoPassiva(fattura) {
  return arrotonda(Number(fattura.importo) || 0)
}

function pagatoPassiva(fattura) {
  return arrotonda((fattura.scadenze || [])
    .filter((rata) => rata.pagata)
    .reduce((totale, rata) => totale + Number(rata.importo), 0))
}

function restoPassiva(fattura) {
  return Math.max(arrotonda(importoPassiva(fattura) - pagatoPassiva(fattura)), 0)
}

async function leggiFatture() {
  const conStorni = "offerta_id, stato, iva_percentuale, fattura_righe(quantita, prezzo_unitario), pagamenti(importo), storni(storno_righe(importo))"
  let risposta = await supabase.from("fatture").select(conStorni)
  if (risposta.error && /storni|schema cache|could not find|does not exist/i.test(risposta.error.message || "")) {
    risposta = await supabase.from("fatture").select("offerta_id, stato, iva_percentuale, fattura_righe(quantita, prezzo_unitario), pagamenti(importo)")
  }
  if (risposta.error) throw risposta.error
  return risposta.data || []
}

async function leggiFatturePassive() {
  let risposta = await supabase.from("fatture_passive").select("data_fattura, importo, scadenze(importo, pagata)")
  if (risposta.error && /scadenze|could not find|schema cache/i.test(risposta.error.message || "")) {
    risposta = await supabase.from("fatture_passive").select("data_fattura, importo")
  }
  if (risposta.error && /fatture_passive|schema cache|could not find|does not exist/i.test(risposta.error.message || "")) {
    return []
  }
  if (risposta.error) throw risposta.error
  return risposta.data || []
}

async function leggi(tabella, colonne) {
  const risposta = await supabase.from(tabella).select(colonne)
  if (risposta.error) throw risposta.error
  return risposta.data || []
}
