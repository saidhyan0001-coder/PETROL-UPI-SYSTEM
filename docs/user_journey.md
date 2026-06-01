# FuelGo User Journey

## Step 1: Onboarding
- User installs FuelGo app.
- Creates account via email/password or social login.
- Links UPI account and sets up UPI Autopay.
- Registers one or more vehicles with registration numbers.

## Step 2: Prepare to Fuel
- User arrives at the station.
- Scans the dispenser QR code.
- App recognizes dispenser, fuel type, pump, and station.
- App shows live price and estimated cost.

## Step 3: Automatic Fuel & Pay
- User authorizes the transaction or uses UPI Autopay.
- Backend creates a pending transaction.
- When payment confirms via webhook, the dispenser unlocks.
- Fuel is dispensed and the exact amount is calculated.
- Digital receipt is generated automatically.

## Step 4: Post-Fuel Experience
- Transaction appears in fuel history.
- Monthly analytics show spending, mileage insights, and rewards.
- Users can download GST invoice and track fuel expense categories.
