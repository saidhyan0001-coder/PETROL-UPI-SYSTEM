require('dotenv').config();
const http = require('http');
const express = require('express');
const path = require('path');
const bodyParser = require('body-parser');
const cors = require('cors');
const morgan = require('morgan');
const WebSocket = require('ws');
const admin = require('firebase-admin');
const { v4: uuidv4 } = require('uuid');
const app = express();
const PORT = process.env.PORT || 3000;
const server = http.createServer(app);
const wss = new WebSocket.Server({ server, path: '/iot/ws' });
const dispenserSockets = new Map();

app.use(cors());
app.use(morgan('dev'));
app.use(bodyParser.json());
app.use('/admin', express.static(path.join(__dirname, 'admin')));
app.get('/', (req, res) => res.redirect('/admin/index.html'));


let authEnabled = false;
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
  const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
  admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
  });
  authEnabled = true;
  console.log('Firebase Auth enabled via service account JSON.');
} else if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  admin.initializeApp();
  authEnabled = true;
  console.log('Firebase Auth enabled via GOOGLE_APPLICATION_CREDENTIALS.');
} else {
  console.warn('Firebase Auth disabled: no service account configuration found.');
}

function authMiddleware(req, res, next) {
  if (!authEnabled) return next();
  const authHeader = req.headers.authorization || req.headers.Authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid authorization header' });
  }
  const idToken = authHeader.split(' ')[1];
  admin.auth().verifyIdToken(idToken)
    .then((decodedToken) => {
      req.user = decodedToken;
      next();
    })
    .catch((err) => {
      console.error('Firebase token verification failed', err.message || err);
      res.status(401).json({ error: 'Unauthorized' });
    });
}

// Simple in-memory store for prototype (fallback)
const stations = {
  "station-1001": {
    id: 'station-1001',
    name: 'Demo Fuel Station #1',
    pumps: [1,2,3],
    prices: { petrol: 105.50, diesel: 90.25, cng: 70.0, ev: 12.5 }
  }
};

const transactions = {};
const WEBHOOK_SECRET = process.env.WEBHOOK_SECRET || 'fuelgo-secret';
const DISPENSER_SECRET = process.env.DISPENSER_SECRET || 'fuelgo-dispenser-key';

const db = require('./db/db');

function sendToDispenser(deviceId, payload) {
  const socket = dispenserSockets.get(deviceId);
  if (!socket || socket.readyState !== WebSocket.OPEN) return false;
  try {
    socket.send(JSON.stringify(payload));
    return true;
  } catch (err) {
    console.error('Dispenser send error', err.message || err);
    return false;
  }
}

async function unlockDispenser(dispenserId, stationId, pumpNumber) {
  if (dispenserId) {
    return sendToDispenser(dispenserId, { type: 'unlock', dispenserId, stationId, pumpNumber, timestamp: Date.now() });
  }
  if (stationId && pumpNumber) {
    const dispenser = await db.findDispenserByStationPump(stationId, pumpNumber);
    if (dispenser && dispenser.device_id) {
      return sendToDispenser(dispenser.device_id, { type: 'unlock', dispenserId: dispenser.device_id, stationId, pumpNumber, timestamp: Date.now() });
    }
  }
  return false;
}

wss.on('connection', (socket) => {
  socket.isAlive = true;
  socket.on('pong', () => { socket.isAlive = true; });

  socket.on('message', async (message) => {
    let data;
    try {
      data = JSON.parse(message.toString());
    } catch (err) {
      return socket.send(JSON.stringify({ error: 'invalid-json' }));
    }

    if (data.type === 'register') {
      if (data.secret !== DISPENSER_SECRET) {
        socket.send(JSON.stringify({ error: 'invalid secret' }));
        return socket.close();
      }
      if (!data.deviceId) {
        socket.send(JSON.stringify({ error: 'deviceId required' }));
        return socket.close();
      }
      dispenserSockets.set(data.deviceId, socket);
      socket.deviceId = data.deviceId;
      socket.send(JSON.stringify({ ok: true, message: 'dispenser registered', deviceId: data.deviceId }));
      console.log(`Dispenser ${data.deviceId} connected via WebSocket`);
      return;
    }

    socket.send(JSON.stringify({ error: 'unsupported message type' }));
  });

  socket.on('close', () => {
    if (socket.deviceId) {
      dispenserSockets.delete(socket.deviceId);
      console.log(`Dispenser ${socket.deviceId} disconnected`);
    }
  });
});

