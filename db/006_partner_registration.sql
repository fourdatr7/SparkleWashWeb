-- Existing partners have no reliable registration timestamp. Leave them NULL.
ALTER TABLE partners ADD COLUMN IF NOT EXISTS created_at timestamptz;
ALTER TABLE partners ALTER COLUMN created_at SET DEFAULT now();
CREATE INDEX IF NOT EXISTS partners_created_at_idx ON partners(created_at) WHERE created_at IS NOT NULL;
