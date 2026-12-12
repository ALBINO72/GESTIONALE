// Elenco di tutte le offerte, dalla più recente.
// Nuovo apre il modale: cliente, cantiere, unità e lavoro, poi la computazione.
import {
  agganciaFiltro, avviso, cellaFiltro, cercaCon, collegamento, conRitorno, contesto, controlla, dataIt, entra, euro, indirizzo, invioNonChiude, numeroOfferta, offertaAccettata, oggi, parametro, riempiSelect, sceltaCon,
  pillola, rigaVuota, spiegaErrore, STATI_OFFERTA, supabase, uno, vuoto
} from "./comune.js"
import { nuovaComputazione } from "./flusso.js"
import { totali } from "./totali.js"

const sessione = await entra()
if (sessione) {
  const filtro = document.querySelector("#filtro")
  const cerca = document.querySelector("#cerca")
  const corpo = document.querySelector("#righe")
  const filtroCliente = parametro("cliente")
  const form = document.querySelector("#modulo")
  const modale = document.querySelector("#modale")
  const salvaBottone = form.querySelector("button[type=submit]")
  const modaleCliente = document.querySelector("#modale-cliente")
  const formCliente = document.querySelector("#modulo-cliente")
  const modaleCantiere = document.querySelector("#modale-cantiere")
  const formCantiere = document.querySelector("#modulo-cantiere")
  const modaleUnita = document.querySelector("#modale-unita")
  const formUnita = document.querySelector("#modulo-unita")
  const modaleLavoro = document.querySelector("#modale-lavoro")
  const formLavoro = document.querySelector("#modulo-lavoro")
  let elenco = []
  let clienti = []
  let cantieri = []
  let unita = []
  let lavori = []
  let accettatePerLavoro = new Map()
  filtro.addEventListener("change", () => disegna())
  cerca.addEventListener("input", () => disegna())
  document.querySelector("#nuovo").addEventListener("click", apriNuovo)
  document.querySelector("#chiudi").addEventListener("click", () => modale.close())
  document.querySelector("#nuovo-cliente").addEventListener("click", apriCliente)
  document.querySelector("#nuovo-cantiere").addEventListener("click", apriCantiere)
  document.querySelector("#nuovo-unita").addEventListener("click", apriUnita)
  document.querySelector("#nuovo-lavoro").addEventListener("click", apriLavoro)
  document.querySelector("#chiudi-cliente").addEventListener("click", () => modaleCliente.close())
  document.querySelector("#chiudi-cantiere").addEventListener("click", () => modaleCantiere.close())
  document.querySelector("#chiudi-unita").addEventListener("click", () => modaleUnita.close())
  document.querySelector("#chiudi-lavoro").addEventListener("click", () => modaleLavoro.close())
  modale.addEventListener("click", (evento) => {
    if (evento.target === modale) modale.close()
  })
  modaleCliente.addEventListener("click", (evento) => {
    if (evento.target === modaleCliente) modaleCliente.close()
  })
  modaleCantiere.addEventListener("click", (evento) => {
    if (evento.target === modaleCantiere) modaleCantiere.close()
  })
  modaleUnita.addEventListener("click", (evento) => {
    if (evento.target === modaleUnita) modaleUnita.close()
  })
  modaleLavoro.addEventListener("click", (evento) => {
    if (evento.target === modaleLavoro) modaleLavoro.close()
  })
  modale.addEventListener("close", () => {
    if (modaleCliente.open) modaleCliente.close()
    if (modaleCantiere.open) modaleCantiere.close()
    if (modaleUnita.open) modaleUnita.close()
    if (modaleLavoro.open) modaleLavoro.close()
    pulisci()
  })
  form.addEventListener("submit", salva)
  formCliente.addEventListener("submit", salvaCliente)
  formCantiere.addEventListener("submit", salvaCantiere)
  formUnita.addEventListener("submit", salvaUnita)
  formLavoro.addEventListener("submit", salvaLavoro)
  invioNonChiude(form)
  invioNonChiude(formCliente)
  invioNonChiude(formCantiere)
  invioNonChiude(formUnita)
  invioNonChiude(formLavoro)
  form.cliente_id.addEventListener("change", () => aggiornaCantieri(""))
  form.cantiere_id.addEventListener("change", () => aggiornaUnita(""))
  form.unita_id.addEventListener("change", () => aggiornaLavori(""))
  form.lavoro_id.addEventListener("change", mostraOffertaAccettata)
  if (parametro("stato")) filtro.value = parametro("stato")
  if (parametro("salvata") === "1") avviso("Preventivo salvato in archivio.")
  await prepara()

  async function prepara() {
    try {
      clienti = controlla(await supabase.from("clienti").select("id, nome").order("nome")) || []
      cantieri = controlla(await supabase.from("cantieri").select("id, nome, cliente_id").order("nome")) || []
      unita = controlla(await supabase.from("unita").select("id, nome, cantiere_id").order("nome")) || []
      lavori = controlla(await supabase.from("lavori").select("id, titolo, unita_id").order("titolo")) || []
      const accettate = controlla(await supabase.from("offerte").select(`
        id, numero, revisione, stato,
        computazioni!inner (lavoro_id)
      `).in("stato", ["accettata", "accettata_revisione"])) || []
      accettatePerLavoro = new Map()
      for (const offerta of accettate) {
        const lavoroId = uno(offerta.computazioni)?.lavoro_id
        if (lavoroId) accettatePerLavoro.set(lavoroId, offerta)
      }
      riempiSelect(form.cliente_id, clienti, (cliente) => cliente.nome)
      aggiornaCantieri("")
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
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
    const testoCerca = cerca.value.trim().toLowerCase()
    const righe = elenco.filter((offerta) => {
      if (filtro.value === "accettate") {
        if (!offertaAccettata(offerta.stato)) return false
      } else if (filtro.value && offerta.stato !== filtro.value) {
        return false
      }
      if (!testoCerca) return true
      const pezzi = pezziOfferta(offerta)
      const insieme = [numeroOfferta(offerta.numero, offerta.revisione), dataIt(offerta.data), pezzi.cantiere, pezzi.cliente, pezzi.lavoro, euro(totali(uno(offerta.computazioni)?.computazione_righe || [], offerta.iva_percentuale).totale)].join(" ").toLowerCase()
      return insieme.includes(testoCerca)
    })
    if (!righe.length) {
      const testo = testoCerca
        ? "Nessun preventivo corrisponde alla ricerca."
        : (filtro.value
          ? "Nessun preventivo in questo elenco."
          : (filtroCliente
            ? "Nessun preventivo per questo cliente. Premi Nuovo per prepararne uno."
            : "Nessun preventivo ancora. Premi Nuovo per prepararne uno."))
      rigaVuota(corpo, 8, testo)
      return
    }
    corpo.replaceChildren()
    for (const offerta of righe) {
      const pezzi = pezziOfferta(offerta)
      const computazione = uno(offerta.computazioni)
      const conto = totali(computazione?.computazione_righe || [], offerta.iva_percentuale)
      const tr = document.createElement("tr")
      const filtraTesto = cercaCon(cerca)
      const attivo = (testo) => {
        const valore = String(testo ?? "").trim()
        return valore !== "" && cerca.value.trim() === valore
      }
      const numero = numeroOfferta(offerta.numero, offerta.revisione)
      const data = dataIt(offerta.data)
      const totale = euro(conto.totale)
      const stato = document.createElement("td")
      stato.append(pillola(offerta.stato, STATI_OFFERTA))
      agganciaFiltro(stato, sceltaCon(filtro, offerta.stato), filtro.value === offerta.stato)
      const azioni = document.createElement("td")
      azioni.className = "azioni-riga"
      azioni.append(collegamento("Apri", conRitorno("offerta.html", { id: offerta.id }), ""))
      tr.append(
        cellaFiltro(numero, filtraTesto, attivo(numero)),
        cellaFiltro(data, filtraTesto, attivo(data)),
        cellaFiltro(pezzi.cantiere, filtraTesto, attivo(pezzi.cantiere)),
        cellaFiltro(pezzi.cliente, filtraTesto, attivo(pezzi.cliente)),
        cellaFiltro(pezzi.lavoro, filtraTesto, attivo(pezzi.lavoro)),
        stato,
        cellaFiltro(totale, filtraTesto, attivo(totale)),
        azioni
      )
      corpo.append(tr)
    }
  }

  function pezziOfferta(offerta) {
    const computazione = uno(offerta.computazioni)
    const lavoro = uno(computazione?.lavori)
    const unita = uno(lavoro?.unita)
    const cantiere = uno(unita?.cantieri)
    const cliente = uno(cantiere?.clienti)
    return {
      cantiere: cantiere?.nome || "",
      cliente: cliente?.nome || "",
      lavoro: lavoro?.titolo || ""
    }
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
    mostraOffertaAccettata()
  }

  function mostraOffertaAccettata() {
    const riga = document.querySelector("#riga-accettata")
    const link = document.querySelector("#vedi-accettata")
    const offerta = accettatePerLavoro.get(form.lavoro_id.value)
    if (!offerta) {
      riga.hidden = true
      link.removeAttribute("href")
      return
    }
    riga.hidden = false
    link.href = conRitorno("offerta.html", { id: offerta.id })
    link.textContent = `Vedi ${numeroOfferta(offerta.numero, offerta.revisione)}`
  }

  function apriNuovo() {
    pulisci()
    if (filtroCliente && clienti.some((cliente) => cliente.id === filtroCliente)) {
      form.cliente_id.value = filtroCliente
      aggiornaCantieri("")
    }
    modale.showModal()
    form.cliente_id.focus()
  }

  function pulisci() {
    form.reset()
    aggiornaCantieri("")
    salvaBottone.disabled = false
    avvisoModale("")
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
    const clienteId = form.cliente_id.value
    const dati = {
      cliente_id: clienteId,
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

  async function salva(evento) {
    evento.preventDefault()
    salvaBottone.disabled = true
    try {
      const id = await nuovaComputazione(form.lavoro_id.value)
      location.href = indirizzo("computazione.html", { id })
    } catch (errore) {
      const testo = spiegaErrore(errore)
      avvisoModale(testo)
      if (/accettat/i.test(testo)) mostraOffertaAccettata()
      salvaBottone.disabled = false
    }
  }
}