const interval = setInterval(() => {
  wss.clients.forEach((socket) => {
    if (socket.isAlive === false) return socket.terminate();
    socket.isAlive = false;
    socket.ping();
  });
}, 30000);

wss.on('close', () => clearInterval(interval));

app.get('/health', (req,res) => res.json({ ok: true, now: Date.now(), authEnabled, webhookProtection: !!process.env.WEBHOOK_SECRET }));

app.get('/stations', async (req,res) => {
  try {
    const stationList = await db.getStations();
    if (stationList && stationList.length > 0) return res.json(stationList);
  } catch (e) {
    console.error('DB get stations error', e.message || e);
  }
  res.json(Object.values(stations));
});

// Parse QR content (expected format: stationId|pump|fuelType or deviceId|stationId|pump|fuelType)
app.post('/qr/parse', async (req,res) => {
  const { qr } = req.body;
  if (!qr) return res.status(400).json({ error: 'missing qr' });
  const parts = qr.split('|');
  let deviceId = null;
  let stationId = null;
  let pump = null;
  let fuelType = null;

  if (parts.length === 4) {
    deviceId = parts[0];
    stationId = parts[1];
    pump = parts[2] ? Number(parts[2]) : null;
    fuelType = parts[3] || null;
  } else {
    stationId = parts[0];
    pump = parts[1] ? Number(parts[1]) : null;
    fuelType = parts[2] || null;
  }

  let dispenser = null;
  if (deviceId) {
    dispenser = await db.findDispenser(deviceId);
    if (dispenser) {
      stationId = dispenser.station_id;
      pump = dispenser.pump_number;
      fuelType = dispenser.fuel_type;
    }
  }

  const station = stations[stationId];
  if (!station) return res.status(404).json({ error: 'station not found' });
  res.json({ stationId, pump, fuelType, dispenser, station });
});

app.get('/stations/:id/price/:fuel', async (req,res) => {
  const { id, fuel } = req.params;
  try {
    const price = await db.getPrice(id, fuel);
    if (price != null) return res.json({ stationId: id, fuel, price: Number(price) });
  } catch (e) {
    console.error('DB price error', e.message || e);
  }
  const station = stations[id];
  if (!station) return res.status(404).json({ error: 'station not found' });
  const inPrice = station.prices[fuel];
  if (inPrice == null) return res.status(404).json({ error: 'fuel not available' });
  res.json({ stationId: id, fuel, price: inPrice });
});

app.post('/payments/initiate', authMiddleware, async (req,res) => {
  const { stationId, dispenserId, pumpNumber, vehicleId, fuelType, amount, quantity, paymentMethod } = req.body;
  if (!stationId || !fuelType || (!amount && !quantity)) {
    return res.status(400).json({ error: 'missing required fields' });
  }
  const id = uuidv4();
  const tx = {
    id,
    stationId,
    dispenserId: dispenserId || null,
    pumpNumber: pumpNumber || null,
    vehicleId: vehicleId || null,
    userId: req.user?.uid || null,
    fuelType,
    amount: amount || null,
    quantity: quantity || null,
    paymentMethod: paymentMethod || 'UPI Autopay',
    status: 'pending',
    txnRef: null
  };
  transactions[id] = tx;
  try {
    await db.createTransaction(tx);
  } catch (e) {
    console.error('DB create transaction error', e.message || e);
  }

  const upiMock = `upi://pay?pa=fuelgo@upi&pn=FuelGo&tr=${id}&am=${tx.amount||''}`;
  res.json({ paymentId: id, upiLink: upiMock, tx });
});

