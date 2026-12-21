import 'package:material_ui/material_ui.dart';

import '../theme/whatsapp_theme.dart';
import '../widgets/chat_input.dart';
import '../widgets/chat_status_icon.dart';

class WhatsAppShell extends StatefulWidget {
  const WhatsAppShell({super.key, required this.onLogout});

  final VoidCallback onLogout;

  @override
  State<WhatsAppShell> createState() => _WhatsAppShellState();
}

class _WhatsAppShellState extends State<WhatsAppShell> {
  int _tab = 0;
  bool _dark = false;

  @override
  Widget build(BuildContext context) {
    final pages = [
      const ChatsPage(),
      const UpdatesPage(),
      const CommunitiesPage(),
      const CallsPage(),
    ];
    final titles = ['Chats', 'Updates', 'Communities', 'Calls'];
    final actions = [
      [
        IconButton(onPressed: () {}, icon: const Icon(Icons.camera_alt_outlined)),
        IconButton(onPressed: () {}, icon: const Icon(Icons.search)),
        PopupMenuButton<String>(
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'linked', child: Text('Linked devices')),
            PopupMenuItem(value: 'starred', child: Text('Starred messages')),
            PopupMenuItem(value: 'settings', child: Text('Settings')),
            PopupMenuItem(value: 'logout', child: Text('Log out')),
          ],
          onSelected: (value) {
            if (value == 'logout') widget.onLogout();
          },
        ),
      ],
      [
        IconButton(onPressed: () {}, icon: const Icon(Icons.search)),
        PopupMenuButton<String>(
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'status', child: Text('Status privacy')),
            PopupMenuItem(value: 'settings', child: Text('Settings')),
          ],
        ),
      ],
      [
        PopupMenuButton<String>(
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'settings', child: Text('Settings')),
          ],
        ),
      ],
      [
        IconButton(onPressed: () {}, icon: const Icon(Icons.search)),
        PopupMenuButton<String>(
          itemBuilder: (_) => const [
            PopupMenuItem(value: 'clear', child: Text('Clear call log')),
            PopupMenuItem(value: 'settings', child: Text('Settings')),
          ],
        ),
      ],
    ];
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
            ...actions[_tab],
          ],
        ),
        body: pages[_tab],
        bottomNavigationBar: NavigationBar(
          selectedIndex: _tab,
          labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
          onDestinationSelected: (value) => setState(() => _tab = value),
          destinations: [
            const NavigationDestination(
              icon: Icon(Icons.chat_bubble_outline),
              selectedIcon: Icon(Icons.chat_bubble),
              label: 'Chats',
            ),
            NavigationDestination(
              icon: _UpdateIcon(),
              label: 'Updates',
            ),
            NavigationDestination(
              icon: _CommunitiesIcon(),
              label: 'Communities',
            ),
            const NavigationDestination(
              icon: Icon(Icons.phone_outlined),
              selectedIcon: Icon(Icons.phone),
              label: 'Calls',
            ),
          ],
        ),
        floatingActionButton: _floatingAction(),
      ),
    );
  }

  Widget? _floatingAction() {
    switch (_tab) {
      case 0:
        return FloatingActionButton(
          onPressed: () {},
          child: const Icon(Icons.message),
        );
      case 1:
        return Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            FloatingActionButton.small(
              heroTag: 'edit-status',
              onPressed: () {},
              backgroundColor: Theme.of(context).colorScheme.surface,
              foregroundColor: WhatsAppColors.greenTeal,
              child: const Icon(Icons.edit),
            ),
            const SizedBox(height: 10),
            FloatingActionButton(
              heroTag: 'camera-status',
              onPressed: () {},
              child: const Icon(Icons.camera_alt),
            ),
          ],
        );
      case 2:
        return FloatingActionButton(
          onPressed: () {},
          child: const Icon(Icons.add),
        );
      default:
        return FloatingActionButton(
          onPressed: () {},
          child: const Icon(Icons.add_ic_call),
        );
    }
  }
}

class _UpdateIcon extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return const Stack(
      clipBehavior: Clip.none,
      children: [
        Icon(Icons.donut_large_outlined),
        Positioned(right: -2, top: -2, child: SizedBox(
          width: 8,
          height: 8,
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: WhatsAppColors.greenLight,
              shape: BoxShape.circle,
            ),
          ),
        )),
      ],
    );
  }
}

