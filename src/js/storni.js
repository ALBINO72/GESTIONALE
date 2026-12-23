import {
  avviso, controlla, dataIt, entra, euro, indirizzo, numeroFattura, rigaVuota, spiegaErrore, supabase, uno
} from "./comune.js?v=21"
import { arrotonda } from "./totali.js?v=2"

const ICONA = {
  apri: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`
}

const sessione = await entra()
if (sessione) {
  const cerca = document.querySelector("#cerca")
  const corpo = document.querySelector("#righe")
  let elenco = []
  cerca.addEventListener("input", disegna)
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("storni").select(`
        id, data, motivo, creato_il,
        storno_righe (descrizione, quantita, unita_misura, importo),
        fatture (
          id, numero, anno, iva_percentuale,
          lavori (
            titolo,
            unita (
              cantieri (
                clienti (nome)
              )
            )
          )
        )
      `).order("data", { ascending: false }).order("creato_il", { ascending: false })) || []
      disegna()
    } catch (errore) {
      const testo = String(errore?.message || "")
      if (/storni|schema cache|could not find|does not exist/i.test(testo)) {
        avviso("Per vedere gli storni, in Supabase esegui una volta il file storno_fattura.sql.", "errore")
        rigaVuota(corpo, 8, "L'elenco non è ancora pronto.")
        return
      }
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function disegna() {
    const ago = cerca.value.trim().toLowerCase()
    const righe = elenco.filter((storno) => {
      if (!ago) return true
      return testoRicerca(storno).includes(ago)
    })
    disegnaPiede(righe)
    if (!righe.length) {
      rigaVuota(corpo, 8, ago ? "Nessuno storno corrisponde alla ricerca." : "Nessuno storno registrato.")
      return
    }
    corpo.replaceChildren()
    for (const storno of righe) {
      const fattura = uno(storno.fatture)
      const pezzi = pezziFattura(fattura)
      const numero = fattura ? numeroFattura(fattura.numero, fattura.anno) : "—"
      const tr = document.createElement("tr")
      const cosa = document.createElement("td")
      cosa.className = "cosa-tolto"
      cosa.textContent = descrizioni(storno)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      if (fattura?.id) azioni.append(azioneIcona("Apri", ICONA.apri, null, indirizzo("fattura.html", { id: fattura.id }), ""))
      tr.append(
        cella(dataIt(storno.data)),
        cella(numero),
        cella(pezzi.cliente),
        cella(pezzi.lavoro),
        cella(storno.motivo),
        cosa,
        cella(euro(totaleStorno(storno, fattura?.iva_percentuale))),
        azioni
      )
      corpo.append(tr)
    }
  }

  function disegnaPiede(righe) {
    const somma = arrotonda(righe.reduce((totale, storno) => {
      const fattura = uno(storno.fatture)
      return totale + totaleStorno(storno, fattura?.iva_percentuale)
    }, 0))
    document.querySelector("#piede-importo").textContent = euro(somma)
  }

  function azioneIcona(etichetta, svg, alClick, href = "", classe = "secondario") {
    const elemento = href ? document.createElement("a") : document.createElement("button")
    if (href) {
      elemento.href = href
      elemento.className = `bottone ${classe}`.trim()
    } else {
      elemento.type = "button"
      elemento.className = classe
      elemento.addEventListener("click", alClick)
    }
    elemento.title = etichetta
    elemento.dataset.tooltip = etichetta
    elemento.classList.add("con-tooltip")
    elemento.setAttribute("aria-label", etichetta)
    elemento.innerHTML = svg
    return elemento
  }
}

function cella(testo) {
  const td = document.createElement("td")
  td.textContent = testo || "—"
  return td
}

function pezziFattura(fattura) {
  const lavoro = uno(fattura?.lavori)
  const unita = uno(lavoro?.unita)
  const cantiere = uno(unita?.cantieri)
  const cliente = uno(cantiere?.clienti)
  return {
    cliente: cliente?.nome || "",
    lavoro: lavoro?.titolo || ""
  }
}

function descrizioni(storno) {
  const nomi = (storno.storno_righe || []).map((riga) => riga.descrizione).filter(Boolean)
  return nomi.join(", ")
}

function totaleStorno(storno, ivaPercentuale) {
  const imponibile = arrotonda((storno.storno_righe || []).reduce((somma, riga) => somma + Number(riga.importo || 0), 0))
  const iva = arrotonda(imponibile * (Number(ivaPercentuale) || 0) / 100)
  return arrotonda(imponibile + iva)
}

function testoRicerca(storno) {
  const fattura = uno(storno.fatture)
  const pezzi = pezziFattura(fattura)
  return [
    dataIt(storno.data),
    fattura ? numeroFattura(fattura.numero, fattura.anno) : "",
    pezzi.cliente,
    pezzi.lavoro,
    storno.motivo,
    descrizioni(storno),
    euro(totaleStorno(storno, fattura?.iva_percentuale))
  ].join(" ").toLowerCase()
}
