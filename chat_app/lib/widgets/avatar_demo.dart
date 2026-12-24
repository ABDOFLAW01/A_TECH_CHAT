import 'package:material_ui/material_ui.dart';
import 'avatar.dart';

/// Demonstration screen showing different Avatar variants and use cases
class AvatarDemoScreen extends StatelessWidget {
  const AvatarDemoScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Avatar Component Demo'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildSection(
              'Size Variants',
              Column(
                children: [
                  _buildDemoRow(
                    'Extra Small (32px)',
                    Avatar(
                      alt: 'John Doe',
                      fallbackName: 'John Doe',
                      size: AvatarSize.xs,
                    ),
                  ),
                  _buildDemoRow(
                    'Small (40px)',
                    Avatar(
                      alt: 'Jane Smith',
                      fallbackName: 'Jane Smith',
                      size: AvatarSize.sm,
                    ),
                  ),
                  _buildDemoRow(
                    'Medium (60px)',
                    Avatar(
                      alt: 'Mike Johnson',
                      fallbackName: 'Mike Johnson',
                      size: AvatarSize.md,
                    ),
                  ),
                  _buildDemoRow(
                    'Large (200px)',
                    Avatar(
                      alt: 'Sarah Williams',
                      fallbackName: 'Sarah Williams',
                      size: AvatarSize.lg,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            _buildSection(
              'Online Status',
              Column(
                children: [
                  _buildDemoRow(
                    'Online User',
                    Avatar(
                      alt: 'Alice Brown',
                      fallbackName: 'Alice Brown',
                      size: AvatarSize.md,
                      isOnline: true,
                    ),
                  ),
                  _buildDemoRow(
                    'Offline User',
                    Avatar(
                      alt: 'Bob Wilson',
                      fallbackName: 'Bob Wilson',
                      size: AvatarSize.md,
                      isOnline: false,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            _buildSection(
              'Loading State',
              Column(
                children: [
                  _buildDemoRow(
                    'Loading Avatar',
                    Avatar(
                      alt: 'Loading User',
                      fallbackName: 'Loading User',
                      size: AvatarSize.md,
                      loading: true,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            _buildSection(
              'Internationalization',
              Column(
                children: [
                  _buildDemoRow(
                    'English Name',
                    Avatar(
                      alt: 'David Martinez',
                      fallbackName: 'David Martinez',
                      size: AvatarSize.md,
                    ),
                  ),
                  _buildDemoRow(
                    'Arabic Name',
                    Avatar(
                      alt: 'محمد أحمد',
                      fallbackName: 'محمد أحمد',
                      size: AvatarSize.md,
                    ),
                  ),
                  _buildDemoRow(
                    'Mixed Characters',
                    Avatar(
                      alt: 'Ahmed علي',
                      fallbackName: 'Ahmed علي',
                      size: AvatarSize.md,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            _buildSection(
              'Edge Cases',
              Column(
                children: [
                  _buildDemoRow(
                    'Single Word',
                    Avatar(
                      alt: 'Superman',
                      fallbackName: 'Superman',
                      size: AvatarSize.md,
                    ),
                  ),
                  _buildDemoRow(
                    'Empty Name',
                    Avatar(
                      alt: '',
                      fallbackName: '',
                      size: AvatarSize.md,
                    ),
                  ),
                  _buildDemoRow(
                    'Extra Spaces',
                    Avatar(
                      alt: '  John   Doe  ',
                      fallbackName: '  John   Doe  ',
                      size: AvatarSize.md,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            _buildSection(
              'Custom Background Colors',
              Column(
                children: [
                  _buildDemoRow(
                    'Red Background',
                    Avatar(
                      alt: 'Red User',
                      fallbackName: 'Red User',
                      size: AvatarSize.md,
                      backgroundColor: Colors.red,
                    ),
                  ),
                  _buildDemoRow(
                    'Blue Background',
                    Avatar(
                      alt: 'Blue User',
                      fallbackName: 'Blue User',
                      size: AvatarSize.md,
                      backgroundColor: Colors.blue,
                    ),
                  ),
                  _buildDemoRow(
                    'Purple Background',
                    Avatar(
                      alt: 'Purple User',
                      fallbackName: 'Purple User',
                      size: AvatarSize.md,
                      backgroundColor: Colors.purple,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 24),
            _buildSection(
              'Practical Examples',
              Column(
                children: [
                  _buildDemoRow(
                    'Chat List Item',
                    ListTile(
                      leading: Avatar(
                        alt: 'Chat User',
                        fallbackName: 'Chat User',
                        size: AvatarSize.sm,
                        isOnline: true,
                      ),
                      title: const Text('Chat User'),
                      subtitle: const Text('Last message preview...'),
                    ),
                  ),
                  _buildDemoRow(
                    'Group Member',
                    Row(
                      children: [
                        Avatar(
                          alt: 'Member 1',
                          fallbackName: 'Member 1',
                          size: AvatarSize.xs,
                        ),
                        const SizedBox(width: 8),
                        const Text('Member 1'),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSection(String title, Widget child) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.bold,
          ),
        ),
        const SizedBox(height: 12),
        child,
      ],
    );
  }

  Widget _buildDemoRow(String label, Widget avatar) {
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 8),
      child: Row(
        children: [
          SizedBox(
            width: 200,
            child: Text(label),
          ),
          avatar,
        ],
      ),
    );
  }
}