class _CommunitiesIcon extends StatelessWidget {
  @override
  Widget build(BuildContext context) {
    return const Icon(Icons.groups);
  }
}

class ChatsPage extends StatelessWidget {
  const ChatsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final chats = [
      ('Ahmed', 'Voice message', '10:42', '2', true),
      ('Work Team', 'Sara: Send me the file', '09:18', '', false),
      ('Mariam', 'See you tomorrow', 'Yesterday', '', false),
      ('Family', 'Photo', 'Yesterday', '5', false),
    ];
    return ListView.separated(
      itemCount: chats.length,
      separatorBuilder: (_, _) => Divider(
        height: 1,
        indent: 78,
        color: isDark ? const Color(0xFF202C33) : const Color(0xFFE7E7E7),
      ),
      itemBuilder: (context, index) {
        final chat = chats[index];
        return InkWell(
          onTap: () => Navigator.push(
            context,
            MaterialPageRoute(
              builder: (_) => WhatsAppChatScreen(name: chat.$1),
            ),
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
            child: Row(
              children: [
                CircleAvatar(
                  radius: 27,
                  backgroundColor: isDark
                      ? WhatsAppColors.darkSurface
                      : const Color(0xFFE9E9E9),
                  child: Text(chat.$1.characters.first,
                      style: const TextStyle(
                          fontSize: 20, fontWeight: FontWeight.w600)),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(chat.$1,
                          style: const TextStyle(
                              fontSize: 16, fontWeight: FontWeight.w600)),
                      const SizedBox(height: 4),
                      Row(
                        children: [
                          if (chat.$5)
                            const Icon(Icons.done_all,
                                size: 17,
                                color: WhatsAppColors.blueCheck),
                          if (chat.$5) const SizedBox(width: 3),
                          Expanded(
                            child: Text(chat.$2,
                                maxLines: 1,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(
                                    color: isDark
                                        ? Colors.white60
                                        : Colors.black54)),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.end,
                  children: [
                    Text(chat.$3,
                        style: TextStyle(
                            fontSize: 12,
                            color: chat.$4.isNotEmpty
                                ? WhatsAppColors.greenTeal
                                : (isDark
                                    ? Colors.white54
                                    : Colors.black45))),
                    if (chat.$4.isNotEmpty) ...[
                      const SizedBox(height: 5),
                      CircleAvatar(
                        radius: 9,
                        backgroundColor: WhatsAppColors.greenLight,
                        child: Text(chat.$4,
                            style: const TextStyle(
                                fontSize: 10,
                                color: WhatsAppColors.greenDark,
                                fontWeight: FontWeight.bold)),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class UpdatesPage extends StatelessWidget {
  const UpdatesPage({super.key});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return ListView(
      children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(16, 16, 16, 8),
          child: Text('Status',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
        ),
        ListTile(
          leading: Stack(
            children: [
              const CircleAvatar(
                radius: 27,
                child: Icon(Icons.person),
              ),
              Positioned(
                right: 0,
                bottom: 0,
                child: CircleAvatar(
                  radius: 10,
                  backgroundColor: isDark
                      ? WhatsAppColors.darkSurface
                      : Colors.white,
                  child: const CircleAvatar(
                    radius: 8,
                    backgroundColor: WhatsAppColors.greenTeal,
                    child: Icon(Icons.add, size: 12, color: Colors.white),
                  ),
                ),
              ),
            ],
          ),
          title: const Text('My status'),
          subtitle: const Text('Tap to add status update'),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
          child: Text('Recent updates',
              style: TextStyle(
                  color: isDark ? Colors.white60 : Colors.black54,
                  fontWeight: FontWeight.w600)),
        ),
        for (final name in ['Ahmed', 'Mariam', 'Sara'])
          ListTile(
            leading: CircleAvatar(
              radius: 27,
              backgroundColor: WhatsAppColors.greenLight,
              child: CircleAvatar(
                radius: 24,
                child: Text(name.characters.first),
              ),
            ),
            title: Text(name),
            subtitle: const Text('Today, 10:30 PM'),
          ),
        const Divider(),
        const Padding(
          padding: EdgeInsets.fromLTRB(16, 10, 16, 8),
          child: Text('Channels',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
        ),
        const ListTile(
          leading: CircleAvatar(child: Icon(Icons.public)),
          title: Text('News'),
          subtitle: Text('Follow'),
          trailing: Icon(Icons.chevron_right),
        ),
      ],
    );
  }
}

class CommunitiesPage extends StatelessWidget {
  const CommunitiesPage({super.key});

  @override
  Widget build(BuildContext context) {
    return const Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          CircleAvatar(
            radius: 45,
            backgroundColor: Color(0xFFE7F6F2),
            child: Icon(Icons.groups, size: 55, color: WhatsAppColors.greenTeal),
          ),
          SizedBox(height: 18),
          Text('Stay connected with a community',
              style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
          SizedBox(height: 8),
          Padding(
            padding: EdgeInsets.symmetric(horizontal: 48),
            child: Text(
              'Bring members together in topic-based groups.',
              textAlign: TextAlign.center,
            ),
          ),
        ],
      ),
    );
  }
}

class CallsPage extends StatelessWidget {
  const CallsPage({super.key});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return ListView(
      children: [
        ListTile(
          leading: CircleAvatar(
            backgroundColor: WhatsAppColors.greenTeal,
            child: const Icon(Icons.link, color: Colors.white),
          ),
          title: const Text('Create call link',
              style: TextStyle(fontWeight: FontWeight.w600)),
          subtitle: const Text('Share a link for your WhatsApp call'),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: Text('Recent',
              style: TextStyle(
                  color: isDark ? Colors.white60 : Colors.black54,
                  fontWeight: FontWeight.w600)),
        ),
        for (final name in ['Ahmed', 'Mariam'])
          ListTile(
            leading: CircleAvatar(child: Text(name.characters.first)),
            title: Text(name),
            subtitle: Row(
              children: [
                const Icon(Icons.call_made,
                    size: 15, color: WhatsAppColors.greenTeal),
                const SizedBox(width: 4),
                Text(name == 'Ahmed'
                    ? 'Today, 10:42 AM'
                    : 'Yesterday, 8:15 PM'),
              ],
            ),
            trailing: const Icon(Icons.videocam_outlined),
          ),
      ],
    );
  }
}

class WhatsAppChatScreen extends StatefulWidget {
  const WhatsAppChatScreen({super.key, required this.name});

  final String name;

  @override
  State<WhatsAppChatScreen> createState() => _WhatsAppChatScreenState();
}

class _WhatsAppChatScreenState extends State<WhatsAppChatScreen> {
  final _messages = <_Bubble>[
    _Bubble(text: 'Hi, how are you?', outgoing: false, time: '10:40'),
    _Bubble(
        text: 'I am good. Are we still meeting today?',
        outgoing: true,
        time: '10:41',
        status: 'read'),
    _Bubble(text: 'Yes, at 6 PM.', outgoing: false, time: '10:42'),
  ];
  _Bubble? _replying;

  void _send(String text) {
    setState(() {
      _messages.add(_Bubble(
          text: text,
          outgoing: true,
          time: 'Now',
          status: 'pending'));
    });
  }

  void _onAttachment(String type) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text('$type selected')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 0,
        title: Row(
          children: [
            const CircleAvatar(
              radius: 18,
              child: Icon(Icons.person),
            ),
            const SizedBox(width: 10),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(widget.name,
                    style: const TextStyle(
                        fontSize: 16, fontWeight: FontWeight.w600)),
                const Text('online',
                    style: TextStyle(fontSize: 12, color: Colors.white70)),
              ],
            ),
          ],
        ),
        actions: [
          IconButton(onPressed: () {}, icon: const Icon(Icons.videocam)),
          IconButton(onPressed: () {}, icon: const Icon(Icons.phone)),
          IconButton(onPressed: () {}, icon: const Icon(Icons.more_vert)),
        ],
      ),
      body: Container(
        decoration: BoxDecoration(
          color: isDark
              ? WhatsAppColors.darkBackground
              : WhatsAppColors.chatBackground,
        ),
        child: Column(
          children: [
            Expanded(
              child: ListView.builder(
                padding: const EdgeInsets.all(8),
                itemCount: _messages.length,
                itemBuilder: (context, index) {
                  final message = _messages[index];
                  return _SwipeReply(
                    onReply: () =>
                        setState(() => _replying = message),
                    child: Align(
                      alignment: message.outgoing
                          ? Alignment.centerRight
                          : Alignment.centerLeft,
                      child: GestureDetector(
                        onLongPress: () => _showMessageActions(message),
                        child: Container(
                          constraints: const BoxConstraints(maxWidth: 520),
                          margin: const EdgeInsets.symmetric(
                              vertical: 3, horizontal: 4),
                          padding: const EdgeInsets.fromLTRB(9, 5, 7, 5),
                          decoration: BoxDecoration(
                            color: message.outgoing
                                ? (isDark
                                    ? WhatsAppColors.darkBubble
                                    : WhatsAppColors.outgoingLight)
                                : (isDark
                                    ? WhatsAppColors.darkSurface
                                    : WhatsAppColors.incomingLight),
                            borderRadius: BorderRadius.only(
                              topLeft: const Radius.circular(8),
                              topRight: const Radius.circular(8),
                              bottomLeft: message.outgoing
                                  ? const Radius.circular(8)
                                  : const Radius.circular(2),
                              bottomRight: message.outgoing
                                  ? const Radius.circular(2)
                                  : const Radius.circular(8),
                            ),
                            boxShadow: const [
                              BoxShadow(
                                color: Color(0x22000000),
                                blurRadius: 1,
                                offset: Offset(0, 1),
                              ),
                            ],
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Flexible(child: Text(message.text)),
                              const SizedBox(width: 7),
                              Padding(
                                padding:
                                    const EdgeInsets.only(bottom: 1),
                                child: Text(message.time,
                                    style: TextStyle(
                                        fontSize: 10,
                                        color: isDark
                                            ? Colors.white54
                                            : Colors.black45)),
                              ),
                              if (message.outgoing) ...[
                                const SizedBox(width: 3),
                                ChatStatusIcon(status: message.status),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
            if (_replying != null)
              Container(
                height: 46,
                padding: const EdgeInsets.symmetric(horizontal: 10),
                decoration: BoxDecoration(
                  color: isDark
                      ? WhatsAppColors.darkSurface
                      : Colors.white,
                  border: const Border(
                      left: BorderSide(
                          color: WhatsAppColors.greenTeal, width: 4)),
                ),
                child: Row(
                  children: [
                    Expanded(
                        child: Text(_replying!.text,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis)),
                    IconButton(
                      onPressed: () =>
                          setState(() => _replying = null),
                      icon: const Icon(Icons.close),
                    ),
                  ],
                ),
              ),
            ChatInput(onSend: _send, onAttachment: _onAttachment),
          ],
        ),
      ),
    );
  }

  void _showMessageActions(_Bubble message) {
    showModalBottomSheet<void>(
      context: context,
      builder: (context) => SafeArea(
        child: Wrap(
          children: [
            const Padding(
              padding: EdgeInsets.all(12),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                children: [
                  Text('👍'), Text('❤️'), Text('😂'), Text('😮'),
                  Text('😢'), Text('🙏'),
                ],
              ),
            ),
            ListTile(
              leading: const Icon(Icons.reply),
              title: const Text('Reply'),
              onTap: () {
                Navigator.pop(context);
                setState(() => _replying = message);
              },
            ),
            const ListTile(
                leading: Icon(Icons.forward), title: Text('Forward')),
            const ListTile(
                leading: Icon(Icons.push_pin_outlined),
                title: Text('Pin')),
            const ListTile(
                leading: Icon(Icons.star_border), title: Text('Star')),
            ListTile(
              leading: const Icon(Icons.delete_outline),
              title: const Text('Delete'),
              onTap: () {
                Navigator.pop(context);
                setState(() => _messages.remove(message));
              },
            ),
          ],
        ),
      ),
    );
  }
}

class _Bubble {
  _Bubble({
    required this.text,
    required this.outgoing,
    required this.time,
    this.status = 'sent',
  });

  final String text;
  final bool outgoing;
  final String time;
  final String status;
}

class _SwipeReply extends StatefulWidget {
  const _SwipeReply({required this.child, required this.onReply});

  final Widget child;
  final VoidCallback onReply;

  @override
  State<_SwipeReply> createState() => _SwipeReplyState();
}

class _SwipeReplyState extends State<_SwipeReply> {
  double _offset = 0;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onHorizontalDragUpdate: (details) {
        setState(() {
          _offset = (_offset + details.delta.dx).clamp(-8, 70).toDouble();
        });
      },
      onHorizontalDragEnd: (_) {
        if (_offset > 45) widget.onReply();
        setState(() => _offset = 0);
      },
      child: Transform.translate(
        offset: Offset(_offset, 0),
        child: Stack(
          children: [
            if (_offset > 15)
              const Positioned(
                left: 8,
                top: 18,
                child: Icon(Icons.reply, color: Colors.grey),
              ),
            widget.child,
          ],
        ),
      ),
    );
  }
}
