# Nebula

Un social network demo completo: feed pubblico in sola lettura, account Neon Auth, post con immagini,
like, commenti e follow. Il frontend è una PWA statica su GitHub Pages; dati e API vivono su Neon.

La home è pubblica: chiunque può leggere post, commenti e profili. Registrazione e login servono per
pubblicare, mettere like, commentare, seguire profili e modificare il proprio profilo.

## Funzionalità

- Feed pubblico con post testuali e immagini.
- Registrazione, login e logout tramite Neon Auth.
- Pubblicazione e cancellazione dei propri post, con upload immagini su Object Storage.
- Like, commenti e follow con aggiornamenti ottimistici dell'interfaccia.
- Esplora: ricerca di persone, post e hashtag, suggerimenti e trend.
- Profili con bio, avatar, statistiche, post e conteggi follower/following.
- Modifica profilo con caricamento avatar.
- Tema chiaro di default e tema scuro opzionale, memorizzati localmente.
- Layout responsive desktop/mobile e navigazione senza refresh completo della pagina.
- PWA installabile con cache dell'app shell per l'avvio offline.

## Stack

| Livello | Scelta |
| --- | --- |
| Build | Vite 7 + TypeScript 5 |
| UI | HTML/CSS/TypeScript a mano, nessun framework |
| API | Hono su Neon Functions |
| Database | PostgreSQL su Neon |
| Auth | Neon Auth con JWT |
| File | Neon Object Storage (S3 compatibile) |
| PWA | `vite-plugin-pwa` + Workbox |
| Font | Manrope e Space Grotesk via `@fontsource-variable` |
| Deploy frontend | GitHub Actions → GitHub Pages |

## Architettura

```
┌──────────────────────────── browser ────────────────────────────┐
│                                                                 │
│  UI (TypeScript)                                                │
│      │ snapshot completo in memoria                             │
│      ▼                                                          │
│  Neon Auth ── JWT ──► Nebula API (Hono / Neon Function)         │
│                              │                                  │
│                              ├── PostgreSQL (schema nebula)     │
│                              └── Object Storage (bucket uploads)│
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

Il client carica uno snapshot completo da `GET /bootstrap`. Ogni mutazione restituisce uno snapshot
aggiornato, quindi la UI non deve fare richieste di refresh aggiuntive. Le interazioni più comuni
(like, follow, commenti, apertura modali) aggiornano solo le porzioni di DOM interessate.

Lo snapshot pubblico non contiene email né like/follow personali. Con un token valido lo snapshot
include i dati dell'utente autenticato.

## Struttura del progetto

```
.
├─ index.html                  # splash screen + entry point
├─ vite.config.ts              # Vite, base relativa e configurazione PWA
├─ neon.ts                     # configurazione Neon: function, auth, bucket
├─ env.d.ts                    # tipi delle variabili VITE_*
├─ db/
│  ├─ schema.sql               # schema PostgreSQL e trigger di revisione
│  └─ seed.sql                 # dati demo
├─ scripts/
│  ├─ build.mjs                # typecheck + build cross-platform
│  └─ db-setup.mjs             # applica schema e seed al branch Neon
├─ server/
│  ├─ index.ts                 # API Hono
│  ├─ auth.ts                  # verifica JWT e mapping utente Neon
│  ├─ db.ts                    # pool PostgreSQL
│  ├─ snapshot.ts              # costruzione dello snapshot
│  ├─ storage.ts               # upload su Object Storage
│  └─ realtime.ts              # seal della query di revisione
├─ src/
│  ├─ main.ts                  # boot, tema, eventi online/offline
│  ├─ types.ts                 # tipi condivisi frontend/backend
│  ├─ styles.css               # design system chiaro/scuro e responsive
│  ├─ api/client.ts            # client API, auth, upload
│  └─ ui/
│     ├─ app.ts                # controller e interazioni
│     ├─ render.ts             # rendering HTML
│     ├─ state.ts              # stato UI e selettori
│     ├─ theme.ts              # tema chiaro/scuro
│     ├─ format.ts             # escaping, date, conteggi, avatar
│     └─ icons.ts              # icone SVG inline
└─ public/                     # favicon, icone PWA, avatar e media demo
```

## Sviluppo locale

Requisiti: **Node.js 20+** (consigliato 22) e npm.

```bash
npm install
npm run dev
```

Il dev server parte su `http://localhost:5173/`.

