# Albino

Gestionale per una ditta di termoidraulica.

Lo stesso sito funziona in due modi:

- programma Windows, fatto con Tauri
- pagine sul telefono, pubblicate con GitHub Pages

I dati stanno su Supabase. Le offerte e le fatture prendono il numero dal database, così non si duplica.

## Come è organizzato

```text
Cliente
  └── Cantiere
        └── Unità
              └── Lavoro
                    └── Computazione
                          └── Prodotti scelti dal listino
                                └── Offerta   OFF-0001, OFF-0002, ...
                                      └── Fattura   1/2026, 2/2026, ...
                                            └── Pagamenti
Fornitore
  ├── Referenti
  └── Prodotti di listino
```

Il prezzo del listino può cambiare. Quando un prodotto entra in una computazione, nome e prezzo vengono copiati. Le offerte vecchie restano uguali.

## Per accenderlo la prima volta

1. Installa [Node.js](https://nodejs.org) e [Rust](https://rustup.rs).
2. Su [supabase.com](https://supabase.com) crea un progetto.
3. Apri SQL Editor, incolla `supabase/schema.sql` e premi Run.
4. In Authentication > Users crea un utente. Spunta Auto Confirm.
5. In Project Settings > API copia Project URL e la chiave `anon` `public`.
6. Incollali in `src/js/config.js`. I dati della ditta si cambiano da Impostazioni, dopo aver eseguito `supabase/dati_azienda.sql`.
7. Nel terminale, dentro questa cartella:

```powershell
npm install
npm run dev
```

La prima volta Rust scarica tante cose e può volerci diversi minuti.

Non copiare mai la chiave `service_role` dentro il programma.

## File che ti interessano

| File | A cosa serve |
| --- | --- |
| `src/js/config.js` | indirizzo Supabase e chiave |
| Impostazioni | dati della ditta, salvati nella tabella `dati_azienda` |
| `src/clienti.html` | la pagina |
| `src/css/clienti.css` | l'aspetto di quella pagina |
| `src/js/clienti.js` | cosa fa quella pagina |
| `src/css/base.css` | colori e pulsanti di tutte le pagine |
| `supabase/schema.sql` | le tabelle |

Ogni pagina ha il suo HTML, il suo CSS e il suo JavaScript. Il menu, invece, sta in `src/js/comune.js`: così se aggiungi una voce la cambi una volta sola.

## GitHub

Il programma è pronto per un repository. Quando vuoi collegarlo:

Repository: https://github.com/ALBINO72/GESTIONALE

### Telefono (GitHub Pages)

1. Nel repository: Settings > Pages > Source: GitHub Actions.
2. Fai push sul ramo `main`.
3. Il sito sarà su `https://ALBINO72.github.io/GESTIONALE/`.

Le pagine sono pubbliche. I dati no: senza email e password Supabase non si aprono.

### Aggiornamenti del programma Windows

La chiave privata sta in `src-tauri/chiavi/` e non va messa su GitHub.

1. Apri `src-tauri/chiavi/albino.key` e copialo nel secret `TAURI_SIGNING_PRIVATE_KEY`.
2. Crea anche il secret `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` con la password scritta in `src-tauri/chiavi/password.txt`.
3. Quando fai una versione nuova, cambia `version` in `src-tauri/tauri.conf.json` e `VERSIONE` in `src/js/config.js`, poi:

```powershell
git tag v0.1.3
git push origin v0.1.3
```

GitHub crea l'installer. I programmi già installati, da Home > Controlla aggiornamenti, scaricano quella release.
