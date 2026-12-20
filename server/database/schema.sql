CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS users (
  id text PRIMARY KEY,
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('family','ambulance','hospital','dispatcher','admin')),
  hospital_id text,
  ambulance_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hospitals (
  id text PRIMARY KEY,
  facility_name text NOT NULL,
  facility_type text,
  ownership text,
  address text,
  ward text,
  latitude double precision,
  longitude double precision,
  location geography(Point,4326),
  total_beds integer,
  contact text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hospital_live_status (
  id text PRIMARY KEY,
  hospital_id text NOT NULL UNIQUE REFERENCES hospitals(id) ON DELETE CASCADE,
  available_beds integer CHECK (available_beds >= 0),
  available_icu_beds integer CHECK (available_icu_beds >= 0),
  emergency_available boolean,
  acceptance_status text,
  last_updated timestamptz,
  updated_by text REFERENCES users(id)
);

CREATE TABLE IF NOT EXISTS ambulances (
  id text PRIMARY KEY,
  vehicle_number text NOT NULL UNIQUE,
  driver_id text REFERENCES users(id),
  status text NOT NULL DEFAULT 'Available',
  current_latitude double precision,
  current_longitude double precision,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS ambulance_locations (
  id text PRIMARY KEY,
  ambulance_id text NOT NULL REFERENCES ambulances(id) ON DELETE CASCADE,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS emergency_requests (
  id text PRIMARY KEY,
  emergency_type text NOT NULL,
  severity integer NOT NULL CHECK (severity BETWEEN 1 AND 5),
  patient_age integer CHECK (patient_age BETWEEN 0 AND 120),
  patient_notes text,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  status text NOT NULL DEFAULT 'Matching',
  ambulance_id text REFERENCES ambulances(id),
  hospital_id text REFERENCES hospitals(id),
  reported_by text REFERENCES users(id),
  contact_phone text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS hospital_requests (
  id text PRIMARY KEY,
  emergency_id text NOT NULL REFERENCES emergency_requests(id) ON DELETE CASCADE,
  hospital_id text NOT NULL REFERENCES hospitals(id),
  request_status text NOT NULL DEFAULT 'Pending',
  sent_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  decline_reason text,
  UNIQUE(emergency_id,hospital_id)
);

CREATE TABLE IF NOT EXISTS ambulance_trips (
  id text PRIMARY KEY,
  emergency_id text NOT NULL REFERENCES emergency_requests(id) ON DELETE CASCADE,
  hospital_id text REFERENCES hospitals(id),
  distance_km double precision,
  estimated_eta_minutes integer,
  actual_duration_minutes integer,
  trip_status text NOT NULL DEFAULT 'Created',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS notifications (
  id text PRIMARY KEY,
  user_id text REFERENCES users(id) ON DELETE CASCADE,
  emergency_id text REFERENCES emergency_requests(id) ON DELETE CASCADE,
  message text NOT NULL,
  read_status boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS hospitals_location_idx ON hospitals USING GIST(location);
CREATE INDEX IF NOT EXISTS emergency_created_idx ON emergency_requests(created_at);
CREATE INDEX IF NOT EXISTS hospital_request_status_idx ON hospital_requests(request_status);
