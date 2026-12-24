CREATE TABLE IF NOT EXISTS rounds (
    id uuid PRIMARY KEY, operator text NOT NULL, player text NOT NULL, game text NOT NULL,
    reference text NOT NULL, stake bigint NOT NULL CHECK(stake>0),
    status text NOT NULL,
    intent jsonb NOT NULL, provider text, created timestamptz NOT NULL DEFAULT now(),
    UNIQUE(operator,player,game,reference)
);
-- The game gave the bet up before it knew whether the stake was taken: it goes back as soon as the round opens.
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false;
ALTER TABLE rounds DROP CONSTRAINT IF EXISTS rounds_status_check;
ALTER TABLE rounds ADD CONSTRAINT rounds_status_check CHECK(status IN ('pending','open','rejected','closing','closed','cancelled'));
CREATE TABLE IF NOT EXISTS events (
    seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    round_id uuid NOT NULL REFERENCES rounds, kind text NOT NULL, details jsonb NOT NULL,
    at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS by_round ON events(round_id,seq);
CREATE INDEX IF NOT EXISTS unresolved ON rounds(created) WHERE status IN ('pending','closing');
CREATE OR REPLACE FUNCTION immutable_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Immutable event'; END $$;
CREATE OR REPLACE TRIGGER no_event_edits BEFORE UPDATE OR DELETE OR TRUNCATE ON events
    FOR EACH STATEMENT EXECUTE FUNCTION immutable_event();
