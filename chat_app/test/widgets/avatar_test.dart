import 'package:material_ui/material_ui.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:chat_app/widgets/avatar.dart';

void main() {
  group('Avatar Widget Tests', () {
    testWidgets('renders with initials fallback for English name', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.md,
            ),
          ),
        ),
      );

      expect(find.text('JD'), findsOneWidget);
    });

    testWidgets('renders with initials fallback for Arabic name', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'محمد علي',
              fallbackName: 'محمد علي',
              size: AvatarSize.md,
            ),
          ),
        ),
      );

      expect(find.text('مع'), findsOneWidget);
    });

    testWidgets('renders single character for single word name', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John',
              fallbackName: 'John',
              size: AvatarSize.sm,
            ),
          ),
        ),
      );

      expect(find.text('JO'), findsOneWidget);
    });

    testWidgets('renders question mark for empty name', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: '',
              fallbackName: '',
              size: AvatarSize.sm,
            ),
          ),
        ),
      );

      expect(find.text('?'), findsOneWidget);
    });

    testWidgets('shows online indicator when isOnline is true', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.md,
              isOnline: true,
            ),
          ),
        ),
      );

      // Find the online indicator container
      final indicator = find.descendant(
        of: find.byType(Stack),
        matching: find.byWidgetPredicate(
          (widget) =>
              widget is Positioned &&
              widget.right == 0 &&
              widget.bottom == 0,
        ),
      );

      expect(indicator, findsOneWidget);
    });

    testWidgets('does not show online indicator when isOnline is false', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.md,
              isOnline: false,
            ),
          ),
        ),
      );

      // Should not find online indicator
      final indicator = find.descendant(
        of: find.byType(Stack),
        matching: find.byWidgetPredicate(
          (widget) =>
              widget is Positioned &&
              widget.right == 0 &&
              widget.bottom == 0,
        ),
      );

      expect(indicator, findsNothing);
    });

    testWidgets('shows loading state when loading is true', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.md,
              loading: true,
            ),
          ),
        ),
      );

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
    });

    testWidgets('renders correct size for xs variant', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.xs,
            ),
          ),
        ),
      );

      final container = tester.widget<Container>(
        find.descendant(
          of: find.byType(Stack),
          matching: find.byType(Container).first,
        ),
      );

      expect(container.constraints?.maxWidth, 32.0);
      expect(container.constraints?.maxHeight, 32.0);
    });

    testWidgets('renders correct size for sm variant', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.sm,
            ),
          ),
        ),
      );

      final container = tester.widget<Container>(
        find.descendant(
          of: find.byType(Stack),
          matching: find.byType(Container).first,
        ),
      );

      expect(container.constraints?.maxWidth, 40.0);
      expect(container.constraints?.maxHeight, 40.0);
    });

    testWidgets('renders correct size for md variant', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.md,
            ),
          ),
        ),
      );

      final container = tester.widget<Container>(
        find.descendant(
          of: find.byType(Stack),
          matching: find.byType(Container).first,
        ),
      );

      expect(container.constraints?.maxWidth, 60.0);
      expect(container.constraints?.maxHeight, 60.0);
    });

    testWidgets('renders correct size for lg variant', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.lg,
            ),
          ),
        ),
      );

      final container = tester.widget<Container>(
        find.descendant(
          of: find.byType(Stack),
          matching: find.byType(Container).first,
        ),
      );

      expect(container.constraints?.maxWidth, 200.0);
      expect(container.constraints?.maxHeight, 200.0);
    });

    testWidgets('uses custom background color when provided', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: 'John Doe',
              fallbackName: 'John Doe',
              size: AvatarSize.md,
              backgroundColor: Colors.red,
            ),
          ),
        ),
      );

      final circleAvatar = tester.widget<CircleAvatar>(find.byType(CircleAvatar));
      expect(circleAvatar.backgroundColor, Colors.red);
    });

    testWidgets('handles names with extra whitespace', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: Avatar(
              alt: '  John   Doe  ',
              fallbackName: '  John   Doe  ',
              size: AvatarSize.md,
            ),
          ),
        ),
      );

      expect(find.text('JD'), findsOneWidget);
    });
  });
}
