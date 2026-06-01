import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:qr_code_scanner/qr_code_scanner.dart';
import 'package:http/http.dart' as http;
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'firebase_options.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp(options: DefaultFirebaseOptions.currentPlatform);
  runApp(const FuelGoApp());
}

class FuelGoApp extends StatelessWidget {
  const FuelGoApp({super.key});
  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'FuelGo',
      theme: ThemeData.light(),
      darkTheme: ThemeData.dark(),
      home: const AuthGate(),
    );
  }
}

class AuthGate extends StatelessWidget {
  const AuthGate({super.key});
  @override
  Widget build(BuildContext context) {
    return StreamBuilder<User?>(
      stream: FirebaseAuth.instance.authStateChanges(),
      builder: (context, snapshot) {
        if (snapshot.connectionState == ConnectionState.waiting) {
          return const Scaffold(body: Center(child: CircularProgressIndicator()));
        }
        if (snapshot.hasData) {
          return HomePage(user: snapshot.data!);
        }
        return const LoginPage();
      },
    );
  }
}

class LoginPage extends StatefulWidget {
  const LoginPage({super.key});
  @override
  State<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends State<LoginPage> {
  final emailCtrl = TextEditingController(text: 'user@example.com');
  final passCtrl = TextEditingController(text: 'password123');
  String message = '';

  Future<void> signIn() async {
    try {
      await FirebaseAuth.instance.signInWithEmailAndPassword(
        email: emailCtrl.text.trim(),
        password: passCtrl.text,
      );
    } catch (e) {
      setState(() => message = 'Sign in failed: $e');
    }
  }

  Future<void> register() async {
    try {
      await FirebaseAuth.instance.createUserWithEmailAndPassword(
        email: emailCtrl.text.trim(),
        password: passCtrl.text,
      );
      setState(() => message = 'Account created! Sign in now.');
    } catch (e) {
      setState(() => message = 'Registration failed: $e');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('FuelGo Login')),
      body: Padding(
        padding: const EdgeInsets.all(20.0),
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          TextField(controller: emailCtrl, decoration: const InputDecoration(labelText: 'Email')),
          const SizedBox(height: 12),
          TextField(controller: passCtrl, obscureText: true, decoration: const InputDecoration(labelText: 'Password')),
          const SizedBox(height: 24),
          ElevatedButton(onPressed: signIn, child: const Text('Sign in')),
          const SizedBox(height: 12),
          TextButton(onPressed: register, child: const Text('Create account')),
          const SizedBox(height: 20),
          Text(message, style: const TextStyle(color: Colors.red)),
        ]),
      ),
    );
  }
}

class HomePage extends StatefulWidget {
  final User user;
  const HomePage({required this.user, super.key});
  @override
  State<HomePage> createState() => _HomePageState();
}

class _HomePageState extends State<HomePage> {
  final String backend = 'http://localhost:3000';
  String status = 'Ready';

  Future<String?> getToken() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return null;
    return await user.getIdToken();
  }

  void scanPump() async {
    final code = await Navigator.push(context, MaterialPageRoute(builder: (_) => const QRScanPage()));
    if (code != null) {
      await handleQR(code as String);
    }
  }

  Future<void> handleQR(String code) async {
    setState(() { status = 'Parsing QR...'; });
    final token = await getToken();
    final res = await http.post(
      Uri.parse('$backend/qr/parse'),
      body: jsonEncode({'qr': code}),
      headers: {'Content-Type':'application/json', if (token != null) 'Authorization': 'Bearer $token'},
    );
    if (res.statusCode != 200) {
      setState((){ status = 'Station not found'; });
      return;
    }
    final body = jsonDecode(res.body);
    final stationId = body['stationId'];
    final pump = body['pump'] ?? 0;
    final fuelType = body['fuelType'] ?? 'petrol';
    setState((){ status = 'Fetching price...'; });
    final p = await http.get(Uri.parse('$backend/stations/$stationId/price/$fuelType'));
    double price = 0.0;
    if (p.statusCode == 200) {
      final pb = jsonDecode(p.body);
      price = (pb['price'] as num).toDouble();
    }
    showModalBottomSheet(context: context, builder: (_) => PaymentSheet(backend: backend, stationId: stationId, pump: pump, fuelType: fuelType, price: price, token: token));
    setState((){ status = 'Ready'; });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('FuelGo'),
        actions: [
          IconButton(onPressed: () => FirebaseAuth.instance.signOut(), icon: const Icon(Icons.logout)),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Welcome, ${widget.user.email ?? widget.user.uid}', style: const TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
          const SizedBox(height: 12),
          ElevatedButton.icon(onPressed: scanPump, icon: const Icon(Icons.local_gas_station), label: const Text('Scan Pump QR')),
          const SizedBox(height: 12),
          ElevatedButton.icon(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const RegisterVehiclePage())), icon: const Icon(Icons.directions_car), label: const Text('Register Vehicle')),
          const SizedBox(height: 12),
          ElevatedButton.icon(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const VehiclesPage())), icon: const Icon(Icons.car_rental), label: const Text('My Vehicles')),
          const SizedBox(height: 12),
          ElevatedButton.icon(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const MandatePage())), icon: const Icon(Icons.payment), label: const Text('Setup UPI Autopay')),
          const SizedBox(height: 12),
          ElevatedButton.icon(onPressed: () => Navigator.push(context, MaterialPageRoute(builder: (_) => const TransactionHistoryPage())), icon: const Icon(Icons.receipt_long), label: const Text('Fuel History')),
          const SizedBox(height: 20),
          Text('Status: $status'),
        ]),
      ),
    );
  }
}

