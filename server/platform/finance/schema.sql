CREATE TABLE IF NOT EXISTS routes (
    operator text PRIMARY KEY, provider text NOT NULL CHECK(provider IN ('internal','external')),
    enabled boolean NOT NULL, version int NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS route_history (
    change_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    operator text NOT NULL, provider text NOT NULL, enabled boolean NOT NULL,
    changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS accounts (
    account text PRIMARY KEY, balance bigint NOT NULL CHECK(balance >= 0),
    version bigint NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS wagers (
    id uuid PRIMARY KEY, operator text NOT NULL, player text NOT NULL, game text NOT NULL,
    provider text NOT NULL, stake bigint NOT NULL CHECK(stake>0),
    status text NOT NULL CHECK(status IN ('pending','open','rejected','win','loss','refund')),
    paid bigint, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS journal (
    reference text PRIMARY KEY, wager uuid REFERENCES wagers, source text NOT NULL, destination text NOT NULL,
    amount bigint NOT NULL CHECK(amount>0), currency text NOT NULL DEFAULT 'CHIP' CHECK(currency='CHIP'),
    balance_after bigint, external_ref text,
    created timestamptz NOT NULL DEFAULT clock_timestamp(), CHECK(source<>destination)
);
CREATE OR REPLACE VIEW postings AS
    SELECT reference, source account, -amount delta FROM journal
    UNION ALL SELECT reference, destination, amount FROM journal;
CREATE OR REPLACE FUNCTION immutable_record() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append only'; END $$;
CREATE OR REPLACE TRIGGER no_journal_edits BEFORE UPDATE OR DELETE OR TRUNCATE ON journal
    FOR EACH STATEMENT EXECUTE FUNCTION immutable_record();
CREATE INDEX IF NOT EXISTS journal_by_wager ON journal(wager);
CREATE INDEX IF NOT EXISTS wagers_by_player ON wagers(operator,player,created DESC);
CREATE TABLE IF NOT EXISTS remote_operations (
    reference text PRIMARY KEY, wager uuid NOT NULL REFERENCES wagers, request jsonb NOT NULL,
    response jsonb, created timestamptz DEFAULT now()
);
