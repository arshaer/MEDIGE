# MEDIGE · external professor contract v1

The professor works outside the web app. Use the existing Neon integration for MEDIGE only. Read the complete authorized sources through Library before planning. Never send PDF bytes, owner keys, connection strings or private Blob URLs in these commands. The app does not fetch Library files. It opens linked documents through the existing authenticated reader.

## Scope and bootstrap

The owner applies prisma/changes/35.sql once as a single transaction. Already applied on the MEDIGE preview database. Keep daily35 out of destructive schema resets. The web server uses the existing database owner connection. For each explicitly approved exam only, the owner runs the following once with a bound exam ID.

    INSERT INTO daily35.course(exam,enabled) VALUES ($1,true);

Disable with UPDATE daily35.course SET enabled=false WHERE exam=$1. This hides the adaptive layer while retaining its history. No other exam is implicitly enabled. Original plans, timers, notes and lessons remain separate. Use the adaptive exam date as the deadline and keep the original exam metadata aligned at setup. Do not copy original completions or timer minutes into adaptive progress without reconciliation.

medige_professor35 is a NOLOGIN group with schema usage and EXECUTE on read and apply only. An administrator may GRANT medige_professor35 TO a dedicated restricted login. Use a login without other inherited privileges and check PUBLIC grants before use. The role covers all enabled exams and may record progress and accept revisions. Do not grant the role to an unrelated account. The default owner connection is not restricted by this group. Phase 3.6 configured the dedicated medige_teacher login. Set role_name explicitly on every Neon call. See [the release checklist](release36.md) for the updated professor protocol. Audit rows are owner-readable in daily35.history (exam, request, rev, actor, stamp, command). Actor is the login, so shared logins cannot identify individual agents.

## Protocol

    SELECT daily35.read($1::text);
    SELECT daily35.apply($1::text,$2::text,$3::int,$4::jsonb);

Bind exam ID, unique operation key (1–120 chars, reserve student: for the web app), expected rev from read, and a single command. Read returns null for disabled or missing exams, otherwise rev, today (Europe/Rome), plan, lessons by topic, events and any proposal. The plan is absent until initialized. Store each key and the exact command before sending. Replaying a committed key with the same JSON returns its original revision. A different payload conflicts. On stale revision read again and reconcile before retrying. Each call locks the course, validates and commits state and audit together. Use a Neon transaction for multi-command batches with consecutive revisions. Maximum command size 2 MB of JSON text. Never issue direct table writes for teaching. SQL example for an already enabled, empty synthetic exam only:

    SELECT daily35.apply('example','plan-1',0,$json$
    {"op":"plan","plan":{"exam":"2027-01-03","days":[{"date":"2026-12-17","kind":"learn","minutes":100},{"date":"2026-12-18","kind":"learn","minutes":100},{"date":"2026-12-19","kind":"learn","minutes":100},{"date":"2026-12-20","kind":"learn","minutes":100},{"date":"2026-12-21","kind":"review","minutes":100},{"date":"2026-12-22","kind":"learn","minutes":100},{"date":"2026-12-23","kind":"learn","minutes":100},{"date":"2026-12-24","kind":"learn","minutes":100},{"date":"2026-12-25","kind":"learn","minutes":100},{"date":"2026-12-26","kind":"learn","minutes":100},{"date":"2026-12-27","kind":"learn","minutes":100},{"date":"2026-12-28","kind":"learn","minutes":100},{"date":"2026-12-29","kind":"learn","minutes":100},{"date":"2026-12-30","kind":"learn","minutes":100},{"date":"2026-12-31","kind":"learn","minutes":100},{"date":"2027-01-01","kind":"simulation","minutes":100},{"date":"2027-01-02","kind":"buffer","minutes":100}],"items":[{"id":"c0","path":["Laboratorio","Misure"],"title":"Le unità di misura","source":"Dispensa simulata · QA","from":1,"to":2,"needs":[],"tasks":[{"id":"t0","kind":"section","goal":"Distinguere grammi e milligrammi","date":"2026-12-17","minutes":100},{"id":"r0","kind":"review","goal":"Richiamare il fattore di conversione","date":"2026-12-21","minutes":20}]},{"id":"c1","path":["Laboratorio","Misure"],"title":"Conversioni e proporzioni","source":"Dispensa simulata · QA","from":3,"to":4,"needs":["c0"],"tasks":[{"id":"t1","kind":"objective","goal":"Convertire 2,5 g in mg","date":"2026-12-18","minutes":100}]},{"id":"c2","path":["Laboratorio","Misure"],"title":"Controllo dei risultati","source":"Dispensa simulata · QA","from":5,"to":6,"needs":["c1"],"tasks":[{"id":"t2","kind":"practice","goal":"Verificare il risultato con il calcolo inverso","date":"2026-12-19","minutes":100},{"id":"s0","kind":"simulation","goal":"Prova a tempo","date":"2027-01-01","minutes":80}]}]}}
    $json$::jsonb);

