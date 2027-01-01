// Rate di una fattura attiva: salvataggio, avviso in agenda e incasso.
import { controlla, dataIt, euro, numeroFattura, oggi, supabase } from "./comune.js?v=22"
import { googleProntoAutomatico, mettiSuGoogleAutomatico, togliDaGoogle } from "./google-agenda.js?v=6"
import { sincronizzaAvvisoPagato } from "./scadenze.js?v=13"

export function mancaTabellaRate(errore) {
  const testo = String(errore?.message || errore || "")
  return /fattura_rate/i.test(testo) && /schema cache|does not exist|could not find|relation/i.test(testo)
}

export function messaggioTabellaRate() {
  return "Per salvare le rate della fattura, in Supabase esegui una volta il file fattura_rate.sql."
}

export function mancaColonnaAcconto(errore) {
  const testo = String(errore?.message || errore || "")
  return /rata_id/i.test(testo) && /schema cache|does not exist|could not find|column/i.test(testo)
}

export function messaggioAcconto() {
  return "Per registrare un acconto sulla rata, in Supabase esegui una volta il file fattura_rate_acconto.sql."
}

export function pagamentiDellaRata(rata, pagamenti) {
  return (pagamenti || []).filter((pagamento) => {
    if (pagamento.rata_id && pagamento.rata_id === rata.id) return true
    return Boolean(rata.pagamento_id && pagamento.id === rata.pagamento_id)
  })
}

export function pagatoDellaRata(rata, pagamenti) {
  return arrotonda(pagamentiDellaRata(rata, pagamenti).reduce((somma, pagamento) => somma + Number(pagamento.importo || 0), 0))
}

export function restaDellaRata(rata, pagamenti) {
  return arrotonda(Math.max(Number(rata.importo || 0) - pagatoDellaRata(rata, pagamenti), 0))
}

export async function leggiRateFattura(fatturaId) {
  const risposta = await supabase
    .from("fattura_rate")
    .select("id, fattura_id, numero, importo, data_scadenza, avviso_giorni, pagata, data_pagamento, pagamento_id, appunto_id")
    .eq("fattura_id", fatturaId)
    .order("numero")
  if (risposta.error && mancaTabellaRate(risposta.error)) {
    return { mancante: true, rate: [] }
  }
  return { mancante: false, rate: controlla(risposta) || [] }
}

export async function salvaRateFattura({ fatturaId, cliente, lavoro, piano }) {
  const { data: vivo, error: erroreUtente } = await supabase.auth.getUser()
  if (erroreUtente || !vivo.user) throw new Error("La sessione è scaduta. Esci e entra di nuovo.")
  const utente = vivo.user
  const autore = String(utente.user_metadata?.nome || utente.email?.split("@")[0] || "Utente").trim()
  const fattura = controlla(await supabase.from("fatture").select("id, numero, anno, data").eq("id", fatturaId).single())
  const quante = piano.rate.length
  const appuntiCreati = []
  const eventiGoogle = []
  const oggiIso = oggi()
  let avvisoGoogle = ""
  try {
    for (let indice = 0; indice < quante; indice += 1) {
      const rata = piano.rate[indice]
      const numero = indice + 1
      const scadenza = String(rata.data).slice(0, 10)
      let appuntoId = null
      if (scadenza > oggiIso) {
        const appunto = controlla(await supabase.from("appunti").insert({
          utente_id: utente.id,
          data: dataAvviso(scadenza, piano.avvisoGiorni),
          testo: testoAvviso({
            cliente,
            lavoro,
            numero,
            quante,
            importo: rata.importo,
            scadenza,
            fattura
          }),
          fatto: false,
          ripeti: true,
          ordine: numero,
          visibilita: "tutti",
          autore
        }).select("id, data, testo, ripeti").single())
        appuntoId = appunto.id
        appuntiCreati.push(appuntoId)
        const esitoGoogle = await mettiAvvisoSuGoogle(appunto, scadenza)
        if (esitoGoogle.evento) eventiGoogle.push(esitoGoogle.evento)
        if (esitoGoogle.errore) avvisoGoogle = esitoGoogle.errore
      }
      controlla(await supabase.from("fattura_rate").insert({
        fattura_id: fatturaId,
        numero,
        importo: rata.importo,
        data_scadenza: scadenza,
        avviso_giorni: piano.avvisoGiorni,
        pagata: false,
        appunto_id: appuntoId
      }))
    }
    return avvisoGoogle
  } catch (errore) {
    await supabase.from("fattura_rate").delete().eq("fattura_id", fatturaId)
    if (appuntiCreati.length) await supabase.from("appunti").delete().in("id", appuntiCreati)
    await togliEventiGoogle(eventiGoogle)
    if (mancaTabellaRate(errore)) throw new Error(messaggioTabellaRate())
    const testo = String(errore?.message || "")
    if (/ripeti/i.test(testo)) {
      throw new Error("Per ripetere l'avviso ogni giorno in agenda, esegui una volta il file appunti-ripeti.sql.")
    }
    throw errore
  }
}

