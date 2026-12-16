# MEDIGE

Piattaforma personale di studio per organizzare un programma d'esame, leggere materiale didattico completo e costruire continuità.

## V1

- Home con focus del giorno, timer sessione, percorso e ritmo settimanale
- Navigazione per Exam Dashboard, Study Reader, Knowledge Map, Study Plan, Progress e FAQ & note
- Dati demo locali per una prima esplorazione senza configurazione
- Route `GET /api/health` per la verifica del deploy
- Schema Prisma/PostgreSQL pronto per Neon
- Nessuna API AI o tutor integrato nell'app: l'analisi dei materiali avviene esternamente

## Avvio locale

```bash
npm install
npm run dev
```

Apri `http://localhost:3000`.

## Dati e deploy

Quando sarà disponibile un database Neon, copia `.env.example` in `.env.local`, imposta `DATABASE_URL` e applica lo schema Prisma. Il primo commit del repository GitHub deve esistere prima che Vercel possa eseguire il primo deploy.
