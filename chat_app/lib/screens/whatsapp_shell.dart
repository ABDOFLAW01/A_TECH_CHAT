import 'package:material_ui/material_ui.dart';

import '../services/api_service.dart';
import '../theme/whatsapp_theme.dart';
import 'chat_room_screen.dart';

class WhatsAppShell extends StatefulWidget {
  const WhatsAppShell({super.key, required this.onLogout});

  final VoidCallback onLogout;

  @override
  State<WhatsAppShell> createState() => _WhatsAppShellState();
}

class _WhatsAppShellState extends State<WhatsAppShell> {
  int _tab = 0;
  bool _dark = false;
  bool _loading = true;
  List<ChatSummary> _chats = [];
  List<StatusItem> _statuses = [];
  List<CommunitySummary> _communities = [];
  List<CallRecord> _calls = [];
  String _search = '';

  @override
  void initState() {
    super.initState();
    _refreshAll();
    ApiService.instance.socket?.on('conversation_updated', _onConversationUpdated);
  }

  void _onConversationUpdated(dynamic _) {
    if (mounted) _loadChats();
  }

  @override
  void dispose() {
    ApiService.instance.socket?.off('conversation_updated', _onConversationUpdated);
    super.dispose();
  }

  Future<void> _refreshAll() async {
    setState(() => _loading = true);
    await Future.wait([
      _loadChats(),
      _loadStatuses(),
      _loadCommunities(),
      _loadCalls(),
    ]);
    if (mounted) setState(() => _loading = false);
  }

  Future<void> _loadChats() async {
    try {
      final list = await ApiService.instance.chats();
      if (mounted) setState(() => _chats = list);
    } catch (_) {
      // keep previous list
    }
  }

  Future<void> _loadStatuses() async {
    try {
      final list = await ApiService.instance.fetchStatuses();
      if (mounted) setState(() => _statuses = list);
    } catch (_) {}
  }

  Future<void> _loadCommunities() async {
    try {
      final list = await ApiService.instance.fetchCommunities();
      if (mounted) setState(() => _communities = list);
    } catch (_) {}
  }

  Future<void> _loadCalls() async {
    try {
      final list = await ApiService.instance.fetchCalls();
      if (mounted) setState(() => _calls = list);
    } catch (_) {}
  }

  Future<void> _handleLogout() async {
    await ApiService.instance.logout();
    widget.onLogout();
  }

