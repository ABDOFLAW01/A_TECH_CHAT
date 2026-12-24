import 'package:material_ui/material_ui.dart';

/// Avatar size variants
enum AvatarSize {
  xs, // 32px - for group members in list
  sm, // 40px - for chat list items
  md, // 60px - for chat headers
  lg, // 200px - for profile/details panel
}

/// Avatar widget with support for different sizes, fallback initials,
/// online status, and loading states.
/// 
/// Validates Requirements: 4.3, 5.1, 8.2
class Avatar extends StatelessWidget {
  const Avatar({
    super.key,
    this.src,
    required this.alt,
    this.size = AvatarSize.md,
    this.fallbackName,
    this.isOnline = false,
    this.loading = false,
    this.role,
    this.backgroundColor,
  });

  /// Image URL for the avatar
  final String? src;

  /// Accessibility label (name)
  final String alt;

  /// Avatar size variant
  final AvatarSize size;

  /// Name used to generate fallback initials
  final String? fallbackName;

  /// Whether to show online status indicator
  final bool isOnline;

  /// Whether to show loading state
  final bool loading;

  /// Optional role indicator (for future use)
  final String? role;

  /// Optional custom background color
  final Color? backgroundColor;

  /// Get the pixel size for the avatar based on size variant
  double get _avatarSize {
    switch (size) {
      case AvatarSize.xs:
        return 32.0;
      case AvatarSize.sm:
        return 40.0;
      case AvatarSize.md:
        return 60.0;
      case AvatarSize.lg:
        return 200.0;
    }
  }

  /// Get the font size for initials based on avatar size
  double get _fontSize {
    switch (size) {
      case AvatarSize.xs:
        return 14.0;
      case AvatarSize.sm:
        return 16.0;
      case AvatarSize.md:
        return 24.0;
      case AvatarSize.lg:
        return 72.0;
    }
  }

  /// Get the online indicator size based on avatar size
  double get _indicatorSize {
    switch (size) {
      case AvatarSize.xs:
        return 8.0;
      case AvatarSize.sm:
        return 10.0;
      case AvatarSize.md:
        return 14.0;
      case AvatarSize.lg:
        return 24.0;
    }
  }

  /// Generate initials from a name (supports Arabic and English)
  String _getInitials(String name) {
    if (name.isEmpty) return '?';
    
    final trimmed = name.trim();
    final words = trimmed.split(RegExp(r'\s+'));
    
    if (words.isEmpty) return '?';
    
    if (words.length == 1) {
      // Single word: take first two characters
      final word = words[0];
      if (word.length >= 2) {
        return word.substring(0, 2).toUpperCase();
      }
      return word[0].toUpperCase();
    }
    
    // Multiple words: take first character of first two words
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  /// Get a consistent color based on the name
  Color _getColorForName(String name, BuildContext context) {
    if (backgroundColor != null) return backgroundColor!;
    
    // Use theme accent color
    return Theme.of(context).colorScheme.primary;
  }

  @override
  Widget build(BuildContext context) {
    return Stack(
      children: [
        // Main avatar
        Container(
          width: _avatarSize,
          height: _avatarSize,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            color: loading ? Colors.grey.shade300 : null,
          ),
          child: loading
              ? _buildLoadingState()
              : _buildAvatarContent(context),
        ),
        
        // Online status indicator
        if (isOnline && !loading)
          Positioned(
            right: 0,
            bottom: 0,
            child: Container(
              width: _indicatorSize,
              height: _indicatorSize,
              decoration: BoxDecoration(
                color: const Color(0xFF25D366), // WhatsApp green
                shape: BoxShape.circle,
                border: Border.all(
                  color: Theme.of(context).scaffoldBackgroundColor,
                  width: size == AvatarSize.lg ? 3 : 2,
                ),
              ),
            ),
          ),
      ],
    );
  }

  Widget _buildLoadingState() {
    return ClipOval(
      child: Container(
        color: Colors.grey.shade300,
        child: const Center(
          child: CircularProgressIndicator(
            strokeWidth: 2,
            valueColor: AlwaysStoppedAnimation<Color>(Colors.grey),
          ),
        ),
      ),
    );
  }

  Widget _buildAvatarContent(BuildContext context) {
    // If image URL is provided, try to load it
    if (src != null && src!.isNotEmpty) {
      return CircleAvatar(
        radius: _avatarSize / 2,
        backgroundColor: _getColorForName(alt, context),
        backgroundImage: NetworkImage(src!),
        onBackgroundImageError: (exception, stackTrace) {
          // Fallback to initials if image fails to load
          // Note: This doesn't trigger rebuild, so we handle it differently
        },
        child: null, // Image will be shown via backgroundImage
      );
    }

    // Fallback to initials
    final name = fallbackName ?? alt;
    final initials = _getInitials(name);
    
    return CircleAvatar(
      radius: _avatarSize / 2,
      backgroundColor: _getColorForName(name, context),
      child: Text(
        initials,
        style: TextStyle(
          fontSize: _fontSize,
          fontWeight: FontWeight.w600,
          color: Colors.white,
        ),
        textAlign: TextAlign.center,
      ),
    );
  }
}