export async function incassaRata(rata, { data, metodo, note, importo }) {
  const cifra = arrotonda(importo == null ? rata.importo : importo)
  if (!(cifra > 0)) throw new Error("L'importo deve essere maggiore di zero.")
  const riga = {
    fattura_id: rata.fattura_id,
    data,
    importo: cifra,
    metodo: metodo || "bonifico",
    note: note || null,
    rata_id: rata.id
  }
  let pagamento
  const inserito = await supabase.from("pagamenti").insert(riga).select("id").single()
  if (inserito.error && mancaColonnaAcconto(inserito.error)) {
    if (cifra + 0.009 < Number(rata.importo)) throw new Error(messaggioAcconto())
    delete riga.rata_id
    pagamento = controlla(await supabase.from("pagamenti").insert(riga).select("id").single())
  } else {
    pagamento = controlla(inserito)
  }
  try {
    await aggiornaStatoRata(rata.id, pagamento.id, data)
  } catch (errore) {
    await supabase.from("pagamenti").delete().eq("id", pagamento.id)
    throw errore
  }
}

export async function annullaIncassoRata(rata) {
  const collegati = await supabase.from("pagamenti").select("id").eq("rata_id", rata.id)
  if (collegati.error && mancaColonnaAcconto(collegati.error)) {
    if (rata.pagamento_id) {
      controlla(await supabase.from("pagamenti").delete().eq("id", rata.pagamento_id))
    }
  } else {
    const ids = (controlla(collegati) || []).map((voce) => voce.id)
    if (rata.pagamento_id && !ids.includes(rata.pagamento_id)) ids.push(rata.pagamento_id)
    if (ids.length) controlla(await supabase.from("pagamenti").delete().in("id", ids))
  }
  await aggiornaStatoRata(rata.id)
}

export async function togliPagamentoRata(pagamento) {
  const pagamentoId = typeof pagamento === "string" ? pagamento : pagamento?.id
  const rataId = typeof pagamento === "object" ? pagamento?.rata_id : null
  if (rataId) {
    await aggiornaStatoRata(rataId)
    return
  }
  if (!pagamentoId) return
  const risposta = await supabase
    .from("fattura_rate")
    .select("id")
    .eq("pagamento_id", pagamentoId)
    .maybeSingle()
  if (risposta.error && mancaTabellaRate(risposta.error)) return
  if (risposta.error) throw risposta.error
  if (risposta.data?.id) await aggiornaStatoRata(risposta.data.id)
}

export async function ricalcolaRata(rataId) {
  await aggiornaStatoRata(rataId)
}

