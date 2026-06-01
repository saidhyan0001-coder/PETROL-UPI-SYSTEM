const { Pool } = require('pg');
const connectionString = process.env.DATABASE_URL;

let pool = null;
if (connectionString) {
  pool = new Pool({ connectionString });
  pool.on('error', (err) => console.error('Postgres pool error', err));
}

async function getStations() {
  if (!pool) return [];
  const res = await pool.query('SELECT id, name, address, meta FROM stations');
  return res.rows;
}

async function getPrice(stationId, fuel) {
  if (!pool) return null;
  const res = await pool.query('SELECT price FROM prices WHERE station_id=$1 AND fuel_type=$2 ORDER BY updated_at DESC LIMIT 1', [stationId, fuel]);
  if (res.rows.length === 0) return null;
  return res.rows[0].price;
}

async function findDispenser(deviceId) {
  if (!pool) return null;
  const res = await pool.query('SELECT device_id, station_id, pump_number, fuel_type, status FROM dispensers WHERE device_id=$1', [deviceId]);
  return res.rows[0] || null;
}

async function registerDispenser(deviceId, stationId, pumpNumber, fuelType) {
  if (!pool) return null;
  const res = await pool.query(
    'INSERT INTO dispensers (device_id, station_id, pump_number, fuel_type, last_seen, status) VALUES ($1,$2,$3,$4,now(),$5) ON CONFLICT (device_id) DO UPDATE SET station_id = EXCLUDED.station_id, pump_number = EXCLUDED.pump_number, fuel_type = EXCLUDED.fuel_type, last_seen = now(), status = EXCLUDED.status RETURNING *',
    [deviceId, stationId, pumpNumber, fuelType, 'active']
  );
  return res.rows[0];
}

async function createVehicle(userId, registrationNumber, model, vehicleType) {
  if (!pool) return null;
  const res = await pool.query(
    'INSERT INTO vehicles (user_id, registration_number, model, vehicle_type) VALUES ($1,$2,$3,$4) ON CONFLICT (user_id, registration_number) DO UPDATE SET model = EXCLUDED.model, vehicle_type = EXCLUDED.vehicle_type RETURNING *',
    [userId, registrationNumber, model, vehicleType]
  );
  return res.rows[0];
}

async function createTransaction(tx) {
  if (!pool) return null;
  const res = await pool.query(
    'INSERT INTO transactions (id, station_id, dispenser_id, pump_number, vehicle_id, user_id, fuel_type, amount, quantity, payment_method, status, txn_ref, created_at, updated_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now(),now()) RETURNING *',
    [tx.id, tx.stationId, tx.dispenserId, tx.pumpNumber, tx.vehicleId, tx.userId, tx.fuelType, tx.amount, tx.quantity, tx.paymentMethod, tx.status, tx.txnRef]
  );
  return res.rows[0];
}

async function findDispenserByStationPump(stationId, pumpNumber) {
  if (!pool) return null;
  const res = await pool.query('SELECT device_id, station_id, pump_number, fuel_type FROM dispensers WHERE station_id=$1 AND pump_number=$2 LIMIT 1', [stationId, pumpNumber]);
  return res.rows[0] || null;
}

async function updateTransactionStatus(paymentId, status, txnRef) {
  if (!pool) return null;
  const res = await pool.query(
    'UPDATE transactions SET status=$1, txn_ref=$2, updated_at=now() WHERE id=$3 RETURNING *',
    [status, txnRef, paymentId]
  );
  return res.rows[0];
}

async function listTransactions(limit = 50) {
  if (!pool) return [];
  const res = await pool.query('SELECT * FROM transactions ORDER BY created_at DESC LIMIT $1', [limit]);
  return res.rows;
}

async function listUserTransactions(userId, limit = 50) {
  if (!pool) return [];
  const res = await pool.query('SELECT * FROM transactions WHERE user_id=$1 ORDER BY created_at DESC LIMIT $2', [userId, limit]);
  return res.rows;
}

async function createMandate(mandate) {
  if (!pool) return null;
  const res = await pool.query(
    'INSERT INTO user_mandates (id, user_id, status, approved_amount, expiry) VALUES ($1,$2,$3,$4,$5) RETURNING *',
    [mandate.id, mandate.userId, mandate.status, mandate.approvedAmount, mandate.expiry]
  );
  return res.rows[0];
}

async function listMandates(userId) {
  if (!pool) return [];
  const res = await pool.query('SELECT * FROM user_mandates WHERE user_id=$1 ORDER BY created_at DESC', [userId]);
  return res.rows;
}

module.exports = { getStations, getPrice, findDispenser, registerDispenser, createVehicle, createTransaction, updateTransactionStatus, listTransactions, listUserTransactions, createMandate, listMandates, pool };
