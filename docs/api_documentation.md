# FuelGo API Documentation

## Authentication
- `Authorization: Bearer <Firebase ID token>` required for protected user and admin endpoints.

## Public Endpoints
- `GET /health`
  - Returns service status and auth/webhook configuration.
- `GET /stations`
  - List all fuel stations.
- `POST /qr/parse`
  - Parse a dispenser QR string.
  - Request body: `{ "qr": "deviceId|stationId|pump|fuelType" }`
- `GET /stations/:id/price/:fuel`
  - Get live price for a fuel type.

## User Endpoints
- `POST /payments/initiate`
  - Start a FuelGo payment transaction.
  - Protected endpoint.
  - Request body: `{ "stationId", "dispenserId", "vehicleId", "fuelType", "amount", "quantity", "paymentMethod" }`
- `GET /vehicles`
  - Retrieve user's registered vehicles.
- `POST /vehicles`
  - Register a new vehicle.
  - Request body: `{ "registrationNumber", "model", "vehicleType" }`
- `GET /my/transactions`
  - Retrieve user's transaction history.
- `POST /mandates`
  - Create a UPI Autopay mandate.
  - Request body: `{ "approvedAmount", "expiry" }`
- `GET /mandates`
  - List active mandates.

## IoT / Dispenser Endpoints
- `POST /iot/register`
  - Register or update a dispenser device.
  - Request body: `{ "deviceId", "stationId", "pumpNumber", "fuelType", "secret" }`
- `POST /iot/events`
  - Send dispenser telemetry events.
  - Request body: `{ "deviceId", "eventType", "payload", "secret" }`
- `POST /iot/unlock`
  - Manually trigger a dispenser unlock via the backend.
  - Protected endpoint.
  - Request body: `{ "dispenserId"?, "stationId"?, "pumpNumber" }`
- WebSocket connection: `ws://<host>:<port>/iot/ws`
  - Send `{ "type": "register", "deviceId": "...", "secret": "..." }` to register.

## Admin Endpoints
- `GET /admin/transactions`
  - List recent station-wide transactions.
- `GET /auth/status`
  - Verify Firebase token and return user identity.

## Webhook
- `POST /payments/webhook`
  - Update transaction status after payment confirmation.
  - Protect with `X-Webhook-Signature` header matching `WEBHOOK_SECRET`.
