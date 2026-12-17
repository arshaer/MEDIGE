# MEDIGE

Piattaforma personale di studio per organizzare un programma d'esame, leggere materiale didattico completo e costruire continuità.

## V2

- Home con focus del giorno, timer sessione, percorso e ritmo settimanale
- Navigazione per Home, Exam Dashboard, Today, Study Reader, Roadmap, Plan e Progress
- Genetics come primo esame reale, con unità, lezioni, concetti, piano e review persistenti
- API server-side `GET/POST /api/medige` per dati, completamenti e sessioni
- Route `GET /api/health` con controllo della connessione PostgreSQL
- Schema Prisma/PostgreSQL e seed idempotente per Neon
- Nessuna API AI o tutor integrato nell'app: l'analisi dei materiali avviene esternamente

## Avvio locale

```bash
npm install
npm run dev
```

Apri `http://localhost:3000`.

## Dati e deploy

Imposta `DATABASE_URL` su Vercel e applica lo schema in `prisma/schema.prisma`. La prima richiesta a `/api/medige` crea in modo idempotente il percorso Genetics iniziale. Il database contiene solo i dati necessari a un singolo studente: esami, unità, lezioni, roadmap, piano, sessioni e review.

## Phase 3.1 — documenti e MCP

Documents può autorizzare una cartella locale dal browser compatibile, conservare il permission handle in IndexedDB, rilevare PDF ricorsivamente, calcolare SHA-256 e sincronizzare periodicamente mentre la pagina resta aperta.

Per il caricamento privato servono uno store Vercel Blob Private collegato al progetto e l’accesso Blob nell’ambiente Preview. Il codice usa client upload multipart per PDF grandi e non salva credenziali nel frontend.

Il server MCP autenticato è disponibile su `/api/mcp` e richiede `Authorization: Bearer <MEDIGE_MCP_TOKEN>`. Configura `MEDIGE_MCP_TOKEN` come variabile segreta nell’ambiente Preview. Poi, in ChatGPT web: Plugins → Add custom MCP server → endpoint HTTPS della preview → autenticazione Bearer. Il collegamento deve essere approvato dal tuo account/workspace; non è automatico per le normali conversazioni di progetto.

Tool MCP disponibili: `medige_list_documents`, `medige_get_document`, `medige_create_lesson`. Il writeback deve essere verificato con un PDF campione prima di processare Genetics.
