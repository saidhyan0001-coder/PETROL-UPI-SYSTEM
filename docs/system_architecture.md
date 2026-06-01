# FuelGo System Architecture

## Overview
FuelGo combines mobile fintech, station IoT, and backend services for automated fuel payments.

## Components
- Flutter mobile app: scans dispenser QR, registers vehicles, sets UPI Autopay, shows fuel history.
- Node.js + Express backend: station catalog, IoT device registration, transaction orchestration, webhook processing.
- PostgreSQL database: stations, dispensers, vehicles, mandates, transactions, telemetry.
- Firebase Auth: secure user authentication and session management.
- IoT gateway / dispenser controllers: register and send telemetry via REST/MQTT.

## Data Flow
1. User authenticates with FuelGo.
2. User scans dispenser QR or uses vehicle profile.
3. Mobile app requests station pricing and prepares payment.
4. Backend stores pending transaction and returns UPI link.
5. Payment status webhook updates transaction and unlocks pump.
6. Dispenser receives confirmation and fuel is dispensed.
7. Receipt and analytics are available in app and station dashboard.

## IoT Integration
- Dispenser devices register using a secure distributor secret.
- IoT events are logged to `iot_events`.
- Future integration can add MQTT, ANPR, RFID, NFC, and edge controllers.
