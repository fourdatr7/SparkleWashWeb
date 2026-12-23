-- Additive foundation for the customer and partner mobile applications.
-- Authorization, verified identity, and business transitions must be enforced by APIs.
CREATE TABLE IF NOT EXISTS customer_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id),
  full_name text NOT NULL CHECK (length(trim(full_name)) BETWEEN 1 AND 120),
  referral_code text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS make text;
ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS model text;
CREATE TABLE IF NOT EXISTS customer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id),
  label text NOT NULL, line1 text NOT NULL, locality text NOT NULL, city text NOT NULL,
  pincode text NOT NULL, location geography(POINT,4326), service_area_id uuid REFERENCES service_areas(id),
  is_active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_addresses_owner_idx ON customer_addresses(customer_id,id);
CREATE INDEX IF NOT EXISTS customer_addresses_location_gix ON customer_addresses USING gist(location);
CREATE TABLE IF NOT EXISTS subscription_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, description text NOT NULL DEFAULT '',
  service_area_id uuid REFERENCES service_areas(id), currency char(3) NOT NULL DEFAULT 'INR',
  price_minor bigint NOT NULL CHECK(price_minor >= 0), configuration jsonb NOT NULL DEFAULT '{}',
  active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id),
  vehicle_id uuid NOT NULL REFERENCES vehicles(id), address_id uuid NOT NULL REFERENCES customer_addresses(id),
  plan_id uuid NOT NULL REFERENCES subscription_plans(id), plan_snapshot jsonb NOT NULL,
  status text NOT NULL CHECK(status IN ('PENDING_PAYMENT','ACTIVE','PAUSED','CANCELLED','EXPIRED')),
  starts_at timestamptz, ends_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  CHECK(ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS subscriptions_customer_idx ON subscriptions(customer_id,created_at DESC);
CREATE TABLE IF NOT EXISTS subscription_pauses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subscription_id uuid NOT NULL REFERENCES subscriptions(id),
  period tstzrange NOT NULL CHECK(NOT isempty(period)), reason text, created_at timestamptz NOT NULL DEFAULT now(),
  EXCLUDE USING gist (subscription_id WITH =, period WITH &&)
);
-- Links are provisioned centrally; a partner ID supplied by a client is never proof of identity.
CREATE TABLE IF NOT EXISTS partner_accounts (
  user_id uuid PRIMARY KEY REFERENCES users(id), partner_id uuid NOT NULL UNIQUE REFERENCES partners(id),
  enabled boolean NOT NULL DEFAULT false, created_by uuid NOT NULL REFERENCES users(id), created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS customer_devices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users(id),
  platform text NOT NULL CHECK(platform IN ('IOS','ANDROID')), token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(), last_seen_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz
);
CREATE TABLE IF NOT EXISTS booking_ratings (
  booking_id uuid PRIMARY KEY REFERENCES bookings(id), customer_id uuid NOT NULL REFERENCES users(id),
  score smallint NOT NULL CHECK(score BETWEEN 1 AND 5), comment text CHECK(length(comment)<=1000), created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE media ADD COLUMN IF NOT EXISTS capture_angle text;
ALTER TABLE media ADD COLUMN IF NOT EXISTS uploaded_by_partner_id uuid REFERENCES partners(id);
CREATE TABLE IF NOT EXISTS partner_job_concerns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), booking_id uuid NOT NULL REFERENCES bookings(id),
  partner_id uuid NOT NULL REFERENCES partners(id), message text NOT NULL CHECK(length(message) BETWEEN 1 AND 2000),
  status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','IN_REVIEW','RESOLVED')),
  created_at timestamptz NOT NULL DEFAULT now(), resolved_at timestamptz
);
CREATE INDEX IF NOT EXISTS partner_job_concerns_partner_idx ON partner_job_concerns(partner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS training_modules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), title text NOT NULL, description text NOT NULL DEFAULT '',
  content_url text, duration_min integer NOT NULL CHECK(duration_min > 0), position integer NOT NULL DEFAULT 0, active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS partner_training_progress (
  partner_id uuid NOT NULL REFERENCES partners(id), module_id uuid NOT NULL REFERENCES training_modules(id),
  completed_at timestamptz, PRIMARY KEY(partner_id,module_id)
);
CREATE TABLE IF NOT EXISTS supply_products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, description text NOT NULL DEFAULT '',
  price_minor bigint CHECK(price_minor >= 0), currency char(3) NOT NULL DEFAULT 'INR', active boolean NOT NULL DEFAULT true
);
CREATE TABLE IF NOT EXISTS supply_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), partner_id uuid NOT NULL REFERENCES partners(id),
  status text NOT NULL DEFAULT 'PENDING' CHECK(status IN ('PENDING','APPROVED','REJECTED','FULFILLED','CANCELLED')),
  created_at timestamptz NOT NULL DEFAULT now(), reviewed_at timestamptz, reviewed_by uuid REFERENCES users(id), review_note text
);
CREATE INDEX IF NOT EXISTS supply_requests_partner_idx ON supply_requests(partner_id,created_at DESC);
CREATE TABLE IF NOT EXISTS supply_request_items (
  request_id uuid NOT NULL REFERENCES supply_requests(id), product_id uuid NOT NULL REFERENCES supply_products(id),
  quantity integer NOT NULL CHECK(quantity > 0 AND quantity <= 100), price_snapshot_minor bigint CHECK(price_snapshot_minor >= 0),
  PRIMARY KEY(request_id,product_id)
);
CREATE TABLE IF NOT EXISTS customer_wallet_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id),
  amount_minor bigint NOT NULL CHECK(amount_minor <> 0), currency char(3) NOT NULL DEFAULT 'INR',
  kind text NOT NULL, booking_id uuid REFERENCES bookings(id), idempotency_key text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS customer_wallet_owner_idx ON customer_wallet_entries(customer_id,created_at DESC);
CREATE TABLE IF NOT EXISTS support_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), customer_id uuid NOT NULL REFERENCES users(id), booking_id uuid REFERENCES bookings(id),
  subject text NOT NULL, message text NOT NULL, status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','IN_REVIEW','RESOLVED','CLOSED')),
  created_at timestamptz NOT NULL DEFAULT now()
);
-- Ensure subscriptions cannot reference a different customer's vehicle or address.
CREATE UNIQUE INDEX IF NOT EXISTS vehicles_id_customer_uidx ON vehicles(id,customer_id);
CREATE UNIQUE INDEX IF NOT EXISTS customer_addresses_id_customer_uidx ON customer_addresses(id,customer_id);
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='subscriptions_vehicle_owner_fk' AND conrelid='subscriptions'::regclass) THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_vehicle_owner_fk FOREIGN KEY(vehicle_id,customer_id) REFERENCES vehicles(id,customer_id);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='subscriptions_address_owner_fk' AND conrelid='subscriptions'::regclass) THEN
    ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_address_owner_fk FOREIGN KEY(address_id,customer_id) REFERENCES customer_addresses(id,customer_id);
  END IF;
END $$;
