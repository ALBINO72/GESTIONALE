// Composizione a tutta pagina. Fornitore, prodotto e quantità sono sopra l'elenco.
import { DITTA } from "./config.js"
import {
  avviso, bottone, cella, chiedi, controlla, entra, euro, indirizzo, numeroOfferta, parametro,
  percorso, pillola, quantita, riempiSelect, rigaVuota, spiegaErrore,
  STATI_COMPUTAZIONE, supabase, uno
} from "./comune.js"
import { scriviTotali } from "./documenti.js"
import { eliminaBozza, emettiOfferta } from "./flusso.js"
import { arrotonda } from "./totali.js"

const sessione = await entra()
const computazioneId = parametro("id")

if (sessione && !computazioneId) {
  document.querySelector("#blocco-riga").hidden = true
  avviso("Riapri la computazione dall'elenco: premi Modifica sulla riga.", "errore")
}

if (sessione && computazioneId) {
  const formTesta = document.querySelector("#modulo-testa")
  const formRiga = document.querySelector("#modulo-riga")
  const bloccoRiga = document.querySelector("#blocco-riga")
  const modaleTesta = document.querySelector("#modale-testa")
  const bottoneTesta = document.querySelector("#intestazione")
  const salvaRiga = document.querySelector("#salva-riga")
  const annullaRiga = document.querySelector("#annulla-riga")
  const campoRiga = document.querySelector("#riga-id")
  let computazione = null
  let righe = []
  let prodotti = []
  let rigaAperta = null
  let ultimaMaggiorazione = null
  let acquistoAperto = 0

  bottoneTesta.addEventListener("click", () => {
    avvisoTesta("")
    modaleTesta.showModal()
    document.querySelector("#titolo-input").focus()
  })
  annullaRiga.addEventListener("click", pulisciRiga)
  document.querySelector("#chiudi-testa").addEventListener("click", () => modaleTesta.close())
  modaleTesta.addEventListener("click", (evento) => {
    if (evento.target === modaleTesta) modaleTesta.close()
  })
  modaleTesta.addEventListener("close", carica)
  formTesta.addEventListener("submit", salvaTesta)
  formRiga.addEventListener("submit", salvaRigaProdotto)
  document.querySelector("#fornitore").addEventListener("change", caricaProdotti)
  document.querySelector("#prodotto").addEventListener("change", compilaProdotto)
  document.querySelector("#maggiorazione").addEventListener("input", aggiornaPrezzoMaggiorazione)
  document.querySelector("#salva-bozza").addEventListener("click", salvaBozza)
  document.querySelector("#emetti").addEventListener("click", emetti)
  document.querySelector("#elimina-bozza").addEventListener("click", annullaBozza)
  await prepara()

  async function prepara() {
    try {
      const fornitori = controlla(await supabase.from("fornitori").select("id, nome").order("nome")) || []
      riempiSelect(document.querySelector("#fornitore"), fornitori, (voce) => voce.nome)
      await carica()
      if (fornitori[0]) {
        document.querySelector("#fornitore").value = fornitori[0].id
        await caricaProdotti()
      } else {
        salvaRiga.disabled = true
      }
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      computazione = controlla(await supabase.from("computazioni").select(`
        *,
        computazione_righe (*, prodotti (codice, fornitore_id, fornitori (nome))),
        offerte (id, numero, revisione, stato),
        lavori (
          id, titolo,
          unita (id, nome, cantieri (id, nome, clienti (id, nome)))
        )
      `).eq("id", computazioneId).maybeSingle())

      if (!computazione) {
        avviso("Computazione non trovata.", "errore")
        bloccoRiga.hidden = true
        bottoneTesta.hidden = true
        return
      }

      const lavoro = uno(computazione.lavori)
      const unita = uno(lavoro?.unita)
      const cantiere = uno(unita?.cantieri)
      const cliente = uno(cantiere?.clienti)
      document.querySelector("#titolo").textContent = computazione.titolo
      document.title = `${computazione.titolo} · Albino`
      document.querySelector("#stato").replaceChildren(pillola(computazione.stato, STATI_COMPUTAZIONE))
      percorso([
        { testo: cliente?.nome, href: cliente ? `cantieri.html?cliente=${cliente.id}#cliente=${cliente.id}` : "" },
        { testo: cantiere?.nome, href: cantiere ? `unita.html?cantiere=${cantiere.id}#cantiere=${cantiere.id}` : "" },
        { testo: lavoro?.titolo, href: lavoro ? `computazioni.html?lavoro=${lavoro.id}#lavoro=${lavoro.id}` : "" },
        { testo: computazione.titolo }
      ])
      document.querySelector("#titolo-input").value = computazione.titolo || ""
      document.querySelector("#note").value = computazione.note || ""
      document.querySelector("#iva").value = Number(computazione.iva_percentuale ?? DITTA.iva)

      righe = [...(computazione.computazione_righe || [])].sort((a, b) => a.ordine - b.ordine)
      const bozza = computazione.stato === "bozza"
      bloccoRiga.hidden = !bozza
      bottoneTesta.hidden = !bozza
      document.querySelector("#salva-bozza").hidden = !bozza
      document.querySelector("#emetti").hidden = !bozza
      document.querySelector("#elimina-bozza").hidden = !bozza
      const offerta = uno(computazione.offerte)
      const vai = document.querySelector("#vai-offerta")
      if (offerta) {
        vai.hidden = false
        vai.href = indirizzo("offerta.html", { id: offerta.id })
        vai.textContent = `Apri ${numeroOfferta(offerta.numero, offerta.revisione)}`
      } else {
        vai.hidden = true
      }
      disegna()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function disegna() {
    const corpo = document.querySelector("#righe")
    const bozza = computazione?.stato === "bozza"
    if (!righe.length) {
      rigaVuota(corpo, 6, bozza
        ? "Nessun prodotto. Sceglilo nelle caselle qui sopra."
        : "Nessun prodotto.")
    } else {
      corpo.replaceChildren()
      for (const riga of righe) {
        const tr = document.createElement("tr")
        const nome = document.createElement("td")
        const fornitore = uno(uno(riga.prodotti)?.fornitori)
        nome.textContent = riga.descrizione
        if (uno(riga.prodotti)?.codice) {
          const piccolo = document.createElement("div")
          piccolo.className = "muted"
          piccolo.textContent = uno(riga.prodotti).codice
          nome.append(piccolo)
        }
        const azioni = document.createElement("td")
        azioni.className = "azioni-riga"
        if (bozza) {
          azioni.append(
            bottone("Modifica", () => apriModifica(riga)),
            bottone("Togli", () => togli(riga), "pericolo")
          )
        }
        const prezzo = cella(euro(riga.prezzo_unitario))
        prezzo.title = testoTooltip(riga.prezzo_acquisto, riga.maggiorazione, riga.prezzo_unitario)
        prezzo.classList.add("con-aiuto")
        tr.append(
          cella(fornitore?.nome),
          nome,
          cella(quantita(riga.quantita)),
          prezzo,
          cella(euro(arrotonda(Number(riga.quantita) * Number(riga.prezzo_unitario)))),
          azioni
        )
        corpo.append(tr)
      }
    }
    scriviTotali(document.querySelector("#totali"), righe, document.querySelector("#iva").value)
  }

  async function apriModifica(riga) {
    rigaAperta = riga
    campoRiga.value = riga.id
    document.querySelector("#titolo-riga").textContent = "Modifica prodotto"
    salvaRiga.textContent = "Aggiorna"
    annullaRiga.hidden = false
    avvisoRiga("")
    const fornitoreId = uno(riga.prodotti)?.fornitore_id || ""
    if (fornitoreId) {
      document.querySelector("#fornitore").value = fornitoreId
      await caricaProdotti()
    }
    if (riga.prodotto_id) document.querySelector("#prodotto").value = riga.prodotto_id
    document.querySelector("#descrizione").value = riga.descrizione || ""
    document.querySelector("#quantita").value = riga.quantita
    document.querySelector("#prezzo").value = riga.prezzo_unitario
    ultimaMaggiorazione = riga.prezzo_acquisto == null || riga.maggiorazione == null
      ? null
      : { prezzo_acquisto: Number(riga.prezzo_acquisto), maggiorazione: Number(riga.maggiorazione) }
    impostaTooltipPrezzo(riga.prezzo_acquisto, riga.maggiorazione, riga.prezzo_unitario)
    bloccoRiga.scrollIntoView({ block: "nearest" })
    document.querySelector("#quantita").focus()
  }

  function pulisciRiga() {
    rigaAperta = null
    ultimaMaggiorazione = null
    campoRiga.value = ""
    document.querySelector("#quantita").value = "1"
    document.querySelector("#titolo-riga").textContent = "Aggiungi un prodotto"
    salvaRiga.textContent = "Aggiungi"
    annullaRiga.hidden = true
    avvisoRiga("")
    if (prodotti[0]) {
      document.querySelector("#prodotto").value = prodotti[0].id
      compilaProdotto()
    } else {
      impostaTooltipPrezzo("", "", "")
    }
  }

  function testoTooltip(acquisto, percentuale, prezzo) {
    if (acquisto == null || percentuale == null || acquisto === "") {
      return prezzo === "" || prezzo == null ? "" : `Prezzo: ${euro(prezzo)}`
    }
    return `Prezzo di acquisto: ${euro(acquisto)} · Maggiorazione: ${Number(percentuale)}% · Prezzo: ${euro(prezzo)}`
  }

  function impostaTooltipPrezzo(acquisto, percentuale, prezzo) {
    const campo = document.querySelector("#prezzo")
    campo.title = testoTooltip(acquisto, percentuale, prezzo)
  }

  async function caricaProdotti() {
    const fornitoreId = document.querySelector("#fornitore").value
    prodotti = []
    if (!fornitoreId) return
    prodotti = controlla(await supabase.from("prodotti").select("*").eq("fornitore_id", fornitoreId).order("descrizione")) || []
    riempiSelect(document.querySelector("#prodotto"), prodotti, (prodotto) => {
      const nome = prodotto.codice ? `${prodotto.codice} — ${prodotto.descrizione}` : prodotto.descrizione
      return prodotto.attivo ? nome : `${nome} (non in uso)`
    })
    salvaRiga.disabled = prodotti.length === 0 && !campoRiga.value
    if (!prodotti.length) {
      document.querySelector("#listino").textContent = "Questo fornitore non ha prodotti."
      document.querySelector("#descrizione").value = ""
      document.querySelector("#prezzo").value = ""
      return
    }
    document.querySelector("#prodotto").value = prodotti[0].id
    compilaProdotto()
  }

  function compilaProdotto() {
    const prodotto = prodotti.find((voce) => voce.id === document.querySelector("#prodotto").value)
    if (!prodotto) return
    document.querySelector("#descrizione").value = prodotto.descrizione
    document.querySelector("#prezzo").value = Number(prodotto.prezzo || 0)
    document.querySelector("#listino").textContent =
      `Listino: ${euro(prodotto.prezzo)} / ${prodotto.unita_misura}. All'aggiunta puoi applicare la maggiorazione.`
    impostaTooltipPrezzo(prodotto.prezzo, prodotto.maggiorazione || 0,
      prezzoConMaggiorazione(prodotto.prezzo, prodotto.maggiorazione || 0))
  }

  async function prezzoAcquistoDi(prodotto) {
    const ultimo = controlla(await supabase.from("movimenti_magazzino")
      .select("prezzo_acquisto")
      .eq("prodotto_id", prodotto.id)
      .eq("tipo", "carico")
      .order("data", { ascending: false })
      .order("creato_il", { ascending: false })
      .limit(1)
      .maybeSingle())
    if (ultimo?.prezzo_acquisto != null) return Number(ultimo.prezzo_acquisto)
    return Number(prodotto.prezzo || 0)
  }

  function prezzoConMaggiorazione(acquisto, percentuale) {
    return arrotonda(Number(acquisto || 0) * (1 + Number(percentuale || 0) / 100))
  }

  function aggiornaPrezzoMaggiorazione() {
    const prezzo = prezzoConMaggiorazione(acquistoAperto, document.querySelector("#maggiorazione").value)
    document.querySelector("#maggiorazione-prezzo").textContent = `Prezzo in preventivo: ${euro(prezzo)}`
  }

  function chiediMaggiorazione(prodotto, acquisto) {
    const modale = document.querySelector("#modale-maggiorazione")
    const form = document.querySelector("#modulo-maggiorazione")
    const annulla = document.querySelector("#annulla-maggiorazione")
    acquistoAperto = Number(acquisto || 0)
    document.querySelector("#maggiorazione-prodotto").textContent = prodotto.descrizione
    document.querySelector("#maggiorazione-acquisto").textContent = `Prezzo di acquisto: ${euro(acquistoAperto)}`
    document.querySelector("#maggiorazione").value = Number(prodotto.maggiorazione || 0)
    aggiornaPrezzoMaggiorazione()
    return new Promise((resolve) => {
      let scelto = false
      function fine(valore) {
        if (scelto) return
        scelto = true
        form.removeEventListener("submit", conferma)
        annulla.removeEventListener("click", rifiuta)
        modale.removeEventListener("close", rifiuta)
        modale.removeEventListener("click", sfondo)
        resolve(valore)
      }
      function conferma(evento) {
        evento.preventDefault()
        const percentuale = Number(document.querySelector("#maggiorazione").value || 0)
        const prezzo = prezzoConMaggiorazione(acquistoAperto, percentuale)
        document.querySelector("#prezzo").value = prezzo.toFixed(2)
        ultimaMaggiorazione = {
          prezzo_acquisto: acquistoAperto,
          maggiorazione: percentuale
        }
        impostaTooltipPrezzo(acquistoAperto, percentuale, prezzo)
        fine(true)
        modale.close()
      }
      function rifiuta() {
        fine(false)
        if (modale.open) modale.close()
      }
      function sfondo(evento) {
        if (evento.target === modale) rifiuta()
      }
      form.addEventListener("submit", conferma)
      annulla.addEventListener("click", rifiuta)
      modale.addEventListener("close", rifiuta)
      modale.addEventListener("click", sfondo)
      modale.showModal()
      document.querySelector("#maggiorazione").focus()
    })
  }

  async function salvaTesta(evento) {
    evento.preventDefault()
    const salva = document.querySelector("#salva-testa")
    salva.disabled = true
    try {
      await salvaTestaSilenzioso()
      avviso("Intestazione salvata.")
      modaleTesta.close()
    } catch (errore) {
      avvisoTesta(spiegaErrore(errore))
    } finally {
      salva.disabled = false
    }
  }

  async function salvaRigaProdotto(evento) {
    evento.preventDefault()
    const prodotto = prodotti.find((voce) => voce.id === document.querySelector("#prodotto").value)
    if (!prodotto && !campoRiga.value) {
      avvisoRiga("Scegli un prodotto.")
      return
    }
    if (!campoRiga.value && prodotto) {
      const acquisto = await prezzoAcquistoDi(prodotto)
      const ok = await chiediMaggiorazione(prodotto, acquisto)
      if (!ok) return
    }
    const dati = {
      descrizione: document.querySelector("#descrizione").value.trim(),
      quantita: Number(document.querySelector("#quantita").value),
      prezzo_unitario: Number(document.querySelector("#prezzo").value)
    }
    if (prodotto) {
      dati.prodotto_id = prodotto.id
      dati.unita_misura = prodotto.unita_misura
    }
    if (ultimaMaggiorazione) {
      dati.prezzo_acquisto = ultimaMaggiorazione.prezzo_acquisto
      dati.maggiorazione = ultimaMaggiorazione.maggiorazione
    }
    salvaRiga.disabled = true
    try {
      if (campoRiga.value) {
        if (!dati.unita_misura) dati.unita_misura = rigaAperta?.unita_misura || "pz"
        controlla(await supabase.from("computazione_righe").update(dati).eq("id", campoRiga.value))
        avviso("Prodotto aggiornato.")
      } else {
        controlla(await supabase.from("computazione_righe").insert({
          ...dati,
          computazione_id: computazioneId,
          ordine: righe.length
        }))
        avviso("Prodotto aggiunto.")
      }
      pulisciRiga()
      await carica()
    } catch (errore) {
      avvisoRiga(spiegaErrore(errore))
    } finally {
      salvaRiga.disabled = prodotti.length === 0 && !campoRiga.value
    }
  }

  function avvisoRiga(testo, tipo = "errore") {
    const elemento = document.querySelector("#avviso-riga")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = `avviso ${tipo}`
    elemento.textContent = testo
  }

  function avvisoTesta(testo) {
    const elemento = document.querySelector("#avviso-testa")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  async function togli(riga) {
    if (!chiedi(`Togliere ${riga.descrizione}?`)) return
    try {
      controlla(await supabase.from("computazione_righe").delete().eq("id", riga.id))
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function confermaEmissione() {
    const modale = document.querySelector("#modale-emetti")
    const conferma = document.querySelector("#conferma-emetti")
    const salva = document.querySelector("#salva-emetti")
    const annulla = document.querySelector("#annulla-emetti")
    return new Promise((resolve) => {
      let scelto = false
      function fine(valore) {
        if (scelto) return
        scelto = true
        conferma.removeEventListener("click", accetta)
        salva.removeEventListener("click", archivia)
        annulla.removeEventListener("click", rifiuta)
        modale.removeEventListener("close", rifiuta)
        modale.removeEventListener("click", sfondo)
        resolve(valore)
      }
      function accetta() {
        fine("emetti")
        modale.close()
      }
      function archivia() {
        fine("salva")
        modale.close()
      }
      function rifiuta() {
        fine("")
        if (modale.open) modale.close()
      }
      function sfondo(evento) {
        if (evento.target === modale) rifiuta()
      }
      conferma.addEventListener("click", accetta)
      salva.addEventListener("click", archivia)
      annulla.addEventListener("click", rifiuta)
      modale.addEventListener("close", rifiuta)
      modale.addEventListener("click", sfondo)
      modale.showModal()
      annulla.focus()
    })
  }

  async function salvaBozza() {
    try {
      await salvaTestaSilenzioso()
      avviso("Bozza salvata. La ritrovi nei Preventivi del lavoro: premi Modifica per continuarla.")
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function emetti() {
    if (!righe.length) {
      avviso("Aggiungi almeno un prodotto.", "info")
      return
    }
    const scelta = await confermaEmissione()
    if (!scelta) return
    try {
      await salvaTestaSilenzioso()
      const offertaId = await emettiOfferta(computazioneId, document.querySelector("#note").value.trim())
      location.href = scelta === "salva"
        ? indirizzo("offerte.html", { salvata: "1" })
        : indirizzo("offerta.html", { id: offertaId })
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function salvaTestaSilenzioso() {
    controlla(await supabase.from("computazioni").update({
      titolo: document.querySelector("#titolo-input").value.trim() || "Computazione",
      note: document.querySelector("#note").value.trim() || null,
      iva_percentuale: Number(document.querySelector("#iva").value || DITTA.iva)
    }).eq("id", computazioneId))
  }

  async function annullaBozza() {
    if (!chiedi("Annullare questa bozza?")) return
    try {
      const lavoroId = uno(computazione.lavori)?.id
      await eliminaBozza(computazioneId)
      location.href = lavoroId
        ? `computazioni.html?lavoro=${lavoroId}#lavoro=${lavoroId}`
        : "lavori.html"
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }
}
