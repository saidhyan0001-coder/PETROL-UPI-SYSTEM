import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View, SafeAreaView, ScrollView, Pressable, ActivityIndicator, Alert, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { MaterialIcons } from '@expo/vector-icons';
import { BarCodeScanner } from 'expo-barcode-scanner';
import Constants from 'expo-constants';

const manifest = Constants.manifest || Constants.expoConfig || {};
const defaultBackend = manifest.extra?.backendUrl || 'http://localhost:3000';
const screens = {
  HOME: 'home',
  SCAN: 'scan',
  VEHICLES: 'vehicles',
  MANDATE: 'mandate',
  HISTORY: 'history',
};

export default function App() {
  const [backend, setBackend] = useState(defaultBackend);
  const [screen, setScreen] = useState(screens.HOME);
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState('Ready');
  const [stations, setStations] = useState([]);

  const [hasPermission, setHasPermission] = useState(null);
  const [scanned, setScanned] = useState(false);
  const [scannerStatus, setScannerStatus] = useState('Ready to scan');

  const [qr, setQr] = useState('station-1001|1|petrol');
  const [stationId, setStationId] = useState('');
  const [pump, setPump] = useState('1');
  const [fuelType, setFuelType] = useState('petrol');
  const [price, setPrice] = useState('105.50');
  const [quantity, setQuantity] = useState('1');
  const [paidMessage, setPaidMessage] = useState('');

  const [vehicles, setVehicles] = useState([]);
  const [newRegistration, setNewRegistration] = useState('MH12DE1234');
  const [newModel, setNewModel] = useState('Sedan');
  const [newType, setNewType] = useState('Petrol');
  const [vehicleStatus, setVehicleStatus] = useState('');

  const [history, setHistory] = useState([]);
  const [historyStatus, setHistoryStatus] = useState('');

  const [mandateAmount, setMandateAmount] = useState('5000');
  const [mandateExpiry, setMandateExpiry] = useState('2026-12-31');
  const [mandateStatus, setMandateStatus] = useState('');

  useEffect(() => {
    if (screen === screens.HOME) {
      setPaidMessage('');
    }
    if (screen === screens.SCAN) {
      requestCameraPermission();
    }
  }, [screen]);

  const requestCameraPermission = async () => {
    try {
      // Support both API names across versions
      const req = BarCodeScanner.requestPermissionsAsync || BarCodeScanner.requestCameraPermissionsAsync;
      if (req) {
        const { status, granted } = await req();
        const ok = (status === 'granted') || (granted === true);
        setHasPermission(ok);
        setScannerStatus(ok ? 'Camera permission granted' : 'Camera permission denied');
      } else {
        // If API not present, assume unsupported
        setHasPermission(false);
        setScannerStatus('Camera permission unsupported');
      }
    } catch (e) {
      setHasPermission(false);
      setScannerStatus('Camera permission request failed');
    }
  };

  const handleBarCodeScanned = async ({ data }) => {
    setScanned(true);
    setQr(data);
    setScannerStatus(`Scanned QR: ${data}`);
    await parseQr(data);
  };

  const callBackend = async (path, method = 'GET', body) => {
    setLoading(true);
    setStatus('Connecting...');
    try {
      const res = await fetch(`${backend}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || JSON.stringify(data));
      return data;
    } catch (error) {
      throw new Error(error.message || 'Request failed');
    } finally {
      setLoading(false);
    }
  };

  const loadStations = async () => {
    try {
      const data = await callBackend('/stations');
      setStations(data);
      setStatus(`Loaded ${data.length} station(s)`);
    } catch (error) {
      setStatus(error.message);
    }
  };

  const parseQr = async (value) => {
    try {
      const payload = value ? { qr: value } : { qr };
      const data = await callBackend('/qr/parse', 'POST', payload);
      setStationId(data.stationId);
      setPump(String(data.pump || 1));
      setFuelType(data.fuelType || 'petrol');
      const priceInfo = await callBackend(`/stations/${data.stationId}/price/${data.fuelType}`);
      setPrice(String(priceInfo.price ?? 0));
      setStatus('QR parsed successfully');
    } catch (error) {
      setStatus(error.message);
    }
  };

  const payNow = async () => {
    try {
      setStatus('Initiating payment...');
      const data = await callBackend('/payments/initiate', 'POST', {
        stationId,
        pumpNumber: Number(pump),
        fuelType,
        quantity: Number(quantity),
        amount: Number((Number(price) * Number(quantity)).toFixed(2)),
        paymentMethod: 'UPI Autopay',
      });
      setStatus('Payment created. Confirming...');
      await callBackend('/payments/webhook', 'POST', { paymentId: data.paymentId, status: 'success' });
      const unlock = await callBackend('/iot/unlock', 'POST', { stationId, pumpNumber: Number(pump) });
      setPaidMessage(`Done! ${unlock.unlockSent ? 'Unlock request sent' : 'Unlock queued'}`);
      setStatus('Fuel station may now unlock the pump.');
    } catch (error) {
      setStatus(error.message);
    }
  };

  const loadHistory = async () => {
    try {
      setHistoryStatus('Loading...');
      const data = await callBackend('/my/transactions');
      setHistory(data);
      setHistoryStatus(data.length ? 'Loaded transactions' : 'No transactions yet');
    } catch (error) {
      setHistoryStatus(error.message);
    }
  };

  const createVehicle = async () => {
    try {
      setVehicleStatus('Saving vehicle...');
      await callBackend('/vehicles', 'POST', {
        registrationNumber: newRegistration,
        model: newModel,
        vehicleType: newType,
      });
      setVehicleStatus('Vehicle saved. Refreshing list...');
      loadVehicles();
    } catch (error) {
      setVehicleStatus(error.message);
    }
  };

  const loadVehicles = async () => {
    try {
      const data = await callBackend('/vehicles');
      setVehicles(data);
    } catch (error) {
      setVehicleStatus(error.message);
    }
  };

  const createMandate = async () => {
    try {
      setMandateStatus('Creating mandate...');
      await callBackend('/mandates', 'POST', { approvedAmount: Number(mandateAmount), expiry: mandateExpiry });
      setMandateStatus('UPI Autopay mandate created.');
    } catch (error) {
      setMandateStatus(error.message);
    }
  };

  const renderButton = (label, icon, action) => (
    <Pressable style={styles.actionButton} onPress={action}>
      <MaterialIcons name={icon} size={22} color="#fff" />
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );

  const renderHome = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title}>FuelGo Expo</Text>
      <Text style={styles.subtitle}>Your mobile fuel payments and dispenser unlock experience.</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Backend URL</Text>
        <TextInput
          value={backend}
          onChangeText={setBackend}
          style={styles.input}
          keyboardType="url"
          placeholder="http://localhost:3000"
          autoCapitalize="none"
        />
      </View>

      <View style={styles.cardRow}>
        {renderButton('Scan Pump', 'qr-code-scanner', () => setScreen(screens.SCAN))}
        {renderButton('Fuel History', 'history', () => { setScreen(screens.HISTORY); loadHistory(); })}
      </View>
      <View style={styles.cardRow}>
        {renderButton('My Vehicles', 'directions-car', () => { setScreen(screens.VEHICLES); loadVehicles(); })}
        {renderButton('UPI Autopay', 'payment', () => setScreen(screens.MANDATE))}
      </View>

      <View style={styles.statusCard}>
        <Text style={styles.cardTitle}>Status</Text>
        <Text style={styles.statusText}>{status}</Text>
      </View>
      <View style={[styles.statusCard, styles.lightCard]}>
        <Text style={styles.cardTitle}>Current backend</Text>
        <Text style={styles.statusText}>{backend}</Text>
      </View>
    </ScrollView>
  );

  const renderScan = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable style={styles.linkButton} onPress={() => setScreen(screens.HOME)}>
        <MaterialIcons name="arrow-back" size={20} color="#2b2d42" />
        <Text style={styles.linkText}>Back to Home</Text>
      </Pressable>
      <Text style={styles.title}>Pump Checkout</Text>
      <View style={styles.card}>
        <Text style={styles.label}>Scan the pump QR</Text>
        {Platform.OS === 'web' ? (
          <View style={{ padding: 12 }}>
            <Text style={styles.mutedText}>Barcode scanning is not supported on web. Use Expo Go on a mobile device.</Text>
          </View>
        ) : (
          <>
            <View style={styles.scannerContainer}>
              <BarCodeScanner
                onBarCodeScanned={scanned ? undefined : handleBarCodeScanned}
                style={styles.scanner}
              />
              <View style={styles.scannerOverlay}>
                <Text style={styles.scannerText}>{scannerStatus}</Text>
              </View>
            </View>
            <Text style={styles.mutedText}>
              {hasPermission === null
                ? 'Requesting camera permission...'
                : hasPermission === false
                  ? 'Camera access denied. Tap the button to request permission or enter QR manually.'
                  : 'Point your camera at the pump QR code.'}
            </Text>
            {hasPermission !== true && (
              <Pressable style={[styles.smallButton, { marginTop: 10 }]} onPress={requestCameraPermission}>
                <Text style={styles.smallButtonText}>Request Camera Permission</Text>
              </Pressable>
            )}
            {scanned && (
              <Pressable style={styles.smallButton} onPress={() => { setScanned(false); setScannerStatus('Ready to scan'); requestCameraPermission(); }}>
                <Text style={styles.smallButtonText}>Tap to scan again</Text>
              </Pressable>
            )}
          </>
        )}
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Or enter pump QR manually</Text>
        <TextInput value={qr} onChangeText={setQr} style={styles.input} placeholder="station-1001|1|petrol" />
        {renderButton('Parse QR', 'qr-code', parseQr)}
      </View>
      <View style={styles.card}>
        <Text style={styles.label}>Station</Text>
        <Text style={styles.detailText}>{stationId || '—'}</Text>
        <Text style={styles.label}>Pump</Text>
        <Text style={styles.detailText}>{pump}</Text>
        <Text style={styles.label}>Fuel</Text>
        <Text style={styles.detailText}>{fuelType}</Text>
        <Text style={styles.label}>Price / L</Text>
        <Text style={styles.detailText}>₹{price}</Text>
        <TextInput
          value={quantity}
          onChangeText={setQuantity}
          keyboardType="numeric"
          style={styles.input}
          placeholder="1"
        />
        {renderButton('Pay with UPI Autopay', 'payment', payNow)}
        {!!paidMessage && <Text style={styles.paidText}>{paidMessage}</Text>}
      </View>
    </ScrollView>
  );

  const renderVehicles = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable style={styles.linkButton} onPress={() => setScreen(screens.HOME)}>
        <MaterialIcons name="arrow-back" size={20} color="#2b2d42" />
        <Text style={styles.linkText}>Back to Home</Text>
      </Pressable>
      <Text style={styles.title}>My Vehicles</Text>
      <View style={styles.card}>
        <TextInput value={newRegistration} onChangeText={setNewRegistration} style={styles.input} placeholder="Registration" />
        <TextInput value={newModel} onChangeText={setNewModel} style={styles.input} placeholder="Model" />
        <TextInput value={newType} onChangeText={setNewType} style={styles.input} placeholder="Type" />
        {renderButton('Save Vehicle', 'save', createVehicle)}
        <Text style={styles.statusText}>{vehicleStatus}</Text>
      </View>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Saved vehicles</Text>
        {vehicles.length ? vehicles.map((vehicle, index) => (
          <View key={index} style={styles.itemRow}>
            <Text style={styles.detailText}>{vehicle.registration_number || vehicle.registrationNumber}</Text>
            <Text style={styles.mutedText}>{vehicle.model || ''} • {vehicle.vehicle_type || vehicle.vehicleType || ''}</Text>
          </View>
        )) : <Text style={styles.mutedText}>No vehicles available.</Text>}
      </View>
    </ScrollView>
  );

  const renderMandate = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable style={styles.linkButton} onPress={() => setScreen(screens.HOME)}>
        <MaterialIcons name="arrow-back" size={20} color="#2b2d42" />
        <Text style={styles.linkText}>Back to Home</Text>
      </Pressable>
      <Text style={styles.title}>UPI Autopay Mandate</Text>
      <View style={styles.card}>
        <TextInput value={mandateAmount} onChangeText={setMandateAmount} style={styles.input} placeholder="Approved amount" keyboardType="numeric" />
        <TextInput value={mandateExpiry} onChangeText={setMandateExpiry} style={styles.input} placeholder="Expiry date (YYYY-MM-DD)" />
        {renderButton('Create Mandate', 'payment', createMandate)}
        <Text style={styles.statusText}>{mandateStatus}</Text>
      </View>
    </ScrollView>
  );

  const renderHistory = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable style={styles.linkButton} onPress={() => setScreen(screens.HOME)}>
        <MaterialIcons name="arrow-back" size={20} color="#2b2d42" />
        <Text style={styles.linkText}>Back to Home</Text>
      </Pressable>
      <Text style={styles.title}>Transaction History</Text>
      <View style={styles.card}>
        <Text style={styles.statusText}>{historyStatus}</Text>
        {history.map((item) => (
          <View key={item.id || Math.random()} style={styles.transactionRow}>
            <Text style={styles.detailText}>₹{item.amount ?? '0.00'} • {item.fuel_type || item.fuelType}</Text>
            <Text style={styles.mutedText}>{item.status} • {new Date(item.created_at).toLocaleString()}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );

  const screenMap = {
    [screens.HOME]: renderHome,
    [screens.SCAN]: renderScan,
    [screens.VEHICLES]: renderVehicles,
    [screens.MANDATE]: renderMandate,
    [screens.HISTORY]: renderHistory,
  };

  return (
    <SafeAreaView style={styles.wrapper}>
      <StatusBar style="auto" />
      {screenMap[screen]()}
      {loading && (
        <View style={styles.loadingOverlay}>
          <ActivityIndicator size="large" color="#ffffff" />
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    backgroundColor: '#eef4ff',
  },
  content: {
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    fontSize: 32,
    fontWeight: '800',
    color: '#1b254b',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: '#4f5d7a',
    marginBottom: 20,
  },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 24,
    padding: 18,
    marginBottom: 16,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  cardRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  statusCard: {
    backgroundColor: '#2b6cb0',
    borderRadius: 20,
    padding: 18,
    marginBottom: 16,
  },
  lightCard: {
    backgroundColor: '#f8fafc',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1b254b',
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    color: '#6b7b99',
    marginBottom: 6,
  },
  input: {
    borderRadius: 14,
    backgroundColor: '#f6f8ff',
    padding: 14,
    marginBottom: 12,
    fontSize: 16,
    color: '#1f2937',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#4451d4',
    paddingVertical: 16,
    paddingHorizontal: 18,
    borderRadius: 18,
    marginRight: 8,
    minWidth: 150,
  },
  buttonText: {
    color: '#fff',
    fontWeight: '700',
    marginLeft: 8,
  },
  linkButton: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  linkText: {
    color: '#2b2d42',
    fontWeight: '600',
    marginLeft: 8,
  },
  statusText: {
    color: '#334155',
    fontSize: 14,
    lineHeight: 22,
  },
  detailText: {
    fontSize: 16,
    color: '#1f2937',
    marginBottom: 6,
  },
  mutedText: {
    color: '#6b7280',
    fontSize: 13,
  },
  paidText: {
    marginTop: 12,
    color: '#2d6a4f',
    fontWeight: '700',
  },
  scannerContainer: {
    width: '100%',
    height: 300,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: '#000',
    marginBottom: 12,
  },
  scanner: {
    flex: 1,
  },
  scannerOverlay: {
    position: 'absolute',
    bottom: 14,
    left: 14,
    right: 14,
    backgroundColor: 'rgba(0,0,0,0.4)',
    borderRadius: 14,
    padding: 10,
  },
  scannerText: {
    color: '#fff',
    fontSize: 14,
    textAlign: 'center',
  },
  smallButton: {
    marginTop: 8,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
  },
  smallButtonText: {
    color: '#1f2937',
    fontWeight: '700',
  },
  itemRow: {
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  transactionRow: {
    marginBottom: 14,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(30, 41, 59, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
