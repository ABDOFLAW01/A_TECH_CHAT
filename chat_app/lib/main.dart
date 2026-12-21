import 'package:dio/dio.dart';
import 'package:material_ui/material_ui.dart';
import 'package:hive_flutter/hive_flutter.dart';

import 'screens/whatsapp_shell.dart';
import 'services/api_service.dart';
import 'services/e2ee_service.dart';
import 'theme/whatsapp_theme.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Hive.initFlutter();
  await Hive.openBox<Map>('offline_messages');
  await ApiService.instance.initialize();
  runApp(const WhatsAppApp());
}

class WhatsAppApp extends StatelessWidget {
  const WhatsAppApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'A_TECH_CHAT',
      debugShowCheckedModeBanner: false,
      theme: WhatsAppColors.light(),
      darkTheme: WhatsAppColors.dark(),
      themeMode: ThemeMode.light,
      home: const AppGate(),
    );
  }
}

class AppGate extends StatefulWidget {
  const AppGate({super.key});

  @override
  State<AppGate> createState() => _AppGateState();
}

class _AppGateState extends State<AppGate> {
  bool _loading = true;
  bool _authenticated = false;

  @override
  void initState() {
    super.initState();
    _restore();
  }

  Future<void> _restore() async {
    if (ApiService.instance.token != null) {
      try {
        await ApiService.instance.me();
        _authenticated = true;
      } on DioException {
        await ApiService.instance.logout();
      }
    }
    if (mounted) setState(() => _loading = false);
  }

  void _authChanged() {
    setState(() =>
        _authenticated = ApiService.instance.token != null);
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(
            color: WhatsAppColors.greenTeal,
          ),
        ),
      );
    }
    return _authenticated
        ? WhatsAppShell(onLogout: _authChanged)
        : OtpAuthScreen(onAuthenticated: _authChanged);
  }
}

class OtpAuthScreen extends StatefulWidget {
  const OtpAuthScreen({super.key, required this.onAuthenticated});

  final VoidCallback onAuthenticated;

  @override
  State<OtpAuthScreen> createState() => _OtpAuthScreenState();
}

class _OtpAuthScreenState extends State<OtpAuthScreen> {
  final _contactController = TextEditingController();
  final _nameController = TextEditingController();
  final _otpController = TextEditingController();
  bool _otpSent = false;
  bool _loading = false;
  String? _error;

  Future<void> _requestOtp() async {
    final contact = _contactController.text.trim();
    if (contact.isEmpty) {
      setState(() => _error = 'Enter phone number or email');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiService.instance.requestOtp(contact);
      setState(() => _otpSent = true);
    } on DioException catch (error) {
      final data = error.response?.data;
      setState(() => _error = data is Map
          ? data['error']?.toString()
          : 'Could not connect to server');
    } catch (_) {
      setState(() => _error = 'Could not connect to server');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _verifyOtp() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiService.instance.verifyOtp(
        contact: _contactController.text.trim(),
        code: _otpController.text.trim(),
        name: _nameController.text.trim().isEmpty
            ? 'WhatsApp User'
            : _nameController.text.trim(),
      );
      final keys = await E2eeService.instance.createDeviceKeys();
      await ApiService.instance.registerDevice(
        publicKey: keys.publicKey,
        identityKey: keys.identityKey,
      );
      widget.onAuthenticated();
    } on DioException catch (error) {
      final data = error.response?.data;
      setState(() => _error = data is Map
          ? data['error']?.toString()
          : 'Verification failed');
    } catch (_) {
      setState(() => _error = 'Verification failed');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _contactController.dispose();
    _nameController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: WhatsAppColors.greenDark,
        title: const Text('Verify your number'),
        elevation: 0,
      ),
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Container(
                  height: 190,
                  decoration: BoxDecoration(
                    color: Colors.black,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Image.asset(
                    'assets/branding/a_tech_chat_logo.png',
                    fit: BoxFit.contain,
                  ),
                ),
                const SizedBox(height: 18),
                Text(
                  _otpSent
                      ? 'Enter the 6-digit code'
                      : 'Phone number or email',
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 20,
                    fontWeight: FontWeight.w600,
                  ),
                ),
                const SizedBox(height: 20),
                if (!_otpSent) ...[
                  TextField(
                    controller: _nameController,
                    decoration: const InputDecoration(
                      labelText: 'Name',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _contactController,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'Phone number or email',
                      hintText: '+201000000000',
                      border: OutlineInputBorder(),
                    ),
                  ),
                ] else
                  TextField(
                    controller: _otpController,
                    keyboardType: TextInputType.number,
                    textAlign: TextAlign.center,
                    maxLength: 6,
                    style: const TextStyle(
                      fontSize: 26,
                      letterSpacing: 12,
                      fontWeight: FontWeight.w600,
                    ),
                    decoration: const InputDecoration(
                      border: OutlineInputBorder(),
                      counterText: '',
                    ),
                  ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(
                    _error!,
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: Colors.red),
                  ),
                ],
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: _loading
                      ? null
                      : (_otpSent ? _verifyOtp : _requestOtp),
                  style: FilledButton.styleFrom(
                    backgroundColor: WhatsAppColors.greenTeal,
                    minimumSize: const Size.fromHeight(48),
                  ),
                  child: _loading
                      ? const SizedBox(
                          width: 20,
                          height: 20,
                          child: CircularProgressIndicator(
                            strokeWidth: 2,
                            color: Colors.white,
                          ),
                        )
                      : Text(_otpSent ? 'Verify' : 'Send code'),
                ),
                if (_otpSent)
                  TextButton(
                    onPressed: _loading
                        ? null
                        : () => setState(() => _otpSent = false),
                    child: const Text('Change number or email'),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
