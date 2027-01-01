// Elenco fatture, con quanto è già stato pagato.
import {
  agganciaFiltro, avviso, cellaFiltro, cercaCon, controlla, dataIt, DITTA, entra, euro, importoScontato, indirizzo, invioNonChiude, numeroFattura,
  oggi, parametro, pillola, prezzoApplicato, riempiSelect, rigaVuota, spiegaErrore, STATI_FATTURA, supabase, uno, vuoto
} from "./comune.js?v=22"
import { arrotonda, totali, totaliDopoStorno } from "./totali.js?v=2"
import { preparaPagamento } from "./scadenze.js?v=13"
import { salvaRateFattura } from "./rate-fattura.js"

const ICONA = {
  apri: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="2"/></svg>`
}

const sessione = await entra()
if (sessione) {
  const anno = document.querySelector("#anno")
  const situazione = document.querySelector("#situazione")
  const cerca = document.querySelector("#cerca")
  const corpo = document.querySelector("#righe")
  let elenco = []
  if (parametro("situazione")) situazione.value = parametro("situazione")
  anno.addEventListener("change", disegna)
  situazione.addEventListener("change", disegna)
  cerca.addEventListener("input", disegna)
  await carica()

  async function carica() {
    try {
      elenco = await leggiFatture()
      const anni = [...new Set(elenco.map((fattura) => String(fattura.anno)))]
      const annoCorrente = String(new Date().getFullYear())
      if (!anni.includes(annoCorrente)) anni.unshift(annoCorrente)
      anno.replaceChildren()
      const tutti = document.createElement("option")
      tutti.value = ""
      tutti.textContent = "Tutti gli anni"
      anno.append(tutti)
      for (const valore of anni) {
        const opzione = document.createElement("option")
        opzione.value = valore
        opzione.textContent = valore
        anno.append(opzione)
      }
      const annoRichiesto = parametro("anno")
      if (annoRichiesto === "tutti") anno.value = ""
      else if (annoRichiesto && anni.includes(annoRichiesto)) anno.value = annoRichiesto
      else if (anni.includes(annoCorrente)) anno.value = annoCorrente
      disegna()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  preparaFatturaLibera()

  function disegna() {
    const testoCerca = cerca.value.trim().toLowerCase()
    const righe = elenco.filter((fattura) => {
      if (anno.value && String(fattura.anno) !== anno.value) return false
      if (situazione.value === "emesse") {
        if (fattura.stato === "annullata") return false
      } else if (situazione.value === "aperte") {
        if (fattura.stato !== "emessa" && fattura.stato !== "parziale") return false
      } else if (situazione.value === "pagata") {
        if (fattura.stato !== "pagata" && fattura.stato !== "parziale") return false
      } else if (situazione.value && fattura.stato !== situazione.value) {
        return false
      }
      if (!testoCerca) return true
      const pezzi = pezziFattura(fattura)
      const insieme = [
        numeroFattura(fattura.numero, fattura.anno),
        dataIt(fattura.data),
        pezzi.cliente,
        pezzi.lavoro,
        STATI_FATTURA[fattura.stato] || "",
        euro(totaliDopoStorno(fattura.fattura_righe || [], fattura.iva_percentuale, fattura.storni || []).totale),
        euro(pagatoFattura(fattura)),
        euro(daPagareFattura(fattura))
      ].join(" ").toLowerCase()
      return insieme.includes(testoCerca)
    })
    disegnaPiede(righe)
    if (!righe.length) {
      rigaVuota(corpo, 9, testoCerca
        ? "Nessuna fattura corrisponde alla ricerca."
        : "Nessuna fattura in questo elenco.")
      return
    }
    corpo.replaceChildren()
    for (const fattura of righe) {
      const pezzi = pezziFattura(fattura)
      const conto = totaliDopoStorno(fattura.fattura_righe || [], fattura.iva_percentuale, fattura.storni || [])
      const pagato = pagatoFattura(fattura)
      const daPagare = daPagareFattura(fattura)
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const numero = numeroFattura(fattura.numero, fattura.anno)
      const data = dataIt(fattura.data)
      const totale = euro(conto.totale)
      const pagatoTesto = euro(pagato)
      const daPagareTesto = euro(daPagare)
      const etichettaStato = STATI_FATTURA[fattura.stato] || fattura.stato
      const stato = document.createElement("td")
      stato.append(pillola(fattura.stato, STATI_FATTURA))
      agganciaFiltro(stato, () => filtraTesto(etichettaStato), attivo(etichettaStato))
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(azioneIcona("Apri", ICONA.apri, null, indirizzo("fattura.html", { id: fattura.id }), ""))
      tr.append(
        cellaFiltro(numero, filtraTesto, attivo(numero)),
        cellaFiltro(data, filtraTesto, attivo(data)),
        cellaFiltro(pezzi.cliente, filtraTesto, attivo(pezzi.cliente)),
        cellaFiltro(pezzi.lavoro, filtraTesto, attivo(pezzi.lavoro)),
        cellaFiltro(totale, filtraTesto, attivo(totale)),
        cellaFiltro(pagatoTesto, filtraTesto, attivo(pagatoTesto)),
        cellaFiltro(daPagareTesto, filtraTesto, attivo(daPagareTesto)),
        stato,
        azioni
      )
      corpo.append(tr)
    }
  }

  function pagatoFattura(fattura) {
    return arrotonda((fattura.pagamenti || []).reduce((somma, pagamento) => somma + Number(pagamento.importo), 0))
  }

  function daPagareFattura(fattura) {
    if (fattura.stato === "annullata") return 0
    const totale = totaliDopoStorno(fattura.fattura_righe || [], fattura.iva_percentuale, fattura.storni || []).totale
    return Math.max(arrotonda(totale - pagatoFattura(fattura)), 0)
  }

  function disegnaPiede(righe) {
    let totale = 0
    let pagato = 0
    let daPagare = 0
    for (const fattura of righe) {
      totale += totaliDopoStorno(fattura.fattura_righe || [], fattura.iva_percentuale, fattura.storni || []).totale
      pagato += pagatoFattura(fattura)
      daPagare += daPagareFattura(fattura)
    }
    document.querySelector("#piede-importo").textContent = euro(arrotonda(totale))
    document.querySelector("#piede-pagato").textContent = euro(arrotonda(pagato))
    document.querySelector("#piede-da-pagare").textContent = euro(arrotonda(daPagare))
  }

  async function leggiFatture() {
    const colonne = `
      id, numero, anno, data, stato, iva_percentuale,
      fattura_righe (quantita, prezzo_unitario),
      pagamenti (importo),
      storni (storno_righe (importo)),
      lavori (
        titolo,
        unita (
          cantieri (
            clienti (nome)
          )
        )
      )
    `
    let risposta = await supabase.from("fatture").select(colonne).order("anno", { ascending: false }).order("numero", { ascending: false })
    if (risposta.error && /storni|schema cache|could not find|does not exist/i.test(risposta.error.message || "")) {
      risposta = await supabase.from("fatture").select(colonne.replace("storni (storno_righe (importo)),", "")).order("anno", { ascending: false }).order("numero", { ascending: false })
    }
    return controlla(risposta) || []
  }

  function pezziFattura(fattura) {
    const lavoro = uno(fattura.lavori)
    const unita = uno(lavoro?.unita)
    const cantiere = uno(unita?.cantieri)
    const cliente = uno(cantiere?.clienti)
    return {
      cliente: cliente?.nome || "",
      lavoro: lavoro?.titolo || ""
    }
  }

  function preparaFatturaLibera() {
    const modale = document.querySelector("#modale-fattura")
    const form = document.querySelector("#modulo-fattura")
    const formCliente = document.querySelector("#modulo-cliente")
    const formCantiere = document.querySelector("#modulo-cantiere")
    const formUnita = document.querySelector("#modulo-unita")
    const formLavoro = document.querySelector("#modulo-lavoro")
    const elencoRighe = document.querySelector("#righe-prodotto")
    const modaleCliente = document.querySelector("#modale-cliente")
    const modaleCantiere = document.querySelector("#modale-cantiere")
    const modaleUnita = document.querySelector("#modale-unita")
    const modaleLavoro = document.querySelector("#modale-lavoro")
    let clienti = []
    let cantieri = []
    let unita = []
    let lavori = []
    let prodotti = []
    const pagamento = preparaPagamento(form.querySelector("#pagamento"), totaleFatturaLibera, {
      dividiRate: true,
      giorniPagamento: true
    })

    document.querySelector("#aggiungi").addEventListener("click", apriFattura)
    document.querySelector("#chiudi-fattura").addEventListener("click", () => modale.close())
    document.querySelector("#aggiungi-riga").addEventListener("click", () => aggiungiRiga())
    for (const tab of modale.querySelectorAll(".scheda-tab")) {
      tab.addEventListener("click", () => mostraScheda(tab.dataset.scheda))
    }
    document.querySelector("#nuovo-cliente").addEventListener("click", apriCliente)
    document.querySelector("#nuovo-cantiere").addEventListener("click", apriCantiere)
    document.querySelector("#nuovo-unita").addEventListener("click", apriUnita)
    document.querySelector("#nuovo-lavoro").addEventListener("click", apriLavoro)
    document.querySelector("#chiudi-cliente").addEventListener("click", () => modaleCliente.close())
    document.querySelector("#chiudi-cantiere").addEventListener("click", () => modaleCantiere.close())
    document.querySelector("#chiudi-unita").addEventListener("click", () => modaleUnita.close())
    document.querySelector("#chiudi-lavoro").addEventListener("click", () => modaleLavoro.close())
    form.cliente_id.addEventListener("change", () => aggiornaCantieri(""))
    form.cantiere_id.addEventListener("change", () => aggiornaUnita(""))
    form.unita_id.addEventListener("change", () => aggiornaLavori(""))
    form.addEventListener("submit", salvaFattura)
    form.iva.addEventListener("input", () => pagamento.aggiorna())
    elencoRighe.addEventListener("input", () => pagamento.aggiorna())
    formCliente.addEventListener("submit", salvaCliente)
    formCantiere.addEventListener("submit", salvaCantiere)
    formUnita.addEventListener("submit", salvaUnita)
    formLavoro.addEventListener("submit", salvaLavoro)
    for (const dialogo of [modale, modaleCliente, modaleCantiere, modaleUnita, modaleLavoro]) {
      dialogo.addEventListener("click", (evento) => {
        if (evento.target === dialogo) dialogo.close()
      })
      invioNonChiude(dialogo.querySelector("form"))
    }

    async function apriFattura() {
      avvisoModale("")
      form.reset()
      form.data.value = oggi()
      form.iva.value = DITTA.iva
      elencoRighe.replaceChildren()
      pagamento.resetta()
      try {
        await caricaScelte()
        riempiSelect(form.cliente_id, clienti, (cliente) => cliente.nome)
        aggiornaCantieri("")
        aggiungiRiga()
        pagamento.aggiorna()
        mostraScheda("dati")
        modale.showModal()
        form.cliente_id.focus()
      } catch (errore) {
        avviso(spiegaErrore(errore), "errore")
      }
    }

    async function caricaScelte() {
      clienti = controlla(await supabase.from("clienti").select("id, nome").order("nome")) || []
      cantieri = controlla(await supabase.from("cantieri").select("id, nome, cliente_id").order("nome")) || []
      unita = controlla(await supabase.from("unita").select("id, nome, cantiere_id").order("nome")) || []
      lavori = controlla(await supabase.from("lavori").select("id, titolo, unita_id").order("titolo")) || []
      prodotti = controlla(await supabase.from("prodotti").select(
        "id, descrizione, unita_misura, prezzo, maggiorazione, sconto, sconto_1, sconto_2"
      ).eq("attivo", true).order("descrizione")) || []
    }

    function aggiungiRiga() {
      const riga = document.createElement("div")
      riga.className = "riga-prodotto"
      riga.innerHTML = `
        <label>Prodotto
          <select name="prodotto_id"></select>
        </label>
        <label class="descrizione-riga">Descrizione
          <input name="descrizione" maxlength="300" required>
        </label>
        <label>Quantità
          <input name="quantita" type="number" min="0.001" step="0.001" value="1" required>
        </label>
        <label>Unità
          <input name="unita_misura" maxlength="20" value="pz" required>
        </label>
        <label>Prezzo €
          <input name="prezzo" type="number" min="0" step="0.01" value="0.00" required>
        </label>
        <button type="button" class="secondario togli-riga">Togli</button>
      `
      const scelta = riga.querySelector('[name="prodotto_id"]')
      riempiSelect(scelta, prodotti, (prodotto) => prodotto.descrizione)
      scelta.addEventListener("change", () => compilaRiga(riga))
      riga.querySelector(".togli-riga").addEventListener("click", () => {
        if (elencoRighe.children.length <= 1) return
        riga.remove()
        aggiornaTogli()
        pagamento.aggiorna()
      })
      elencoRighe.append(riga)
      aggiornaTogli()
      pagamento.aggiorna()
    }

    function aggiornaTogli() {
      const blocca = elencoRighe.children.length <= 1
      for (const bottone of elencoRighe.querySelectorAll(".togli-riga")) bottone.disabled = blocca
    }

    function compilaRiga(riga) {
      const prodotto = prodotti.find((voce) => voce.id === riga.querySelector('[name="prodotto_id"]').value)
      if (!prodotto) return
      const acquisto = importoScontato(prodotto.prezzo, prodotto.sconto, prodotto.sconto_1, prodotto.sconto_2)
      riga.querySelector('[name="descrizione"]').value = prodotto.descrizione
      riga.querySelector('[name="unita_misura"]').value = prodotto.unita_misura || "pz"
      riga.querySelector('[name="prezzo"]').value = prezzoApplicato(acquisto, prodotto.maggiorazione).toFixed(2)
      pagamento.aggiorna()
    }

    function totaleFatturaLibera() {
      const righe = []
      for (const riga of elencoRighe.querySelectorAll(".riga-prodotto")) {
        const quantita = Number(riga.querySelector('[name="quantita"]').value)
        const prezzo = Number(riga.querySelector('[name="prezzo"]').value)
        if (!(quantita > 0) || !(prezzo >= 0)) continue
        righe.push({ quantita, prezzo_unitario: prezzo })
      }
      return totali(righe, Number(form.iva.value) || 0).totale
    }

    function leggiRighe() {
      const righe = []
      for (const riga of elencoRighe.querySelectorAll(".riga-prodotto")) {
        const descrizione = riga.querySelector('[name="descrizione"]').value.trim()
        const quantita = Number(riga.querySelector('[name="quantita"]').value)
        const prezzo = Number(riga.querySelector('[name="prezzo"]').value)
        const unitaMisura = riga.querySelector('[name="unita_misura"]').value.trim() || "pz"
        const prodottoId = riga.querySelector('[name="prodotto_id"]').value
        if (!descrizione) return { errore: "Ogni prodotto ha una descrizione." }
        if (!(quantita > 0)) return { errore: "Ogni prodotto ha una quantità maggiore di zero." }
        if (!(prezzo >= 0)) return { errore: "Ogni prodotto ha un prezzo zero o maggiore." }
        righe.push({
          prodotto_id: prodottoId,
          descrizione,
          quantita,
          prezzo_unitario: prezzo,
          unita_misura: unitaMisura
        })
      }
      if (!righe.length) return { errore: "Aggiungi almeno un prodotto." }
      return { righe }
    }

    async function salvaFattura(evento) {
      evento.preventDefault()
      mostraScheda("dati")
      if (!form.reportValidity()) return
      const piano = leggiRighe()
      if (piano.errore) {
        mostraScheda("prodotti")
        avvisoModale(piano.errore)
        return
      }
      pagamento.aggiorna()
      const pianoRate = pagamento.leggi()
      if (pianoRate.errore) {
        mostraScheda("pagamento")
        avvisoModale(pianoRate.errore)
        return
      }
      const bottone = document.querySelector("#salva-fattura")
      bottone.disabled = true
      try {
        const id = controlla(await supabase.rpc("emetti_fattura_libera", {
          p_lavoro: form.lavoro_id.value,
          p_data: form.data.value,
          p_iva: Number(form.iva.value),
          p_righe: piano.righe
        }))
        try {
          const avvisoGoogle = await salvaRateFattura({
            fatturaId: id,
            cliente: nomeCliente(form.cliente_id.value),
            lavoro: lavori.find((lavoro) => lavoro.id === form.lavoro_id.value)?.titolo || "",
            piano: pianoRate
          })
          if (avvisoGoogle) {
            sessionStorage.setItem("albinoAvvisoRate", `La fattura è emessa e le rate sono salvate. Google Calendar non si è aggiornato. ${avvisoGoogle}`)
          }
        } catch (erroreRate) {
          sessionStorage.setItem("albinoAvvisoRate", spiegaErrore(erroreRate))
        }
        location.href = indirizzo("fattura.html", { id })
      } catch (errore) {
        avvisoModale(spiegaErrore(errore))
      } finally {
        bottone.disabled = false
      }
    }

    function mostraScheda(nome) {
      for (const tab of modale.querySelectorAll(".scheda-tab")) {
        const attiva = tab.dataset.scheda === nome
        tab.classList.toggle("attivo", attiva)
        tab.setAttribute("aria-selected", attiva ? "true" : "false")
      }
      document.querySelector("#scheda-dati").hidden = nome !== "dati"
      document.querySelector("#scheda-prodotti").hidden = nome !== "prodotti"
      document.querySelector("#scheda-pagamento").hidden = nome !== "pagamento"
      if (nome === "pagamento") pagamento.aggiorna()
    }

    function aggiornaCantieri(selezionato = "") {
      const delCliente = cantieri.filter((cantiere) => cantiere.cliente_id === form.cliente_id.value)
      riempiSelect(form.cantiere_id, delCliente, (cantiere) => cantiere.nome, selezionato)
      document.querySelector("#nuovo-cantiere").disabled = !form.cliente_id.value
      aggiornaUnita("")
    }

    function aggiornaUnita(selezionato = "") {
      const delCantiere = unita.filter((voce) => voce.cantiere_id === form.cantiere_id.value)
      const scelta = selezionato || (delCantiere.length === 1 ? delCantiere[0].id : "")
      riempiSelect(form.unita_id, delCantiere, (voce) => voce.nome, scelta)
      document.querySelector("#nuovo-unita").disabled = !form.cantiere_id.value
      aggiornaLavori("")
    }

    function aggiornaLavori(selezionato = "") {
      const dellUnita = lavori.filter((lavoro) => lavoro.unita_id === form.unita_id.value)
      const scelta = selezionato || (dellUnita.length === 1 ? dellUnita[0].id : "")
      riempiSelect(form.lavoro_id, dellUnita, (lavoro) => lavoro.titolo, scelta)
      document.querySelector("#nuovo-lavoro").disabled = !form.unita_id.value
    }

    function nomeCliente(clienteId) {
      return clienti.find((cliente) => cliente.id === clienteId)?.nome || ""
    }

    function nomeCantiere(cantiereId) {
      return cantieri.find((cantiere) => cantiere.id === cantiereId)?.nome || ""
    }

    function nomeUnita(unitaId) {
      return unita.find((voce) => voce.id === unitaId)?.nome || ""
    }

    function apriCliente() {
      formCliente.reset()
      avvisoPopup(document.querySelector("#avviso-cliente"), "")
      modaleCliente.showModal()
      formCliente.nome.focus()
    }

    function apriCantiere() {
      if (!form.cliente_id.value) return
      formCantiere.reset()
      document.querySelector("#cliente-scelto").textContent = `Cliente: ${nomeCliente(form.cliente_id.value)}`
      avvisoPopup(document.querySelector("#avviso-cantiere"), "")
      modaleCantiere.showModal()
      formCantiere.nome.focus()
    }

    function apriUnita() {
      if (!form.cantiere_id.value) return
      formUnita.reset()
      document.querySelector("#cantiere-scelto").textContent = `Cantiere: ${nomeCantiere(form.cantiere_id.value)}`
      avvisoPopup(document.querySelector("#avviso-unita"), "")
      modaleUnita.showModal()
      formUnita.nome.focus()
    }

    function apriLavoro() {
      if (!form.unita_id.value) return
      formLavoro.reset()
      formLavoro.data_richiesta.value = oggi()
      document.querySelector("#unita-scelta").textContent = `Unità: ${nomeUnita(form.unita_id.value)}`
      avvisoPopup(document.querySelector("#avviso-lavoro"), "")
      modaleLavoro.showModal()
      formLavoro.titolo.focus()
    }

    async function salvaCliente(evento) {
      evento.preventDefault()
      const bottone = formCliente.querySelector("button[type=submit]")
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
      bottone.disabled = true
      try {
        const creato = controlla(await supabase.from("clienti").insert(dati).select("id, nome").single())
        clienti.push(creato)
        clienti.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
        riempiSelect(form.cliente_id, clienti, (cliente) => cliente.nome, creato.id)
        aggiornaCantieri("")
        modaleCliente.close()
      } catch (errore) {
        avvisoPopup(document.querySelector("#avviso-cliente"), spiegaErrore(errore))
      } finally {
        bottone.disabled = false
      }
    }

    async function salvaCantiere(evento) {
      evento.preventDefault()
      const bottone = formCantiere.querySelector("button[type=submit]")
      const dati = {
        cliente_id: form.cliente_id.value,
        nome: formCantiere.nome.value.trim(),
        indirizzo: vuoto(formCantiere.indirizzo.value),
        cap: vuoto(formCantiere.cap.value),
        citta: vuoto(formCantiere.citta.value),
        stato: formCantiere.stato.value,
        note: vuoto(formCantiere.note.value)
      }
      bottone.disabled = true
      try {
        const creato = controlla(await supabase.from("cantieri").insert(dati).select("id, nome, cliente_id").single())
        cantieri.push(creato)
        cantieri.sort((a, b) => a.nome.localeCompare(b.nome, "it"))
        aggiornaCantieri(creato.id)
        modaleCantiere.close()
      } catch (errore) {
        avvisoPopup(document.querySelector("#avviso-cantiere"), spiegaErrore(errore))
      } finally {
        bottone.disabled = false
      }
    }

    async function salvaUnita(evento) {
      evento.preventDefault()
      const bottone = formUnita.querySelector("button[type=submit]")
      const dati = {
        cantiere_id: form.cantiere_id.value,
        nome: formUnita.nome.value.trim(),
        piano: vuoto(formUnita.piano.value),
        tipologia: formUnita.tipologia.value,
        note: vuoto(formUnita.note.value)
      }
      bottone.disabled = true
      try {
        const creata = controlla(await supabase.from("unita").insert(dati).select("id, nome, cantiere_id").single())
        unita.push(creata)
        aggiornaUnita(creata.id)
        modaleUnita.close()
      } catch (errore) {
        avvisoPopup(document.querySelector("#avviso-unita"), spiegaErrore(errore))
      } finally {
        bottone.disabled = false
      }
    }

    async function salvaLavoro(evento) {
      evento.preventDefault()
      const bottone = formLavoro.querySelector("button[type=submit]")
      const dati = {
        unita_id: form.unita_id.value,
        titolo: formLavoro.titolo.value.trim(),
        descrizione: vuoto(formLavoro.descrizione.value),
        stato: formLavoro.stato.value,
        data_richiesta: formLavoro.data_richiesta.value
      }
      bottone.disabled = true
      try {
        const creato = controlla(await supabase.from("lavori").insert(dati).select("id, titolo, unita_id").single())
        lavori.push(creato)
        lavori.sort((a, b) => a.titolo.localeCompare(b.titolo, "it"))
        aggiornaLavori(creato.id)
        modaleLavoro.close()
      } catch (errore) {
        avvisoPopup(document.querySelector("#avviso-lavoro"), spiegaErrore(errore))
      } finally {
        bottone.disabled = false
      }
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

    function avvisoModale(testo) {
      const elemento = document.querySelector("#avviso-fattura")
      if (!testo) {
        elemento.hidden = true
        elemento.textContent = ""
        return
      }
      elemento.hidden = false
      elemento.className = "avviso errore"
      elemento.textContent = testo
    }
  }

  function azioneIcona(etichetta, svg, alClick, href = "", classe = "secondario") {
    const elemento = href ? document.createElement("a") : document.createElement("button")
    if (href) {
      elemento.href = href
      elemento.className = `bottone ${classe}`.trim()
    } else {
      elemento.type = "button"
      elemento.className = classe
      elemento.addEventListener("click", alClick)
    }
    elemento.title = etichetta
    elemento.dataset.tooltip = etichetta
    elemento.classList.add("con-tooltip")
    elemento.setAttribute("aria-label", etichetta)
    elemento.innerHTML = svg
    return elemento
  }
}
