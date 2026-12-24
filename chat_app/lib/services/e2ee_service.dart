import 'dart:convert';

import 'package:cryptography/cryptography.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// Stores the device's X25519 private key strictly on-device using
/// [FlutterSecureStorage]. Only the public key is ever returned for upload.
class E2eeService {
  E2eeService._();

  static final E2eeService instance = E2eeService._();
  static const _privateKeyStorageKey = 'device_x25519_private_key';
  static const _publicKeyStorageKey = 'device_x25519_public_key';
  static const _storage = FlutterSecureStorage();

  final X25519 _x25519 = X25519();
  final AesGcm _aes = AesGcm.with256bits();

  SimpleKeyPair? _keyPair;

  /// Loads an existing device key pair from secure storage or creates one.
  /// Returns ONLY the base64-encoded public key. The private key never leaves
  /// this device.
  Future<String> ensureDevicePublicKey() async {
    final storedPrivate = await _storage.read(key: _privateKeyStorageKey);
    final storedPublic = await _storage.read(key: _publicKeyStorageKey);
    if (storedPrivate != null && storedPublic != null) {
      final privateBytes = base64Decode(storedPrivate);
      final publicBytes = base64Decode(storedPublic);
      _keyPair = SimpleKeyPairData(
        privateBytes,
        publicKey: SimplePublicKey(publicBytes, type: KeyPairType.x25519),
        type: KeyPairType.x25519,
      );
      return storedPublic;
    }

    final generated = await _x25519.newKeyPair();
    final publicKey = await generated.extractPublicKey();
    final privateBytes = await generated.extractPrivateKeyBytes();
    final publicBase64 = base64Encode(publicKey.bytes);
    final privateBase64 = base64Encode(privateBytes);

    await _storage.write(key: _privateKeyStorageKey, value: privateBase64);
    await _storage.write(key: _publicKeyStorageKey, value: publicBase64);
    _keyPair = generated;
    return publicBase64;
  }

  Future<String> encryptForPublicKey({
    required String plaintext,
    required String remotePublicKey,
  }) async {
    if (_keyPair == null) await ensureDevicePublicKey();
    final remote = SimplePublicKey(
      base64Decode(remotePublicKey),
      type: KeyPairType.x25519,
    );
    final shared = await _x25519.sharedSecretKey(
      keyPair: _keyPair!,
      remotePublicKey: remote,
    );
    final secretKey = SecretKey(await shared.extractBytes());
    final box = await _aes.encrypt(
      utf8.encode(plaintext),
      secretKey: secretKey,
    );
    return jsonEncode({
      'nonce': base64Encode(box.nonce),
      'ciphertext': base64Encode(box.cipherText),
      'mac': base64Encode(box.mac.bytes),
    });
  }

  Future<String> decrypt({
    required String encryptedJson,
    required String remotePublicKey,
  }) async {
    if (_keyPair == null) await ensureDevicePublicKey();
    final payload = jsonDecode(encryptedJson) as Map<String, dynamic>;
    final nonce = base64Decode(payload['nonce'] as String);
    final ciphertext = base64Decode(payload['ciphertext'] as String);
    final mac = base64Decode(payload['mac'] as String);
    final box = SecretBox(
      ciphertext,
      nonce: nonce,
      mac: Mac(mac),
    );

    final remote = SimplePublicKey(
      base64Decode(remotePublicKey),
      type: KeyPairType.x25519,
    );
    final shared = await _x25519.sharedSecretKey(
      keyPair: _keyPair!,
      remotePublicKey: remote,
    );
    final secretKey = SecretKey(await shared.extractBytes());
    final plaintext = await _aes.decrypt(box, secretKey: secretKey);
    return utf8.decode(plaintext);
  }
}
