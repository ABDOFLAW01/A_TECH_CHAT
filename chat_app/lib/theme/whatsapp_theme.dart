import 'package:material_ui/material_ui.dart';

class WhatsAppColors {
  static const greenDark = Color(0xFF075E54);
  static const greenTeal = Color(0xFF128C7E);
  static const greenLight = Color(0xFF25D366);
  static const darkBackground = Color(0xFF0B141A);
  static const darkSurface = Color(0xFF202C33);
  static const darkBubble = Color(0xFF005C4B);
  static const blueCheck = Color(0xFF53BDEB);
  static const incomingLight = Color(0xFFFFFFFF);
  static const outgoingLight = Color(0xFFD9FDD3);
  static const chatBackground = Color(0xFFEFEAE2);

  static ThemeData light() {
    final scheme = ColorScheme.fromSeed(
      seedColor: greenTeal,
      brightness: Brightness.light,
      primary: greenDark,
      secondary: greenTeal,
      surface: Colors.white,
    );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: Colors.white,
      appBarTheme: const AppBarTheme(
        backgroundColor: greenDark,
        foregroundColor: Colors.white,
        elevation: 0,
        centerTitle: false,
        titleTextStyle: TextStyle(
          color: Colors.white,
          fontSize: 21,
          fontWeight: FontWeight.w600,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: Colors.white,
        indicatorColor: const Color(0xFFE7F6F2),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => TextStyle(
            color: states.contains(WidgetState.selected)
                ? greenDark
                : Colors.black54,
            fontWeight: states.contains(WidgetState.selected)
                ? FontWeight.w700
                : FontWeight.w500,
            fontSize: 12,
          ),
        ),
        iconTheme: WidgetStateProperty.resolveWith(
          (states) => IconThemeData(
            color: states.contains(WidgetState.selected)
                ? greenDark
                : Colors.black54,
          ),
        ),
      ),
      floatingActionButtonTheme: const FloatingActionButtonThemeData(
        backgroundColor: greenLight,
        foregroundColor: greenDark,
      ),
    );
  }

  static ThemeData dark() {
    final scheme = ColorScheme.fromSeed(
      seedColor: greenTeal,
      brightness: Brightness.dark,
      primary: greenTeal,
      secondary: greenLight,
      surface: darkSurface,
    );
    return ThemeData(
      useMaterial3: true,
      colorScheme: scheme,
      scaffoldBackgroundColor: darkBackground,
      appBarTheme: const AppBarTheme(
        backgroundColor: darkSurface,
        foregroundColor: Colors.white,
        elevation: 0,
        titleTextStyle: TextStyle(
          color: Colors.white,
          fontSize: 21,
          fontWeight: FontWeight.w600,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: darkSurface,
        indicatorColor: const Color(0xFF2A3942),
        labelTextStyle: WidgetStateProperty.resolveWith(
          (states) => TextStyle(
            color: states.contains(WidgetState.selected)
                ? greenLight
                : Colors.white70,
            fontSize: 12,
          ),
        ),
      ),
      floatingActionButtonTheme: const FloatingActionButtonThemeData(
        backgroundColor: greenTeal,
        foregroundColor: Colors.white,
      ),
    );
  }
}

class AvatarSizes {
  static const double xs = 32.0;
  static const double sm = 40.0;
  static const double md = 60.0;
  static const double lg = 200.0;
}
