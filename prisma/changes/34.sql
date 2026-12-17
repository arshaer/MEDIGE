CREATE TABLE IF NOT EXISTS medige_passkey (
 id text PRIMARY KEY, label text NOT NULL, pub text NOT NULL,
 counter bigint NOT NULL, backed boolean NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), used timestamptz, revoked timestamptz
);
CREATE TABLE IF NOT EXISTS medige_session (
 id uuid PRIMARY KEY, digest text UNIQUE NOT NULL, origin text NOT NULL,
 credential text REFERENCES medige_passkey(id), device text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(), expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS medige_session_exp ON medige_session(expires);
CREATE TABLE IF NOT EXISTS medige_challenge (
 digest text PRIMARY KEY, challenge text NOT NULL, origin text NOT NULL,
 flow text NOT NULL, binding text NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS medige_challenge_exp ON medige_challenge(expires);
