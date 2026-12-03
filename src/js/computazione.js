// Computazione: elenco a tutta pagina. Aggiungi e modifica aprono lo stesso modale.
import { DITTA } from "./config.js"
import {
  avviso, bottone, cella, chiedi, controlla, entra, euro, indirizzo, numeroOfferta, parametro,
  pillola, quantita, riempiSelect, rigaVuota, spiegaErrore,
  STATI_COMPUTAZIONE, supabase, uno
} from "./comune.js"
import { scriviTotali } from "./documenti.js"
import { eliminaBozza, emettiOfferta } from "./flusso.js"
import { arrotonda } from "./totali.js"

const sessione = await entra()
const computazioneId = parametro("id")

if (sessione && !computazioneId) {
  avviso("Riapri la computazione dall'elenco: premi Modifica sulla riga.", "errore")
}

if (sessione && computazioneId) {
  const formTesta = document.querySelector("#modulo-testa")
  const modaleTesta = document.querySelector("#modale-testa")
  const bottoneTesta = document.querySelector("#intestazione")
  const bottoneAggiungi = document.querySelector("#aggiungi")
  const modaleRiga = document.querySelector("#modale-riga")
  const formRiga = document.querySelector("#modulo-riga")
  const titoloModale = document.querySelector("#titolo-modale-riga")
  const salvaRiga = document.querySelector("#salva-riga")
  const campoFornitore = document.querySelector("#riga-fornitore")
  const campoProdotto = document.querySelector("#riga-prodotto")
  const campoDescrizione = document.querySelector("#riga-descrizione")
  const campoQuantita = document.querySelector("#riga-quantita")
  const campoACorpo = document.querySelector("#riga-a-corpo")
  const campoPrezzo = document.querySelector("#riga-prezzo")
  const campoMaggiorazione = document.querySelector("#riga-maggiorazione")
  let computazione = null
  let righe = []
  let fornitori = []
  let prodottiRiga = []
  let rigaAperta = null
  let acquistoRiga = null

  bottoneTesta.addEventListener("click", () => {
    avvisoTesta("")
    modaleTesta.showModal()
    document.querySelector("#titolo-input").focus()
  })
  document.querySelector("#chiudi-testa").addEventListener("click", () => modaleTesta.close())
  modaleTesta.addEventListener("click", (evento) => {
    if (evento.target === modaleTesta) modaleTesta.close()
  })
  modaleTesta.addEventListener("close", carica)
  formTesta.addEventListener("submit", salvaTesta)
  bottoneAggiungi.addEventListener("click", apriNuovo)
  formRiga.addEventListener("submit", salvaRigaModale)
  document.querySelector("#chiudi-riga").addEventListener("click", () => modaleRiga.close())
  modaleRiga.addEventListener("click", (evento) => {
    if (evento.target === modaleRiga) modaleRiga.close()
  })
  modaleRiga.addEventListener("close", () => {
    rigaAperta = null
    prodottiRiga = []
    acquistoRiga = null
    avvisoRiga("")
  })
  campoFornitore.addEventListener("change", () => caricaProdottiRiga(true, ""))
  campoProdotto.addEventListener("change", () => applicaProdottoRiga(true))
  campoACorpo.addEventListener("change", aggiornaCampoACorpo)
  document.querySelector("#salva-bozza").addEventListener("click", salvaBozza)
  document.querySelector("#emetti").addEventListener("click", emetti)
  document.querySelector("#elimina-bozza").addEventListener("click", annullaBozza)
  await prepara()

  async function prepara() {
    try {
      fornitori = controlla(await supabase.from("fornitori").select("id, nome").order("nome")) || []
      riempiSelect(campoFornitore, fornitori, (voce) => voce.nome)
      const libera = campoFornitore.querySelector('option[value=""]')
      if (libera) libera.textContent = "Descrizione libera"
      await carica()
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
        lavori (id)
      `).eq("id", computazioneId).maybeSingle())

      if (!computazione) {
        avviso("Computazione non trovata.", "errore")
        bottoneTesta.hidden = true
        bottoneAggiungi.hidden = true
        return
      }

      document.querySelector("#titolo").textContent = computazione.titolo
      document.title = `${computazione.titolo} · Albino`
      document.querySelector("#stato").replaceChildren(pillola(computazione.stato, STATI_COMPUTAZIONE))
      document.querySelector("#titolo-input").value = computazione.titolo || ""
      document.querySelector("#note").value = computazione.note || ""
      document.querySelector("#iva").value = Number(computazione.iva_percentuale ?? DITTA.iva)

      righe = [...(computazione.computazione_righe || [])].sort((a, b) => a.ordine - b.ordine)
      const bozza = computazione.stato === "bozza"
      bottoneTesta.hidden = !bozza
      bottoneAggiungi.hidden = !bozza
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
      rigaVuota(corpo, 7, bozza
        ? "Nessun prodotto. Premi Aggiungi per inserirne uno."
        : "Nessun prodotto.")
      scriviTotali(document.querySelector("#totali"), righe, document.querySelector("#iva").value)
      return
    }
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
      const magg = riga.maggiorazione == null || riga.maggiorazione === ""
        ? "—"
        : String(Number(riga.maggiorazione))
      tr.append(
        cella(fornitore?.nome),
        nome,
        cella(eACorpo(riga) ? "a corpo" : quantita(riga.quantita)),
        cella(magg),
        prezzo,
        cella(euro(arrotonda(Number(riga.quantita) * Number(riga.prezzo_unitario)))),
        azioni
      )
      corpo.append(tr)
    }
    scriviTotali(document.querySelector("#totali"), righe, document.querySelector("#iva").value)
  }

  function eACorpo(riga) {
    return String(riga?.unita_misura || "").trim().toLowerCase() === "a corpo"
  }

  function aggiornaCampoACorpo() {
    const libera = !campoFornitore.value
    if (!libera) {
      campoACorpo.checked = false
      campoACorpo.disabled = true
    } else {
      campoACorpo.disabled = false
    }
    const aCorpo = campoACorpo.checked
    campoQuantita.disabled = aCorpo
    campoQuantita.required = !aCorpo
    if (aCorpo) campoQuantita.value = "1"
  }

  async function caricaProdottiRiga(forzaListino, prodottoScelto = "") {
    const fornitoreId = campoFornitore.value
    prodottiRiga = []
    if (!fornitoreId) {
      campoProdotto.disabled = true
      riempiSelect(campoProdotto, [], () => "")
      campoProdotto.value = ""
      aggiornaCampoACorpo()
      return
    }
    campoProdotto.disabled = false
    campoACorpo.checked = false
    aggiornaCampoACorpo()
    prodottiRiga = controlla(await supabase
      .from("prodotti")
      .select("*")
      .eq("fornitore_id", fornitoreId)
      .order("descrizione")) || []
    riempiSelect(campoProdotto, prodottiRiga, (prodotto) => {
      const nome = prodotto.codice ? `${prodotto.codice} — ${prodotto.descrizione}` : prodotto.descrizione
      return prodotto.attivo === false ? `${nome} (non in uso)` : nome
    }, prodottoScelto)
    if (!prodottiRiga.length) return
    if (!campoProdotto.value) campoProdotto.value = prodottiRiga[0].id
    await applicaProdottoRiga(forzaListino)
  }

  async function applicaProdottoRiga(forzaListino) {
    const prodotto = prodottiRiga.find((voce) => voce.id === campoProdotto.value)
    if (!prodotto) return
    const stesso = rigaAperta && prodotto.id === rigaAperta.prodotto_id
    if (forzaListino || !stesso) {
      campoDescrizione.value = prodotto.descrizione || ""
      acquistoRiga = await prezzoAcquistoDi(prodotto)
      campoMaggiorazione.value = Number(prodotto.maggiorazione || 0)
      campoPrezzo.value = prezzoConMaggiorazione(acquistoRiga, campoMaggiorazione.value).toFixed(2)
      campoQuantita.value = "1"
    } else {
      campoDescrizione.value = rigaAperta.descrizione || prodotto.descrizione || ""
      acquistoRiga = rigaAperta.prezzo_acquisto == null
        ? await prezzoAcquistoDi(prodotto)
        : Number(rigaAperta.prezzo_acquisto)
      campoMaggiorazione.value = rigaAperta.maggiorazione == null || rigaAperta.maggiorazione === ""
        ? ""
        : Number(rigaAperta.maggiorazione)
      campoPrezzo.value = rigaAperta.prezzo_unitario
      campoQuantita.value = rigaAperta.quantita
    }
    aggiornaCampoACorpo()
  }

  async function apriNuovo() {
    rigaAperta = null
    acquistoRiga = null
    avvisoRiga("")
    titoloModale.textContent = "Aggiungi riga"
    salvaRiga.textContent = "Aggiungi"
    campoFornitore.value = ""
    prodottiRiga = []
    campoProdotto.disabled = true
    riempiSelect(campoProdotto, [], () => "")
    campoDescrizione.value = ""
    campoQuantita.value = "1"
    campoACorpo.checked = false
    campoPrezzo.value = ""
    campoMaggiorazione.value = ""
    aggiornaCampoACorpo()
    modaleRiga.showModal()
    campoFornitore.focus()
  }

  async function apriModifica(riga) {
    rigaAperta = riga
    avvisoRiga("")
    titoloModale.textContent = "Modifica riga"
    salvaRiga.textContent = "Salva"
    acquistoRiga = riga.prezzo_acquisto == null ? null : Number(riga.prezzo_acquisto)
    const fornitoreId = uno(riga.prodotti)?.fornitore_id || ""
    campoFornitore.value = fornitoreId
    campoDescrizione.value = riga.descrizione || ""
    campoPrezzo.value = riga.prezzo_unitario
    campoMaggiorazione.value =
      riga.maggiorazione == null || riga.maggiorazione === "" ? "" : Number(riga.maggiorazione)
    campoACorpo.checked = eACorpo(riga)
    campoQuantita.value = eACorpo(riga) ? "1" : riga.quantita
    if (fornitoreId) {
      await caricaProdottiRiga(false, riga.prodotto_id || "")
    } else {
      prodottiRiga = []
      campoProdotto.disabled = true
      riempiSelect(campoProdotto, [], () => "")
    }
    aggiornaCampoACorpo()
    modaleRiga.showModal()
    campoDescrizione.focus()
  }

  async function salvaRigaModale(evento) {
    evento.preventDefault()
    const descrizione = campoDescrizione.value.trim()
    const prodottoId = campoProdotto.value || null
    const aCorpo = Boolean(campoACorpo.checked && !campoFornitore.value)
    const pezzi = aCorpo ? 1 : Number(campoQuantita.value)
    const prezzo = Number(campoPrezzo.value)
    const maggTesto = campoMaggiorazione.value.trim()
    const prodotto = prodottiRiga.find((voce) => voce.id === prodottoId)
    if (!descrizione) {
      avvisoRiga("Scrivi una descrizione.")
      return
    }
    if (campoFornitore.value && !prodottoId) {
      avvisoRiga("Scegli un prodotto oppure passa a descrizione libera.")
      return
    }
    if (!(pezzi > 0) || !(prezzo >= 0) || Number.isNaN(prezzo)) {
      avvisoRiga("Controlla quantità e prezzo.")
      return
    }
    const maggiorazione = maggTesto === "" ? null : Number(maggTesto)
    if (maggiorazione != null && (!(maggiorazione >= 0) || Number.isNaN(maggiorazione))) {
      avvisoRiga("La maggiorazione non è valida.")
      return
    }
    const dati = {
      prodotto_id: prodottoId,
      descrizione,
      quantita: pezzi,
      prezzo_unitario: prezzo,
      unita_misura: aCorpo
        ? "a corpo"
        : (prodotto?.unita_misura || rigaAperta?.unita_misura || "pz"),
      maggiorazione
    }
    if (maggiorazione == null) {
      dati.prezzo_acquisto = null
    } else if (acquistoRiga != null) {
      dati.prezzo_acquisto = Number(acquistoRiga)
    } else if (rigaAperta?.prezzo_acquisto != null) {
      dati.prezzo_acquisto = Number(rigaAperta.prezzo_acquisto)
    } else {
      dati.prezzo_acquisto = null
    }
    salvaRiga.disabled = true
    try {
      if (rigaAperta) {
        controlla(await supabase.from("computazione_righe").update(dati).eq("id", rigaAperta.id))
        avviso("Riga aggiornata.")
      } else {
        controlla(await supabase.from("computazione_righe").insert({
          ...dati,
          computazione_id: computazioneId,
          ordine: righe.length
        }))
        avviso("Prodotto aggiunto.")
      }
      modaleRiga.close()
      await carica()
    } catch (errore) {
      avvisoRiga(spiegaErrore(errore))
    } finally {
      salvaRiga.disabled = false
    }
  }

  function avvisoRiga(testo) {
    const elemento = document.querySelector("#avviso-riga")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  function testoTooltip(acquisto, percentuale, prezzo) {
    if (acquisto == null || percentuale == null || acquisto === "") {
      return prezzo === "" || prezzo == null ? "" : `Prezzo: ${euro(prezzo)}`
    }
    return `Prezzo di acquisto: ${euro(acquisto)} · Maggiorazione: ${Number(percentuale)}% · Prezzo: ${euro(prezzo)}`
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
    if (!await chiedi(`Togliere ${riga.descrizione}?`)) return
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
    if (!await chiedi("Annullare questa bozza?")) return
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
