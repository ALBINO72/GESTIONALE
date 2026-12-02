// Elenco di tutte le offerte, dalla più recente.
import {
  avviso, cella, collegamento, contesto, controlla, dataIt, entra, euro, indirizzo, numeroOfferta, offertaAccettata, parametro,
  pillola, rigaVuota, spiegaErrore, STATI_OFFERTA, supabase, uno
} from "./comune.js"
import { totali } from "./totali.js"

const sessione = await entra()
if (sessione) {
  const filtro = document.querySelector("#filtro")
  const corpo = document.querySelector("#righe")
  const filtroCliente = parametro("cliente")
  let elenco = []
  filtro.addEventListener("change", () => disegna())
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
    const righe = elenco.filter((offerta) => {
      if (!filtro.value) return true
      if (filtro.value === "accettate") return offertaAccettata(offerta.stato)
      return offerta.stato === filtro.value
    })
    if (!righe.length) {
      const testo = filtroCliente && !filtro.value
        ? "Nessun preventivo per questo cliente."
        : "Nessun preventivo in questo elenco."
      rigaVuota(corpo, 8, testo)
      return
    }
    corpo.replaceChildren()
    for (const offerta of righe) {
      const computazione = uno(offerta.computazioni)
      const lavoro = uno(computazione?.lavori)
      const unita = uno(lavoro?.unita)
      const cantiere = uno(unita?.cantieri)
      const cliente = uno(cantiere?.clienti)
      const conto = totali(computazione?.computazione_righe || [], offerta.iva_percentuale)
      const tr = document.createElement("tr")
      const stato = document.createElement("td")
      stato.append(pillola(offerta.stato, STATI_OFFERTA))
      const azioni = document.createElement("td")
      azioni.append(collegamento("Apri", indirizzo("offerta.html", { id: offerta.id }), ""))
      tr.append(
        cella(numeroOfferta(offerta.numero, offerta.revisione)),
        cella(dataIt(offerta.data)),
        cella(cantiere?.nome),
        cella(cliente?.nome),
        cella(lavoro?.titolo),
        stato,
        cella(euro(conto.totale)),
        azioni
      )
      corpo.append(tr)
    }
  }
}
