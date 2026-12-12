// Il foglio dell'offerta. I pulsanti chiamano le funzioni di Supabase.
import { DITTA } from "./config.js"
import {
  avviso, chiedi, controlla, dataIt, entra, indirizzo, invioNonChiude, numeroFattura, numeroOfferta, offertaAccettata, oggi, parametro,
  pillola, riempiSelect, spiegaErrore, STATI_OFFERTA, supabase, uno, vuoto
} from "./comune.js"
import { disegnaRigheDocumento, scriviCliente, scriviContesto, scriviDitta, scriviTotali } from "./documenti.js"
import {
  accettaOfferta, annullaAccettazione, emettiFattura,
  nuovaRevisione, rifiutaOfferta
} from "./flusso.js"

const sessione = await entra()
const offertaId = parametro("id")
const tornaElenco = document.querySelector("#torna-elenco")
const indietro = parametro("ritorno")
if (tornaElenco) {
  tornaElenco.href = /^offerte\.html([?#].*)?$/.test(indietro) ? indietro : "offerte.html"
  tornaElenco.title = "Torna all'elenco preventivi"
  tornaElenco.setAttribute("aria-label", "Torna all'elenco preventivi")
}

if (sessione && !offertaId) avviso("Manca il preventivo.", "errore")

if (sessione && offertaId) {
  document.querySelector("#data-fattura").value = oggi()
  document.querySelector("#accetta").addEventListener("click", () => azione("accetta"))
  document.querySelector("#revisione").addEventListener("click", () => azione("revisione"))
  document.querySelector("#rifiuta").addEventListener("click", () => azione("rifiuta"))
  document.querySelector("#annulla-accettazione").addEventListener("click", () => azione("riapri"))
  document.querySelector("#fattura").addEventListener("click", creaFattura)
  document.querySelector("#stampa").addEventListener("click", () => window.print())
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
  let scheda = null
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
  await carica()

  async function carica() {
    try {
      const offerta = uno(await leggi())
      scheda = offerta
      if (!offerta) {
        avviso("Preventivo non trovato.", "errore")
        bottoneDuplica.hidden = true
        return
      }
      const computazione = uno(offerta.computazioni)
      const lavoro = uno(computazione?.lavori)
      const unita = uno(lavoro?.unita)
      const cantiere = uno(unita?.cantieri)
      const cliente = uno(cantiere?.clienti)
      const righe = [...(computazione?.computazione_righe || [])].sort((a, b) => a.ordine - b.ordine)
      const fattura = (offerta.fatture || []).find((voce) => voce.stato !== "annullata") || null

      scriviDitta(document.querySelector("#ditta"))
      document.querySelector("#numero").textContent = numeroOfferta(offerta.numero, offerta.revisione)
      document.querySelector("#data").textContent = dataIt(offerta.data)
      document.querySelector("#stato").replaceChildren(pillola(offerta.stato, STATI_OFFERTA))
      scriviCliente(document.querySelector("#cliente"), cliente)
      scriviContesto(document.querySelector("#contesto"), { cantiere, unita, lavoro })
      disegnaRigheDocumento(document.querySelector("#righe"), righe)
      scriviTotali(document.querySelector("#totali"), righe, offerta.iva_percentuale)
      document.querySelector("#note").textContent = offerta.note || ""
      document.title = `${numeroOfferta(offerta.numero, offerta.revisione)} · Albino`

      bottoneDuplica.hidden = false
      const aperta = offerta.stato === "emessa"
      const accettata = offertaAccettata(offerta.stato)
      document.querySelector("#accetta").hidden = !aperta
      document.querySelector("#revisione").hidden = !aperta
      document.querySelector("#rifiuta").hidden = !aperta
      document.querySelector("#annulla-accettazione").hidden = !(accettata && !fattura)
      document.querySelector("#blocco-fattura").hidden = !(accettata && !fattura)
      document.querySelector("#fattura").hidden = !(accettata && !fattura)
      const vai = document.querySelector("#vai-fattura")
      if (fattura) {
        vai.hidden = false
        vai.href = indirizzo("fattura.html", { id: fattura.id })
        vai.textContent = `Apri fattura ${numeroFattura(fattura.numero, fattura.anno)}`
      } else {
        vai.hidden = true
      }
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  function leggi() {
    return supabase.from("offerte").select(`
      *,
      fatture (id, numero, anno, stato),
      computazioni (
        id, titolo, note, iva_percentuale,
        computazione_righe (*),
        lavori (
          id, titolo, stato,
          unita (
            id, nome, cantiere_id,
            cantieri (
              id, nome, cliente_id,
              clienti (*)
            )
          )
        )
      )
    `).eq("id", offertaId).maybeSingle().then((risposta) => {
      if (risposta.error) throw risposta.error
      return risposta.data
    })
  }

  async function azione(tipo) {
    try {
      if (tipo === "accetta") {
        const domanda = Number(scheda?.revisione) > 0
          ? "Segnare la revisione come accettata?"
          : "Segnare il preventivo come accettato?"
        if (!await chiedi(domanda)) return
        await accettaOfferta(offertaId)
        avviso("Preventivo accettato.")
      }
      if (tipo === "revisione") {
        if (!await chiedi("Creare una revisione? Questo preventivo diventa Revisionato e si apre una nuova bozza.")) return
        const nuovaId = await nuovaRevisione(offertaId)
        location.href = indirizzo("computazione.html", { id: nuovaId })
        return
      }
      if (tipo === "rifiuta") {
        if (!await chiedi("Segnare il preventivo come rifiutato?")) return
        await rifiutaOfferta(offertaId)
        avviso("Preventivo rifiutato.")
      }
      if (tipo === "riapri") {
        if (!await chiedi("Annullare l'accettazione e riaprire il preventivo?")) return
        await annullaAccettazione(offertaId)
        avviso("Accettazione annullata.")
      }
      await carica()
    } catch (errore) {
      avviso(spiegaErrore(errore), "errore")
    }
  }

  async function creaFattura() {
    if (!await chiedi("Emettere la fattura da questo preventivo?")) return
    try {
      const id = await emettiFattura(offertaId, document.querySelector("#data-fattura").value || oggi())
      location.href = indirizzo("fattura.html", { id })
    } catch (errore) {
      const messaggio = spiegaErrore(errore)
      if (/già una fattura/i.test(messaggio)) {
        const { data } = await supabase.from("fatture").select("id").eq("offerta_id", offertaId).neq("stato", "annullata").maybeSingle()
        if (data?.id) {
          location.href = indirizzo("fattura.html", { id: data.id })
          return
        }
      }
      avviso(messaggio, "errore")
    }
  }

  async function apriDuplica() {
    avvisoDuplica("")
    const computazione = uno(scheda?.computazioni)
    if (!computazione) {
      avviso("Questo preventivo non ha una computazione da copiare.", "errore")
      return
    }
    try {
      await caricaDestinazioni()
      const lavoro = uno(computazione.lavori)
      const voceUnita = uno(lavoro?.unita)
      const cantiere = uno(voceUnita?.cantieri)
      formDuplica.cliente_id.value = cantiere?.cliente_id || ""
      aggiornaCantieri(cantiere?.id || "")
      aggiornaUnita(voceUnita?.id || "")
      aggiornaLavori(lavoro?.id || "")
      formDuplica.iva.value = Number(scheda.iva_percentuale ?? computazione.iva_percentuale ?? DITTA.iva)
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
    const computazione = uno(scheda?.computazioni)
    const righe = [...(computazione?.computazione_righe || [])]
    const lavoroId = formDuplica.lavoro_id.value
    if (!computazione) {
      avvisoDuplica("Questo preventivo non ha una computazione da copiare.")
      return
    }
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
        note: computazione.note || scheda.note || null,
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
}
