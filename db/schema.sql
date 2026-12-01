CREATE TABLE IF NOT EXISTS sites (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS accounts (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id integer NOT NULL REFERENCES sites,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('resident', 'concierge', 'manager')),
  unit text,
  active boolean NOT NULL DEFAULT true,
  CHECK (role <> 'resident' OR (unit IS NOT NULL AND length(unit) > 0)),
  UNIQUE (site_id, id)
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash text PRIMARY KEY,
  account_id integer NOT NULL REFERENCES accounts ON DELETE CASCADE,
  expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions (expires_at);

CREATE TABLE IF NOT EXISTS login_limits (
  bucket text PRIMARY KEY,
  started_at timestamptz NOT NULL DEFAULT now(),
  attempts integer NOT NULL CHECK (attempts > 0)
);

CREATE TABLE IF NOT EXISTS visits (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id integer NOT NULL,
  resident_id integer NOT NULL,
  guest text NOT NULL,
  code text NOT NULL UNIQUE,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  revoked_at timestamptz,
  arrived_at timestamptz,
  departed_at timestamptz,
  arrived_by integer,
  departed_by integer,
  FOREIGN KEY (site_id, resident_id) REFERENCES accounts (site_id, id),
  FOREIGN KEY (site_id, arrived_by) REFERENCES accounts (site_id, id),
  FOREIGN KEY (site_id, departed_by) REFERENCES accounts (site_id, id),
  CHECK (ends_at > starts_at),
  CHECK (departed_at IS NULL OR arrived_at IS NOT NULL)
);

CREATE TABLE IF NOT EXISTS notices (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id integer NOT NULL,
  author_id integer NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  published_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (site_id, author_id) REFERENCES accounts (site_id, id)
);

CREATE TABLE IF NOT EXISTS requests (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id integer NOT NULL,
  resident_id integer NOT NULL,
  title text NOT NULL,
  detail text NOT NULL,
  status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In progress', 'Resolved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (site_id, resident_id) REFERENCES accounts (site_id, id)
);

CREATE TABLE IF NOT EXISTS facilities (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id integer NOT NULL REFERENCES sites,
  name text NOT NULL,
  UNIQUE (site_id, id),
  UNIQUE (site_id, name)
);

CREATE TABLE IF NOT EXISTS bookings (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id integer NOT NULL,
  facility_id integer NOT NULL,
  resident_id integer NOT NULL,
  starts_at timestamptz NOT NULL,
  cancelled_at timestamptz,
  FOREIGN KEY (site_id, facility_id) REFERENCES facilities (site_id, id),
  FOREIGN KEY (site_id, resident_id) REFERENCES accounts (site_id, id)
);
CREATE UNIQUE INDEX IF NOT EXISTS bookings_active_slot ON bookings (site_id, facility_id, starts_at) WHERE cancelled_at IS NULL;

CREATE TABLE IF NOT EXISTS directory (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  site_id integer NOT NULL REFERENCES sites,
  name text NOT NULL,
  phone text NOT NULL,
  UNIQUE (site_id, name)
);
