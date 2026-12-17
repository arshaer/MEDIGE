# MEDIGE 3.6 · release checklist

## Deployment decision

Hold production for owner approval. Preview branch ui/home-workspace-preview includes the main demo-map change in its ancestry, resolved with the live Knowledge Map. Confirm main is still an ancestor of the intended release SHA immediately before release. Never force-push main.

The project domain medige.vercel.app was verified in Vercel. At preflight the owner public key was scoped to the preview branch only. DATABASE_URL and the Blob store binding had shared environment scopes. Changes in that database, including test records, can therefore affect both environments. Keep old previews protected. Old main code contains automatic seeding and lacks the current session gate. Do not smoke-test that version with real materials or use it as an unprotected rollback target.

## Before the merge, after approval

1. Confirm a tested Neon restore point and the exact database and private Blob binding used by production. Compare deployment metadata without printing values. Check Blob read and write authorization, including OIDC if configured. Keep the existing private store and paths. No public links or re-upload.
2. On the existing MEDIGE Neon database, changes 33–36 are already installed. Inspect daily35.versions, daily35.edition, medige_passkey.rp, the enabled exams and the teacher role. Do not reapply the SQL or reset Prisma. For a separate target apply missing changes in order in transactions. Keep QA exams archived or excluded from the intended study catalog by owner decision. Do not delete history.
3. Set only MEDIGE_OWNER_PUBLIC_KEY for Production from the trusted owner public key. Verify its fingerprint locally. Never put owner.pem or a recovery signature into configuration. Confirm the Vercel system environment variables are enabled and NEXT_PUBLIC_VERCEL_ENV and VERCEL_ENV resolve to production on the production build. Leave MEDIGE_MCP_TOKEN unset. Protect old deployment URLs before going live.
4. Build the approved SHA as Production after configuration. Do not promote a preview-built client. The build pins the production RP to medige.vercel.app and the origin to https://medige.vercel.app. Hold the domain behind protection until checks pass. Confirm the branch, immutable deployment and domain mapping.
5. Without a MEDIGE cookie, check 401 for passkey management, daily, exam and private PDF requests. Verify health, database and aiInApp false. Confirm no course is opened by default. Check that a preview challenge and preview credential cannot establish a production session.

## Owner enrollment and acceptance

1. Keep the existing preview session and passkey. On the Mac open https://medige.vercel.app directly. Check the hostname before opening Recupero protetto. Select the local owner key only on the trusted Mac. Signing runs locally.
2. Within ten minutes open Sicurezza, name the new credential and select Aggiungi passkey. Save it in Apple Passwords. No biometric data, private key or session is copied between domains.
3. Keep the recovery session open. Test Accedi con Passkey in a second browser, log out there and sign back in. Restart that browser, confirm persistence and verify revocation with a spare credential. Confirm preview credentials remain usable separately.
4. On iPad use the same Apple Account with iCloud Passwords and Keychain sync enabled. Open the production URL in Safari, use Face ID or Touch ID, check the private PDF, then compare progress on Mac. Never transfer owner.pem. Test Safari and Chrome independently.
5. Verify the restricted professor identity, publish a test edition and check the same reader ID, source pages, progress, analytics and map. Remove temporary access grants if any. Record owner acceptance before retiring any preview access.

## Rollback

If verification fails, immediately keep the production domain protected or serve a maintenance response. Pause publishing and retain the working protected preview. Use a known protected production build with the same RP and compatible schema, or rebuild the reviewed release with corrected configuration. Never roll back to the unauthenticated seed handler. Leave the additive migrations and history in place. Recover a bad lesson by publishing a new verified correction from an earlier edition. Use database restoration only after reconciling intervening student activity.

## Professor operations

For every Neon run_sql and run_sql_transaction call set role_name to medige_teacher explicitly. Check SELECT current_user, session_user first. Both must be medige_teacher. If selection fails, stop and check role access. Omitting role_name can select the database owner. The existing administrative connector can still select other roles. This is operation-level role selection, not connector-wide privilege enforcement. Only explicitly enabled daily35 courses are in scope. Use the existing contract in daily35.md. No direct table writes.

For full Mastery use draft with text and a book object matching lib/mastery.ts. Provide title, intro, prereq, chapters, edges, visuals and questions. A chapter is [label, one-based PDF pages, heading, explanation, guided reasoning, figure explanation, common mistake]. Edges are zero-based pairs of chapter indices. Each visual is [kind, title, page, [[label, explanation], ...]]. Use path for general sequences. Structure and cycle use the existing specialized pineal anatomy and light/dark templates. Questions are [zero-based chapter, kind, prompt, model answer]. Include Richiamo and Orale or Scritto. Supply the same-exam private document ID and inclusive page bounds in the plan. Library-only text citations cannot open a PDF. Verify, then publish. Legacy text-only publications remain supported.

For corrections read the latest course revision, then use a new request key with daily35.apply and a command containing op correct, topic, current integer version, complete corrected book, text, reason and verification evidence. Use version 1 for legacy text. The database atomically validates, snapshots and updates the same lesson. Preserve chapter labels and question prompts where possible because older bookmarks and attempts match these strings. Each edition stores the historical syllabus and source page references. The source PDF remains unchanged. Read history with SELECT * FROM daily35.versions($1,$2) using exam ID and topic. To restore, send the former content as a fresh correction with the current version. Never overwrite audit rows.

Run node scripts/daily35.test.mjs for the scheduling regression. Use disposable PostgreSQL and a virtual authenticator for automated WebAuthn tests. Do not expire real challenges or register test credentials in the owner's database.
