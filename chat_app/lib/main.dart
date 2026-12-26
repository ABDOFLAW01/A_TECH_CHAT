import 'package:dio/dio.dart';
import 'package:hive_flutter/hive_flutter.dart';
import 'package:material_ui/material_ui.dart';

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
    setState(() => _authenticated = ApiService.instance.token != null);
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: WhatsAppColors.greenTeal),
        ),
      );
    }
    return _authenticated
        ? WhatsAppShell(onLogout: _authChanged)
        : AuthScreen(onAuthenticated: _authChanged);
  }
}

enum _AuthMode { login, register, verify, forgotRequest, forgotConfirm }

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key, required this.onAuthenticated});

  final VoidCallback onAuthenticated;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final _nameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _otpController = TextEditingController();
  _AuthMode _mode = _AuthMode.login;
  bool _loading = false;
  String? _error;

  String _extractError(DioException error, String fallback) {
    final data = error.response?.data;
    if (data is Map && data['error'] != null) return data['error'].toString();
    return fallback;
  }

  Future<void> _registerDevicePublicKey() async {
    try {
      final publicKey = await E2eeService.instance.ensureDevicePublicKey();
      await ApiService.instance.registerDevice(publicKey: publicKey);
    } catch (_) {
      // Non-fatal: device registration can retry on next launch.
    }
  }

  Future<void> _submit() async {
    final email = _emailController.text.trim();
    final password = _passwordController.text;
    final name = _nameController.text.trim();
    final code = _otpController.text.trim();

    if (_mode != _AuthMode.verify &&
        _mode != _AuthMode.forgotConfirm &&
        email.isEmpty) {
      setState(() => _error = 'Enter your email address');
      return;
    }
    if (_mode == _AuthMode.forgotConfirm && email.isEmpty) {
      setState(() => _error = 'Enter your email address');
      return;
    }
    if (_mode == _AuthMode.register && name.length < 2) {
      setState(() => _error = 'Enter your name (at least 2 characters)');
      return;
    }
    if (_mode == _AuthMode.register && password.length < 10) {
      setState(() => _error = 'Password must be at least 10 characters');
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      if (_mode == _AuthMode.forgotRequest) {
        await ApiService.instance.requestPasswordReset(email);
        setState(() {
          _mode = _AuthMode.forgotConfirm;
          _error =
              'If the email is registered and verified, reset instructions were sent.';
        });
      } else if (_mode == _AuthMode.forgotConfirm) {
        if (password.length < 10) {
          setState(() => _error = 'New password must be at least 10 characters');
          return;
        }
        await ApiService.instance.confirmPasswordReset(
          email: email,
          code: code,
          newPassword: password,
        );
        setState(() {
          _mode = _AuthMode.login;
          _passwordController.clear();
          _otpController.clear();
          _error = 'Password changed. You can sign in now.';
        });
      } else if (_mode == _AuthMode.login) {
        await ApiService.instance.login(email: email, password: password);
        await _registerDevicePublicKey();
        widget.onAuthenticated();
      } else if (_mode == _AuthMode.register) {
        await ApiService.instance.register(
          name: name,
          email: email,
          password: password,
        );
        setState(() => _mode = _AuthMode.verify);
      } else {
        await ApiService.instance.verifyOtp(email: email, code: code);
        await _registerDevicePublicKey();
        widget.onAuthenticated();
      }
    } on DioException catch (error) {
      setState(() => _error = _extractError(error, 'Could not connect to server'));
    } catch (_) {
      setState(() => _error = 'Request failed. Please try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _resendCode() async {
    final email = _emailController.text.trim();
    if (email.isEmpty) return;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ApiService.instance.requestOtp(email);
      setState(() {
        _mode = _AuthMode.verify;
        _error = 'A new verification code was sent to your email.';
      });
    } on DioException catch (error) {
      setState(() => _error = _extractError(error, 'Could not resend code'));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void dispose() {
    _nameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final title = _mode == _AuthMode.verify
        ? 'Verify email'
        : _mode == _AuthMode.register
            ? 'Create account'
            : _mode == _AuthMode.forgotRequest
                ? 'Forgot password'
                : _mode == _AuthMode.forgotConfirm
                    ? 'Reset password'
                    : 'Sign in';

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: WhatsAppColors.greenDark,
        title: Text(title),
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
                  height: 170,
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
                  _mode == _AuthMode.verify
                      ? 'Enter the 6-digit code sent to ${_emailController.text.trim()}'
                      : _mode == _AuthMode.forgotRequest
                          ? 'Enter your email to receive a reset code'
                          : _mode == _AuthMode.forgotConfirm
                              ? 'Enter the reset code and your new password'
                              : 'Sign in with your email and password',
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500),
                ),
                const SizedBox(height: 20),
                if (_mode != _AuthMode.verify) ...[
                  if (_mode == _AuthMode.register) ...[
                    TextField(
                      controller: _nameController,
                      decoration: const InputDecoration(
                        labelText: 'Name',
                        border: OutlineInputBorder(),
                      ),
                    ),
                    const SizedBox(height: 12),
                  ],
                  TextField(
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'Email',
                      hintText: 'name@example.com',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (_mode != _AuthMode.forgotRequest) ...[
                    TextField(
                      controller: _passwordController,
                      obscureText: true,
                      decoration: InputDecoration(
                        labelText: _mode == _AuthMode.register ||
                                _mode == _AuthMode.forgotConfirm
                            ? 'Password (min 10 chars)'
                            : 'Password',
                        border: const OutlineInputBorder(),
                      ),
                    ),
                  ],
                  if (_mode == _AuthMode.forgotConfirm) ...[
                    const SizedBox(height: 12),
                    TextField(
                      controller: _otpController,
                      keyboardType: TextInputType.number,
                      textAlign: TextAlign.center,
                      maxLength: 6,
                      decoration: const InputDecoration(
                        labelText: 'Reset code',
                        border: OutlineInputBorder(),
                        counterText: '',
                      ),
                    ),
                  ],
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
                  onPressed: _loading ? null : _submit,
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
                      : Text(title),
                ),
                if (_mode == _AuthMode.verify) ...[
                  TextButton(
                    onPressed: _loading ? null : _resendCode,
                    child: const Text('Resend code'),
                  ),
                  TextButton(
                    onPressed: _loading
                        ? null
                        : () => setState(() => _mode = _AuthMode.login),
                    child: const Text('Back to sign in'),
                  ),
                ] else ...[
                  TextButton(
                    onPressed: _loading
                        ? null
                        : () => setState(() {
                              _error = null;
                              _otpController.clear();
                              _mode = _mode == _AuthMode.login
                                  ? _AuthMode.register
                                  : _AuthMode.login;
                            }),
                    child: Text(_mode == _AuthMode.login
                        ? 'Create a new account'
                        : 'Already have an account? Sign in'),
                  ),
                  if (_mode == _AuthMode.login)
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextButton(
                          onPressed: _loading ? null : _resendCode,
                          child:
                              const Text('Unverified email? Send verification code'),
                        ),
                        TextButton(
                          onPressed: _loading
                              ? null
                              : () => setState(() {
                                    _error = null;
                                    _mode = _AuthMode.forgotRequest;
                                  }),
                          child: const Text('Forgot password?'),
                        ),
                      ],
                    ),
                  if (_mode == _AuthMode.forgotRequest ||
                      _mode == _AuthMode.forgotConfirm)
                    TextButton(
                      onPressed: _loading
                          ? null
                          : () => setState(() {
                                _error = null;
                                _otpController.clear();
                                _passwordController.clear();
                                _mode = _AuthMode.login;
                              }),
                      child: const Text('Back to sign in'),
                    ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
