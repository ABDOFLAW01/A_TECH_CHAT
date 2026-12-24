import 'package:file_picker/file_picker.dart';
import 'package:material_ui/material_ui.dart';

import '../services/api_service.dart';
import '../theme/whatsapp_theme.dart';
import '../widgets/chat_input.dart';
import '../widgets/chat_status_icon.dart';

class ChatRoomScreen extends StatefulWidget {
  const ChatRoomScreen({super.key, required this.chat});

  final ChatSummary chat;

  @override
  State<ChatRoomScreen> createState() => _ChatRoomScreenState();
}

class _ChatRoomScreenState extends State<ChatRoomScreen> {
  final _scrollController = ScrollController();
  List<ChatMessage> _messages = [];
  bool _loading = true;
  bool _peerTyping = false;
  String? _error;

  int? get _currentUserId => ApiService.instance.currentUser?.id;

  @override
  void initState() {
    super.initState();
    _loadMessages();
    _bindSocket();
  }

  void _bindSocket() {
    final socket = ApiService.instance.socket;
    if (socket == null) return;
    socket.emit('join_conversation', widget.chat.id);
    socket.on('new_message', _onNewMessage);
    socket.on('typing', _onTyping);
    socket.on('message_delivered', _onDelivered);
    socket.on('message_seen', _onSeen);
    socket.on('message_removed', _onRemoved);
  }

  void _unbindSocket() {
    final socket = ApiService.instance.socket;
    if (socket == null) return;
    socket.off('new_message', _onNewMessage);
    socket.off('typing', _onTyping);
    socket.off('message_delivered', _onDelivered);
    socket.off('message_seen', _onSeen);
    socket.off('message_removed', _onRemoved);
  }

  void _onNewMessage(dynamic data) {
    if (!mounted || data is! Map) return;
    final message = ChatMessage.fromJson(Map<String, dynamic>.from(data));
    if (message.chatId != widget.chat.id) return;
    setState(() {
      if (!_messages.any((m) => m.id == message.id)) {
        _messages = [..._messages, message];
      }
    });
    if (message.senderId != _currentUserId) {
      ApiService.instance.socket?.emit('message_delivered', {'messageId': message.id});
      ApiService.instance.socket?.emit('message_seen', {
        'chatId': widget.chat.id,
        'messageId': message.id,
      });
    }
    _scrollToBottom();
  }

  void _onTyping(dynamic data) {
    if (!mounted || data is! Map) return;
    if (int.tryParse(data['chatId']?.toString() ?? '') != widget.chat.id) return;
    setState(() => _peerTyping = data['isTyping'] == true);
  }

  void _onDelivered(dynamic data) {
    if (!mounted || data is! Map) return;
    final id = int.tryParse(data['messageId']?.toString() ?? '');
    if (id == null) return;
    setState(() {
      _messages = _messages
          .map((m) => m.id == id && m.status == 'sent' ? m.copyWith(status: 'delivered') : m)
          .toList();
    });
  }

  void _onSeen(dynamic data) {
    if (!mounted || data is! Map) return;
    final id = int.tryParse(data['messageId']?.toString() ?? '');
    if (id == null) return;
    setState(() {
      _messages = _messages
          .map((m) => m.id == id ? m.copyWith(status: 'seen') : m)
          .toList();
    });
  }

  void _onRemoved(dynamic data) {
    if (!mounted || data is! Map) return;
    final id = int.tryParse(data['messageId']?.toString() ?? '');
    if (id == null) return;
    setState(() {
      _messages = _messages
          .map((m) => m.id == id ? m.copyWith(isDeleted: true, text: 'This message was deleted') : m)
          .toList();
    });
  }

