import 'package:material_ui/material_ui.dart';

import '../theme/whatsapp_theme.dart';

typedef AttachmentCallback = void Function(String type);

class ChatInput extends StatefulWidget {
  const ChatInput({
    super.key,
    required this.onSend,
    required this.onAttachment,
  });

  final ValueChanged<String> onSend;
  final AttachmentCallback onAttachment;

  @override
  State<ChatInput> createState() => _ChatInputState();
}

class _ChatInputState extends State<ChatInput> {
  final _controller = TextEditingController();
  bool _recording = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _send() {
    final text = _controller.text.trim();
    if (text.isEmpty) return;
    widget.onSend(text);
    _controller.clear();
  }

  void _showAttachments() {
    showModalBottomSheet<void>(
      context: context,
      backgroundColor: Colors.transparent,
      builder: (context) {
        final items = [
          ('المستندات', Icons.description, Colors.indigo),
          ('الكاميرا', Icons.camera_alt, Colors.pink),
          ('المعرض', Icons.photo, Colors.deepPurple),
          ('الصوت', Icons.headphones, Colors.orange),
          ('الموقع', Icons.location_on, Colors.green),
          ('جهة اتصال', Icons.person, Colors.blue),
          ('استبيان', Icons.bar_chart, Colors.amber),
        ];
        return SafeArea(
          child: Container(
            margin: const EdgeInsets.all(12),
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: Theme.of(context).colorScheme.surface,
              borderRadius: BorderRadius.circular(20),
            ),
            child: Wrap(
              alignment: WrapAlignment.center,
              spacing: 18,
              runSpacing: 18,
              children: items
                  .map(
                    (item) => SizedBox(
                      width: 86,
                      child: InkWell(
                        onTap: () {
                          Navigator.pop(context);
                          widget.onAttachment(item.$1);
                        },
                        child: Column(
                          children: [
                            CircleAvatar(
                              radius: 27,
                              backgroundColor: item.$3,
                              child: Icon(item.$2, color: Colors.white),
                            ),
                            const SizedBox(height: 6),
                            Text(item.$1,
                                textAlign: TextAlign.center,
                                style: const TextStyle(fontSize: 12)),
                          ],
                        ),
                      ),
                    ),
                  )
                  .toList(),
            ),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final surface = isDark ? WhatsAppColors.darkSurface : Colors.white;
    return SafeArea(
      top: false,
      child: Container(
        padding: const EdgeInsets.fromLTRB(6, 6, 6, 8),
        color: isDark ? WhatsAppColors.darkBackground : const Color(0xFFF0F0F0),
        child: Row(
          children: [
            if (_recording)
              Expanded(
                child: Container(
                  height: 48,
                  decoration: BoxDecoration(
                    color: surface,
                    borderRadius: BorderRadius.circular(24),
                  ),
                  child: Row(
                    children: [
                      IconButton(
                        onPressed: () =>
                            setState(() => _recording = false),
                        icon: const Icon(Icons.delete_outline, color: Colors.red),
                      ),
                      const Icon(Icons.fiber_manual_record,
                          size: 14, color: Colors.red),
                      const SizedBox(width: 8),
                      const Text('0:02'),
                      const Spacer(),
                      Row(
                        children: List.generate(
                          16,
                          (index) => Container(
                            width: 2,
                            height: 8 + (index % 5) * 3,
                            margin: const EdgeInsets.symmetric(horizontal: 1),
                            color: isDark ? Colors.white70 : Colors.black54,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                    ],
                  ),
                ),
              )
            else
              Expanded(
                child: Container(
                  height: 48,
                  decoration: BoxDecoration(
                    color: surface,
                    borderRadius: BorderRadius.circular(24),
                  ),
                  child: Row(
                    children: [
                      IconButton(
                        onPressed: () {},
                        icon: Icon(Icons.emoji_emotions_outlined,
                            color: isDark ? Colors.white70 : Colors.grey),
                      ),
                      Expanded(
                        child: TextField(
                          controller: _controller,
                          onChanged: (_) => setState(() {}),
                          decoration: const InputDecoration(
                            hintText: 'Message',
                            border: InputBorder.none,
                            isDense: true,
                          ),
                        ),
                      ),
                      IconButton(
                        onPressed: _showAttachments,
                        icon: Icon(Icons.attach_file,
                            color: isDark ? Colors.white70 : Colors.grey),
                      ),
                      IconButton(
                        onPressed: () {},
                        icon: Icon(Icons.camera_alt,
                            color: isDark ? Colors.white70 : Colors.grey),
                      ),
                    ],
                  ),
                ),
              ),
            const SizedBox(width: 6),
            GestureDetector(
              onLongPress: () => setState(() => _recording = true),
              onTap: _controller.text.trim().isEmpty
                  ? () => setState(() => _recording = true)
                  : _send,
              child: CircleAvatar(
                radius: 24,
                backgroundColor: WhatsAppColors.greenTeal,
                child: Icon(
                  _controller.text.trim().isEmpty
                      ? Icons.mic
                      : Icons.send,
                  color: Colors.white,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
