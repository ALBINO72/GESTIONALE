// Aspetta che Google rimandi il codice di accesso su questo computer.
// Ascolta solo 127.0.0.1, una volta, per un paio di minuti.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

static ESITO: Mutex<Option<Result<String, String>>> = Mutex::new(None);

#[tauri::command]
pub fn avvia_ascolto_google() -> Result<u16, String> {
    let listener = TcpListener::bind("127.0.0.1:0").map_err(|errore| errore.to_string())?;
    let porta = listener.local_addr().map_err(|errore| errore.to_string())?.port();
    {
        let mut esito = ESITO.lock().map_err(|_| "Ascolto Google occupato".to_string())?;
        *esito = None;
    }
    thread::spawn(move || {
        let risultato = ascolta(listener);
        if let Ok(mut esito) = ESITO.lock() {
            *esito = Some(risultato);
        }
    });
    Ok(porta)
}

#[tauri::command]
pub fn leggi_codice_google() -> Result<String, String> {
    let scadenza = Instant::now() + Duration::from_secs(120);
    while Instant::now() < scadenza {
        if let Ok(esito) = ESITO.lock() {
            if let Some(risultato) = esito.clone() {
                return risultato;
            }
        }
        thread::sleep(Duration::from_millis(200));
    }
    Err("Tempo scaduto. Riprova il collegamento a Google.".into())
}

fn ascolta(listener: TcpListener) -> Result<String, String> {
    listener.set_nonblocking(true).map_err(|errore| errore.to_string())?;
    let scadenza = Instant::now() + Duration::from_secs(120);
    while Instant::now() < scadenza {
        match listener.accept() {
            Ok((mut stream, _)) => {
                if let Some(risultato) = leggi_richiesta(&mut stream) {
                    return risultato;
                }
            }
            Err(errore) if errore.kind() == std::io::ErrorKind::WouldBlock => {
                thread::sleep(Duration::from_millis(200));
            }
            Err(errore) => return Err(errore.to_string()),
        }
    }
    Err("Tempo scaduto. Riprova il collegamento a Google.".into())
}

fn leggi_richiesta(stream: &mut TcpStream) -> Option<Result<String, String>> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buffer = [0_u8; 4096];
    let letti = stream.read(&mut buffer).unwrap_or(0);
    let testo = String::from_utf8_lossy(&buffer[..letti]);
    let pagina = b"HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nConnection: close\r\n\r\n<!doctype html><meta charset=utf-8><title>Albino</title><p>Collegamento riuscito. Puoi chiudere questa pagina e tornare ad Albino.</p>";
    let _ = stream.write_all(pagina);
    if let Some(codice) = parametro(&testo, "code") {
        return Some(Ok(codice));
    }
    if let Some(errore) = parametro(&testo, "error") {
        return Some(Err(format!("Google ha annullato il collegamento ({errore}).")));
    }
    None
}

fn parametro(richiesta: &str, nome: &str) -> Option<String> {
    let prima = richiesta.lines().next().unwrap_or("");
    let inizio = prima.find('?')? + 1;
    let fine = prima.find(" HTTP").unwrap_or(prima.len());
    let query = &prima[inizio..fine];
    let chiave = format!("{nome}=");
    for pezzo in query.split('&') {
        if let Some(valore) = pezzo.strip_prefix(&chiave) {
            return Some(decodifica(valore));
        }
    }
    None
}

fn decodifica(valore: &str) -> String {
    let bytes = valore.as_bytes();
    let mut uscita = Vec::new();
    let mut indice = 0;
    while indice < bytes.len() {
        if bytes[indice] == b'%' && indice + 2 < bytes.len() {
            if let Ok(numero) = u8::from_str_radix(&valore[indice + 1..indice + 3], 16) {
                uscita.push(numero);
                indice += 3;
                continue;
            }
        }
        uscita.push(if bytes[indice] == b'+' { b' ' } else { bytes[indice] });
        indice += 1;
    }
    String::from_utf8_lossy(&uscita).into_owned()
}
