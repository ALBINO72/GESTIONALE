// Pulsanti del flusso: offerta, revisione, accettazione, fattura.
// Il numero progressivo lo assegna Supabase, non questa pagina.
import { controlla, supabase } from "./comune.js?v=21"

export function emettiOfferta(computazioneId, note) {
  return chiama("emetti_offerta", {
    p_computazione: computazioneId,
    p_note: note
  })
}

export function accettaOfferta(offertaId) {
  return chiama("accetta_offerta", { p_offerta: offertaId })
}

export function rifiutaOfferta(offertaId) {
  return chiama("rifiuta_offerta", { p_offerta: offertaId })
}

export function nuovaRevisione(offertaId) {
  return chiama("nuova_revisione", { p_offerta: offertaId })
}

export function nuovaComputazione(lavoroId) {
  return chiama("nuova_computazione", { p_lavoro: lavoroId })
}

export function eliminaBozza(computazioneId) {
  return chiama("elimina_bozza", { p_computazione: computazioneId })
}

export function annullaEmissione(offertaId) {
  return chiama("annulla_emissione", { p_offerta: offertaId })
}

export function annullaAccettazione(offertaId) {
  return chiama("annulla_accettazione", { p_offerta: offertaId })
}

export function emettiFattura(offertaId, data) {
  return chiama("emetti_fattura", {
    p_offerta: offertaId,
    p_data: data
  })
}

export function annullaFattura(fatturaId) {
  return chiama("annulla_fattura", { p_fattura: fatturaId })
}

export function stornaFattura(fatturaId, data, motivo, righe) {
  return chiama("storna_fattura", {
    p_fattura: fatturaId,
    p_data: data,
    p_motivo: motivo,
    p_righe: righe
  })
}

export function togliStorno(stornoId) {
  return chiama("togli_storno", { p_storno: stornoId })
}

function chiama(nome, argomenti) {
  return supabase.rpc(nome, argomenti).then(controlla)
}
