# FuelGo — Fuel & Go Platform Prototype

FuelGo is a fintech + IoT platform for automated fueling payments. This repository contains:

- Node.js backend with Firebase Auth, dispenser registration, UPI Autopay stubs, and secure webhook processing.
- PostgreSQL schema for stations, dispensers, vehicles, mandates, transactions, and telemetry.
- Flutter mobile app with login, vehicle registration, QR scanning, UPI Autopay setup, and transaction history.
- Admin demo page for station monitoring and transaction inspection.
- Documentation for API, architecture, IoT integration, user journeys, roadmaps, and revenue.

## Setup

1. Install backend dependencies:

```
cd c:\Users\Dhyan\Downloads\PETROL-UPI-SYSTEM
npm install
```

2. Copy `.env.example` to `.env` and configure values.

   - Set `DATABASE_URL` to your PostgreSQL connection string.
   - Set `FIREBASE_SERVICE_ACCOUNT_JSON` to your Firebase service account JSON string, or set `GOOGLE_APPLICATION_CREDENTIALS`.
   - Optionally set `WEBHOOK_SECRET` and `DISPENSER_SECRET`.

3. Start server:

```
npm start
```

4. Run the Flutter app:

```
cd flutter-app
flutter pub get
flutter run
```

## Backend Endpoints

- `GET /health`
- `GET /stations`
- `POST /qr/parse`
- `GET /stations/:id/price/:fuel`
- `POST /payments/initiate`
- `POST /payments/webhook`
- `POST /vehicles`
- `GET /vehicles`
- `GET /my/transactions`
- `POST /mandates`
- `GET /mandates`
- `POST /iot/register`
- `POST /iot/events`
- `GET /admin/transactions`
- `GET /auth/status`

## Notes

- The app uses Firebase Auth for user authentication.
- UPI payment flows are mocked for prototype demonstration.
- IoT endpoints support dispenser registration and event streaming.

## Docs

See `docs/` for API documentation, architecture, roadmaps, and revenue projections.
