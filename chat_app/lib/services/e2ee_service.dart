import 'dart:convert';

import 'package:cryptography/cryptography.dart';

class E2eeService {
  E2eeService._();

  static final E2eeService instance = E2eeService._();
  final X25519 _x25519 = X25519();
  final AesGcm _aes = AesGcm.with256bits();

  SimpleKeyPair? _keyPair;

  Future<({String publicKey, String identityKey})> createDeviceKeys() async {
    _keyPair = await _x25519.newKeyPair();
    final publicKey = await _keyPair!.extractPublicKey();
    final privateKey = await _keyPair!.extractPrivateKeyBytes();
    return (
      publicKey: base64Encode(publicKey.bytes),
      identityKey: base64Encode(privateKey),
    );
  }

  Future<String> encryptForPublicKey({
    required String plaintext,
    required String remotePublicKey,
  }) async {
    if (_keyPair == null) await createDeviceKeys();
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
    if (_keyPair == null) {
      throw StateError('Device keys are not initialized');
    }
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
