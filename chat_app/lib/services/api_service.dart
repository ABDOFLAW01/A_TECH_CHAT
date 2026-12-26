import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:socket_io_client/socket_io_client.dart' as io;

class ChatUser {
  ChatUser({
    required this.id,
    required this.name,
    required this.email,
    this.avatarUrl,
    this.about = '',
    this.role = 'user',
    this.emailVerified = false,
    this.isOnline = false,
    this.lastSeen,
  });

  final int id;
  final String name;
  final String email;
  final String? avatarUrl;
  final String about;
  final String role;
  final bool emailVerified;
  final bool isOnline;
  final String? lastSeen;

  factory ChatUser.fromJson(Map<String, dynamic> json) {
    return ChatUser(
      id: json['id'] is int ? json['id'] as int : int.parse(json['id'].toString()),
      name: json['name']?.toString() ?? '',
      email: json['email']?.toString() ?? '',
      avatarUrl: json['avatarUrl']?.toString() ?? json['avatar_url']?.toString(),
      about: json['about']?.toString() ?? '',
      role: json['role']?.toString() ?? 'user',
      emailVerified: json['emailVerified'] == true || json['email_verified'] == 1,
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
    this.peerId,
    this.peerName,
    this.peerAvatar,
    this.peerIsOnline = false,
    this.lastText,
    this.lastTime,
    this.unreadCount = 0,
  });

  final int id;
  final String type;
  final int createdBy;
  final int memberCount;
  final String? name;
  final int? peerId;
  final String? peerName;
  final String? peerAvatar;
  final bool peerIsOnline;
  final String? lastText;
  final String? lastTime;
  final int unreadCount;

  String displayTitle(int? currentUserId) {
    if (type == 'group') return (name?.isNotEmpty ?? false) ? name! : 'Group';
    if (peerName != null && peerName!.isNotEmpty) return peerName!;
    if (peerId != null && peerId != currentUserId) return 'User #$peerId';
    return 'Chat #$id';
  }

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
      peerId: json['peer_id'] == null ? null : int.tryParse(json['peer_id'].toString()),
      peerName: json['peer_name']?.toString(),
      peerAvatar: json['peer_avatar']?.toString(),
      peerIsOnline: json['peer_is_online'] == 1 || json['peer_is_online'] == true,
      lastText: json['last_message']?.toString() ?? json['last_text']?.toString(),
      lastTime: json['last_message_time']?.toString() ?? json['last_time']?.toString(),
      unreadCount: int.tryParse(json['unread_count']?.toString() ?? '') ?? 0,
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
    this.isDeleted = false,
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
  final bool isDeleted;

  ChatMessage copyWith({String? status, bool? isDeleted, String? text}) {
    return ChatMessage(
      id: id,
      chatId: chatId,
      senderId: senderId,
      status: status ?? this.status,
      createdAt: createdAt,
      text: text ?? this.text,
      fileUrl: isDeleted == true ? null : fileUrl,
      fileName: isDeleted == true ? null : fileName,
      fileType: isDeleted == true ? null : fileType,
      replyTo: replyTo,
      senderName: senderName,
      isDeleted: isDeleted ?? this.isDeleted,
    );
  }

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
      isDeleted: json['is_deleted'] == 1 || json['is_deleted'] == true,
    );
  }
}

class StatusItem {
  StatusItem({
    required this.id,
    required this.userName,
    required this.text,
    required this.createdAt,
    this.mediaUrl,
    this.mediaType,
    this.viewsCount = 0,
  });

  final int id;
  final String userName;
  final String text;
  final String createdAt;
  final String? mediaUrl;
  final String? mediaType;
  final int viewsCount;

  factory StatusItem.fromJson(Map<String, dynamic> json) {
    return StatusItem(
      id: int.parse(json['id'].toString()),
      userName: json['userName']?.toString() ?? '',
      text: json['text']?.toString() ?? '',
      createdAt: json['createdAt']?.toString() ?? '',
      mediaUrl: json['mediaUrl']?.toString(),
      mediaType: json['mediaType']?.toString(),
      viewsCount: int.tryParse(json['viewsCount']?.toString() ?? '') ?? 0,
    );
  }
}

class CommunitySummary {
  CommunitySummary({
    required this.id,
    required this.name,
    required this.description,
    required this.memberCount,
    required this.chatCount,
  });

  final int id;
  final String name;
  final String description;
  final int memberCount;
  final int chatCount;