app.post('/vehicles', authMiddleware, async (req,res) => {
  const { registrationNumber, model, vehicleType } = req.body;
  if (!registrationNumber || !model || !vehicleType) {
    return res.status(400).json({ error: 'missing vehicle fields' });
  }
  const vehicle = await db.createVehicle(req.user.uid, registrationNumber, model, vehicleType);
  res.json({ vehicle });
});

app.get('/vehicles', authMiddleware, async (req,res) => {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  if (!db.pool) return res.status(500).json({ error: 'Database unavailable' });
  const result = await db.pool.query('SELECT * FROM vehicles WHERE user_id=$1', [userId]);
  res.json(result.rows);
});

app.get('/my/transactions', authMiddleware, async (req,res) => {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const transactions = await db.listUserTransactions(userId);
  res.json(transactions);
});

app.post('/mandates', authMiddleware, async (req,res) => {
  const { approvedAmount, expiry } = req.body;
  if (!approvedAmount || !expiry) return res.status(400).json({ error: 'missing mandate fields' });
  const mandate = await db.createMandate({
    id: uuidv4(),
    userId: req.user?.uid,
    status: 'active',
    approvedAmount,
    expiry
  });
  res.json({ mandate });
});

app.get('/mandates', authMiddleware, async (req,res) => {
  const userId = req.user?.uid;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  const mandates = await db.listMandates(userId);
  res.json(mandates);
});

app.post('/iot/register', async (req,res) => {
  const { deviceId, stationId, pumpNumber, fuelType, secret } = req.body;
  if (secret !== DISPENSER_SECRET) return res.status(401).json({ error: 'Invalid dispenser secret' });
  const dispenser = await db.registerDispenser(deviceId, stationId, pumpNumber, fuelType);
  res.json({ dispenser });
});

app.post('/iot/events', async (req,res) => {
  const { deviceId, eventType, payload, secret } = req.body;
  if (secret !== DISPENSER_SECRET) return res.status(401).json({ error: 'Invalid dispenser secret' });
  if (!deviceId || !eventType) return res.status(400).json({ error: 'missing fields' });
  if (db.pool) {
    await db.pool.query('INSERT INTO iot_events (dispenser_id, event_type, payload) VALUES ($1,$2,$3)', [deviceId, eventType, payload || {}]);
  }
  res.json({ ok: true, event: { deviceId, eventType, payload } });
});

app.get('/admin/transactions', authMiddleware, async (req,res) => {
  const rows = await db.listTransactions(100);
  res.json(rows);
});

app.post('/payments/webhook', async (req,res) => {
  const signature = req.headers['x-webhook-signature'];
  if (process.env.WEBHOOK_SECRET && signature !== WEBHOOK_SECRET) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }
  const { paymentId, status, txnRef } = req.body;
  const tx = transactions[paymentId];
  if (!tx) return res.status(404).json({ error: 'payment not found' });
  tx.status = status || 'success';
  tx.txnRef = txnRef || `NPCI-${Math.floor(Math.random()*1e6)}`;
  tx.updatedAt = Date.now();
  try {
    await db.updateTransactionStatus(paymentId, tx.status, tx.txnRef);
  } catch (e) {
    console.error('DB update transaction error', e.message || e);
  }

  const unlocked = await unlockDispenser(tx.dispenserId, tx.stationId, tx.pumpNumber);
  console.log(`Payment ${paymentId} ${tx.status} -> unlock ${unlocked ? 'sent' : 'pending'} for dispenser ${tx.dispenserId || `pump ${tx.pumpNumber} on ${tx.stationId}`}`);

  res.json({ ok: true, tx, unlockSent: unlocked });
});