Per usare il backend demo già deployato non serve configurare nulla: gli URL di API e Neon Auth hanno
un default nel client. Per puntare a un backend diverso, copia `.env.example` in `.env.local` e imposta:

```bash
VITE_API_BASE_URL=https://<la-tua-function>.compute.<regione>.aws.neon.tech
VITE_NEON_AUTH_URL=https://<il-tuo-endpoint-auth>/neondb/auth
```

Le variabili del server (database, auth, storage, realtime) vanno gestite con Neon CLI o nel file
`.env.local` locale. Non committare mai segreti.

### Comandi

```bash
npm run typecheck   # solo controllo TypeScript
npm run build       # typecheck + build di produzione in dist/
npm run preview     # anteprima del build di produzione
npm run db:setup    # schema + dati demo
npm run db:migrate  # solo schema
npm run db:seed     # solo dati demo
```

`npm run build` usa `scripts/build.mjs`, che esegue typecheck e Vite in sequenza senza `&&`, così
funziona anche su PowerShell.

I comandi database leggono `DATABASE_URL_UNPOOLED` (consigliato per il DDL) oppure `DATABASE_URL` da
`.env.local` o dall'ambiente.

## API

| Metodo | Endpoint | Descrizione |
| --- | --- | --- |
| `GET` | `/health` | Stato di API, database, auth, storage e realtime |
| `GET` | `/bootstrap` | Snapshot pubblico o autenticato |
| `POST` | `/posts` | Crea un post |
| `DELETE` | `/posts/:id` | Elimina un proprio post |
| `POST` | `/posts/:id/like` | Attiva/disattiva like |
| `POST` | `/posts/:id/comments` | Aggiunge un commento |
| `POST` | `/users/:id/follow` | Attiva/disattiva follow |
| `PATCH` | `/me` | Aggiorna bio e avatar |
| `POST` | `/uploads` | Carica un'immagine (max 5 MB) |
| `GET` | `/realtime/seal` | Query sigillata per Neon Realtime |

Le mutazioni restituiscono lo snapshot aggiornato. Gli endpoint protetti richiedono
`Authorization: Bearer <JWT>`.

## Database

Lo schema vive nello schema PostgreSQL `nebula` e include utenti, post, commenti, like, follow e una
tabella `revision` aggiornata da trigger su ogni scrittura. La tabella di revisione permette a Neon
Realtime di notificare modifiche senza esporre query arbitrarie.

Per applicare schema e dati demo:

```bash
npm run db:setup
```

## Deploy

Il frontend viene pubblicato su GitHub Pages dal workflow in `.github/workflows/deploy.yml`, che a
ogni push su `main` esegue typecheck, build e pubblica `dist/`.

1. Crea il repository e pusha il progetto.
2. In **Settings → Pages** imposta **Source: GitHub Actions**.
3. Avvia il workflow da **Actions** oppure con un push su `main`.
4. La demo sarà su `https://<utente>.github.io/<repo>/`.

`vite.config.ts` usa `base: './'`, quindi il build funziona su project site, dominio custom o
sottocartella. Il manifest PWA usa `start_url` e `scope` relativi.

Per il backend, `neon.ts` definisce la function `api`, abilita Neon Auth e crea il bucket pubblico
`uploads`. Dopo il deploy configura `NEBULA_ALLOWED_ORIGINS` con gli origin autorizzati (separati da
virgola), ad esempio `http://localhost:5173` e il dominio GitHub Pages.

## PWA e offline

- Il service worker è attivo solo nel build di produzione, non in sviluppo.
- Vengono precachetati app shell, CSS, font, icone e immagini statiche.
- I dati non vengono salvati nel browser: restano su PostgreSQL e richiedono connessione.
- Con la rete assente la UI mostra un avviso; al ritorno online lo snapshot viene ricaricato.
