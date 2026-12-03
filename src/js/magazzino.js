// Magazzino: giacenze dei prodotti. I movimenti si vedono in Acquisti.
// Nel carico scegli fornitore e prodotto. Al primo acquisto aggiorni anche l'anagrafica.
import {
  avviso, bottone, cella, contesto, controlla, dataIt, entra, euro, indirizzo, oggi, parametro,
  quantita, riempiSelect, rigaVuota, spiegaErrore, supabase, uno, vuoto
} from "./comune.js"

const NUOVO_FORNITORE = "nuovo-fornitore"
const NUOVO_PRODOTTO = "nuovo-prodotto"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const modaleUso = document.querySelector("#modale-uso")
  const modalePrezzi = document.querySelector("#modale-prezzi")
  const corpoGiacenze = document.querySelector("#giacenze")
  const corpoUso = document.querySelector("#uso-righe")
  const corpoPrezzi = document.querySelector("#prezzi-righe")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = document.querySelector("#salva-movimento")
  const bottoneNuovo = document.querySelector("#nuovo")
  const schedaFornitore = document.querySelector("#anagrafica-fornitore")
  const schedaProdotto = document.querySelector("#anagrafica-prodotto")
  const filtroScorta = parametro("scorta")
  let movimenti = []
  let prodotti = []
  let fornitori = []
  let cantieri = []
  let lavori = []
  let listinoToccato = false
  let scaricoRapido = false

  if (filtroScorta === "minima") {
    document.querySelector("h1").textContent = "Giacenza al minimo"
    document.title = "Giacenza al minimo · Albino"
    contesto("Solo i prodotti con giacenza uguale alla minima", "magazzino.html")
  } else if (filtroScorta === "sotto") {
    document.querySelector("h1").textContent = "Giacenza sotto minima"
    document.title = "Giacenza sotto minima · Albino"
    contesto("Solo i prodotti sotto la giacenza minima", "magazzino.html")
  } else if (filtroScorta === "esaurita") {
    document.querySelector("h1").textContent = "Giacenza esaurita"
    document.title = "Giacenza esaurita · Albino"
    contesto("Solo i prodotti con giacenza zero o negativa", "magazzino.html")
  }

  bottoneNuovo.hidden = false
  bottoneNuovo.addEventListener("click", apriNuovo)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#chiudi-uso").addEventListener("click", () => modaleUso.close())
  document.querySelector("#chiudi-prezzi").addEventListener("click", () => modalePrezzi.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  modaleUso.addEventListener("click", (evento) => {
    if (evento.target === modaleUso) modaleUso.close()
  })
  modalePrezzi.addEventListener("click", (evento) => {
    if (evento.target === modalePrezzi) modalePrezzi.close()
  })
  modale.addEventListener("close", () => {
    scaricoRapido = false
    form.fornitore_id.disabled = false
    form.prodotto_id.disabled = false
    form.tipo.disabled = false
    document.querySelector("#campo-tipo").hidden = false
    document.querySelector("#titolo-modale").textContent = "Nuovo movimento"
    salvaBottone.textContent = "Salva"
    carica()
  })
  form.tipo.addEventListener("change", cambiaTipo)
  form.fornitore_id.addEventListener("change", cambiaFornitore)
  form.prodotto_id.addEventListener("change", cambiaProdotto)
  form.cantiere_id.addEventListener("change", riempiLavori)
  form.prodotto_prezzo.addEventListener("input", () => { listinoToccato = true })
  form.prezzo_acquisto.addEventListener("input", proponiListino)
  form.addEventListener("submit", salva)
  cerca.addEventListener("input", disegna)
  await prepara()

  async function prepara() {
    try {
      fornitori = controlla(await supabase.from("fornitori").select("*").order("nome")) || []
      prodotti = controlla(await supabase.from("prodotti").select("id, fornitore_id, descrizione, codice, unita_misura, prezzo, maggiorazione, giacenza_minima, note, attivo, fornitori(nome)").order("descrizione")) || []
      cantieri = controlla(await supabase.from("cantieri").select("id, nome, clienti(nome)").order("nome")) || []
      lavori = controlla(await supabase.from("lavori").select("id, titolo, unita_id, unita(cantieri(id))").order("titolo")) || []
      riempiSelect(form.cantiere_id, cantieri, (cantiere) => {
        const cliente = uno(cantiere.clienti)
        return cliente ? `${cantiere.nome} — ${cliente.nome}` : cantiere.nome
      })
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function carica() {
    try {
      movimenti = controlla(await supabase.from("movimenti_magazzino").select(`
        *,
        prodotti (descrizione, codice, unita_misura, fornitori (id, nome)),
        cantieri (nome),
        lavori (titolo)
      `).order("data", { ascending: false })) || []
      disegna()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function etichettaProdotto(prodotto) {
    const nome = prodotto.codice ? `${prodotto.codice} — ${prodotto.descrizione}` : prodotto.descrizione
    return prodotto.attivo === false ? `${nome} (non in uso)` : nome
  }

  function giacenzaDi(prodottoId) {
    return movimenti
      .filter((movimento) => movimento.prodotto_id === prodottoId)
      .reduce((somma, movimento) => {
        const pezzi = Number(movimento.quantita)
        return somma + (movimento.tipo === "carico" ? pezzi : -pezzi)
      }, 0)
  }

  function ultimoPrezzo(prodottoId) {
    const carichi = movimenti
      .filter((movimento) => movimento.prodotto_id === prodottoId && movimento.tipo === "carico")
      .sort((a, b) => String(b.data).localeCompare(String(a.data)))
    return carichi[0]?.prezzo_acquisto
  }

  function testoCerca() {
    return cerca.value.trim().toLowerCase()
  }

  function disegna() {
    disegnaGiacenze(testoCerca())
  }

  function minimaDi(prodottoId) {
    const prodotto = prodotti.find((voce) => voce.id === prodottoId)
    return Number(prodotto?.giacenza_minima ?? 5)
  }

  function passaScorta(riga) {
    if (!filtroScorta) return true
    if (filtroScorta === "minima") return Math.abs(riga.pezzi - riga.minima) < 0.0001
    if (filtroScorta === "sotto") return riga.pezzi < riga.minima - 0.0001
    if (filtroScorta === "esaurita") return riga.pezzi <= 0.0001
    return true
  }

  function disegnaGiacenze(ago) {
    const ids = [...new Set(movimenti.map((movimento) => movimento.prodotto_id))]
    const righe = ids
      .map((id) => {
        const esempio = movimenti.find((movimento) => movimento.prodotto_id === id)
        const prodotto = uno(esempio?.prodotti)
        return {
          id,
          prodotto,
          fornitore: uno(prodotto?.fornitori)?.nome,
          pezzi: giacenzaDi(id),
          minima: minimaDi(id),
          prezzo: ultimoPrezzo(id)
        }
      })
      .filter((riga) => passaScorta(riga))
      .filter((riga) => {
        if (!ago) return true
        return `${riga.prodotto?.descrizione || ""} ${riga.prodotto?.codice || ""} ${riga.fornitore || ""}`
          .toLowerCase()
          .includes(ago)
      })
      .sort((a, b) => (a.prodotto?.descrizione || "").localeCompare(b.prodotto?.descrizione || "", "it"))

    if (!righe.length) {
      const messaggio = filtroScorta && movimenti.length
        ? "Nessun prodotto in questa situazione."
        : (movimenti.length
          ? "Nessun prodotto corrisponde alla ricerca."
          : "Nessuna giacenza ancora. Premi Nuovo per registrare un acquisto.")
      rigaVuota(corpoGiacenze, 5, messaggio)
      return
    }
    corpoGiacenze.replaceChildren()
    for (const riga of righe) {
      const suoi = movimenti.filter((movimento) => movimento.prodotto_id === riga.id)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      const carichi = suoi.filter((movimento) => movimento.tipo === "carico")
      const scarica = bottone("Scarica", () => apriScarico(riga.id))
      if (riga.pezzi <= 0.0001) scarica.disabled = true
      const vediPrezzi = bottone("Vedi prezzi", () => apriPrezzi(riga, carichi))
      if (carichi.length < 2) vediPrezzi.disabled = true
      azioni.append(
        scarica,
        bottone("Vedi uso", () => apriUso(riga)),
        vediPrezzi,
        bottone("Acquisti", () => apriMovimenti(riga.id, suoi))
      )
      const tr = document.createElement("tr")
      tr.append(
        cella(riga.prodotto?.descrizione),
        cella(riga.fornitore),
        cella(`${quantita(riga.pezzi)} ${riga.prodotto?.unita_misura || ""}`.trim()),
        cella(riga.prezzo == null ? "" : euro(riga.prezzo)),
        azioni
      )
      corpoGiacenze.append(tr)
    }
  }

  function apriUso(riga) {
    const scarichi = movimenti
      .filter((movimento) => movimento.prodotto_id === riga.id && movimento.tipo === "scarico")
      .sort((a, b) => String(b.data).localeCompare(String(a.data)))
    const nome = riga.prodotto?.descrizione || "Prodotto"
    document.querySelector("#uso-titolo").textContent = nome
    if (!scarichi.length) {
      rigaVuota(corpoUso, 4, "Questo prodotto non è ancora stato usato in cantiere.")
    } else {
      corpoUso.replaceChildren()
      const misura = riga.prodotto?.unita_misura || ""
      for (const movimento of scarichi) {
        const pezzi = `${quantita(movimento.quantita)}${misura ? ` ${misura}` : ""}`
        const tr = document.createElement("tr")
        tr.append(
          cella(dataIt(movimento.data)),
          cella(uno(movimento.cantieri)?.nome || ""),
          cella(uno(movimento.lavori)?.titolo || ""),
          cella(pezzi)
        )
        corpoUso.append(tr)
      }
    }
    modaleUso.showModal()
  }

  function apriPrezzi(riga, carichi) {
    const elenco = [...carichi].sort((a, b) => String(a.data).localeCompare(String(b.data)))
    const nome = riga.prodotto?.descrizione || "Prodotto"
    document.querySelector("#prezzi-titolo").textContent = nome
    corpoPrezzi.replaceChildren()
    for (const movimento of elenco) {
      const prodotto = uno(movimento.prodotti)
      const tr = document.createElement("tr")
      tr.append(
        cella(dataIt(movimento.data)),
        cella(prodotto?.descrizione || nome),
        cella(uno(prodotto?.fornitori)?.nome || ""),
        cella(movimento.prezzo_acquisto == null ? "" : euro(movimento.prezzo_acquisto))
      )
      corpoPrezzi.append(tr)
    }
    modalePrezzi.showModal()
  }

  function apriMovimenti(prodottoId, suoi) {
    const carichi = suoi.filter((movimento) => movimento.tipo === "carico")
    const acquistiDiversi = new Set(carichi.map((movimento) => {
      const fornitore = uno(uno(movimento.prodotti)?.fornitori)
      return `${String(movimento.data).slice(0, 10)}|${fornitore?.id || ""}`
    }))
    if (acquistiDiversi.size === 1) {
      location.href = indirizzo("acquisti.html", { movimento: carichi[0].id, da: "magazzino" })
      return
    }
    location.href = indirizzo("acquisti.html", { prodotto: prodottoId, da: "magazzino" })
  }

  function apriNuovo() {
    scaricoRapido = false
    form.reset()
    form.data.value = oggi()
    form.quantita.value = "1"
    form.prodotto_attivo.checked = true
    listinoToccato = false
    avvisoModale("")
    form.fornitore_id.disabled = false
    form.prodotto_id.disabled = false
    form.tipo.disabled = false
    document.querySelector("#campo-tipo").hidden = false
    document.querySelector("#titolo-modale").textContent = "Nuovo movimento"
    salvaBottone.textContent = "Salva"
    riempiFornitori()
    riempiProdotti()
    aggiornaCampi()
    modale.showModal()
    form.fornitore_id.focus()
  }

  function apriScarico(prodottoId) {
    const prodotto = prodotti.find((voce) => voce.id === prodottoId)
    if (!prodotto) {
      avviso("Prodotto non trovato.", "errore")
      return
    }
    if (giacenzaDi(prodottoId) <= 0.0001) {
      avviso("Non hai pezzi da scaricare.", "info")
      return
    }
    if (!cantieri.length) {
      avviso("Prima inserisci un cantiere.", "info")
      return
    }
    scaricoRapido = true
    form.reset()
    form.tipo.value = "scarico"
    form.data.value = oggi()
    form.quantita.value = "1"
    listinoToccato = false
    avvisoModale("")
    document.querySelector("#titolo-modale").textContent = "Scarica dal magazzino"
    document.querySelector("#campo-tipo").hidden = true
    form.tipo.disabled = true
    salvaBottone.textContent = "Scarica"
    riempiFornitori(prodotto.fornitore_id)
    form.fornitore_id.value = prodotto.fornitore_id
    form.fornitore_id.disabled = true
    riempiProdotti(prodotto.id)
    form.prodotto_id.value = prodotto.id
    form.prodotto_id.disabled = true
    aggiornaCampi()
    modale.showModal()
    form.quantita.focus()
  }

  function cambiaTipo() {
    if (form.tipo.value !== "carico") {
      if (form.fornitore_id.value === NUOVO_FORNITORE) form.fornitore_id.value = ""
      if (form.prodotto_id.value === NUOVO_PRODOTTO) form.prodotto_id.value = ""
    }
    aggiornaCampi()
  }

  function cambiaFornitore() {
    listinoToccato = false
    riempiProdotti()
    if (eCarico() && form.fornitore_id.value === NUOVO_FORNITORE) {
      form.prodotto_id.value = NUOVO_PRODOTTO
    } else if (eCarico() && !prodottiDelFornitore().length && form.fornitore_id.value) {
      form.prodotto_id.value = NUOVO_PRODOTTO
    }
    mostraAnagraficaFornitore()
    cambiaProdotto()
  }

  function cambiaProdotto() {
    const prodotto = prodottoScelto()
    listinoToccato = false
    if (eCarico() && prodotto) {
      form.prezzo_acquisto.value = Number(prodotto.prezzo || 0).toFixed(2)
    }
    mostraAnagraficaProdotto()
    aggiornaDisponibile()
  }

  function eCarico() {
    return form.tipo.value === "carico"
  }

  function prodottiDelFornitore() {
    const id = form.fornitore_id.value
    if (!id || id === NUOVO_FORNITORE) return []
    return prodotti.filter((prodotto) => prodotto.fornitore_id === id)
  }

  function prodottoScelto() {
    return prodotti.find((prodotto) => prodotto.id === form.prodotto_id.value) || null
  }

  function fornitoreScelto() {
    return fornitori.find((fornitore) => fornitore.id === form.fornitore_id.value) || null
  }

  function giaAcquistatoDalFornitore(fornitoreId) {
    const ids = new Set(prodotti.filter((prodotto) => prodotto.fornitore_id === fornitoreId).map((prodotto) => prodotto.id))
    return movimenti.some((movimento) => movimento.tipo === "carico" && ids.has(movimento.prodotto_id))
  }

  function giaAcquistatoProdotto(prodottoId) {
    return movimenti.some((movimento) => movimento.tipo === "carico" && movimento.prodotto_id === prodottoId)
  }

  function riempiFornitori(selezionato = form.fornitore_id.value) {
    riempiSelect(form.fornitore_id, fornitori, (fornitore) => fornitore.nome, selezionato)
    if (eCarico()) aggiungiVoce(form.fornitore_id, NUOVO_FORNITORE, "Nuovo fornitore...")
    if (selezionato) form.fornitore_id.value = selezionato
  }

  function riempiProdotti(selezionato = "") {
    riempiSelect(form.prodotto_id, prodottiDelFornitore(), etichettaProdotto, selezionato)
    if (eCarico() && form.fornitore_id.value) {
      aggiungiVoce(form.prodotto_id, NUOVO_PRODOTTO, "Nuovo prodotto...")
    }
    if (selezionato) form.prodotto_id.value = selezionato
  }

  function aggiungiVoce(select, valore, testo) {
    const opzione = document.createElement("option")
    opzione.value = valore
    opzione.textContent = testo
    const dopo = select.options[1] || null
    select.insertBefore(opzione, dopo)
  }

  function aggiornaCampi() {
    const carico = eCarico()
    document.querySelector("#campo-prezzo").hidden = !carico
    document.querySelector("#campo-cantiere").hidden = carico
    document.querySelector("#campo-lavoro").hidden = carico
    form.prezzo_acquisto.required = carico
    form.cantiere_id.required = !carico
    form.lavoro_id.required = !carico
    if (!scaricoRapido) {
      riempiFornitori()
      riempiProdotti(form.prodotto_id.value)
    }
    mostraAnagraficaFornitore()
    mostraAnagraficaProdotto()
    aggiornaDisponibile()
    if (!carico) riempiLavori()
    if (!carico && !cantieri.length) avvisoModale("Prima inserisci un cantiere.")
    else if (!carico && !avvisoBloccante()) avvisoModale("")
  }

  function avvisoBloccante() {
    return document.querySelector("#avviso-modale").textContent.includes("Prima inserisci")
  }

  function lavoriDelCantiere(cantiereId) {
    if (!cantiereId) return []
    return lavori.filter((lavoro) => uno(uno(lavoro.unita)?.cantieri)?.id === cantiereId)
  }

  function riempiLavori() {
    const cantiereId = form.cantiere_id.value
    const elenco = lavoriDelCantiere(cantiereId)
    const precedente = form.lavoro_id.value
    riempiSelect(form.lavoro_id, elenco, (lavoro) => lavoro.titolo, precedente)
    if (!elenco.length && cantiereId && !eCarico()) {
      avvisoModale("Questo cantiere non ha ancora lavori.")
    } else if (!eCarico() && document.querySelector("#avviso-modale").textContent.includes("lavori")) {
      avvisoModale("")
    }
  }

  function mostraAnagraficaFornitore() {
    const id = form.fornitore_id.value
    const nuovo = id === NUOVO_FORNITORE
    const primaVolta = Boolean(id) && !nuovo && !giaAcquistatoDalFornitore(id)
    const visibile = eCarico() && (nuovo || primaVolta)
    schedaFornitore.hidden = !visibile
    form.fornitore_nome.required = visibile
    if (!visibile) return
    document.querySelector("#titolo-fornitore").textContent = nuovo ? "Nuovo fornitore" : "Anagrafica fornitore"
    document.querySelector("#testo-fornitore").textContent = nuovo
      ? "Lo salvo in anagrafica insieme a questo carico."
      : "È la prima volta che acquisti da questo fornitore. Controlla i dati: restano in anagrafica."
    const fornitore = nuovo ? null : fornitoreScelto()
    form.fornitore_nome.value = fornitore?.nome || ""
    form.fornitore_partita_iva.value = fornitore?.partita_iva || ""
    form.fornitore_telefono.value = fornitore?.telefono || ""
    form.fornitore_email.value = fornitore?.email || ""
    form.fornitore_indirizzo.value = fornitore?.indirizzo || ""
    form.fornitore_citta.value = fornitore?.citta || ""
    form.fornitore_note.value = fornitore?.note || ""
  }

  function mostraAnagraficaProdotto() {
    const id = form.prodotto_id.value
    const nuovo = id === NUOVO_PRODOTTO
    const primaVolta = Boolean(id) && !nuovo && !giaAcquistatoProdotto(id)
    const visibile = eCarico() && (nuovo || primaVolta)
    schedaProdotto.hidden = !visibile
    form.prodotto_descrizione.required = visibile
    if (!visibile) return
    document.querySelector("#titolo-prodotto").textContent = nuovo ? "Nuovo prodotto" : "Anagrafica prodotto"
    document.querySelector("#testo-prodotto").textContent = nuovo
      ? "Lo salvo nel listino di questo fornitore. Il prezzo di listino puoi copiarlo dal prezzo di acquisto."
      : "È la prima volta che acquisti questo prodotto. Controlla il listino: resta in anagrafica."
    const prodotto = nuovo ? null : prodottoScelto()
    form.prodotto_codice.value = prodotto?.codice || ""
    form.prodotto_descrizione.value = prodotto?.descrizione || ""
    form.prodotto_unita.value = prodotto?.unita_misura || "pz"
    form.prodotto_prezzo.value = prodotto ? Number(prodotto.prezzo || 0) : (form.prezzo_acquisto.value || "0")
    form.prodotto_maggiorazione.value = prodotto ? Number(prodotto.maggiorazione || 0) : "0"
    form.prodotto_giacenza_minima.value = prodotto ? Number(prodotto.giacenza_minima ?? 5) : "5"
    form.prodotto_note.value = prodotto?.note || ""
    form.prodotto_attivo.checked = prodotto ? Boolean(prodotto.attivo) : true
    listinoToccato = !nuovo
  }

  function proponiListino() {
    if (!eCarico() || form.prodotto_id.value !== NUOVO_PRODOTTO || listinoToccato) return
    if (schedaProdotto.hidden) return
    form.prodotto_prezzo.value = form.prezzo_acquisto.value || "0"
  }

  function aggiornaDisponibile() {
    const prodotto = prodottoScelto()
    const elemento = document.querySelector("#disponibile")
    if (form.prodotto_id.value === NUOVO_PRODOTTO) {
      elemento.textContent = "Prodotto nuovo: non è ancora in magazzino."
      return
    }
    if (!prodotto) {
      elemento.textContent = form.fornitore_id.value && form.fornitore_id.value !== NUOVO_FORNITORE
        ? "Questo fornitore non ha ancora prodotti."
        : ""
      return
    }
    const pezzi = giacenzaDi(prodotto.id)
    elemento.textContent = `In magazzino: ${quantita(pezzi)} ${prodotto.unita_misura}`
  }

  function avvisoModale(testo, tipo = "errore") {
    const elemento = document.querySelector("#avviso-modale")
    if (!testo) {
      elemento.hidden = true
      elemento.textContent = ""
      return
    }
    elemento.hidden = false
    elemento.className = `avviso ${tipo}`
    elemento.textContent = testo
  }

  function datiFornitore() {
    return {
      nome: form.fornitore_nome.value.trim(),
      partita_iva: vuoto(form.fornitore_partita_iva.value),
      telefono: vuoto(form.fornitore_telefono.value),
      email: vuoto(form.fornitore_email.value),
      indirizzo: vuoto(form.fornitore_indirizzo.value),
      citta: vuoto(form.fornitore_citta.value),
      note: vuoto(form.fornitore_note.value)
    }
  }

  function datiProdotto(fornitoreId) {
    return {
      fornitore_id: fornitoreId,
      codice: vuoto(form.prodotto_codice.value),
      descrizione: form.prodotto_descrizione.value.trim(),
      unita_misura: form.prodotto_unita.value || "pz",
      prezzo: Number(form.prodotto_prezzo.value || 0),
      maggiorazione: Number(form.prodotto_maggiorazione.value || 0),
      giacenza_minima: Number(form.prodotto_giacenza_minima.value || 0),
      note: vuoto(form.prodotto_note.value),
      attivo: form.prodotto_attivo.checked
    }
  }

  async function risolviFornitore() {
    if (!eCarico() || schedaFornitore.hidden) return form.fornitore_id.value
    if (!form.fornitore_nome.value.trim()) {
      throw new Error("Scrivi il nome del fornitore.")
    }
    if (form.fornitore_id.value === NUOVO_FORNITORE) {
      const creato = controlla(await supabase.from("fornitori").insert(datiFornitore()).select("*").single())
      fornitori.push(creato)
      fornitori.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      riempiFornitori(creato.id)
      riempiProdotti(form.prodotto_id.value)
      return creato.id
    }
    const id = form.fornitore_id.value
    controlla(await supabase.from("fornitori").update(datiFornitore()).eq("id", id))
    const trovato = fornitori.find((fornitore) => fornitore.id === id)
    if (trovato) Object.assign(trovato, datiFornitore())
    return id
  }

  async function risolviProdotto(fornitoreId) {
    if (!eCarico() || schedaProdotto.hidden) return form.prodotto_id.value
    if (!form.prodotto_descrizione.value.trim()) {
      throw new Error("Scrivi la descrizione del prodotto.")
    }
    if (form.prodotto_id.value === NUOVO_PRODOTTO) {
      const creato = controlla(await supabase.from("prodotti").insert(datiProdotto(fornitoreId)).select("id, fornitore_id, descrizione, codice, unita_misura, prezzo, maggiorazione, giacenza_minima, note, attivo, fornitori(nome)").single())
      prodotti.push(creato)
      prodotti.sort((a, b) => a.descrizione.localeCompare(b.descrizione, "it"))
      riempiProdotti(creato.id)
      return creato.id
    }
    const id = form.prodotto_id.value
    controlla(await supabase.from("prodotti").update(datiProdotto(fornitoreId)).eq("id", id))
    const trovato = prodotti.find((prodotto) => prodotto.id === id)
    if (trovato) Object.assign(trovato, datiProdotto(fornitoreId))
    return id
  }

  async function salva(evento) {
    evento.preventDefault()
    const carico = eCarico()
    const pezzi = Number(form.quantita.value)
    if (!form.fornitore_id.value) {
      avvisoModale("Scegli il fornitore.")
      return
    }
    if (!form.prodotto_id.value) {
      avvisoModale("Scegli il prodotto.")
      return
    }
    if (!carico && pezzi > giacenzaDi(form.prodotto_id.value) + 0.0001) {
      avvisoModale("Non hai abbastanza pezzi in magazzino.")
      return
    }
    if (!carico && !cantieri.length) {
      avvisoModale("Prima inserisci un cantiere.")
      return
    }
    if (!carico && !form.cantiere_id.value) {
      avvisoModale("Scegli il cantiere.")
      return
    }
    if (!carico && !form.lavoro_id.value) {
      avvisoModale("Scegli il lavoro dove è stato usato.")
      return
    }
    salvaBottone.disabled = true
    form.fornitore_id.disabled = false
    form.prodotto_id.disabled = false
    form.tipo.disabled = false
    try {
      const fornitoreId = await risolviFornitore()
      const prodottoId = await risolviProdotto(fornitoreId)
      const dati = {
        prodotto_id: prodottoId,
        data: form.data.value,
        tipo: form.tipo.value,
        quantita: pezzi,
        prezzo_acquisto: carico ? Number(form.prezzo_acquisto.value) : null,
        cantiere_id: carico ? null : form.cantiere_id.value,
        lavoro_id: carico ? null : form.lavoro_id.value,
        note: vuoto(form.note.value)
      }
      controlla(await supabase.from("movimenti_magazzino").insert(dati))
      avviso(carico ? "Carico registrato." : "Scarico registrato.")
      scaricoRapido = false
      modale.close()
    } catch (errore) {
      if (scaricoRapido) {
        form.fornitore_id.disabled = true
        form.prodotto_id.disabled = true
        form.tipo.disabled = true
      }
      avvisoModale(errore?.message && !errore.code ? errore.message : spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

}