  factory CommunitySummary.fromJson(Map<String, dynamic> json) {
    return CommunitySummary(
      id: int.parse(json['id'].toString()),
      name: json['name']?.toString() ?? '',
      description: json['description']?.toString() ?? '',
      memberCount: int.tryParse(json['memberCount']?.toString() ?? '') ?? 0,
      chatCount: int.tryParse(json['chatCount']?.toString() ?? '') ?? 0,
    );
  }
}

class CallRecord {
  CallRecord({
    required this.id,
    required this.chatId,
    required this.chatName,
    required this.type,
    required this.direction,
    required this.status,
    required this.startedAt,
    this.durationSeconds = 0,
  });

  final int id;
  final int chatId;
  final String chatName;
  final String type;
  final String direction;
  final String status;
  final String startedAt;
  final int durationSeconds;

  factory CallRecord.fromJson(Map<String, dynamic> json) {
    return CallRecord(
      id: int.parse(json['id'].toString()),
      chatId: int.parse(json['chatId'].toString()),
      chatName: json['chatName']?.toString() ?? 'Chat',
      type: json['type']?.toString() ?? 'audio',
      direction: json['direction']?.toString() ?? 'outgoing',
      status: json['status']?.toString() ?? 'ringing',
      startedAt: json['startedAt']?.toString() ?? '',
      durationSeconds: int.tryParse(json['durationSeconds']?.toString() ?? '') ?? 0,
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

  /// Registers a new account. The server sends a verification OTP email and
  /// does NOT issue a session until [verifyOtp] succeeds.
  Future<void> register({
    required String name,
    required String email,
    required String password,
  }) async {
    await _dio.post('/api/auth/register', data: {
      'name': name,
      'email': email,
      'password': password,
    });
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

  Future<void> requestOtp(String email) async {
    await _dio.post('/api/auth/otp/request', data: {'email': email});
  }

  Future<void> verifyOtp({
    required String email,
    required String code,
  }) async {
    final response = await _dio.post('/api/auth/otp/verify', data: {
      'email': email,
      'code': code,
    });
    await _saveToken(response.data['token'] as String);
    currentUser = ChatUser.fromJson(
      Map<String, dynamic>.from(response.data['user'] as Map),
    );
    connectSocket();
  }

  Future<void> requestPasswordReset(String email) async {
    await _dio.post('/api/auth/password-reset/request', data: {'email': email});
  }

  Future<void> confirmPasswordReset({
    required String email,
    required String code,
    required String newPassword,
  }) async {
    await _dio.post('/api/auth/password-reset/confirm', data: {
      'email': email,
      'code': code,
      'newPassword': newPassword,
    });
  }

  /// Registers ONLY the device public key. Private keys never leave the device.
  Future<void> registerDevice({required String publicKey}) async {
    await _dio.post('/api/devices/register', data: {
      'publicKey': publicKey,
      'deviceName': 'Flutter Device',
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
        .map((item) => ChatSummary.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<List<ChatUser>> users({String search = ''}) async {
    final response = await _dio.get('/api/users', queryParameters: {'search': search});
    final list = response.data['users'] as List;
    return list
        .map((item) => ChatUser.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<ChatSummary> createDirectChat(int userId) async {
    final response = await _dio.post('/api/chats/direct', data: {'userId': userId});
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
        .map((item) => ChatMessage.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<ChatMessage> sendText({
    required int chatId,
    required String text,
    int? replyTo,
  }) async {
    final response = await _dio.post('/api/chats/$chatId/messages', data: {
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
    final response = await _dio.post('/api/chats/$chatId/upload', data: formData);
    return ChatMessage.fromJson(
      Map<String, dynamic>.from(response.data['message'] as Map),
    );
  }

  Future<List<StatusItem>> fetchStatuses() async {
    final response = await _dio.get('/api/statuses');
    final list = response.data['statuses'] as List;
    return list
        .map((item) => StatusItem.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<List<CommunitySummary>> fetchCommunities() async {
    final response = await _dio.get('/api/communities');
    final list = response.data['communities'] as List;
    return list
        .map((item) => CommunitySummary.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<List<CallRecord>> fetchCalls() async {
    final response = await _dio.get('/api/calls');
    final list = response.data['calls'] as List;
    return list
        .map((item) => CallRecord.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList();
  }

  Future<CallRecord> logCall({required int chatId, required String type}) async {
    final response = await _dio.post('/api/calls', data: {'chatId': chatId, 'type': type});
    return CallRecord.fromJson(Map<String, dynamic>.from(response.data['call'] as Map));
  }

  String resolveUrl(String path) {
    if (path.startsWith('http://') || path.startsWith('https://')) return path;
    return '$_baseUrl$path';
  }
}
