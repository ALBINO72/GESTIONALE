// Computazione: elenco a tutta pagina. Aggiungi e modifica aprono lo stesso modale.
import {
  aggiornaAvvisoOrdini, avviso, bottone, cella, chiedi, conRitorno, controlla, DITTA, entra, euro, importoScontato, indirizzo, invioNonChiude, mostraSchedaProdotto, numeroOfferta, oggi, parametro, prezzoApplicato,
  pillola, quantita, riempiSelect, rigaVuota, spiegaErrore,
  STATI_COMPUTAZIONE, supabase, uno, vuoto
} from "./comune.js?v=22"
import { gruppiCapitolo, haCapitoli, nomeCapitolo, scriviTotali } from "./documenti.js?v=13"
import { componiSconto, leggiSconto, tipoDaTesto, valoreDaTesto } from "./stampa-offerta.js?v=5"
import { eliminaBozza, emettiOfferta } from "./flusso.js"
import { preparaAcquisto } from "./registra-acquisto.js?v=14"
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
  const bottoneProdotto = document.querySelector("#aggiungi-prodotto")
  const bottoneDuplica = document.querySelector("#duplica")
  const modaleDuplica = document.querySelector("#modale-duplica")
  const formDuplica = document.querySelector("#modulo-duplica")
  const modaleCliente = document.querySelector("#modale-cliente")
  const formCliente = document.querySelector("#modulo-cliente")
  const modaleCantiere = document.querySelector("#modale-cantiere")
  const formCantiere = document.querySelector("#modulo-cantiere")
  const modaleUnita = document.querySelector("#modale-unita")
  const formUnita = document.querySelector("#modulo-unita")
  const modaleLavoro = document.querySelector("#modale-lavoro")
  const formLavoro = document.querySelector("#modulo-lavoro")
  let clienti = []
  let cantieri = []
  let unita = []
  let lavori = []
  const modaleRiga = document.querySelector("#modale-riga")
  const formRiga = document.querySelector("#modulo-riga")
  const titoloModale = document.querySelector("#titolo-modale-riga")
  const salvaRiga = document.querySelector("#salva-riga")
  const campoFornitore = document.querySelector("#riga-fornitore")
  const campoProdotto = document.querySelector("#riga-prodotto")
  const schedaProdotto = document.querySelector("#riga-scheda")
  const campoCapitolo = document.querySelector("#riga-capitolo")
  const campoDescrizione = document.querySelector("#riga-descrizione")
  const campoQuantita = document.querySelector("#riga-quantita")
  const campoACorpo = document.querySelector("#riga-a-corpo")
  const campoAcquisto = document.querySelector("#riga-acquisto")
  const campoPrezzo = document.querySelector("#riga-prezzo")
  const campoMaggiorazione = document.querySelector("#riga-maggiorazione")
  let computazione = null
  let righe = []
  let fornitori = []
  let prodottiRiga = []
  let rigaAperta = null
  let acquistoRiga = null
  let scontoTesto = ""
  let scontoAperto = false
  let scontoSalvabile = true
  let totaleSconto = 0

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
  invioNonChiude(formTesta)
  bottoneAggiungi.addEventListener("click", apriNuovo)
  const acquisto = preparaAcquisto({
    conPagamento: false,
    registraMovimento: false,
    computazioneId,
    dopoSalvataggio: async (dati) => {
      const riga = await aggiungiRigaProdotto({
        ...dati,
        messaggio: "Prodotto aggiunto alla computazione. Lo trovi da acquistare in Acquisti e in Scadenze, per questo preventivo."
      })
      try {
        await registraFabbisogno({ ...dati, rigaId: riga?.id })
      } catch (errore) {
        const testo = String(errore?.message || "")
        const dettaglio = /computazione_id|quantita|schema cache|does not exist/i.test(testo)
          ? "In Supabase esegui una volta il file offerte_prodotto_computazione.sql."
          : spiegaErrore(errore)
        avviso(`Il prodotto è nella computazione, ma non è ancora tra i da acquistare. ${dettaglio}`, "errore")
      }
    },
    dopoOfferta: aggiungiRigaDaOfferta
  })
  bottoneProdotto.addEventListener("click", () => {
    aggiornaElencoCapitoli()
    acquisto.apri()
  })
  formRiga.addEventListener("submit", salvaRigaModale)
  invioNonChiude(formRiga)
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
  campoAcquisto.addEventListener("input", aggiornaPrezzoApplicato)
  campoMaggiorazione.addEventListener("input", aggiornaPrezzoApplicato)
  document.querySelector("#salva-bozza").addEventListener("click", salvaBozza)
  document.querySelector("#anteprima").addEventListener("click", apriAnteprima)
  document.querySelector("#emetti").addEventListener("click", emetti)
  document.querySelector("#elimina-bozza").addEventListener("click", annullaBozza)
  bottoneDuplica.addEventListener("click", apriDuplica)
  formDuplica.addEventListener("submit", duplica)
  invioNonChiude(formDuplica)
  document.querySelector("#chiudi-duplica").addEventListener("click", () => modaleDuplica.close())
  modaleDuplica.addEventListener("click", (evento) => {
    if (evento.target === modaleDuplica) modaleDuplica.close()
  })
  formDuplica.cliente_id.addEventListener("change", () => aggiornaCantieri(""))
  formDuplica.cantiere_id.addEventListener("change", () => aggiornaUnita(""))
  formDuplica.unita_id.addEventListener("change", () => aggiornaLavori(""))
  document.querySelector("#nuovo-cliente").addEventListener("click", apriCliente)
  document.querySelector("#nuovo-cantiere").addEventListener("click", apriCantiere)
  document.querySelector("#nuovo-unita").addEventListener("click", apriUnita)
  document.querySelector("#nuovo-lavoro").addEventListener("click", apriLavoro)
  document.querySelector("#chiudi-cliente").addEventListener("click", () => modaleCliente.close())
  document.querySelector("#chiudi-cantiere").addEventListener("click", () => modaleCantiere.close())
  document.querySelector("#chiudi-unita").addEventListener("click", () => modaleUnita.close())
  document.querySelector("#chiudi-lavoro").addEventListener("click", () => modaleLavoro.close())
  formCliente.addEventListener("submit", salvaCliente)
  formCantiere.addEventListener("submit", salvaCantiere)
  formUnita.addEventListener("submit", salvaUnita)
  formLavoro.addEventListener("submit", salvaLavoro)
  invioNonChiude(formCliente)
  invioNonChiude(formCantiere)
  invioNonChiude(formUnita)
  invioNonChiude(formLavoro)
  for (const dialogo of [modaleCliente, modaleCantiere, modaleUnita, modaleLavoro]) {
    dialogo.addEventListener("click", (evento) => {
      if (evento.target === dialogo) dialogo.close()
    })
  }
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
        lavori (id, unita (id, cantiere_id, cantieri (id, cliente_id)))
      `).eq("id", computazioneId).maybeSingle())

      if (!computazione) {
        avviso("Computazione non trovata.", "errore")
        bottoneTesta.hidden = true
        bottoneAggiungi.hidden = true
        bottoneProdotto.hidden = true
        bottoneDuplica.hidden = true
        document.querySelector("#anteprima").hidden = true
        document.querySelector("#blocco-sconto").hidden = true
        return
      }

      document.querySelector("#titolo").textContent = computazione.titolo
      document.title = `${computazione.titolo} · Albino`
      document.querySelector("#stato").replaceChildren(pillola(computazione.stato, STATI_COMPUTAZIONE))
      document.querySelector("#titolo-input").value = computazione.titolo || ""
      document.querySelector("#note").value = computazione.note || ""

      righe = [...(computazione.computazione_righe || [])].sort((a, b) => a.ordine - b.ordine)
      aggiornaElencoCapitoli()
      const bozza = computazione.stato === "bozza"
      bottoneTesta.hidden = !bozza
      bottoneAggiungi.hidden = !bozza
      bottoneProdotto.hidden = !bozza
      bottoneDuplica.hidden = false
      document.querySelector("#salva-bozza").hidden = !bozza
      document.querySelector("#anteprima").hidden = !bozza
      document.querySelector("#emetti").hidden = !bozza
      document.querySelector("#elimina-bozza").hidden = !bozza
      document.querySelector("#blocco-sconto").hidden = !bozza
      if (!scontoAperto) scontoTesto = String(computazione.sconto_testo || leggiScontoInMemoria() || "")
      const offerta = uno(computazione.offerte)
      const vai = document.querySelector("#vai-offerta")
      if (offerta) {
        vai.hidden = false
        vai.href = conRitorno("offerta.html", { id: offerta.id })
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
      rigaVuota(corpo, 8, bozza
        ? "Nessun prodotto. Premi Aggiungi per inserirne uno."
        : "Nessun prodotto.")
      const contoVuoto = scriviTotali(document.querySelector("#totali"), righe, 0, false)
      preparaSconto(contoVuoto.totale)
      return
    }
    corpo.replaceChildren()
    const gruppi = haCapitoli(righe) ? gruppiCapitolo(righe) : [{ capitolo: "", righe }]
    for (const gruppo of gruppi) {
      if (gruppo.capitolo) corpo.append(rigaCapitolo(gruppo))
      for (const riga of gruppo.righe) corpo.append(rigaComputazione(riga, bozza))
    }
    const conto = scriviTotali(document.querySelector("#totali"), righe, 0, false)
    preparaSconto(conto.totale)
  }

  function rigaCapitolo(gruppo) {
    const tr = document.createElement("tr")
    tr.className = "riga-capitolo"
    const nome = document.createElement("td")
    nome.colSpan = 6
    nome.textContent = gruppo.capitolo
    const importo = document.createElement("td")
    importo.className = "importo-capitolo"
    const totale = gruppo.righe.reduce((somma, riga) => {
      return somma + arrotonda(Number(riga.quantita) * Number(riga.prezzo_unitario))
    }, 0)
    importo.textContent = euro(arrotonda(totale))
    tr.append(nome, importo, document.createElement("td"))
    return tr
  }

  function rigaComputazione(riga, bozza) {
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
      cella(testoUnita(riga)),
      cella(quantita(riga.quantita)),
      cella(magg),
      prezzo,
      cella(euro(arrotonda(Number(riga.quantita) * Number(riga.prezzo_unitario)))),
      azioni
    )
    return tr
  }

  function aggiornaElencoCapitoli() {
    const elenco = document.querySelector("#elenco-capitoli")
    if (!elenco) return
    const visti = new Set()
    elenco.replaceChildren()
    for (const riga of righe) {
      const nome = nomeCapitolo(riga)
      const chiave = nome.toLocaleLowerCase("it")
      if (!nome || visti.has(chiave)) continue
      visti.add(chiave)
      const opzione = document.createElement("option")
      opzione.value = nome
      elenco.append(opzione)
    }
  }

  function capitoloScritto(campo) {
    return nomeCapitolo({ capitolo: campo?.value })
  }

  function spiegaCapitolo(errore) {
    const testo = String(errore?.message || "")
    if (/capitolo/i.test(testo)) {
      return "Per usare i capitoli, in Supabase esegui una volta il file computazione_capitolo.sql."
    }
    return spiegaErrore(errore)
  }

  function mancaCapitolo(errore) {
    return /capitolo/i.test(String(errore?.message || ""))
  }

  function senzaCapitolo(dati) {
    const copia = { ...dati }
    delete copia.capitolo
    return copia
  }

  async function scriviRiga(dati, id = null, conId = false) {
    const esegui = async (payload) => {
      if (id) return controlla(await supabase.from("computazione_righe").update(payload).eq("id", id))
      const query = supabase.from("computazione_righe").insert(payload)
      return controlla(conId ? await query.select("id").single() : await query)
    }
    try {
      return await esegui(dati)
    } catch (errore) {
      if (mancaCapitolo(errore) && !dati.capitolo) return esegui(senzaCapitolo(dati))
      throw errore
    }
  }

  async function scriviRighe(elenco) {
    try {
      controlla(await supabase.from("computazione_righe").insert(elenco))
    } catch (errore) {
      if (mancaCapitolo(errore) && elenco.every((riga) => !riga.capitolo)) {
        controlla(await supabase.from("computazione_righe").insert(elenco.map(senzaCapitolo)))
        return
      }
      throw errore
    }
  }

  function eACorpo(riga) {
    return String(riga?.unita_misura || "").trim().toLowerCase() === "a corpo"
  }

  function testoUnita(riga) {
    const misura = String(riga?.unita_misura || "").trim()
    return misura || "pz"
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
      mostraSchedaProdotto(schedaProdotto, null)
      sbloccaPrezzi()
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
    if (!prodottiRiga.length) {
      mostraSchedaProdotto(schedaProdotto, null)
      return
    }
    if (!campoProdotto.value) campoProdotto.value = prodottiRiga[0].id
    await applicaProdottoRiga(forzaListino)
  }

  async function applicaProdottoRiga(forzaListino) {
    const prodotto = prodottiRiga.find((voce) => voce.id === campoProdotto.value)
    mostraSchedaProdotto(schedaProdotto, prodotto)
    if (!prodotto) return
    const stesso = rigaAperta && prodotto.id === rigaAperta.prodotto_id
    if (forzaListino || !stesso) {
      campoDescrizione.value = prodotto.descrizione || ""
      const conti = contiProdotto(prodotto)
      scriviConti(conti.acquisto, conti.maggiorazione, conti.applicato)
      campoQuantita.value = "1"
    } else {
      campoDescrizione.value = rigaAperta.descrizione || prodotto.descrizione || ""
      const acquisto = rigaAperta.prezzo_acquisto == null
        ? contiProdotto(prodotto).acquisto
        : Number(rigaAperta.prezzo_acquisto)
      const magg = rigaAperta.maggiorazione == null || rigaAperta.maggiorazione === ""
        ? 0
        : Number(rigaAperta.maggiorazione)
      scriviConti(acquisto, magg, Number(rigaAperta.prezzo_unitario))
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
    campoCapitolo.value = ""
    campoDescrizione.value = ""
    mostraSchedaProdotto(schedaProdotto, null)
    campoQuantita.value = "1"
    campoACorpo.checked = false
    scriviConti("", "", "")
    sbloccaPrezzi()
    aggiornaCampoACorpo()
    aggiornaElencoCapitoli()
    modaleRiga.showModal()
    campoFornitore.focus()
  }

  async function apriModifica(riga) {
    rigaAperta = riga
    avvisoRiga("")
    titoloModale.textContent = "Modifica riga"
    salvaRiga.textContent = "Salva"
    const acquistoSalvato = riga.prezzo_acquisto == null ? "" : Number(riga.prezzo_acquisto)
    const maggSalvata = riga.maggiorazione == null || riga.maggiorazione === "" ? "" : Number(riga.maggiorazione)
    acquistoRiga = acquistoSalvato === "" ? null : acquistoSalvato
    const fornitoreId = uno(riga.prodotti)?.fornitore_id || ""
    campoFornitore.value = fornitoreId
    campoCapitolo.value = riga.capitolo || ""
    campoDescrizione.value = riga.descrizione || ""
    scriviConti(acquistoSalvato, maggSalvata, riga.prezzo_unitario)
    if (!fornitoreId) sbloccaPrezzi()
    campoACorpo.checked = eACorpo(riga)
    campoQuantita.value = eACorpo(riga) ? "1" : riga.quantita
    if (fornitoreId) {
      await caricaProdottiRiga(false, riga.prodotto_id || "")
    } else {
      prodottiRiga = []
      campoProdotto.disabled = true
      riempiSelect(campoProdotto, [], () => "")
      mostraSchedaProdotto(schedaProdotto, null)
    }
    aggiornaCampoACorpo()
    aggiornaElencoCapitoli()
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
    const acquistoTesto = campoAcquisto.value.trim()
    const acquisto = acquistoTesto === "" ? null : Number(acquistoTesto)
    if (acquisto != null && (!(acquisto >= 0) || Number.isNaN(acquisto))) {
      avvisoRiga("Il prezzo di acquisto non è valido.")
      return
    }
    const dati = {
      prodotto_id: prodottoId,
      descrizione,
      quantita: pezzi,
      prezzo_unitario: prezzo,
      prezzo_acquisto: acquisto,
      unita_misura: aCorpo
        ? "a corpo"
        : (prodotto?.unita_misura || rigaAperta?.unita_misura || "pz"),
      maggiorazione,
      capitolo: capitoloScritto(campoCapitolo) || null
    }
    salvaRiga.disabled = true
    try {
      if (rigaAperta) {
        await scriviRiga(dati, rigaAperta.id)
        await aggiornaQuantitaDaAcquistare(rigaAperta.id, pezzi)
        avviso("Riga aggiornata.")
      } else {
        await scriviRiga({
          ...dati,
          computazione_id: computazioneId,
          ordine: righe.length
        })
        avviso("Prodotto aggiunto.")
      }
      modaleRiga.close()
      await carica()
    } catch (errore) {
      avvisoRiga(spiegaCapitolo(errore))
    } finally {
      salvaRiga.disabled = false
    }
  }

  async function aggiungiRigaDaOfferta({ offerta, prodotto, quantita, capitolo }) {
    const acquisto = importoScontato(offerta.prezzo, offerta.sconto, offerta.sconto_1, offerta.sconto_2)
    return aggiungiRigaProdotto({
      prodotto,
      quantita,
      prezzoAcquisto: acquisto,
      maggiorazione: Number(prodotto?.maggiorazione || 0),
      capitolo,
      messaggio: "Offerta salvata. Il prodotto è nella computazione e da acquistare per questo preventivo.",
      testoErrore: "L'offerta è in Scadenze, ma la riga non è entrata in computazione."
    })
  }

  async function aggiungiRigaProdotto({ prodotto, quantita, prezzoAcquisto, maggiorazione, capitolo, messaggio, testoErrore }) {
    if (computazione?.stato !== "bozza") {
      const errore = new Error("Puoi aggiungere prodotti solo mentre il preventivo è una bozza.")
      avviso(errore.message, "errore")
      throw errore
    }
    const pezzi = Number(quantita) > 0 ? Number(quantita) : 1
    const acquisto = Number(prezzoAcquisto)
    const percentuale = Number(maggiorazione || 0)
    try {
      const creata = await scriviRiga({
        computazione_id: computazioneId,
        prodotto_id: prodotto.id,
        descrizione: (prodotto.descrizione || "Prodotto").trim() || "Prodotto",
        quantita: pezzi,
        prezzo_acquisto: acquisto,
        maggiorazione: percentuale,
        prezzo_unitario: prezzoApplicato(acquisto, percentuale),
        unita_misura: prodotto.unita_misura || "pz",
        ordine: righe.length,
        capitolo: nomeCapitolo({ capitolo }) || null
      }, null, true)
      await carica()
      avviso(messaggio || "Prodotto aggiunto alla computazione.")
      return creata
    } catch (errore) {
      const dettaglio = spiegaCapitolo(errore)
      avviso(testoErrore ? `${testoErrore} ${dettaglio}` : dettaglio, "errore")
      throw errore
    }
  }

  async function aggiornaQuantitaDaAcquistare(rigaId, pezzi) {
    if (!rigaId || !(pezzi > 0)) return
    const { error } = await supabase.from("offerte_prodotto")
      .update({ quantita: pezzi })
      .eq("computazione_riga_id", rigaId)
      .eq("stato", "da_acquistare")
    if (error && !/computazione_riga_id|quantita|schema cache|could not find/i.test(error.message || "")) {
      avviso("Riga aggiornata, ma la quantità da acquistare non è cambiata.", "info")
    }
  }

  async function registraFabbisogno({ prodotto, quantita, listino, sconto, sconto1, sconto2, rigaId }) {
    const pezzi = Number(quantita) > 0 ? Number(quantita) : 1
    controlla(await supabase.from("offerte_prodotto").insert({
      prodotto_id: prodotto.id,
      fornitore_id: prodotto.fornitore_id || null,
      computazione_id: computazioneId,
      computazione_riga_id: rigaId || null,
      quantita: pezzi,
      data_offerta: oggi(),
      prezzo: Number(listino) || 0,
      sconto: Number(sconto) || 0,
      sconto_1: Number(sconto1) || 0,
      sconto_2: Number(sconto2) || 0,
      stato: "da_acquistare"
    }))
    aggiornaAvvisoOrdini()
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
    return `Prezzo di acquisto: ${euro(acquisto)} · Maggiorazione: ${Number(percentuale)}% · Prezzo applicato: ${euro(prezzo)}`
  }

  function contiProdotto(prodotto) {
    const acquisto = importoScontato(prodotto.prezzo, prodotto.sconto, prodotto.sconto_1, prodotto.sconto_2)
    const maggiorazione = Number(prodotto.maggiorazione || 0)
    return {
      acquisto,
      maggiorazione,
      applicato: prezzoApplicato(acquisto, maggiorazione)
    }
  }

  function scriviConti(acquisto, maggiorazione, applicato) {
    acquistoRiga = acquisto === "" || acquisto == null ? null : Number(acquisto)
    campoAcquisto.value = acquisto === "" || acquisto == null ? "" : Number(acquisto).toFixed(2)
    campoMaggiorazione.value = maggiorazione === "" || maggiorazione == null ? "" : String(Number(maggiorazione))
    campoPrezzo.value = applicato === "" || applicato == null ? "" : Number(applicato).toFixed(2)
    const daProdotto = Boolean(campoProdotto.value)
    campoAcquisto.readOnly = daProdotto
    campoPrezzo.readOnly = daProdotto
    campoAcquisto.classList.toggle("calcolato", daProdotto)
    campoPrezzo.classList.toggle("calcolato", daProdotto)
  }

  function sbloccaPrezzi() {
    campoAcquisto.readOnly = false
    campoPrezzo.readOnly = false
    campoAcquisto.classList.remove("calcolato")
    campoPrezzo.classList.remove("calcolato")
  }

  function aggiornaPrezzoApplicato() {
    const acquistoTesto = campoAcquisto.value.trim()
    if (acquistoTesto === "") return
    const acquisto = Number(acquistoTesto)
    const magg = campoMaggiorazione.value.trim() === "" ? 0 : Number(campoMaggiorazione.value)
    if (!Number.isFinite(acquisto) || !Number.isFinite(magg)) return
    acquistoRiga = acquisto
    campoPrezzo.value = prezzoApplicato(acquisto, magg).toFixed(2)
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
      if (!await salvaSconto()) return
      if (!scontoSalvabile && scontoTesto) return
      avviso("Bozza salvata. La ritrovi nell'elenco Preventivi e nei Preventivi del lavoro.")
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function apriAnteprima() {
    if (!righe.length) {
      avviso("Aggiungi almeno un prodotto.", "info")
      return
    }
    try {
      await salvaTestaSilenzioso()
      if (!await salvaSconto()) return
      memorizzaSconto()
      location.href = conRitorno("anteprima-offerta.html", { id: computazioneId })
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
      if (!await salvaSconto()) return
      const offertaId = await emettiOfferta(computazioneId, document.querySelector("#note").value.trim())
      location.href = scelta === "salva"
        ? conRitorno("offerte.html", { salvata: "1" })
        : conRitorno("offerta.html", { id: offertaId })
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function salvaTestaSilenzioso() {
    controlla(await supabase.from("computazioni").update({
      titolo: document.querySelector("#titolo-input").value.trim() || "Computazione",
      note: document.querySelector("#note").value.trim() || null
    }).eq("id", computazioneId))
  }

  async function apriDuplica() {
    avvisoDuplica("")
    try {
      await caricaDestinazioni()
      const lavoro = uno(computazione.lavori)
      const voceUnita = uno(lavoro?.unita)
      const cantiere = uno(voceUnita?.cantieri)
      formDuplica.cliente_id.value = cantiere?.cliente_id || ""
      aggiornaCantieri(cantiere?.id || "")
      aggiornaUnita(voceUnita?.id || "")
      aggiornaLavori(lavoro?.id || "")
      formDuplica.iva.value = Number(computazione.iva_percentuale ?? DITTA.iva)
      modaleDuplica.showModal()
      formDuplica.cliente_id.focus()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function caricaDestinazioni() {
    clienti = controlla(await supabase.from("clienti").select("id, nome").order("nome")) || []
    cantieri = controlla(await supabase.from("cantieri").select("id, nome, cliente_id").order("nome")) || []
    unita = controlla(await supabase.from("unita").select("id, nome, cantiere_id").order("nome")) || []
    lavori = controlla(await supabase.from("lavori").select("id, titolo, unita_id").order("titolo")) || []
    riempiSelect(formDuplica.cliente_id, clienti, (cliente) => cliente.nome)
  }

  function nomeDi(elenco, id) {
    return elenco.find((voce) => voce.id === id)?.nome || elenco.find((voce) => voce.id === id)?.titolo || ""
  }

  function aggiornaCantieri(selezionato = "") {
    const delCliente = cantieri.filter((cantiere) => cantiere.cliente_id === formDuplica.cliente_id.value)
    riempiSelect(formDuplica.cantiere_id, delCliente, (cantiere) => cantiere.nome, selezionato)
    document.querySelector("#nuovo-cantiere").disabled = !formDuplica.cliente_id.value
    aggiornaUnita("")
  }

  function aggiornaUnita(selezionato = "") {
    const delCantiere = unita.filter((voce) => voce.cantiere_id === formDuplica.cantiere_id.value)
    const scelta = selezionato || (delCantiere.length === 1 ? delCantiere[0].id : "")
    riempiSelect(formDuplica.unita_id, delCantiere, (voce) => voce.nome, scelta)
    document.querySelector("#nuovo-unita").disabled = !formDuplica.cantiere_id.value
    aggiornaLavori("")
  }

  function aggiornaLavori(selezionato = "") {
    const dellUnita = lavori.filter((lavoro) => lavoro.unita_id === formDuplica.unita_id.value)
    const scelta = selezionato || (dellUnita.length === 1 ? dellUnita[0].id : "")
    riempiSelect(formDuplica.lavoro_id, dellUnita, (lavoro) => lavoro.titolo, scelta)
    document.querySelector("#nuovo-lavoro").disabled = !formDuplica.unita_id.value
  }

  function avvisoPopup(elemento, testo) {
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = "avviso errore"
    elemento.textContent = testo
  }

  function avvisoDuplica(testo) {
    avvisoPopup(document.querySelector("#avviso-duplica"), testo)
  }

  function apriCliente() {
    formCliente.reset()
    avvisoPopup(document.querySelector("#avviso-cliente"), "")
    modaleCliente.showModal()
    formCliente.nome.focus()
  }

  function apriCantiere() {
    if (!formDuplica.cliente_id.value) return
    formCantiere.reset()
    document.querySelector("#cliente-scelto").textContent = `Cliente: ${nomeDi(clienti, formDuplica.cliente_id.value)}`
    avvisoPopup(document.querySelector("#avviso-cantiere"), "")
    modaleCantiere.showModal()
    formCantiere.nome.focus()
  }

  function apriUnita() {
    if (!formDuplica.cantiere_id.value) return
    formUnita.reset()
    document.querySelector("#cantiere-scelto").textContent = `Cantiere: ${nomeDi(cantieri, formDuplica.cantiere_id.value)}`
    avvisoPopup(document.querySelector("#avviso-unita"), "")
    modaleUnita.showModal()
    formUnita.nome.focus()
  }

  function apriLavoro() {
    if (!formDuplica.unita_id.value) return
    formLavoro.reset()
    formLavoro.data_richiesta.value = oggi()
    document.querySelector("#unita-scelta").textContent = `Unità: ${nomeDi(unita, formDuplica.unita_id.value)}`
    avvisoPopup(document.querySelector("#avviso-lavoro"), "")
    modaleLavoro.showModal()
    formLavoro.titolo.focus()
  }

  async function salvaCliente(evento) {
    evento.preventDefault()
    const bottoneSalva = formCliente.querySelector("button[type=submit]")
    const dati = {
      nome: formCliente.nome.value.trim(),
      tipo: formCliente.tipo.value,
      codice_fiscale: vuoto(formCliente.codice_fiscale.value),
      partita_iva: vuoto(formCliente.partita_iva.value),
      nato_a: vuoto(formCliente.nato_a.value),
      nato_il: vuoto(formCliente.nato_il.value),
      telefono: vuoto(formCliente.telefono.value),
      email: vuoto(formCliente.email.value),
      indirizzo: vuoto(formCliente.indirizzo.value),
      cap: vuoto(formCliente.cap.value),
      citta: vuoto(formCliente.citta.value),
      note: vuoto(formCliente.note.value)
    }
    bottoneSalva.disabled = true
    try {
      const creato = controlla(await supabase.from("clienti").insert(dati).select("id, nome").single())
      clienti.push(creato)
      clienti.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      riempiSelect(formDuplica.cliente_id, clienti, (cliente) => cliente.nome, creato.id)
      aggiornaCantieri("")
      modaleCliente.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-cliente"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function salvaCantiere(evento) {
    evento.preventDefault()
    const bottoneSalva = formCantiere.querySelector("button[type=submit]")
    const dati = {
      cliente_id: formDuplica.cliente_id.value,
      nome: formCantiere.nome.value.trim(),
      indirizzo: vuoto(formCantiere.indirizzo.value),
      cap: vuoto(formCantiere.cap.value),
      citta: vuoto(formCantiere.citta.value),
      stato: formCantiere.stato.value,
      note: vuoto(formCantiere.note.value)
    }
    bottoneSalva.disabled = true
    try {
      const creato = controlla(await supabase.from("cantieri").insert(dati).select("id, nome, cliente_id").single())
      cantieri.push(creato)
      cantieri.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      aggiornaCantieri(creato.id)
      modaleCantiere.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-cantiere"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function salvaUnita(evento) {
    evento.preventDefault()
    const bottoneSalva = formUnita.querySelector("button[type=submit]")
    const dati = {
      cantiere_id: formDuplica.cantiere_id.value,
      nome: formUnita.nome.value.trim(),
      piano: vuoto(formUnita.piano.value),
      tipologia: formUnita.tipologia.value,
      note: vuoto(formUnita.note.value)
    }
    bottoneSalva.disabled = true
    try {
      const creata = controlla(await supabase.from("unita").insert(dati).select("id, nome, cantiere_id").single())
      unita.push(creata)
      aggiornaUnita(creata.id)
      modaleUnita.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-unita"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function salvaLavoro(evento) {
    evento.preventDefault()
    const bottoneSalva = formLavoro.querySelector("button[type=submit]")
    const dati = {
      unita_id: formDuplica.unita_id.value,
      titolo: formLavoro.titolo.value.trim(),
      descrizione: vuoto(formLavoro.descrizione.value),
      stato: formLavoro.stato.value,
      data_richiesta: formLavoro.data_richiesta.value
    }
    bottoneSalva.disabled = true
    try {
      const creato = controlla(await supabase.from("lavori").insert(dati).select("id, titolo, unita_id").single())
      lavori.push(creato)
      lavori.sort((a, b) => a.titolo.localeCompare(b.titolo, "it"))
      aggiornaLavori(creato.id)
      modaleLavoro.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-lavoro"), spiegaErrore(errore))
    } finally {
      bottoneSalva.disabled = false
    }
  }

  async function duplica(evento) {
    evento.preventDefault()
    const lavoroId = formDuplica.lavoro_id.value
    if (!lavoroId) {
      avvisoDuplica("Scegli il lavoro dove mettere la copia.")
      return
    }
    const iva = Number(formDuplica.iva.value)
    if (!(iva >= 0) || iva > 100 || Number.isNaN(iva)) {
      avvisoDuplica("L'IVA deve essere un numero fra 0 e 100.")
      return
    }
    const conferma = document.querySelector("#conferma-duplica")
    conferma.disabled = true
    let creata = null
    try {
      const gia = controlla(await supabase.from("computazioni").select("revisione, stato").eq("lavoro_id", lavoroId)) || []
      if (gia.some((voce) => voce.stato === "bozza")) {
        avvisoDuplica("Questo lavoro ha già una computazione in bozza. Scegline un altro, oppure creane uno nuovo con Nuovo.")
        return
      }
      const revisione = gia.reduce((massimo, voce) => Math.max(massimo, Number(voce.revisione) || 0), -1) + 1
      const titolo = `Copia di ${computazione.titolo || "Computazione"}`.slice(0, 200)
      const nuova = {
        lavoro_id: lavoroId,
        revisione,
        titolo,
        note: computazione.note || null,
        stato: "bozza",
        iva_percentuale: iva,
        sconto_testo: computazione.sconto_testo || scontoTesto || null
      }
      try {
        creata = controlla(await supabase.from("computazioni").insert(nuova).select("id").single())
      } catch (errore) {
        if (!/sconto_testo/i.test(String(errore?.message || ""))) throw errore
        delete nuova.sconto_testo
        creata = controlla(await supabase.from("computazioni").insert(nuova).select("id").single())
      }
      if (righe.length) {
        await scriviRighe(righe.map((riga) => ({
          computazione_id: creata.id,
          prodotto_id: riga.prodotto_id,
          descrizione: riga.descrizione,
          quantita: riga.quantita,
          prezzo_unitario: riga.prezzo_unitario,
          prezzo_acquisto: riga.prezzo_acquisto,
          maggiorazione: riga.maggiorazione,
          unita_misura: riga.unita_misura || "pz",
          ordine: riga.ordine,
          capitolo: nomeCapitolo(riga) || null
        })))
      }
      location.href = conRitorno("computazione.html", { id: creata.id })
    } catch (errore) {
      if (creata?.id) {
        await supabase.from("computazioni").delete().eq("id", creata.id)
      }
      avvisoDuplica(spiegaErrore(errore))
    } finally {
      conferma.disabled = false
    }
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

  function preparaSconto(totale) {
    totaleSconto = totale
    const blocco = document.querySelector("#blocco-sconto")
    const bozza = computazione?.stato === "bozza"
    blocco.hidden = !bozza
    if (!bozza) {
      aggiornaTotaleScontato(totale)
      return
    }
    const apri = document.querySelector("#apri-sconto")
    const tipo = document.querySelector("#tipo-sconto")
    const campo = document.querySelector("#campo-sconto")
    apri.onclick = () => {
      scontoAperto = true
      disegnaSconto(totale, true)
    }
    tipo.onchange = () => {
      aggiornaAspettoSconto()
      scontoTesto = componiSconto(tipo.value, campo.value)
      memorizzaSconto()
      aggiornaTotaleScontato(totale)
      salvaSconto()
    }
    campo.oninput = () => {
      scontoTesto = componiSconto(tipo.value, campo.value)
      memorizzaSconto()
      aggiornaTotaleScontato(totale)
    }
    campo.onchange = () => salvaSconto()
    disegnaSconto(totale, scontoAperto || Boolean(scontoTesto))
  }

  function disegnaSconto(totale, mostraCasella) {
    const tipo = document.querySelector("#tipo-sconto")
    const campo = document.querySelector("#campo-sconto")
    const unita = document.querySelector("#unita-sconto")
    tipo.hidden = !mostraCasella
    campo.hidden = !mostraCasella
    unita.hidden = !mostraCasella
    if (scontoTesto) tipo.value = tipoDaTesto(scontoTesto)
    campo.value = valoreDaTesto(scontoTesto)
    aggiornaAspettoSconto()
    if (mostraCasella && scontoAperto) campo.focus()
    aggiornaTotaleScontato(totale)
  }

  function aggiornaAspettoSconto() {
    const percentuale = document.querySelector("#tipo-sconto").value === "percentuale"
    document.querySelector("#campo-sconto").placeholder = percentuale ? "10" : "780,00"
    document.querySelector("#unita-sconto").textContent = percentuale ? "%" : "€"
  }

  function aggiornaTotaleScontato(totale) {
    const box = document.querySelector("#totali")
    box.querySelector(".totale-scontato")?.remove()
    const sconto = leggiSconto(scontoTesto, totale)
    if (!(sconto?.importo > 0)) return
    const riga = document.createElement("div")
    riga.className = "riga-totale totale-scontato"
    const label = document.createElement("span")
    label.textContent = "Totale scontato"
    const cifra = document.createElement("strong")
    cifra.textContent = euro(sconto.totaleScontato)
    riga.append(label, cifra)
    box.append(riga)
  }

  async function salvaSconto() {
    const pulito = String(scontoTesto || "").trim()
    if (pulito && !leggiSconto(pulito, totaleSconto)) {
      const percentuale = document.querySelector("#tipo-sconto").value === "percentuale"
      avviso(
        percentuale
          ? "Scrivi una percentuale da 1 a 100, per esempio 10."
          : "Scrivi la cifra finale dell'offerta, più bassa del totale, per esempio 780,00.",
        "errore"
      )
      return false
    }
    scontoTesto = pulito
    memorizzaSconto()
    if (!scontoSalvabile || computazione?.stato !== "bozza") return true
    try {
      controlla(await supabase.from("computazioni").update({
        sconto_testo: pulito || null
      }).eq("id", computazioneId))
      if (computazione) computazione.sconto_testo = pulito || null
      return true
    } catch (errore) {
      const testo = String(errore?.message || "")
      if (/sconto_testo|schema cache|does not exist|could not find/i.test(testo)) {
        scontoSalvabile = false
        avviso("Lo sconto vale per questa anteprima. Per salvarlo, in Supabase esegui una volta il file computazione_sconto.sql.", "info")
        return true
      }
      avviso(spiegaErrore(errore), "errore")
      return false
    }
  }

  function chiaveSconto() {
    return `albino-sconto-computazione-${computazioneId}`
  }

  function memorizzaSconto() {
    const pulito = String(scontoTesto || "").trim()
    if (pulito) sessionStorage.setItem(chiaveSconto(), pulito)
    else sessionStorage.removeItem(chiaveSconto())
  }

  function leggiScontoInMemoria() {
    return sessionStorage.getItem(chiaveSconto()) || ""
  }
}
