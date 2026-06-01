# FuelGo IoT Integration Architecture

## Goals
- Identify users and vehicles at the dispenser.
- Securely unlock pumps after payment confirmation.
- Collect dispenser telemetry and event logs.

## Device Registration
- Dispenser controllers call `POST /iot/register` with a shared secret.
- The backend stores `deviceId`, `stationId`, `pumpNumber`, and `fuelType`.

## Event Streaming
- Dispensers send events like `fuel_started`, `fuel_ended`, `quantity_reported`, `pump_status`.
- Events are logged in `iot_events`.

## Secure Pump Unlock
- After `payments/webhook` confirms a successful payment, the backend notifies the dispenser.
- In production, this should be done via MQTT or a secure WebSocket channel.

## Future Enhancements
- Add ANPR camera and RFID/NFC vehicle recognition.
- Support offline receipts and local edge authorization.
- Integrate with oil company station middleware and pump controllers.
