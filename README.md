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

MEDIGE non accede alla cartella locale del Mac e non esegue monitoraggio o sincronizzazione browser. Il flusso previsto è: cartella locale → task ChatGPT/Work autorizzato → analisi del documento → Blob privato + Neon → MEDIGE.

In ChatGPT desktop, apri un nuovo task Work, apri la cartella che contiene il PDF e concedi l’accesso solo per quel task. Chiedi esplicitamente di processare il documento. L’app desktop può lavorare sui file locali quando la cartella viene aperta e autorizzata; il progetto ChatGPT web da solo non eredita automaticamente questo accesso.

Il server MCP autenticato è disponibile su `/api/mcp` e richiede `Authorization: Bearer <MEDIGE_MCP_TOKEN>`. Configura `MEDIGE_MCP_TOKEN` come variabile segreta nell’ambiente Preview. Le connessioni custom MCP dipendono dal piano e dai permessi del workspace; per un server remoto usa l’endpoint HTTPS della preview, mentre un server locale richiede un Secure MCP Tunnel.

Tool MCP disponibili: `medige_list_documents`, `medige_get_document`, `medige_create_lesson`. Il writeback e la lettura del PDF originale devono essere verificati con un PDF campione prima di processare Genetics.
