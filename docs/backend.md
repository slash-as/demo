# Nebula — Backend Neon

Documentazione sintetica del backend in `server/` e dello schema PostgreSQL in `db/`.
Per avvio, comandi e deploy del frontend vedi il [`README.md`](../README.md).

## Architettura

```
Browser (Vite/TypeScript)
   │  REST + JWT
   ▼
Nebula API (Hono su Neon Function)
   ├── Neon Auth: verifica del JWT
   ├── PostgreSQL: schema nebula
   ├── Object Storage: bucket uploads
   └── Neon Realtime: query di revisione
```

Il frontend carica uno snapshot completo da `GET /bootstrap`. Le mutazioni restituiscono uno snapshot
aggiornato, così il client non deve eseguire refresh aggiuntivi. Lo snapshot pubblico ha `me: null` e
non espone email, like o follow personali.

## Autenticazione

1. Il browser effettua login o registrazione tramite Neon Auth.
2. Il client recupera il JWT della sessione.
3. Ogni richiesta protetta invia `Authorization: Bearer <JWT>`.
4. `server/auth.ts` verifica il token e collega l'identità Neon all'utente nella tabella
   `nebula.users`.

Gli endpoint protetti restituiscono `401` se il token manca, è scaduto o non è valido.

## API

| Metodo | Endpoint | Auth | Descrizione |
| --- | --- | --- | --- |
| `GET` | `/` | No | Informazioni sull'API |
| `GET` | `/health` | No | Stato di database, auth, storage e realtime |
| `GET` | `/bootstrap` | Opzionale | Snapshot pubblico o autenticato |
| `GET` | `/realtime/seal` | Sì | Query sigillata per Neon Realtime |
| `POST` | `/posts` | Sì | Crea un post (max 280 caratteri) |
| `DELETE` | `/posts/:id` | Sì | Elimina un proprio post |
| `POST` | `/posts/:id/like` | Sì | Attiva/disattiva like |
| `POST` | `/posts/:id/comments` | Sì | Aggiunge un commento (max 240 caratteri) |
| `POST` | `/users/:id/follow` | Sì | Attiva/disattiva follow |
| `PATCH` | `/me` | Sì | Aggiorna bio (max 160) e avatar |
| `POST` | `/uploads` | Sì | Carica un'immagine, max 5 MB |

Le immagini accettate sono PNG, JPEG, WebP, GIF e AVIF. Gli upload vengono salvati su Object Storage
e restituiscono un URL pubblico.

## Database

Lo schema è in [`db/schema.sql`](../db/schema.sql); i dati demo in [`db/seed.sql`](../db/seed.sql).
Tutte le tabelle vivono nello schema `nebula` per non collidere con `neon_auth` e le tabelle di sistema.

Tabelle principali:

- `users`: profilo collegato all'identità Neon Auth.
- `posts`: contenuto testuale e media opzionale.
- `comments`: commenti associati a post e utenti.
- `likes`: chiave composta `(user_id, post_id)`.
- `follows`: chiave composta `(follower_id, followee_id)`.
- `revision`: riga unica aggiornata dai trigger su ogni scrittura.

I trigger su utenti, post, commenti, like e follow aggiornano `nebula.revision`. Neon Realtime può
sottoscrivere questa query senza esporre accesso SQL arbitrario al client. L'interfaccia attuale usa
gli snapshot restituiti dalle mutazioni e ricarica lo snapshot al ritorno online.

### Comandi

```bash
npm run db:setup    # schema + seed
npm run db:migrate  # solo schema
npm run db:seed     # solo seed
```

I comandi leggono `DATABASE_URL_UNPOOLED` (consigliato per il DDL) oppure `DATABASE_URL`.

## Configurazione Neon

`neon.ts` definisce:

- la function `api` con sorgente `server/index.ts`;
- Neon Auth abilitato;
- il bucket `uploads` con lettura pubblica.

Variabili principali del server:

| Variabile | Uso |
| --- | --- |
| `DATABASE_URL` | Connessione PostgreSQL dell'applicazione |
| `DATABASE_URL_UNPOOLED` | Connessione diretta per schema e migrazioni |
| `NEON_AUTH_BASE_URL` / `NEON_AUTH_JWKS_URL` | Verifica dei JWT Neon Auth |
| `NEON_REALTIME_URL` / `NEON_REALTIME_SECRET` | Realtime |
| `AWS_ACCESS_KEY_ID` / `AWS_SECRET_ACCESS_KEY` | Object Storage |
| `AWS_ENDPOINT_URL_S3` / `AWS_REGION` | Endpoint e regione Object Storage |
| `NEBULA_ALLOWED_ORIGINS` | Origin CORS autorizzati, separati da virgola |

Per il deploy della function:

```bash
neon deploy --env .env.local
```

Non committare `.env.local` né altri file contenenti segreti.
