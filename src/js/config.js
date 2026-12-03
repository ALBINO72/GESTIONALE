// UNICO FILE DA MODIFICARE per collegare la ditta.
// Incolla la chiave "anon public" di Supabase, mai la chiave service_role.

export const SUPABASE_URL = "https://fincxdyrvqlxywzeewhk.supabase.co"
export const SUPABASE_ANON_KEY = "sb_publishable_rGdb3ceW3YoTNeJmmYrE4g_lkzv3N80"

// ID client OAuth di Google, tipo "Applicazione desktop".
// Serve per creare l'evento e poi aggiornarlo o cancellarlo insieme all'appunto.
// Esempio: "123456-abc.apps.googleusercontent.com"
export const GOOGLE_CLIENT_ID = ""

// Deve restare uguale a "version" in src-tauri/tauri.conf.json
export const VERSIONE = "0.1.4"

export const DITTA = {
  nome: "La tua ditta di termoidraulica",
  indirizzo: "Via Esempio 1, Città",
  partitaIva: "",
  telefono: "",
  email: "",
  iva: 22
}