  Future<void> _openNewChatDialog() async {
    final controller = TextEditingController();
    List<ChatUser> results = [];
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
          ),
          child: SizedBox(
            height: 360,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text('New chat', style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold)),
                const SizedBox(height: 10),
                TextField(
                  controller: controller,
                  decoration: const InputDecoration(
                    hintText: 'Search by name or email',
                    prefixIcon: Icon(Icons.search),
                    border: OutlineInputBorder(),
                  ),
                  onChanged: (value) async {
                    if (value.trim().isEmpty) {
                      setSheetState(() => results = []);
                      return;
                    }
                    try {
                      final users = await ApiService.instance.users(search: value.trim());
                      setSheetState(() => results = users);
                    } catch (_) {}
                  },
                ),
                const SizedBox(height: 10),
                Expanded(
                  child: results.isEmpty
                      ? const Center(child: Text('Type a name or email to search'))
                      : ListView.builder(
                          itemCount: results.length,
                          itemBuilder: (_, index) {
                            final user = results[index];
                            return ListTile(
                              leading: CircleAvatar(
                                child: Text(user.name.isNotEmpty ? user.name[0] : '?'),
                              ),
                              title: Text(user.name),
                              subtitle: Text(user.email),
                              onTap: () async {
                                final chat = await ApiService.instance.createDirectChat(user.id);
                                if (ctx.mounted) Navigator.pop(ctx);
                                await _loadChats();
                                if (!mounted) return;
                                await Navigator.push(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => ChatRoomScreen(
                                      chat: ChatSummary(
                                        id: chat.id,
                                        type: 'direct',
                                        createdBy: chat.createdBy,
                                        memberCount: 2,
                                        peerId: user.id,
                                        peerName: user.name,
                                      ),
                                    ),
                                  ),
                                );
                                _loadChats();
                              },
                            );
                          },
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
    controller.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final currentUserId = ApiService.instance.currentUser?.id;
    final filteredChats = _chats.where((chat) {
      final q = _search.trim().toLowerCase();
      if (q.isEmpty) return true;
      return chat.displayTitle(currentUserId).toLowerCase().contains(q) ||
          (chat.lastText ?? '').toLowerCase().contains(q);
    }).toList();

    final pages = [
      _buildChatsTab(filteredChats, currentUserId),
      _buildUpdatesTab(),
      _buildCommunitiesTab(),
      _buildCallsTab(),
    ];
    final titles = ['Chats', 'Updates', 'Communities', 'Calls'];

    return Theme(
      data: _dark ? WhatsAppColors.dark() : WhatsAppColors.light(),
      child: Scaffold(
        appBar: AppBar(
          title: Text(titles[_tab]),
          actions: [
            IconButton(
              tooltip: _dark ? 'Light mode' : 'Dark mode',
              onPressed: () => setState(() => _dark = !_dark),
              icon: Icon(_dark ? Icons.light_mode : Icons.dark_mode),
            ),
            IconButton(
              tooltip: 'Refresh',
              onPressed: _refreshAll,
              icon: const Icon(Icons.refresh),
            ),
            PopupMenuButton<String>(
              itemBuilder: (_) => const [
                PopupMenuItem(value: 'logout', child: Text('Log out')),
              ],
              onSelected: (value) {
                if (value == 'logout') _handleLogout();
              },
            ),
          ],
        ),
        body: _loading ? const Center(child: CircularProgressIndicator()) : pages[_tab],
        bottomNavigationBar: NavigationBar(
          selectedIndex: _tab,
          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
          onDestinationSelected: (value) => setState(() => _tab = value),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.chat_bubble_outline),
              selectedIcon: Icon(Icons.chat_bubble),
              label: 'Chats',
            ),
            NavigationDestination(
              icon: Icon(Icons.donut_large_outlined),
              selectedIcon: Icon(Icons.donut_large),
              label: 'Updates',
            ),
            NavigationDestination(
              icon: Icon(Icons.groups_outlined),
              selectedIcon: Icon(Icons.groups),
              label: 'Communities',
            ),
            NavigationDestination(
              icon: Icon(Icons.phone_outlined),
              selectedIcon: Icon(Icons.phone),
              label: 'Calls',
            ),
          ],
        ),
        floatingActionButton: _tab == 0
            ? FloatingActionButton(
                onPressed: _openNewChatDialog,
                child: const Icon(Icons.chat),
              )
            : null,
      ),
    );
  }

  Widget _buildChatsTab(List<ChatSummary> chats, int? currentUserId) {
    return RefreshIndicator(
      onRefresh: _loadChats,
      child: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
            child: TextField(
              decoration: InputDecoration(
                hintText: 'Search chats',
                prefixIcon: const Icon(Icons.search),
                isDense: true,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(24)),
              ),
              onChanged: (value) => setState(() => _search = value),
            ),
          ),
          Expanded(
            child: chats.isEmpty
                ? const Center(child: Text('No chats yet. Tap + to start one.'))
                : ListView.builder(
                    itemCount: chats.length,
                    itemBuilder: (_, index) {
                      final chat = chats[index];
                      final title = chat.displayTitle(currentUserId);
                      return ListTile(
                        leading: CircleAvatar(
                          backgroundColor: WhatsAppColors.greenTeal,
                          foregroundColor: Colors.white,
                          child: chat.type == 'group'
                              ? const Icon(Icons.group)
                              : Text(title.isNotEmpty ? title[0].toUpperCase() : '?'),
                        ),
                        title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600)),
                        subtitle: Text(
                          chat.lastText?.isNotEmpty == true ? chat.lastText! : 'Start chatting',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        trailing: chat.unreadCount > 0
                            ? CircleAvatar(
                                radius: 11,
                                backgroundColor: WhatsAppColors.greenLight,
                                child: Text(
                                  '${chat.unreadCount}',
                                  style: const TextStyle(fontSize: 11, color: Colors.white),
                                ),
                              )
                            : null,
                        onTap: () async {
                          await Navigator.push(
                            context,
                            MaterialPageRoute(builder: (_) => ChatRoomScreen(chat: chat)),
                          );
                          _loadChats();
                        },
                      );
                    },
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildUpdatesTab() {
    if (_statuses.isEmpty) {
      return const Center(child: Text('No active statuses right now.'));
    }
    return RefreshIndicator(
      onRefresh: _loadStatuses,
      child: ListView.builder(
        itemCount: _statuses.length,
        itemBuilder: (_, index) {
          final status = _statuses[index];
          return ListTile(
            leading: Container(
              padding: const EdgeInsets.all(2),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: WhatsAppColors.greenLight, width: 2),
              ),
              child: CircleAvatar(
                child: Text(status.userName.isNotEmpty ? status.userName[0] : '?'),
              ),
            ),
            title: Text(status.userName),
            subtitle: Text(
              status.text.isNotEmpty ? status.text : 'Media status',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
            trailing: Text('${status.viewsCount} views', style: const TextStyle(fontSize: 12)),
          );
        },
      ),
    );
  }

  Widget _buildCommunitiesTab() {
    if (_communities.isEmpty) {
      return const Center(child: Text('No communities yet.'));
    }
    return RefreshIndicator(
      onRefresh: _loadCommunities,
      child: ListView.builder(
        itemCount: _communities.length,
        itemBuilder: (_, index) {
          final community = _communities[index];
          return ListTile(
            leading: const CircleAvatar(
              backgroundColor: WhatsAppColors.greenDark,
              foregroundColor: Colors.white,
              child: Icon(Icons.groups),
            ),
            title: Text(community.name, style: const TextStyle(fontWeight: FontWeight.w600)),
            subtitle: Text('${community.memberCount} members · ${community.chatCount} groups'),
          );
        },
      ),
    );
  }

  Widget _buildCallsTab() {
    if (_calls.isEmpty) {
      return const Center(child: Text('No recent calls.'));
    }
    return RefreshIndicator(
      onRefresh: _loadCalls,
      child: ListView.builder(
        itemCount: _calls.length,
        itemBuilder: (_, index) {
          final call = _calls[index];
          final missed = call.status == 'missed' || call.status == 'declined';
          return ListTile(
            leading: CircleAvatar(
              backgroundColor: missed ? Colors.red.shade100 : WhatsAppColors.greenTeal,
              foregroundColor: missed ? Colors.red : Colors.white,
              child: Icon(call.type == 'video' ? Icons.videocam : Icons.call),
            ),
            title: Text(call.chatName),
            subtitle: Text('${call.direction} · ${call.type} · ${call.status}'),
          );
        },
      ),
    );
  }
}
