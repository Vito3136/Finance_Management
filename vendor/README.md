# Librerie di terze parti (copiate nel repository)

Le librerie sono servite dalla stessa origine dell'app invece che da CDN, così:
- nessuno script esterno può essere sostituito a nostra insaputa;
- la Content-Security-Policy può limitare gli script a `'self'`.

| Libreria | Versione | File | SHA-256 |
|---|---|---|---|
| @supabase/supabase-js | 2.119.2 | `supabase-js-2.119.2/supabase.js` (`dist/umd`) | `8816af04d9915dbba1882d6f84f0b402dc40268063a63d9c66d24f52f371c263` |
| chart.js | 4.6.2 | `chart.js-4.6.2/chart.umd.min.js` | `3f288f4f26882c26b58931fb586a9b4f30370b5de38d69dc005b0bd05b08e113` |
| @phosphor-icons/web | 2.1.2 | `phosphor-icons-2.1.2/regular/style.css` | `873761b8711147dc516b6102936e9ad005f3a3015349efcde1a496f0326f1051` |
| | | `phosphor-icons-2.1.2/regular/Phosphor.woff2` | `c2ea45ea05ff5c7df1936770c104725f2a68f43fd343f35f3da23a30b27de32a` |
| | | `phosphor-icons-2.1.2/regular/Phosphor.woff` | `396c5eae7f2dfb4d1f5432edd87109eda2f92a451b2167e43a26165b82770f75` |

I file provengono dai pacchetti ufficiali su npm (`npm pack <pacchetto>@<versione>`).

## Aggiornare una libreria
1. `npm pack <pacchetto>@<nuova-versione>` in una cartella temporanea ed estrai l'archivio.
2. Copia il file in una nuova cartella `vendor/<nome>-<versione>/` e aggiorna il percorso in `index.html` e in `sw.js`.
3. Aggiorna versione e SHA-256 (`shasum -a 256 <file>`) in questa tabella.
4. Incrementa `CACHE_NAME` in `sw.js` e il parametro `?v=` in `index.html`.

Il login con passkey richiede supabase-js **2.105.0 o successiva**.
