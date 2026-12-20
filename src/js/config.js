// UNICO FILE DA MODIFICARE per collegare Supabase.
// Incolla la chiave "anon public" di Supabase, mai la chiave service_role.
// I dati della ditta (nome, indirizzo, IBAN...) si cambiano da Impostazioni.
// Quelli qui sotto restano solo se la tabella dati_azienda non c'è ancora.
// iva è solo il valore predefinito dei documenti nuovi, non si vede in Impostazioni.

export const SUPABASE_URL = "https://fincxdyrvqlxywzeewhk.supabase.co"
export const SUPABASE_ANON_KEY = "sb_publishable_rGdb3ceW3YoTNeJmmYrE4g_lkzv3N80"

// ID client OAuth di Google, tipo "Applicazione desktop".
// Serve per creare l'evento e poi aggiornarlo o cancellarlo insieme all'appunto.
// Esempio: "123456-abc.apps.googleusercontent.com"
export const GOOGLE_CLIENT_ID = ""
// Secret del client desktop. Google lo chiede anche se non è davvero riservato.
export const GOOGLE_CLIENT_SECRET = ""

// Deve restare uguale a "version" in src-tauri/tauri.conf.json
export const VERSIONE = "0.1.10"

export const DITTA = {
  nome: "POZZOLI ALBINO",
  attivita: "Riscaldamento - Idraulica - Condizionamento",
  indirizzo: "Via Esempio",
  civico: "1",
  comune: "Città",
  provincia: "",
  cap: "",
  partitaIva: "",
  codiceFiscale: "",
  telefono: "",
  email: "",
  pec: "",
  iban: "",
  iva: 22
}
