import 'package:material_ui/material_ui.dart';

import '../theme/whatsapp_theme.dart';

class ChatStatusIcon extends StatelessWidget {
  const ChatStatusIcon({
    super.key,
    required this.status,
  });

  final String status;

  @override
  Widget build(BuildContext context) {
    switch (status) {
      case 'pending':
      case 'clock':
        return const SizedBox(
          width: 13,
          height: 13,
          child: CircularProgressIndicator(strokeWidth: 1.5),
        );
      case 'read':
        return const Icon(Icons.done_all,
            size: 16, color: WhatsAppColors.blueCheck);
      case 'delivered':
        return const Icon(Icons.done_all, size: 16, color: Colors.grey);
      default:
        return const Icon(Icons.done, size: 16, color: Colors.grey);
    }
  }
}