async function aggiornaStatoRata(rataId, pagamentoId = null, dataPagamento = null) {
  const rata = controlla(await supabase
    .from("fattura_rate")
    .select("id, fattura_id, importo, data_scadenza, appunto_id, pagamento_id")
    .eq("id", rataId)
    .single())
  let pagamenti = []
  const perRata = await supabase.from("pagamenti").select("id, importo, data").eq("rata_id", rataId)
  if (perRata.error && mancaColonnaAcconto(perRata.error)) {
    if (rata.pagamento_id || pagamentoId) {
      const uno = await supabase.from("pagamenti").select("id, importo, data").eq("id", pagamentoId || rata.pagamento_id).maybeSingle()
      if (uno.data) pagamenti = [uno.data]
    }
  } else {
    pagamenti = controlla(perRata) || []
    if (rata.pagamento_id && !pagamenti.some((voce) => voce.id === rata.pagamento_id)) {
      const vecchio = await supabase.from("pagamenti").select("id, importo, data").eq("id", rata.pagamento_id).maybeSingle()
      if (vecchio.data) pagamenti.push(vecchio.data)
    }
  }
  const pagato = arrotonda(pagamenti.reduce((somma, voce) => somma + Number(voce.importo || 0), 0))
  const completa = pagato + 0.009 >= Number(rata.importo)
  const ultima = [...pagamenti].sort((a, b) => String(a.data).localeCompare(String(b.data))).at(-1)
  controlla(await supabase.from("fattura_rate").update({
    pagata: completa,
    data_pagamento: completa ? (dataPagamento || ultima?.data || null) : null,
    pagamento_id: completa ? (pagamentoId || ultima?.id || rata.pagamento_id) : null
  }).eq("id", rataId))
  if (!rata.appunto_id) return
  await supabase.from("appunti").update({ fatto: completa }).eq("id", rata.appunto_id)
  await sincronizzaAvvisoPagato(rata.appunto_id, completa, rata.data_scadenza)
}

function arrotonda(valore) {
  return Math.round((Number(valore) + Number.EPSILON) * 100) / 100
}

function testoAvviso({ cliente, lavoro, numero, quante, importo, scadenza, fattura }) {
  const rata = quante === 1 ? "rata unica" : `rata ${numero} di ${quante}`
  const chi = cliente || "Cliente"
  const cosa = lavoro || "Lavoro"
  const numeroDoc = fattura ? numeroFattura(fattura.numero, fattura.anno) : ""
  return `Incasso in scadenza: ${chi} — ${cosa} — ${rata} — ${euro(importo)}. Scade il ${dataIt(scadenza)}. Fattura n. ${numeroDoc} del ${dataIt(fattura?.data)}.`
}

function sottraiGiorni(iso, giorni) {
  const [anno, mese, giorno] = String(iso).slice(0, 10).split("-").map(Number)
  const data = new Date(Date.UTC(anno, mese - 1, giorno))
  data.setUTCDate(data.getUTCDate() - giorni)
  return data.toISOString().slice(0, 10)
}

function dataAvviso(scadenza, giorni) {
  const calcolata = sottraiGiorni(scadenza, giorni)
  const oggiIso = oggi()
  return calcolata < oggiIso ? oggiIso : calcolata
}

async function mettiAvvisoSuGoogle(appunto, scadenza) {
  if (!googleProntoAutomatico()) return {}
  try {
    const evento = await mettiSuGoogleAutomatico({
      ...appunto,
      fino_a: scadenza
    })
    if (!evento) return {}
    const { error } = await supabase.from("appunti").update({ google_event_id: evento }).eq("id", appunto.id)
    if (error) return { evento, errore: "Per ricordare il collegamento, esegui supabase/appunti-google.sql." }
    return { evento }
  } catch (errore) {
    return { errore: errore?.message || "Google non ha risposto." }
  }
}

async function togliEventiGoogle(ids) {
  if (!googleProntoAutomatico()) return
  for (const id of ids.filter(Boolean)) {
    try {
      await togliDaGoogle(id)
    } catch {
      // La fattura resta comunque da sistemare.
    }
  }
}