class RegisterVehiclePage extends StatefulWidget {
  const RegisterVehiclePage({super.key});
  @override
  State<RegisterVehiclePage> createState() => _RegisterVehiclePageState();
}

class _RegisterVehiclePageState extends State<RegisterVehiclePage> {
  final regCtrl = TextEditingController();
  final modelCtrl = TextEditingController();
  final typeCtrl = TextEditingController();
  String message = '';

  Future<String?> getToken() async {
    final user = FirebaseAuth.instance.currentUser;
    if (user == null) return null;
    return await user.getIdToken();
  }

  Future<void> registerVehicle() async {
    final token = await getToken();
    final res = await http.post(Uri.parse('http://localhost:3000/vehicles'),
      headers: {'Content-Type': 'application/json', if (token != null) 'Authorization': 'Bearer $token'},
      body: jsonEncode({
        'registrationNumber': regCtrl.text,
        'model': modelCtrl.text,
        'vehicleType': typeCtrl.text,
      }),
    );
    if (res.statusCode == 200) {
      setState(() => message = 'Vehicle registered successfully');
    } else {
      setState(() => message = 'Vehicle registration failed');
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Register Vehicle')),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(children: [
          TextField(controller: regCtrl, decoration: const InputDecoration(labelText: 'Registration Number')),
          const SizedBox(height: 12),
          TextField(controller: modelCtrl, decoration: const InputDecoration(labelText: 'Model')),
          const SizedBox(height: 12),
          TextField(controller: typeCtrl, decoration: const InputDecoration(labelText: 'Vehicle Type')),
          const SizedBox(height: 20),
          ElevatedButton(onPressed: registerVehicle, child: const Text('Save Vehicle')),
          const SizedBox(height: 16),
          Text(message, style: const TextStyle(color: Colors.green)),
        ]),
      ),
    );
  }
}

class VehiclesPage extends StatefulWidget {
  const VehiclesPage({super.key});
  @override
  State<VehiclesPage> createState() => _VehiclesPageState();
}

class _VehiclesPageState extends State<VehiclesPage> {
  List vehicles = [];
  String status = 'Loading...';

  Future<void> loadVehicles() async {
    final token = await FirebaseAuth.instance.currentUser?.getIdToken();
    final res = await http.get(Uri.parse('http://localhost:3000/vehicles'), headers: {'Authorization': 'Bearer $token'});
    if (res.statusCode == 200) {
      setState(() { vehicles = jsonDecode(res.body); status = 'Loaded'; });
    } else {
      setState(() { status = 'Failed to load vehicles'; });
    }
  }

  @override
  void initState() {
    super.initState();
    loadVehicles();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('My Vehicles')),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: vehicles.isEmpty
            ? Center(child: Text(status))
            : ListView.builder(
                itemCount: vehicles.length,
                itemBuilder: (context, index) {
                  final item = vehicles[index];
                  return ListTile(
                    title: Text(item['registration_number'] ?? 'Unknown'),
                    subtitle: Text('${item['model'] ?? ''} • ${item['vehicle_type'] ?? ''}'),
                  );
                },
              ),
      ),
    );
  }
}

class MandatePage extends StatefulWidget {
  const MandatePage({super.key});
  @override
  State<MandatePage> createState() => _MandatePageState();
}

class _MandatePageState extends State<MandatePage> {
  final amountCtrl = TextEditingController(text: '5000');
  final expiryCtrl = TextEditingController(text: '2026-12-31');
  String status = '';

  Future<void> createMandate() async {
    final token = await FirebaseAuth.instance.currentUser?.getIdToken();
    final res = await http.post(Uri.parse('http://localhost:3000/mandates'),
      headers: {'Authorization': 'Bearer $token', 'Content-Type': 'application/json'},
      body: jsonEncode({'approvedAmount': double.tryParse(amountCtrl.text), 'expiry': expiryCtrl.text}),
    );
    if (res.statusCode == 200) {
      setState(() { status = 'UPI Autopay mandate created.'; });
    } else {
      setState(() { status = 'Failed to create mandate.'; });
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('UPI Autopay Setup')),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: Column(children: [
          TextField(controller: amountCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Pre-approved amount')),
          const SizedBox(height: 12),
          TextField(controller: expiryCtrl, decoration: const InputDecoration(labelText: 'Expiry date (YYYY-MM-DD)')),
          const SizedBox(height: 20),
          ElevatedButton(onPressed: createMandate, child: const Text('Create Mandate')),
          const SizedBox(height: 16),
          Text(status, style: const TextStyle(color: Colors.green)),
        ]),
      ),
    );
  }
}

