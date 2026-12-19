// Prodotti scaricati su un cantiere: data, unità, fornitore, prodotto, quantità, note.
import {
  avviso, cellaFiltro, controlla, dataIt, entra, parametro, quantita, rigaVuota, spiegaErrore, supabase, uno
} from "./comune.js?v=11"

const sessione = await entra()
if (sessione) {
  const corpo = document.querySelector("#righe")
  const titolo = document.querySelector("#titolo")
  const cantiereId = parametro("cantiere")
  let elenco = []
  let filtro = ""

  if (!cantiereId) {
    location.replace("cantieri.html")
  } else {
    await carica()
  }

  async function carica() {
    try {
      const cantiere = controlla(await supabase
        .from("cantieri")
        .select("id, nome")
        .eq("id", cantiereId)
        .maybeSingle())
      const nome = cantiere?.nome || "cantiere"
      titolo.textContent = `Usato · ${nome}`
      document.title = `${titolo.textContent} · Albino`

      const scarichi = controlla(await supabase.from("movimenti_magazzino").select(`
        data,
        quantita,
        note,
        prodotti (descrizione, unita_misura, fornitori (nome)),
        lavori (titolo, unita (nome))
      `).eq("tipo", "scarico").eq("cantiere_id", cantiereId).order("data", { ascending: false })) || []

      elenco = scarichi
      disegna()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function applica(testo) {
    filtro = filtro === testo ? "" : testo
    disegna()
  }

  function testoRiga(movimento) {
    const prodotto = uno(movimento.prodotti)
    const fornitore = uno(prodotto?.fornitori)
    const lavoro = uno(movimento.lavori)
    const unita = uno(lavoro?.unita)
    const misura = prodotto?.unita_misura || ""
    const pezzi = `${quantita(movimento.quantita)}${misura ? ` ${misura}` : ""}`
    return [dataIt(movimento.data), unita?.nome || "", fornitore?.nome || "", prodotto?.descrizione || "", pezzi, movimento.note || ""].join(" ")
  }

  function disegna() {
    const ago = filtro.toLowerCase()
    const righe = ago ? elenco.filter((movimento) => testoRiga(movimento).toLowerCase().includes(ago)) : elenco
    if (!righe.length) {
      rigaVuota(corpo, 6, elenco.length
        ? "Nessuna riga corrisponde al filtro. Doppio clic di nuovo per vedere tutto."
        : "Nessun prodotto scaricato su questo cantiere.")
      return
    }
    corpo.replaceChildren()
    for (const movimento of righe) {
      const prodotto = uno(movimento.prodotti)
      const fornitore = uno(prodotto?.fornitori)
      const lavoro = uno(movimento.lavori)
      const unita = uno(lavoro?.unita)
      const misura = prodotto?.unita_misura || ""
      const pezzi = `${quantita(movimento.quantita)}${misura ? ` ${misura}` : ""}`
      const data = dataIt(movimento.data)
      const nomeUnita = unita?.nome || ""
      const nomeFornitore = fornitore?.nome || ""
      const descrizione = prodotto?.descrizione || ""
      const note = movimento.note || ""
      const attivo = (testo) => String(testo ?? "").trim() !== "" && filtro === String(testo).trim()
      const tr = document.createElement("tr")
      tr.append(
        cellaFiltro(data, applica, attivo(data)),
        cellaFiltro(nomeUnita, applica, attivo(nomeUnita)),
        cellaFiltro(nomeFornitore, applica, attivo(nomeFornitore)),
        cellaFiltro(descrizione, applica, attivo(descrizione)),
        cellaFiltro(pezzi, applica, attivo(pezzi)),
        cellaFiltro(note, applica, attivo(note))
      )
      corpo.append(tr)
    }
  }
}
