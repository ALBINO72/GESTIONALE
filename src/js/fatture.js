// Elenco fatture, con quanto è già stato pagato.
import {
  agganciaFiltro, avviso, cellaFiltro, cercaCon, collegamento, controlla, dataIt, entra, euro, indirizzo, numeroFattura,
  parametro, pillola, rigaVuota, spiegaErrore, STATI_FATTURA, supabase, uno
} from "./comune.js"
import { arrotonda, totali } from "./totali.js"

const sessione = await entra()
if (sessione) {
  const anno = document.querySelector("#anno")
  const situazione = document.querySelector("#situazione")
  const cerca = document.querySelector("#cerca")
  const corpo = document.querySelector("#righe")
  let elenco = []
  if (parametro("situazione")) situazione.value = parametro("situazione")
  anno.addEventListener("change", disegna)
  situazione.addEventListener("change", disegna)
  cerca.addEventListener("input", disegna)
  await carica()

  async function carica() {
    try {
      elenco = controlla(await supabase.from("fatture").select(`
        id, numero, anno, data, stato, iva_percentuale,
        fattura_righe (quantita, prezzo_unitario),
        pagamenti (importo),
        lavori (
          titolo,
          unita (
            cantieri (
              clienti (nome)
            )
          )
        )
      `).order("anno", { ascending: false }).order("numero", { ascending: false })) || []
      const anni = [...new Set(elenco.map((fattura) => String(fattura.anno)))]
      const annoCorrente = String(new Date().getFullYear())
      if (!anni.includes(annoCorrente)) anni.unshift(annoCorrente)
      anno.replaceChildren()
      const tutti = document.createElement("option")
      tutti.value = ""
      tutti.textContent = "Tutti gli anni"
      anno.append(tutti)
      for (const valore of anni) {
        const opzione = document.createElement("option")
        opzione.value = valore
        opzione.textContent = valore
        anno.append(opzione)
      }
      const annoRichiesto = parametro("anno")
      if (annoRichiesto === "tutti") anno.value = ""
      else if (annoRichiesto && anni.includes(annoRichiesto)) anno.value = annoRichiesto
      else if (anni.includes(annoCorrente)) anno.value = annoCorrente
      disegna()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function disegna() {
    const testoCerca = cerca.value.trim().toLowerCase()
    const righe = elenco.filter((fattura) => {
      if (anno.value && String(fattura.anno) !== anno.value) return false
      if (situazione.value === "emesse") {
        if (fattura.stato === "annullata") return false
      } else if (situazione.value === "aperte") {
        if (fattura.stato !== "emessa" && fattura.stato !== "parziale") return false
      } else if (situazione.value && fattura.stato !== situazione.value) {
        return false
      }
      if (!testoCerca) return true
      const pezzi = pezziFattura(fattura)
      const insieme = [
        numeroFattura(fattura.numero, fattura.anno),
        dataIt(fattura.data),
        pezzi.cliente,
        pezzi.lavoro,
        STATI_FATTURA[fattura.stato] || "",
        euro(totali(fattura.fattura_righe || [], fattura.iva_percentuale).totale),
        euro(arrotonda((fattura.pagamenti || []).reduce((somma, pagamento) => somma + Number(pagamento.importo), 0)))
      ].join(" ").toLowerCase()
      return insieme.includes(testoCerca)
    })
    if (!righe.length) {
      rigaVuota(corpo, 8, testoCerca
        ? "Nessuna fattura corrisponde alla ricerca."
        : "Nessuna fattura in questo elenco.")
      return
    }
    corpo.replaceChildren()
    for (const fattura of righe) {
      const pezzi = pezziFattura(fattura)
      const conto = totali(fattura.fattura_righe || [], fattura.iva_percentuale)
      const pagato = arrotonda((fattura.pagamenti || []).reduce((somma, pagamento) => somma + Number(pagamento.importo), 0))
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const numero = numeroFattura(fattura.numero, fattura.anno)
      const data = dataIt(fattura.data)
      const totale = euro(conto.totale)
      const pagatoTesto = euro(pagato)
      const etichettaStato = STATI_FATTURA[fattura.stato] || fattura.stato
      const stato = document.createElement("td")
      stato.append(pillola(fattura.stato, STATI_FATTURA))
      agganciaFiltro(stato, () => filtraTesto(etichettaStato), attivo(etichettaStato))
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(collegamento("Apri", indirizzo("fattura.html", { id: fattura.id }), ""))
      tr.append(
        cellaFiltro(numero, filtraTesto, attivo(numero)),
        cellaFiltro(data, filtraTesto, attivo(data)),
        cellaFiltro(pezzi.cliente, filtraTesto, attivo(pezzi.cliente)),
        cellaFiltro(pezzi.lavoro, filtraTesto, attivo(pezzi.lavoro)),
        cellaFiltro(totale, filtraTesto, attivo(totale)),
        cellaFiltro(pagatoTesto, filtraTesto, attivo(pagatoTesto)),
        stato,
        azioni
      )
      corpo.append(tr)
    }
  }

  function pezziFattura(fattura) {
    const lavoro = uno(fattura.lavori)
    const unita = uno(lavoro?.unita)
    const cantiere = uno(unita?.cantieri)
    const cliente = uno(cantiere?.clienti)
    return {
      cliente: cliente?.nome || "",
      lavoro: lavoro?.titolo || ""
    }
  }
}