## Plan rules

The exam date is exclusive. Supply ISO dates and sorted unique available days with minutes 1–1440 and kind learn, review, simulation or buffer. Omitted days are unavailable. Each item represents one concept and future lesson. Supply a hierarchical path of labels, title, source filename, inclusive one-based PDF from/to, and optional doc ID of a private PDF with a known page count belonging to this exam. Without doc the citation is text-only. needs lists earlier item IDs in topological order. IDs start with a lowercase ASCII letter, then lowercase letters, digits, hyphens or underscores, at most 64 characters. Task IDs are unique course-wide. Each task contains id, precise goal, date, minutes and kind section, objective, practice, review or simulation. At least one learning task per topic. Use JSON numbers for all numeric inputs. No full lessons are required during planning.

## Commands after planning

Examples below are separate JSON payloads for apply. Send each with its own operation key. Do not publish until the explanation and page references have been checked. Use plain text, never executable HTML. Steps render as a sequence diagram.

    {"op":"draft","topic":"c0","text":"Una massa di 1 g equivale a 1000 mg.","steps":["1 g","× 1000","1000 mg"]}
    {"op":"verify","topic":"c0","evidence":"Checked against the approved source, page 1"}
    {"op":"publish","topic":"c0"}
    {"op":"progress","topic":"c0","task":"t0","percent":30,"actual":24}
    {"op":"assessment","topic":"c0","kind":"quiz","score":40,"evidence":"Incorrect conversion in question 2"}
    {"op":"weak","topic":"c0","active":true,"reason":"Factor of 1000"}
    {"op":"review","topic":"c0","id":"retry1","goal":"Recall the factor without prompts","minutes":10,"date":"2026-12-19"}
    {"op":"faq","topic":"c0","confirmed":true,"question":"Perché mille?","answer":"Un millesimo è una delle mille parti uguali."}

A draft replaces an unpublished version and resets verification. Published editions are immutable. Use the versioned correct command described in release36.md. FAQ requires explicit confirmation. Scores are integers 0–100, kinds quiz, review or simulation. A failed assessment below 60 flags weakness. The latest explicit weak event or assessment sets the flag. After a failed assessment add a review in the same transaction if needed. Reviews use distinct task IDs. Progress is an increasing absolute integer percent per task plus newly spent minutes, never cumulative time. Only published tasks can advance. Learning can be completed ahead of schedule, prerequisites must be complete, reviews cannot be recorded early, simulations require a simulation day.

For a proposed revision submit {"op":"propose","plan":...} with a complete plan and a new request key. Diff read().proposal against read().plan, obtain student agreement, then send {"op":"accept","proposal":"the-proposal-request-key"}. Consent is a procedural requirement. Existing topics, references, prerequisites, task identities, weights and protected simulation days must remain. Task dates and ordinary calendar capacity may change, and new topics or tasks may be added. Acceptance revalidates against the latest plan. Submit a replacement proposal to supersede an outdated one.

## Scheduling and measurement

lib/daily.ts is the deterministic projection of the contract. Run node scripts/daily35.test.mjs on Node 22.18+ for the synthetic scenarios. Today uses Rome time. The opening allocation excludes today's progress. Today’s percentage credits only work assigned at opening, weighted by minutes. Remaining capacity subtracts actual minutes logged today. Reviews due first, then overdue work, then scheduled work, with stable input order for ties. Split unfinished minutes into available slots. Prerequisites may be scheduled earlier on the same day. Simulation slots are exclusive. Review days take reviews only. Buffers absorb due work. Published learning can move forward after earlier work is done. Planned lessons reserve capacity even before publication. Unallocated required work remains visible. Revising the calendar can change the opening projection.

Coverage weights learning tasks only. Mastery displays the latest assessment per concept, with Mastered requiring completed learning, at least 85 and no active weakness. Review performance averages review assessments. Readiness is the latest score per concept weighted by learning minutes across the whole syllabus, with unassessed concepts contributing zero. It is absent until the first assessment and is not an exam pass probability. Active dashboards refresh on focus, manually and every 30 seconds. Draft and verified teaching text is withheld from the student API.
