import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

class ChatUser {
  ChatUser({
    required this.id,
    required this.name,
    required this.email,
    this.isOnline = false,
    this.lastSeen,
  });

  final int id;
  final String name;
  final String email;
  final bool isOnline;
  final String? lastSeen;

  factory ChatUser.fromJson(Map<String, dynamic> json) {
    return ChatUser(
      id: json['id'] is int ? json['id'] as int : int.parse(json['id'].toString()),
      name: json['name']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      isOnline: json['isOnline'] == true || json['is_online'] == 1,
      lastSeen: json['lastSeen']?.toString() ?? json['last_seen']?.toString(),
    );
  }
}

class ChatSummary {
  ChatSummary({
    required this.id,
    required this.type,
    required this.createdBy,
    required this.memberCount,
    this.name,
    this.lastText,
    this.lastTime,
  });

  final int id;
  final String type;
  final int createdBy;
  final int memberCount;
  final String? name;
  final String? lastText;
  final String? lastTime;

  factory ChatSummary.fromJson(Map<String, dynamic> json) {
    return ChatSummary(
      id: json['id'] is int ? json['id'] as int : int.parse(json['id'].toString()),
      type: json['type']?.toString() ?? 'direct',
      createdBy: json['created_by'] is int
          ? json['created_by'] as int
          : int.tryParse(json['created_by']?.toString() ?? '') ?? 0,
      memberCount: json['member_count'] is int
          ? json['member_count'] as int
          : int.tryParse(json['member_count']?.toString() ?? '') ?? 0,
      name: json['name']?.toString(),
      lastText: json['last_text']?.toString(),
      lastTime: json['last_time']?.toString(),
    );
  }
}

class ChatMessage {
  ChatMessage({
    required this.id,
    required this.chatId,
    required this.senderId,
    required this.status,
    required this.createdAt,
    this.text,
    this.fileUrl,
    this.fileName,
    this.fileType,
    this.replyTo,
    this.senderName,
  });

  final int id;
  final int chatId;
  final int senderId;
  final String status;
  final String createdAt;
  final String? text;
  final String? fileUrl;
  final String? fileName;
  final String? fileType;
  final int? replyTo;
  final String? senderName;

  factory ChatMessage.fromJson(Map<String, dynamic> json) {
    return ChatMessage(
      id: int.parse(json['id'].toString()),
      chatId: int.parse(json['chat_id'].toString()),
      senderId: int.parse(json['sender_id'].toString()),
      status: json['status']?.toString() ?? 'sent',
      createdAt: json['created_at']?.toString() ?? '',
      text: json['text']?.toString(),
      fileUrl: json['file_url']?.toString(),
      fileName: json['file_name']?.toString(),
      fileType: json['file_type']?.toString(),
      replyTo: json['reply_to'] == null
          ? null
          : int.tryParse(json['reply_to'].toString()),
      senderName: json['sender_name']?.toString(),
    );
  }
}

class ApiService {
  ApiService._();

  static final ApiService instance = ApiService._();