class TransactionHistoryPage extends StatefulWidget {
  const TransactionHistoryPage({super.key});
  @override
  State<TransactionHistoryPage> createState() => _TransactionHistoryPageState();
}

class _TransactionHistoryPageState extends State<TransactionHistoryPage> {
  List history = [];
  String status = 'Loading...';

  Future<void> loadHistory() async {
    final token = await FirebaseAuth.instance.currentUser?.getIdToken();
    final res = await http.get(Uri.parse('http://localhost:3000/my/transactions'), headers: {'Authorization': 'Bearer $token'});
    if (res.statusCode == 200) {
      setState(() { history = jsonDecode(res.body); status = history.isEmpty ? 'No transactions yet.' : 'Loaded'; });
    } else {
      setState(() { status = 'Failed to load history'; });
    }
  }

  @override
  void initState() {
    super.initState();
    loadHistory();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Fuel History')),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: history.isEmpty
            ? Center(child: Text(status))
            : ListView.builder(
                itemCount: history.length,
                itemBuilder: (context, index) {
                  final item = history[index];
                  return ListTile(
                    title: Text('₹${item['amount'] ?? 0} • ${item['fuel_type'] ?? ''}'),
                    subtitle: Text('${item['created_at'] ?? ''} • ${item['status'] ?? ''}'),
                  );
                },
              ),
      ),
    );
  }
}

class QRScanPage extends StatefulWidget {
  const QRScanPage({super.key});
  @override
  State<QRScanPage> createState() => _QRScanPageState();
}

class _QRScanPageState extends State<QRScanPage> {
  final GlobalKey qrKey = GlobalKey(debugLabel: 'QR');
  QRViewController? controller;

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Scan Pump QR')),
      body: QRView(key: qrKey, onQRViewCreated: _onQRViewCreated),
    );
  }

  void _onQRViewCreated(QRViewController c) {
    controller = c;
    c.scannedDataStream.listen((event) {
      controller?.pauseCamera();
      Navigator.pop(context, event.code);
    });
  }

  @override
  void dispose() {
    controller?.dispose();
    super.dispose();
  }
}

class PaymentSheet extends StatefulWidget {
  final String backend;
  final String stationId;
  final int pump;
  final String fuelType;
  final double price;
  final String? token;
  const PaymentSheet({required this.backend, required this.stationId, required this.pump, required this.fuelType, required this.price, required this.token, super.key});
  @override
  State<PaymentSheet> createState() => _PaymentSheetState();
}

class _PaymentSheetState extends State<PaymentSheet> {
  final qtyCtrl = TextEditingController(text: '1');
  String msg = '';

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(16.0),
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        Text('Station: ${widget.stationId}'),
        Text('Pump: ${widget.pump}  Fuel: ${widget.fuelType}'),
        const SizedBox(height:8),
        Text('Price per unit: ₹${widget.price.toStringAsFixed(2)}'),
        const SizedBox(height:8),
        TextField(controller: qtyCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Quantity (litres)')),
        const SizedBox(height:12),
        ElevatedButton(onPressed: () async {
          final q = double.tryParse(qtyCtrl.text) ?? 0.0;
          if (q <= 0) {
            setState(() { msg = 'Enter a valid quantity'; });
            return;
          }
          final amount = (q * widget.price).toStringAsFixed(2);
          setState((){ msg = 'Initiating payment...'; });
          final res = await http.post(Uri.parse('${widget.backend}/payments/initiate'), body: jsonEncode({
            'stationId': widget.stationId,
            'pumpNumber': widget.pump,
            'fuelType': widget.fuelType,
            'quantity': q,
            'amount': amount,
            'paymentMethod': 'UPI Autopay'
          }), headers: {'Content-Type':'application/json', if (widget.token != null) 'Authorization': 'Bearer ${widget.token}'});
          if (res.statusCode == 200) {
            final b = jsonDecode(res.body);
            setState((){ msg = 'Payment created: ${b['paymentId']}'; });
            await Future.delayed(const Duration(seconds:2));
            final webhook = await http.post(Uri.parse('${widget.backend}/payments/webhook'), body: jsonEncode({'paymentId': b['paymentId'], 'status':'success'}), headers: {'Content-Type':'application/json'});
            if (webhook.statusCode == 200) {
              final unlock = await http.post(Uri.parse('${widget.backend}/iot/unlock'), body: jsonEncode({'stationId': widget.stationId, 'pumpNumber': widget.pump}), headers: {'Content-Type':'application/json', if (widget.token != null) 'Authorization': 'Bearer ${widget.token}'});
              if (unlock.statusCode == 200) {
                setState((){ msg = 'Payment success. Pump unlock requested.'; });
              } else {
                setState((){ msg = 'Payment succeeded but unlock failed.'; });
              }
            } else {
              setState((){ msg = 'Payment created but webhook failed.'; });
            }
          } else {
            setState((){ msg = 'Payment failed to create'; });
          }
        }, child: const Text('Pay with UPI Autopay (mock)')),
        const SizedBox(height:8),
        Text(msg)
      ]),
    );
  }
}