app.post('/iot/unlock', authMiddleware, async (req,res) => {
  const { dispenserId, stationId, pumpNumber } = req.body;
  if (!dispenserId && (!stationId || !pumpNumber)) {
    return res.status(400).json({ error: 'Provide dispenserId or stationId and pumpNumber' });
  }
  const unlocked = await unlockDispenser(dispenserId, stationId, pumpNumber);
  res.json({ ok: true, unlockSent: unlocked, dispenserId, stationId, pumpNumber });
});

// Simple station list
app.post('/stations', authMiddleware, async (req,res) => {
  const { id, name, address, meta } = req.body;
  if (!id || !name) return res.status(400).json({ error: 'Station id and name required' });
  try {
    const result = await db.pool.query(
      'INSERT INTO stations (id,name,address,meta) VALUES ($1,$2,$3,$4) ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, address = EXCLUDED.address, meta = EXCLUDED.meta RETURNING *',
      [id, name, address || null, meta || null]
    );
    res.json(result.rows[0]);
  } catch (e) {
    console.error('DB station upsert error', e.message || e);
    res.status(500).json({ error: 'Station create failed' });
  }
});

app.post('/stations/:id/price', authMiddleware, async (req,res) => {
  const { id } = req.params;
  const { fuelType, price } = req.body;
  if (!fuelType || price == null) return res.status(400).json({ error: 'Missing price data' });
  try {
    const result = await db.pool.query(
      'INSERT INTO prices (station_id,fuel_type,price,updated_at) VALUES ($1,$2,$3,now()) ON CONFLICT (station_id,fuel_type) DO UPDATE SET price = EXCLUDED.price, updated_at = now() RETURNING *',
      [id, fuelType, price]
    );
    res.json(result.rows[0]);
  } catch (e) {
    console.error('DB price upsert error', e.message || e);
    res.status(500).json({ error: 'Price update failed' });
  }
});

app.get('/admin/metrics', authMiddleware, async (req,res) => {
  try {
    if (!db.pool) {
      const transactionStatuses = Object.values(transactions).reduce((acc, tx) => {
        acc[tx.status] = (acc[tx.status] || 0) + 1;
        return acc;
      }, {});
      const stationVolume = Object.values(transactions).reduce((acc, tx) => {
        acc[tx.stationId] = (acc[tx.stationId] || 0) + 1;
        return acc;
      }, {});
      return res.json({
        transactionStatuses: Object.entries(transactionStatuses).map(([status, count]) => ({ status, count })),
        stationVolume: Object.entries(stationVolume).map(([stationId, count]) => ({ station_id: stationId, count }))
      });
    }

    const counts = {};
    const rows = await db.pool.query('SELECT status, COUNT(*) FROM transactions GROUP BY status');
    counts.transactionStatuses = rows.rows;
    const stationCounts = await db.pool.query('SELECT station_id, COUNT(*) FROM transactions GROUP BY station_id');
    counts.stationVolume = stationCounts.rows;
    res.json(counts);
  } catch (e) {
    console.error('DB admin metrics error', e.message || e);
    res.status(500).json({ error: 'Metrics load failed' });
  }
});

app.get('/ai/insights/:userId', authMiddleware, async (req,res) => {
  const userId = req.params.userId;
  res.json({
    userId,
    predictedMonthlyFuel: 11250.0,
    abnormalConsumption: false,
    efficiencyTip: 'Reduce idling time and choose 95 RON where available.',
    rewardSuggestion: 'Use 5% cashback stations near your route.'
  });
});

app.get('/fleet/reports', authMiddleware, async (req,res) => {
  res.json({
    fleetCount: 12,
    monthlySpend: 238500.0,
    topVehicles: [
      { registration: 'MH12DE1433', spend: 45250.0 },
      { registration: 'DL9CWA1234', spend: 39100.0 }
    ],
    expenseByDepartment: [
      { department: 'Sales', amount: 121000.0 },
      { department: 'Operations', amount: 85000.0 }
    ]
  });
});

server.listen(PORT, () => console.log(`FuelGo backend running on http://localhost:${PORT}`));
