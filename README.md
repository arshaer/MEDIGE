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
