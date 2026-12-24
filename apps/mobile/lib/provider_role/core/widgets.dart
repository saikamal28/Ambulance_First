import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import 'theme/app_theme.dart';
import '../domain/models.dart';

const _softShadow = [
  BoxShadow(color: Color(0x141C1B1A), blurRadius: 24, offset: Offset(0, 8)),
];

class AppCard extends StatelessWidget {
  const AppCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(20),
    this.color = AppColors.card,
    this.radius = 24,
    this.border = true,
    this.onTap,
  });
  final Widget child;
  final EdgeInsetsGeometry padding;
  final Color color;
  final double radius;
  final bool border;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: color,
      borderRadius: BorderRadius.circular(radius),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(radius),
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(radius),
            border: border
                ? Border.all(color: AppColors.line.withValues(alpha: .75))
                : null,
          ),
          child: child,
        ),
      ),
    );
  }
}

class CircleIconButton extends StatelessWidget {
  const CircleIconButton({
    super.key,
    required this.icon,
    required this.label,
    required this.onPressed,
    this.size = 48,
    this.iconSize = 20,
    this.badge = false,
    this.background = AppColors.card,
  });
  final IconData icon;
  /// What the button does, read out by a screen reader.
  final String label;
  final VoidCallback onPressed;
  final double size;
  final double iconSize;
  final bool badge;
  final Color background;

  @override
  Widget build(BuildContext context) => Material(
    color: background,
    shape: const CircleBorder(),
    child: InkWell(
      customBorder: const CircleBorder(),
      onTap: onPressed,
      child: SizedBox(
        width: size,
        height: size,
        child: Stack(
          alignment: Alignment.center,
          children: [
            Icon(icon, size: iconSize, color: AppColors.ink, semanticLabel: label),
            if (badge)
              Positioned(
                right: 8,
                top: 8,
                child: Container(
                  width: 10,
                  height: 10,
                  decoration: const BoxDecoration(
                    color: AppColors.amber,
                    shape: BoxShape.circle,
                    border: Border.fromBorderSide(
                      BorderSide(color: Colors.white, width: 2),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    ),
  );
}

class PrimaryButton extends StatelessWidget {
  const PrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.enabled = true,
    this.color = AppColors.amber,
    this.textColor = AppColors.ink,
    this.height = 56,
    this.icon,
  });
  final String label;
  final VoidCallback? onPressed;
  final bool enabled;
  final Color color;
  final Color textColor;
  final double height;
  final IconData? icon;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: double.infinity,
    height: height,
    child: FilledButton(
      onPressed: enabled ? onPressed : null,
      style: FilledButton.styleFrom(
        backgroundColor: enabled ? color : AppColors.sunken,
        disabledBackgroundColor: AppColors.sunken,
        foregroundColor: enabled ? textColor : AppColors.muted,
        disabledForegroundColor: AppColors.muted,
        shape: const StadiumBorder(),
        elevation: 0,
        padding: const EdgeInsets.symmetric(horizontal: 20),
        textStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
      ),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          if (icon != null) ...[Icon(icon, size: 18), const SizedBox(width: 8)],
          Text(label, maxLines: 1, overflow: TextOverflow.ellipsis),
        ],
      ),
    ),
  );
}

class PageHeader extends StatelessWidget {
  const PageHeader({
    super.key,
    required this.title,
    required this.onBack,
    this.trailing,
  });
  final String title;
  final VoidCallback onBack;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 4, bottom: 16),
    child: Row(
      children: [
        CircleIconButton(icon: LucideIcons.arrowLeft, label: 'Back', onPressed: onBack),
        Expanded(
          child: Text(
            title,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.titleLarge
                ?.copyWith(fontWeight: FontWeight.w700),
          ),
        ),
        SizedBox(width: 48, height: 48, child: Center(child: trailing)),
      ],
    ),
  );
}

class ServicePill extends StatelessWidget {
  const ServicePill({super.key, required this.group});
  final ServiceGroup group;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .9),
      borderRadius: BorderRadius.circular(999),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(serviceIcon(group), size: 13, color: AppColors.serviceInk(group)),
        const SizedBox(width: 5),
        Flexible(
          child: Text(
            group.label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: AppColors.serviceInk(group),
            ),
          ),
        ),
      ],
    ),
  );
}

class StatusPill extends StatelessWidget {
  const StatusPill({super.key, required this.state});
  final BookingState state;

