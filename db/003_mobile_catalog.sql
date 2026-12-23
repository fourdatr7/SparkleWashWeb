ALTER TABLE services ADD COLUMN IF NOT EXISTS price_minor bigint CHECK (price_minor >= 0);
ALTER TABLE services ADD COLUMN IF NOT EXISTS currency char(3) NOT NULL DEFAULT 'INR';
ALTER TABLE services ADD COLUMN IF NOT EXISTS description text NOT NULL DEFAULT '';