  static const _baseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://localhost:3000',
  );
  static const _tokenKey = 'chat_auth_token';
  static const _storage = FlutterSecureStorage();

  final Dio _dio = Dio(BaseOptions(
    baseUrl: _baseUrl,
    connectTimeout: const Duration(seconds: 15),
    receiveTimeout: const Duration(seconds: 15),
  ));

  io.Socket? socket;
  ChatUser? currentUser;
  String? token;

  Future<void> initialize() async {
    token = await _storage.read(key: _tokenKey);
    if (token != null) {
      _dio.options.headers['Authorization'] = 'Bearer $token';
      connectSocket();
    }
  }

  Future<void> _saveToken(String value) async {
    token = value;
    await _storage.write(key: _tokenKey, value: value);
    _dio.options.headers['Authorization'] = 'Bearer $value';
  }

  Future<void> logout() async {
    socket?.dispose();
    socket = null;
    await _storage.delete(key: _tokenKey);
    token = null;
    currentUser = null;
    _dio.options.headers.remove('Authorization');
  }

  void connectSocket() {
    if (token == null) return;
    socket?.dispose();
    socket = io.io(
      _baseUrl,
      io.OptionBuilder()
          .setTransports(['websocket'])
          .enableAutoConnect()
          .enableReconnection()
          .setReconnectionAttempts(double.infinity)
          .setReconnectionDelay(500)
          .setReconnectionDelayMax(5000)
          .setAuth({'token': token})
          .build(),
    );
  }

  Future<void> register({
    required String name,
    required String email,
    required String password,
  }) async {
    final response = await _dio.post('/api/auth/register', data: {
      'name': name,
      'email': email,
      'password': password,
    });
    await _saveToken(response.data['token'] as String);
    currentUser = ChatUser.fromJson(
      Map<String, dynamic>.from(response.data['user'] as Map),
    );
    connectSocket();
  }

  Future<void> login({
    required String email,
    required String password,
  }) async {
    final response = await _dio.post('/api/auth/login', data: {
      'email': email,
      'password': password,
    });
    await _saveToken(response.data['token'] as String);
    currentUser = ChatUser.fromJson(
      Map<String, dynamic>.from(response.data['user'] as Map),
    );
    connectSocket();
  }

  Future<void> requestOtp(String contact) async {
    await _dio.post('/api/auth/otp/request', data: {'contact': contact});
  }

  Future<void> verifyOtp({
    required String contact,
    required String code,
    required String name,
  }) async {
    final response = await _dio.post('/api/auth/otp/verify', data: {
      'contact': contact,
      'code': code,
      'name': name,
    });
    await _saveToken(response.data['token'] as String);
    currentUser = ChatUser.fromJson(
      Map<String, dynamic>.from(response.data['user'] as Map),
    );
    connectSocket();
  }

  Future<void> registerDevice({
    required String publicKey,
    required String identityKey,
  }) async {
    await _dio.post('/api/devices/register', data: {
      'publicKey': publicKey,
      'identityKey': identityKey,
      'deviceName': 'Flutter Device',
    });
  }

  Future<void> queueEncryptedMessage({
    required int recipientId,
    required int chatId,
    required String encryptedPayload,
    required String nonce,
  }) async {
    await _dio.post('/api/messages/queue', data: {
      'recipientId': recipientId,
      'chatId': chatId,
      'encryptedPayload': encryptedPayload,
      'nonce': nonce,
    });
  }

  Future<ChatUser> me() async {
    final response = await _dio.get('/api/users/me');
    currentUser = ChatUser.fromJson(
      Map<String, dynamic>.from(response.data['user'] as Map),
    );
    return currentUser!;
  }

  Future<List<ChatSummary>> chats() async {
    final response = await _dio.get('/api/chats');
    final list = response.data['chats'] as List;
    return list
        .map((item) =>
            ChatSummary.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<List<ChatUser>> users({String search = ''}) async {
    final response =
        await _dio.get('/api/users', queryParameters: {'search': search});
    final list = response.data['users'] as List;
    return list
        .map((item) =>
            ChatUser.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<ChatSummary> createDirectChat(int userId) async {
    final response =
        await _dio.post('/api/chats/direct', data: {'userId': userId});
    return ChatSummary.fromJson(
      Map<String, dynamic>.from(response.data['chat'] as Map),
    );
  }

  Future<ChatSummary> createGroup({
    required String name,
    required List<int> memberIds,
  }) async {
    final response = await _dio.post('/api/chats/group', data: {
      'name': name,
      'memberIds': memberIds,
    });
    return ChatSummary.fromJson(
      Map<String, dynamic>.from(response.data['chat'] as Map),
    );
  }

  Future<List<ChatMessage>> messages(int chatId) async {
    final response = await _dio.get('/api/chats/$chatId/messages');
    final list = response.data['messages'] as List;
    return list
        .map((item) =>
            ChatMessage.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<ChatMessage> sendText({
    required int chatId,
    required String text,
    int? replyTo,
  }) async {
    final response =
        await _dio.post('/api/chats/$chatId/messages', data: {
      'text': text,
      'replyTo': replyTo,
    });
    return ChatMessage.fromJson(
      Map<String, dynamic>.from(response.data['message'] as Map),
    );
  }

  Future<ChatMessage> uploadFile({
    required int chatId,
    required String fileName,
    required String mimeType,
    Uint8List? bytes,
    String? filePath,
    String? text,
    int? replyTo,
  }) async {
    final MultipartFile multipartFile = bytes != null
        ? MultipartFile.fromBytes(bytes, filename: fileName)
        : await MultipartFile.fromFile(filePath!, filename: fileName);
    final formData = FormData.fromMap({
      'file': multipartFile,
      'text': text ?? '',
      'replyTo': replyTo?.toString() ?? '',
    });
    final response =
        await _dio.post('/api/chats/$chatId/upload', data: formData);
    return ChatMessage.fromJson(
      Map<String, dynamic>.from(response.data['message'] as Map),
    );
  }

  String resolveUrl(String path) => '$_baseUrl$path';
}