  @override
  Widget build(BuildContext context) {
    final (label, icon, fill, ink) = switch (state) {
      BookingState.newRequest => (
        'New request',
        LucideIcons.sparkles,
        AppColors.amberTint,
        const Color(0xFF7A5800),
      ),
      BookingState.accepting => (
        'Accepting…',
        LucideIcons.clock,
        AppColors.amberTint,
        const Color(0xFF7A5800),
      ),
      BookingState.accepted => (
        'Accepted',
        LucideIcons.checkCircle,
        AppColors.oliveTint,
        AppColors.oliveInk,
      ),
      BookingState.upcoming => (
        'Upcoming',
        LucideIcons.calendar,
        AppColors.oliveTint,
        AppColors.oliveInk,
      ),
      BookingState.inProgress => (
        'In progress',
        LucideIcons.activity,
        AppColors.amberTint,
        const Color(0xFF7A5800),
      ),
      BookingState.completed => (
        'Completed',
        LucideIcons.checkCircle,
        AppColors.sunken,
        AppColors.muted,
      ),
      BookingState.cancelled => (
        'Cancelled',
        LucideIcons.x,
        AppColors.brickTint,
        AppColors.brick,
      ),
      BookingState.replacementArranging => (
        'Replacement being arranged',
        LucideIcons.clock,
        AppColors.amberTint,
        const Color(0xFF7A5800),
      ),
      BookingState.replacementConfirmed => (
        'Replacement confirmed',
        LucideIcons.userCheck,
        AppColors.oliveTint,
        AppColors.oliveInk,
      ),
      BookingState.conflict => (
        'No longer available',
        LucideIcons.alertCircle,
        AppColors.brickTint,
        AppColors.brick,
      ),
      BookingState.statusUnknown => (
        'Status unknown',
        LucideIcons.helpCircle,
        AppColors.sunken,
        AppColors.muted,
      ),
      BookingState.proposed => (
        'Proposed',
        LucideIcons.calendar,
        AppColors.amberTint,
        const Color(0xFF7A5800),
      ),
      BookingState.confirmed => (
        'Confirmed',
        LucideIcons.checkCircle,
        AppColors.oliveTint,
        AppColors.oliveInk,
      ),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        color: fill,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 13, color: ink),
          const SizedBox(width: 5),
          Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              color: ink,
            ),
          ),
        ],
      ),
    );
  }
}

IconData serviceIcon(ServiceGroup group) => switch (group) {
  ServiceGroup.doctor => LucideIcons.stethoscope,
  ServiceGroup.nurse => LucideIcons.syringe,
  ServiceGroup.lab => LucideIcons.beaker,
  ServiceGroup.attendant => LucideIcons.heart,
  ServiceGroup.dietitian => LucideIcons.heart,
  ServiceGroup.equipment => LucideIcons.package,
  ServiceGroup.rehabilitation => LucideIcons.scale,
  ServiceGroup.operations => LucideIcons.users,
};

class GroupGlyph extends StatelessWidget {
  const GroupGlyph({super.key, required this.group, this.size = 64});
  final ServiceGroup group;
  final double size;
  @override
  Widget build(BuildContext context) => Container(
    width: size,
    height: size,
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .52),
      shape: BoxShape.circle,
    ),
    child: Icon(
      serviceIcon(group),
      size: size * .52,
      color: AppColors.serviceInk(group),
    ),
  );
}

class HomeHeroScene extends StatelessWidget {
  const HomeHeroScene({super.key, this.evening = false});
  final bool evening;
  @override
  Widget build(BuildContext context) => SizedBox(
    height: 110,
    width: double.infinity,
    child: CustomPaint(painter: _ScenePainter(evening: evening)),
  );
}

class _ScenePainter extends CustomPainter {
  const _ScenePainter({required this.evening});
  final bool evening;
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..style = PaintingStyle.fill;
    p.color = evening ? const Color(0xFFBCAA9A) : const Color(0xFFFFE7A6);
    canvas.drawCircle(Offset(size.width * .72, size.height * .27), 20, p);
    p.color = evening ? const Color(0xFF987D70) : const Color(0xFFF2B94B);
    final hill1 = Path()
      ..moveTo(0, size.height * .73)
      ..quadraticBezierTo(
        size.width * .25,
        size.height * .31,
        size.width * .49,
        size.height * .74,
      )
      ..quadraticBezierTo(
        size.width * .72,
        size.height * .29,
        size.width,
        size.height * .62,
      )
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawPath(hill1, p);
    p.color = evening ? const Color(0xFF6F675A) : const Color(0xFF8DA52F);
    final hill2 = Path()
      ..moveTo(0, size.height * .87)
      ..quadraticBezierTo(
        size.width * .28,
        size.height * .54,
        size.width * .56,
        size.height * .87,
      )
      ..quadraticBezierTo(
        size.width * .81,
        size.height * .59,
        size.width,
        size.height * .82,
      )
      ..lineTo(size.width, size.height)
      ..lineTo(0, size.height)
      ..close();
    canvas.drawPath(hill2, p);
    p.color = evening ? const Color(0xFF564D44) : const Color(0xFF617A2E);
    for (final x in [size.width * .12, size.width * .88]) {
      final tree = Path()
        ..moveTo(x, size.height * .52)
        ..lineTo(x - 10, size.height * .75)
        ..lineTo(x + 10, size.height * .75)
        ..close();
      canvas.drawPath(tree, p);
      canvas.drawRect(Rect.fromLTWH(x - 1.5, size.height * .73, 3, 15), p);
    }
    final bird = Paint()
      ..color = const Color(0xFF745E47)
      ..strokeWidth = 1.5
      ..style = PaintingStyle.stroke
      ..strokeCap = StrokeCap.round;
    for (final x in [size.width * .2, size.width * .31]) {
      final path = Path()
        ..moveTo(x - 5, size.height * .23)
        ..quadraticBezierTo(x, size.height * .16, x + 5, size.height * .23);
      canvas.drawPath(path, bird);
    }
  }

  @override
  bool shouldRepaint(covariant _ScenePainter oldDelegate) =>
      oldDelegate.evening != evening;
}

