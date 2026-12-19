// Conti in centesimi. Ogni riga viene arrotondata, poi si somma.

export function arrotonda(numero) {
  return Math.round((Number(numero) + Number.EPSILON) * 100) / 100
}

export function importoRiga(riga) {
  const prezzo = Number(riga.prezzo_unitario) || 0
  if (riga.quantita == null || riga.quantita === "") return arrotonda(prezzo)
  return arrotonda(Number(riga.quantita) * prezzo)
}

export function totali(righe, ivaPercentuale) {
  const imponibile = arrotonda(
    (righe || []).reduce((somma, riga) => somma + importoRiga(riga), 0)
  )
  const iva = arrotonda((imponibile * (Number(ivaPercentuale) || 0)) / 100)
  return {
    imponibile,
    iva,
    totale: arrotonda(imponibile + iva)
  }
}

export function totaliDopoStorno(righe, ivaPercentuale, storni) {
  const originale = totali(righe, ivaPercentuale)
  const imponibileTolto = arrotonda((storni || []).reduce((somma, storno) => {
    return somma + (storno.storno_righe || []).reduce((parziale, riga) => parziale + (Number(riga.importo) || 0), 0)
  }, 0))
  const imponibile = arrotonda(Math.max(originale.imponibile - imponibileTolto, 0))
  const iva = arrotonda((imponibile * (Number(ivaPercentuale) || 0)) / 100)
  const totale = arrotonda(imponibile + iva)
  return {
    imponibileOriginale: originale.imponibile,
    ivaOriginale: originale.iva,
    totaleOriginale: originale.totale,
    imponibile,
    iva,
    totale,
    stornato: arrotonda(originale.totale - totale)
  }
}
