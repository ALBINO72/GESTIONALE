// Magazzino: giacenze dei prodotti. I movimenti si vedono in Acquisti.
// Nel carico scegli fornitore e prodotto; i nuovi si aggiungono con popup.
import {
  avviso, bottone, cella, cellaFiltro, cercaCon, collegaCategoria, contesto, controlla, dataIt, entra, euro, indirizzo, invioNonChiude, leggiAnno, oggi, parametro,
  quantita, riempiCategorie, riempiSelect, rigaVuota, spiegaErrore, supabase, uno, vuoto
} from "./comune.js"

const sessione = await entra()
if (sessione) {
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const modaleUso = document.querySelector("#modale-uso")
  const modalePrezzi = document.querySelector("#modale-prezzi")
  const modaleFornitore = document.querySelector("#modale-fornitore")
  const formFornitore = document.querySelector("#modulo-fornitore")
  const modaleProdotto = document.querySelector("#modale-prodotto")
  const formProdotto = document.querySelector("#modulo-prodotto")
  const categoriaAcquisto = collegaCategoria(document.querySelector("#categoria-acquisto"))
  const categoriaNuovo = collegaCategoria(document.querySelector("#categoria-prodotto"))
  const corpoGiacenze = document.querySelector("#giacenze")
  const corpoUso = document.querySelector("#uso-righe")
  const corpoPrezzi = document.querySelector("#prezzi-righe")
  const cerca = document.querySelector("#cerca")
  const salvaBottone = document.querySelector("#salva-movimento")
  const bottoneNuovo = document.querySelector("#nuovo")
  const bottoneNuovoFornitore = document.querySelector("#nuovo-fornitore")
  const bottoneNuovoProdotto = document.querySelector("#nuovo-prodotto")
  const filtroScorta = parametro("scorta")
  let movimenti = []
  let prodotti = []
  let fornitori = []
  let cantieri = []
  let lavori = []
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
  bottoneNuovoFornitore.addEventListener("click", apriFornitore)
  bottoneNuovoProdotto.addEventListener("click", apriProdotto)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#chiudi-uso").addEventListener("click", () => modaleUso.close())
  document.querySelector("#chiudi-prezzi").addEventListener("click", () => modalePrezzi.close())
  document.querySelector("#chiudi-fornitore").addEventListener("click", () => modaleFornitore.close())
  document.querySelector("#chiudi-prodotto").addEventListener("click", () => modaleProdotto.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  modaleUso.addEventListener("click", (evento) => {
    if (evento.target === modaleUso) modaleUso.close()
  })
  modalePrezzi.addEventListener("click", (evento) => {
    if (evento.target === modalePrezzi) modalePrezzi.close()
  })
  modaleFornitore.addEventListener("click", (evento) => {
    if (evento.target === modaleFornitore) modaleFornitore.close()
  })
  modaleProdotto.addEventListener("click", (evento) => {
    if (evento.target === modaleProdotto) modaleProdotto.close()
  })
  modale.addEventListener("close", () => {
    if (modaleFornitore.open) modaleFornitore.close()
    if (modaleProdotto.open) modaleProdotto.close()
    scaricoRapido = false
    form.fornitore_id.disabled = false
    form.prodotto_id.disabled = false
    form.tipo.disabled = false
    bottoneNuovoFornitore.hidden = false
    bottoneNuovoProdotto.hidden = false
    document.querySelector("#titolo-modale").textContent = "Registra acquisto"
    salvaBottone.textContent = "Salva"
    carica()
  })
  form.fornitore_id.addEventListener("change", cambiaFornitore)
  form.prodotto_id.addEventListener("change", cambiaProdotto)
  form.cantiere_id.addEventListener("change", riempiLavori)
  form.addEventListener("submit", salva)
  formFornitore.addEventListener("submit", salvaFornitore)
  formProdotto.addEventListener("submit", salvaProdotto)
  invioNonChiude(form)
  invioNonChiude(formFornitore)
  invioNonChiude(formProdotto)
  cerca.addEventListener("input", disegna)
  await prepara()

  async function prepara() {
    try {
      fornitori = controlla(await supabase.from("fornitori").select("*").order("nome")) || []
      prodotti = controlla(await supabase.from("prodotti").select("*, fornitori(nome)").order("descrizione")) || []
      aggiornaElenchiCategoria()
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
        const pezzi = `${quantita(riga.pezzi)} ${riga.prodotto?.unita_misura || ""}`.trim()
        const prezzo = riga.prezzo == null ? "" : euro(riga.prezzo)
        return `${riga.prodotto?.descrizione || ""} ${riga.prodotto?.codice || ""} ${riga.fornitore || ""} ${pezzi} ${prezzo}`
          .toLowerCase()
          .includes(ago)
      })
      .sort((a, b) => (a.prodotto?.descrizione || "").localeCompare(b.prodotto?.descrizione || "", "it"))

    if (!righe.length) {
      const messaggio = filtroScorta && movimenti.length
        ? "Nessun prodotto in questa situazione."
        : (movimenti.length
          ? "Nessun prodotto corrisponde alla ricerca."
          : "Nessuna giacenza ancora. Premi Registra acquisto per il primo carico.")
      rigaVuota(corpoGiacenze, 5, messaggio)
      return
    }
    corpoGiacenze.replaceChildren()
    for (const riga of righe) {
      const suoi = movimenti.filter((movimento) => movimento.prodotto_id === riga.id)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      const carichi = suoi.filter((movimento) => movimento.tipo === "carico")
      const scarichi = suoi.filter((movimento) => movimento.tipo === "scarico")
      const scarica = bottone("Scarica", () => apriScarico(riga.id))
      if (riga.pezzi <= 0.0001) scarica.disabled = true
      const vediUso = bottone("Vedi uso", () => apriUso(riga))
      if (!scarichi.length) {
        vediUso.disabled = true
        vediUso.title = "Questo prodotto non è ancora stato usato."
      }
      const vediPrezzi = bottone("Vedi prezzi", () => apriPrezzi(riga, carichi))
      if (carichi.length < 2) vediPrezzi.disabled = true
      azioni.append(
        scarica,
        vediUso,
        vediPrezzi,
        bottone("Acquisti", () => apriMovimenti(riga.id, suoi))
      )
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const pezzi = `${quantita(riga.pezzi)} ${riga.prodotto?.unita_misura || ""}`.trim()
      const prezzo = riga.prezzo == null ? "" : euro(riga.prezzo)
      tr.append(
        cellaFiltro(riga.prodotto?.descrizione, filtraTesto, attivo(riga.prodotto?.descrizione)),
        cellaFiltro(riga.fornitore, filtraTesto, attivo(riga.fornitore)),
        cellaFiltro(pezzi, filtraTesto, attivo(pezzi)),
        cellaFiltro(prezzo, filtraTesto, attivo(prezzo)),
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
    avvisoModale("")
    form.fornitore_id.disabled = false
    form.prodotto_id.disabled = false
    form.tipo.value = "carico"
    form.tipo.disabled = false
    bottoneNuovoFornitore.hidden = false
    bottoneNuovoProdotto.hidden = false
    document.querySelector("#titolo-modale").textContent = "Registra acquisto"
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
    avvisoModale("")
    document.querySelector("#titolo-modale").textContent = "Scarica dal magazzino"
    form.tipo.disabled = true
    salvaBottone.textContent = "Scarica"
    bottoneNuovoFornitore.hidden = true
    bottoneNuovoProdotto.hidden = true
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

  function aggiornaElenchiCategoria() {
    riempiCategorie(document.querySelector("#categoria-acquisto"), prodotti)
    riempiCategorie(document.querySelector("#categoria-prodotto"), prodotti)
  }

  function cambiaFornitore() {
    riempiProdotti()
    cambiaProdotto()
  }

  function cambiaProdotto() {
    const prodotto = prodottoScelto()
    if (eCarico() && prodotto) {
      form.prezzo_acquisto.value = Number(prodotto.prezzo || 0).toFixed(2)
      form.giacenza_minima.value = String(Number(prodotto.giacenza_minima ?? 5))
    } else if (eCarico()) {
      form.giacenza_minima.value = "5"
    }
    compilaScheda(prodotto)
    aggiornaDisponibile()
  }

  function compilaScheda(prodotto) {
    const box = document.querySelector("#campi-scheda")
    box.hidden = !eCarico()
    if (!eCarico()) return
    categoriaAcquisto.mostra(prodotto?.categoria || "")
    form.serie.value = prodotto?.serie || ""
    form.anno.value = prodotto?.anno ?? ""
  }

  function eCarico() {
    return form.tipo.value === "carico"
  }

  function prodottiDelFornitore() {
    const id = form.fornitore_id.value
    if (!id) return []
    return prodotti.filter((prodotto) => prodotto.fornitore_id === id)
  }

  function prodottoScelto() {
    return prodotti.find((prodotto) => prodotto.id === form.prodotto_id.value) || null
  }

  function nomeFornitore(fornitoreId) {
    return fornitori.find((fornitore) => fornitore.id === fornitoreId)?.nome || ""
  }

  function riempiFornitori(selezionato = form.fornitore_id.value) {
    riempiSelect(form.fornitore_id, fornitori, (fornitore) => fornitore.nome, selezionato)
    if (selezionato) form.fornitore_id.value = selezionato
  }

  function riempiProdotti(selezionato = "") {
    const delFornitore = prodottiDelFornitore()
    const scelta = selezionato || (delFornitore.length === 1 ? delFornitore[0].id : "")
    riempiSelect(form.prodotto_id, delFornitore, etichettaProdotto, scelta)
    bottoneNuovoProdotto.disabled = !eCarico() || !form.fornitore_id.value
  }

  function aggiornaCampi() {
    const carico = eCarico()
    document.querySelector("#campo-prezzo").hidden = !carico
    document.querySelector("#campo-giacenza-minima").hidden = !carico
    document.querySelector("#campo-cantiere").hidden = carico
    document.querySelector("#campo-lavoro").hidden = carico
    form.prezzo_acquisto.required = carico
    form.giacenza_minima.required = carico
    form.cantiere_id.required = !carico
    form.lavoro_id.required = !carico
    bottoneNuovoFornitore.hidden = !carico
    bottoneNuovoProdotto.hidden = !carico
    bottoneNuovoProdotto.disabled = !carico || !form.fornitore_id.value
    if (!scaricoRapido) {
      riempiFornitori()
      riempiProdotti(form.prodotto_id.value)
    }
    aggiornaDisponibile()
    compilaScheda(carico ? prodottoScelto() : null)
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

  function aggiornaDisponibile() {
    const prodotto = prodottoScelto()
    const elemento = document.querySelector("#disponibile")
    if (!prodotto) {
      elemento.textContent = form.fornitore_id.value
        ? "Questo fornitore non ha ancora prodotti. Premi Nuovo per aggiungerne uno."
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

  function apriFornitore() {
    if (!eCarico()) return
    formFornitore.reset()
    avvisoPopup(document.querySelector("#avviso-fornitore"), "")
    modaleFornitore.showModal()
    formFornitore.nome.focus()
  }

  function apriProdotto() {
    if (!eCarico() || !form.fornitore_id.value) return
    formProdotto.reset()
    categoriaNuovo.aggiorna()
    formProdotto.attivo.checked = true
    formProdotto.prezzo.value = form.prezzo_acquisto.value || "0"
    document.querySelector("#fornitore-scelto").textContent = `Fornitore: ${nomeFornitore(form.fornitore_id.value)}`
    avvisoPopup(document.querySelector("#avviso-prodotto"), "")
    modaleProdotto.showModal()
    formProdotto.descrizione.focus()
  }

  async function salvaFornitore(evento) {
    evento.preventDefault()
    const bottone = formFornitore.querySelector("button[type=submit]")
    const dati = {
      nome: formFornitore.nome.value.trim(),
      partita_iva: vuoto(formFornitore.partita_iva.value),
      telefono: vuoto(formFornitore.telefono.value),
      email: vuoto(formFornitore.email.value),
      indirizzo: vuoto(formFornitore.indirizzo.value),
      citta: vuoto(formFornitore.citta.value),
      note: vuoto(formFornitore.note.value)
    }
    bottone.disabled = true
    try {
      const creato = controlla(await supabase.from("fornitori").insert(dati).select("*").single())
      fornitori.push(creato)
      fornitori.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
      riempiFornitori(creato.id)
      riempiProdotti()
      cambiaProdotto()
      modaleFornitore.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-fornitore"), spiegaErrore(errore))
    } finally {
      bottone.disabled = false
    }
  }

  async function salvaProdotto(evento) {
    evento.preventDefault()
    const bottone = formProdotto.querySelector("button[type=submit]")
    const fornitoreId = form.fornitore_id.value
    const anno = leggiAnno(formProdotto.anno.value)
    if (anno === undefined) {
      avvisoPopup(document.querySelector("#avviso-prodotto"), "L'anno va lasciato vuoto, oppure è un numero fra 1900 e 2100.")
      return
    }
    const dati = {
      fornitore_id: fornitoreId,
      codice: vuoto(formProdotto.codice.value),
      categoria: categoriaNuovo.leggi(),
      serie: vuoto(formProdotto.serie.value),
      anno,
      descrizione: formProdotto.descrizione.value.trim(),
      unita_misura: formProdotto.unita_misura.value || "pz",
      prezzo: Number(formProdotto.prezzo.value || 0),
      maggiorazione: Number(formProdotto.maggiorazione.value || 0),
      giacenza_minima: Number(formProdotto.giacenza_minima.value || 0),
      note: vuoto(formProdotto.note.value),
      attivo: formProdotto.attivo.checked
    }
    bottone.disabled = true
    try {
      const creato = controlla(await supabase.from("prodotti")
        .insert(dati)
        .select("*, fornitori(nome)")
        .single())
      prodotti.push(creato)
      prodotti.sort((a, b) => a.descrizione.localeCompare(b.descrizione, "it"))
      aggiornaElenchiCategoria()
      riempiProdotti(creato.id)
      cambiaProdotto()
      form.prezzo_acquisto.value = Number(creato.prezzo || 0).toFixed(2)
      form.giacenza_minima.value = String(Number(creato.giacenza_minima ?? 5))
      aggiornaDisponibile()
      modaleProdotto.close()
    } catch (errore) {
      avvisoPopup(document.querySelector("#avviso-prodotto"), spiegaErrore(errore))
    } finally {
      bottone.disabled = false
    }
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
    let scheda = null
    if (carico) {
      const anno = leggiAnno(form.anno.value)
      if (anno === undefined) {
        avvisoModale("L'anno va lasciato vuoto, oppure è un numero fra 1900 e 2100.")
        return
      }
      scheda = {
        categoria: categoriaAcquisto.leggi(),
        serie: vuoto(form.serie.value),
        anno
      }
    }
    salvaBottone.disabled = true
    form.fornitore_id.disabled = false
    form.prodotto_id.disabled = false
    form.tipo.disabled = false
    try {
      const prodottoId = form.prodotto_id.value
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
      if (carico) {
        const minima = Number(form.giacenza_minima.value || 0)
        controlla(await supabase.from("prodotti").update({
          giacenza_minima: minima,
          categoria: scheda.categoria,
          serie: scheda.serie,
          anno: scheda.anno
        }).eq("id", prodottoId))
        const prodotto = prodotti.find((voce) => voce.id === prodottoId)
        if (prodotto) {
          prodotto.giacenza_minima = minima
          prodotto.categoria = scheda.categoria
          prodotto.serie = scheda.serie
          prodotto.anno = scheda.anno
        }
      }
      controlla(await supabase.from("movimenti_magazzino").insert(dati))
      if (carico) aggiornaElenchiCategoria()
      avviso(carico ? "Acquisto registrato." : "Scarico registrato.")
      scaricoRapido = false
      modale.close()
    } catch (errore) {
      if (scaricoRapido) {
        form.fornitore_id.disabled = true
        form.prodotto_id.disabled = true
        form.tipo.disabled = true
      }
      avvisoModale(spiegaErrore(errore))
    } finally {
      salvaBottone.disabled = false
    }
  }

}