class FloatingTabBar extends StatelessWidget {
  const FloatingTabBar({
    super.key,
    required this.selectedIndex,
    required this.newCount,
    required this.onSelected,
  });
  final int selectedIndex;
  final int newCount;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.fromLTRB(16, 0, 16, 12),
    padding: const EdgeInsets.all(7),
    decoration: BoxDecoration(
      color: AppColors.card,
      borderRadius: BorderRadius.circular(28),
      boxShadow: _softShadow,
    ),
    child: Row(
      children: [
        _TabItem(
          index: 0,
          selectedIndex: selectedIndex,
          label: 'Home',
          icon: LucideIcons.home,
          onTap: onSelected,
        ),
        _TabItem(
          index: 1,
          selectedIndex: selectedIndex,
          label: 'Appointments',
          icon: LucideIcons.calendar,
          onTap: onSelected,
          count: newCount,
        ),
        _TabItem(
          index: 2,
          selectedIndex: selectedIndex,
          label: 'Profile',
          icon: LucideIcons.user,
          onTap: onSelected,
        ),
      ],
    ),
  );
}

class _TabItem extends StatelessWidget {
  const _TabItem({
    required this.index,
    required this.selectedIndex,
    required this.label,
    required this.icon,
    required this.onTap,
    this.count = 0,
  });
  final int index, selectedIndex, count;
  final String label;
  final IconData icon;
  final ValueChanged<int> onTap;
  @override
  Widget build(BuildContext context) {
    final selected = index == selectedIndex;
    return Expanded(
      child: Semantics(
        button: true,
        label: count > 0 && index == 1 ? '$label, $count new requests' : label,
        selected: selected,
        child: InkWell(
          borderRadius: BorderRadius.circular(22),
          onTap: () => onTap(index),
          child: AnimatedContainer(
            duration: const Duration(milliseconds: 120),
            height: 52,
            padding: const EdgeInsets.symmetric(horizontal: 5),
            decoration: BoxDecoration(
              color: selected ? AppColors.amberTint : Colors.transparent,
              borderRadius: BorderRadius.circular(22),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(
                  icon,
                  size: 20,
                  color: selected ? AppColors.ink : AppColors.muted,
                ),
                const SizedBox(width: 6),
                Flexible(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: selected ? FontWeight.w700 : FontWeight.w500,
                      color: selected ? AppColors.ink : AppColors.muted,
                    ),
                  ),
                ),
                if (count > 0 && index == 1) ...[
                  const SizedBox(width: 4),
                  Container(
                    width: 17,
                    height: 17,
                    alignment: Alignment.center,
                    decoration: const BoxDecoration(
                      color: AppColors.amber,
                      shape: BoxShape.circle,
                    ),
                    child: Text(
                      '$count',
                      style: const TextStyle(
                        fontSize: 9,
                        fontWeight: FontWeight.w700,
                        color: AppColors.ink,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class DetailRow extends StatelessWidget {
  const DetailRow({
    super.key,
    required this.icon,
    required this.title,
    this.subtitle,
  });
  final IconData icon;
  final String title;
  final String? subtitle;
  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Icon(icon, size: 17, color: AppColors.muted),
      const SizedBox(width: 12),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                height: 1.4,
              ),
            ),
            if (subtitle != null) ...[
              const SizedBox(height: 2),
              Text(
                subtitle!,
                style: const TextStyle(
                  fontSize: 13,
                  color: AppColors.muted,
                  height: 1.4,
                ),
              ),
            ],
          ],
        ),
      ),
    ],
  );
}

class SectionTitle extends StatelessWidget {
  const SectionTitle(this.label, {super.key, this.trailing});
  final String label;
  final Widget? trailing;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            fontSize: 20,
            fontWeight: FontWeight.w700,
            letterSpacing: -.35,
          ),
        ),
      ),
      if (trailing != null) const SizedBox(width: 12),
      if (trailing != null) trailing!,
    ],
  );
}
