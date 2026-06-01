-- PostgreSQL schema for FuelPay prototype
CREATE TABLE IF NOT EXISTS stations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  meta JSONB
);

CREATE TABLE IF NOT EXISTS pumps (
  id SERIAL PRIMARY KEY,
  station_id TEXT REFERENCES stations(id),
  pump_number INTEGER,
  status TEXT DEFAULT 'idle'
);

CREATE TABLE IF NOT EXISTS prices (
  id SERIAL PRIMARY KEY,
  station_id TEXT REFERENCES stations(id),
  fuel_type TEXT,
  price NUMERIC(10,2),
  updated_at TIMESTAMP DEFAULT now(),
  UNIQUE (station_id, fuel_type)
);

CREATE TABLE IF NOT EXISTS dispensers (
  device_id TEXT PRIMARY KEY,
  station_id TEXT REFERENCES stations(id),
  pump_number INTEGER,
  fuel_type TEXT,
  last_seen TIMESTAMP DEFAULT now(),
  status TEXT DEFAULT 'idle'
);

CREATE TABLE IF NOT EXISTS vehicles (
  id SERIAL PRIMARY KEY,
  user_id TEXT,
  registration_number TEXT,
  model TEXT,
  vehicle_type TEXT,
  created_at TIMESTAMP DEFAULT now(),
  UNIQUE(user_id, registration_number)
);

CREATE TABLE IF NOT EXISTS user_mandates (
  id UUID PRIMARY KEY,
  user_id TEXT,
  status TEXT,
  approved_amount NUMERIC(12,2),
  expiry DATE,
  created_at TIMESTAMP DEFAULT now()
);

CREATE TABLE IF NOT EXISTS transactions (
  id UUID PRIMARY KEY,
  station_id TEXT REFERENCES stations(id),
  dispenser_id TEXT REFERENCES dispensers(device_id),
  pump_number INTEGER,
  vehicle_id INTEGER REFERENCES vehicles(id),
  user_id TEXT,
  fuel_type TEXT,
  amount NUMERIC(12,2),
  quantity NUMERIC(12,3),
  payment_method TEXT,
  status TEXT,
  txn_ref TEXT,
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

CREATE TABLE IF NOT EXISTS iot_events (
  id SERIAL PRIMARY KEY,
  dispenser_id TEXT REFERENCES dispensers(device_id),
  event_type TEXT,
  payload JSONB,
  created_at TIMESTAMP DEFAULT now()
);

-- Seed
INSERT INTO stations (id,name,address) VALUES ('station-1001','Demo Fuel Station #1','123 Demo Road') ON CONFLICT DO NOTHING;
INSERT INTO prices (station_id,fuel_type,price) VALUES ('station-1001','petrol',105.50) ON CONFLICT DO NOTHING;
INSERT INTO prices (station_id,fuel_type,price) VALUES ('station-1001','diesel',90.25) ON CONFLICT DO NOTHING;
INSERT INTO dispensers (device_id, station_id, pump_number, fuel_type) VALUES ('disp-1001','station-1001',1,'petrol') ON CONFLICT DO NOTHING;
INSERT INTO dispensers (device_id, station_id, pump_number, fuel_type) VALUES ('disp-1002','station-1001',2,'diesel') ON CONFLICT DO NOTHING;
