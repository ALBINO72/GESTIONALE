// Computazione: elenco a tutta pagina. Aggiungi e modifica aprono lo stesso modale.
import { DITTA } from "./config.js"
import {
  avviso, bottone, cella, chiedi, conRitorno, controlla, entra, euro, indirizzo, invioNonChiude, mostraSchedaProdotto, numeroOfferta, oggi, parametro,
  pillola, quantita, riempiSelect, rigaVuota, spiegaErrore,
  STATI_COMPUTAZIONE, supabase, uno, vuoto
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
  invioNonChiude(formTesta)
  bottoneAggiungi.addEventListener("click", apriNuovo)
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
  document.querySelector("#salva-bozza").addEventListener("click", salvaBozza)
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
        bottoneDuplica.hidden = true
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
      bottoneDuplica.hidden = false
      document.querySelector("#salva-bozza").hidden = !bozza
      document.querySelector("#emetti").hidden = !bozza
      document.querySelector("#elimina-bozza").hidden = !bozza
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
      mostraSchedaProdotto(schedaProdotto, null)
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
    mostraSchedaProdotto(schedaProdotto, null)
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
      mostraSchedaProdotto(schedaProdotto, null)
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
        ? conRitorno("offerte.html", { salvata: "1" })
        : conRitorno("offerta.html", { id: offertaId })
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
      const unitaCreata = controlla(await supabase.from("unita").insert({
        cantiere_id: creato.id,
        nome: creato.nome,
        tipologia: "appartamento"
      }).select("id, nome, cantiere_id").single())
      cantieri.push(creato)
      cantieri.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      unita.push(unitaCreata)
      aggiornaCantieri(creato.id)
      aggiornaUnita(unitaCreata.id)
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
      creata = controlla(await supabase.from("computazioni").insert({
        lavoro_id: lavoroId,
        revisione,
        titolo,
        note: computazione.note || null,
        stato: "bozza",
        iva_percentuale: iva
      }).select("id").single())
      if (righe.length) {
        controlla(await supabase.from("computazione_righe").insert(righe.map((riga) => ({
          computazione_id: creata.id,
          prodotto_id: riga.prodotto_id,
          descrizione: riga.descrizione,
          quantita: riga.quantita,
          prezzo_unitario: riga.prezzo_unitario,
          prezzo_acquisto: riga.prezzo_acquisto,
          maggiorazione: riga.maggiorazione,
          unita_misura: riga.unita_misura || "pz",
          ordine: riga.ordine
        }))))
      }
      location.href = indirizzo("computazione.html", { id: creata.id })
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
}
