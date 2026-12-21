import 'package:chat_app/main.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('WhatsApp app builds', (WidgetTester tester) async {
    await tester.pumpWidget(const WhatsAppApp());
    expect(find.byType(WhatsAppApp), findsOneWidget);
  });
}