  Future<void> _loadMessages() async {
    try {
      final list = await ApiService.instance.messages(widget.chat.id);
      if (!mounted) return;
      setState(() {
        _messages = list;
        _loading = false;
      });
      _scrollToBottom();
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not load messages';
        _loading = false;
      });
    }
  }

  void _scrollToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (_scrollController.hasClients) {
        _scrollController.animateTo(
          _scrollController.position.maxScrollExtent,
          duration: const Duration(milliseconds: 220),
          curve: Curves.easeOut,
        );
      }
    });
  }

  Future<void> _sendText(String text) async {
    try {
      final message = await ApiService.instance.sendText(
        chatId: widget.chat.id,
        text: text,
      );
      if (!mounted) return;
      setState(() {
        if (!_messages.any((m) => m.id == message.id)) {
          _messages = [..._messages, message];
        }
      });
      _scrollToBottom();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Failed to send message')),
      );
    }
  }

  Future<void> _pickAndUploadAttachment(String attachmentType) async {
    try {
      final files = await FilePicker.pickFiles();
      if (files.isEmpty) return;
      final file = files.first;
      final bytes = await file.readAsBytes();
      final message = await ApiService.instance.uploadFile(
        chatId: widget.chat.id,
        fileName: file.name,
        mimeType: file.extension ?? 'application/octet-stream',
        bytes: bytes,
      );
      if (!mounted) return;
      setState(() {
        if (!_messages.any((m) => m.id == message.id)) {
          _messages = [..._messages, message];
        }
      });
      _scrollToBottom();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Failed to upload attachment')),
      );
    }
  }

  Future<void> _logCall(String type) async {
    try {
      await ApiService.instance.logCall(chatId: widget.chat.id, type: type);
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('$type call logged (live media coming soon)')),
      );
    } catch (_) {
      // ignore
    }
  }

  @override
  void dispose() {
    _unbindSocket();
    _scrollController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(widget.chat.displayTitle(_currentUserId)),
            if (_peerTyping)
              const Text('typing...', style: TextStyle(fontSize: 12, fontWeight: FontWeight.normal)),
          ],
        ),
        actions: [
          IconButton(icon: const Icon(Icons.videocam_outlined), onPressed: () => _logCall('video')),
          IconButton(icon: const Icon(Icons.call_outlined), onPressed: () => _logCall('audio')),
        ],
      ),
      body: Column(
        children: [
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _error != null
                    ? Center(child: Text(_error!))
                    : ListView.builder(
                        controller: _scrollController,
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 12),
                        itemCount: _messages.length,
                        itemBuilder: (context, index) {
                          final msg = _messages[index];
                          final isMine = msg.senderId == _currentUserId;
                          final bubbleColor = isMine
                              ? (isDark ? WhatsAppColors.darkBubble : WhatsAppColors.outgoingLight)
                              : (isDark ? WhatsAppColors.darkSurface : WhatsAppColors.incomingLight);
                          return Align(
                            alignment: isMine ? Alignment.centerRight : Alignment.centerLeft,
                            child: Container(
                              margin: const EdgeInsets.symmetric(vertical: 3),
                              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                              constraints: const BoxConstraints(maxWidth: 300),
                              decoration: BoxDecoration(
                                color: bubbleColor,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.end,
                                children: [
                                  if (!isMine && widget.chat.type == 'group' && msg.senderName != null)
                                    Align(
                                      alignment: Alignment.centerLeft,
                                      child: Text(
                                        msg.senderName!,
                                        style: const TextStyle(
                                          fontSize: 11,
                                          fontWeight: FontWeight.w700,
                                          color: WhatsAppColors.greenTeal,
                                        ),
                                      ),
                                    ),
                                  Text(
                                    msg.isDeleted
                                        ? 'This message was deleted'
                                        : (msg.text?.isNotEmpty == true
                                            ? msg.text!
                                            : (msg.fileName ?? 'Attachment')),
                                    style: TextStyle(
                                      fontStyle: msg.isDeleted ? FontStyle.italic : FontStyle.normal,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Row(
                                    mainAxisSize: MainAxisSize.min,
                                    children: [
                                      if (isMine) ChatStatusIcon(status: msg.status == 'seen' ? 'read' : msg.status),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
          ),
          ChatInput(
            onSend: _sendText,
            onAttachment: _pickAndUploadAttachment,
          ),
        ],
      ),
    );
  }
}
