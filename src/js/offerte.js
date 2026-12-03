// Elenco di tutte le offerte, dalla più recente.
import {
  agganciaFiltro, avviso, cellaFiltro, cercaCon, collegamento, contesto, controlla, dataIt, entra, euro, indirizzo, numeroOfferta, offertaAccettata, parametro, sceltaCon,
  pillola, rigaVuota, spiegaErrore, STATI_OFFERTA, supabase, uno
} from "./comune.js"
import { totali } from "./totali.js"

const sessione = await entra()
if (sessione) {
  const filtro = document.querySelector("#filtro")
  const cerca = document.querySelector("#cerca")
  const corpo = document.querySelector("#righe")
  const filtroCliente = parametro("cliente")
  let elenco = []
  filtro.addEventListener("change", () => disegna())
  cerca.addEventListener("input", () => disegna())
  if (parametro("stato")) filtro.value = parametro("stato")
  if (parametro("salvata") === "1") avviso("Preventivo salvato in archivio.")
  await prepara()

  async function prepara() {
    if (filtroCliente) {
      try {
        const cliente = controlla(await supabase.from("clienti").select("nome").eq("id", filtroCliente).maybeSingle())
        const titolo = document.querySelector("h1")
        titolo.textContent = cliente ? `Preventivi di ${cliente.nome}` : "Preventivi del cliente"
        document.title = `${titolo.textContent} · Albino`
        contesto("Solo i preventivi di questo cliente", "offerte.html")
      } catch (errore) {
        avviso(spiegaErrore(errore), "errore")
      }
    }
    await carica()
  }

  async function carica() {
    try {
      let query = supabase.from("offerte").select(`
        id, numero, revisione, data, stato, iva_percentuale,
        computazioni!inner (
          computazione_righe (quantita, prezzo_unitario),
          lavori!inner (
            titolo,
            unita!inner (
              cantieri!inner (
                nome,
                cliente_id,
                clienti (nome)
              )
            )
          )
        )
      `).order("numero", { ascending: false }).order("revisione", { ascending: false })
      if (filtroCliente) query = query.eq("computazioni.lavori.unita.cantieri.cliente_id", filtroCliente)
      elenco = controlla(await query) || []
      disegna()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function disegna() {
    const testoCerca = cerca.value.trim().toLowerCase()
    const righe = elenco.filter((offerta) => {
      if (filtro.value === "accettate") {
        if (!offertaAccettata(offerta.stato)) return false
      } else if (filtro.value && offerta.stato !== filtro.value) {
        return false
      }
      if (!testoCerca) return true
      const pezzi = pezziOfferta(offerta)
      const insieme = [numeroOfferta(offerta.numero, offerta.revisione), dataIt(offerta.data), pezzi.cantiere, pezzi.cliente, pezzi.lavoro, euro(totali(uno(offerta.computazioni)?.computazione_righe || [], offerta.iva_percentuale).totale)].join(" ").toLowerCase()
      return insieme.includes(testoCerca)
    })
    if (!righe.length) {
      const testo = testoCerca
        ? "Nessun preventivo corrisponde alla ricerca."
        : (filtroCliente && !filtro.value
          ? "Nessun preventivo per questo cliente."
          : "Nessun preventivo in questo elenco.")
      rigaVuota(corpo, 8, testo)
      return
    }
    corpo.replaceChildren()
    for (const offerta of righe) {
      const pezzi = pezziOfferta(offerta)
      const computazione = uno(offerta.computazioni)
      const conto = totali(computazione?.computazione_righe || [], offerta.iva_percentuale)
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const numero = numeroOfferta(offerta.numero, offerta.revisione)
      const data = dataIt(offerta.data)
      const totale = euro(conto.totale)
      const stato = document.createElement("td")
      stato.append(pillola(offerta.stato, STATI_OFFERTA))
      agganciaFiltro(stato, sceltaCon(filtro, offerta.stato), filtro.value === offerta.stato)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(collegamento("Apri", indirizzo("offerta.html", { id: offerta.id }), ""))
      tr.append(
        cellaFiltro(numero, filtraTesto, attivo(numero)),
        cellaFiltro(data, filtraTesto, attivo(data)),
        cellaFiltro(pezzi.cantiere, filtraTesto, attivo(pezzi.cantiere)),
        cellaFiltro(pezzi.cliente, filtraTesto, attivo(pezzi.cliente)),
        cellaFiltro(pezzi.lavoro, filtraTesto, attivo(pezzi.lavoro)),
        stato,
        cellaFiltro(totale, filtraTesto, attivo(totale)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function pezziOfferta(offerta) {
    const computazione = uno(offerta.computazioni)
    const lavoro = uno(computazione?.lavori)
    const unita = uno(lavoro?.unita)
    const cantiere = uno(unita?.cantieri)
    const cliente = uno(cantiere?.clienti)
    return {
      cantiere: cantiere?.nome || "",
      cliente: cliente?.nome || "",
      lavoro: lavoro?.titolo || ""
    }
  }
}
