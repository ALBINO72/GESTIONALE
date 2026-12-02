// Prodotti scaricati su un cantiere: data, unità, fornitore, prodotto, quantità, note.
import {
  avviso, cella, controlla, dataIt, entra, parametro, quantita, rigaVuota, spiegaErrore, supabase, uno
} from "./comune.js"

const sessione = await entra()
if (sessione) {
  const corpo = document.querySelector("#righe")
  const titolo = document.querySelector("#titolo")
  const cantiereId = parametro("cantiere")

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

      disegna(scarichi)
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function disegna(righe) {
    if (!righe.length) {
      rigaVuota(corpo, 6, "Nessun prodotto scaricato su questo cantiere.")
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
      const tr = document.createElement("tr")
      tr.append(
        cella(dataIt(movimento.data)),
        cella(unita?.nome || ""),
        cella(fornitore?.nome || ""),
        cella(prodotto?.descrizione || ""),
        cella(pezzi),
        cella(movimento.note || "")
      )
      corpo.append(tr)
    }
  }
}
