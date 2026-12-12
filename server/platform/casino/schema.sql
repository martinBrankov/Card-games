CREATE TABLE IF NOT EXISTS rounds (
    id uuid PRIMARY KEY, operator text NOT NULL, player text NOT NULL, game text NOT NULL,
    reference text NOT NULL, stake bigint NOT NULL CHECK(stake>0),
    status text NOT NULL CHECK(status IN ('pending','open','rejected','closing','closed')),
    intent jsonb NOT NULL, provider text, created timestamptz NOT NULL DEFAULT now(),
    UNIQUE(operator,player,game,reference)
);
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
