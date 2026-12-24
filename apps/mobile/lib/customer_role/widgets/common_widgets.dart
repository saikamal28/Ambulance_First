import 'package:flutter/material.dart';
import '../theme/app_colors.dart';
import '../theme/app_motion.dart';

IconData mapAppIcon(String name) {
  switch (name) {
    case 'Ambulance':
    case 'ambulance':
      return Icons.local_hospital_outlined;
    case 'Plane':
    case 'plane':
      return Icons.flight_outlined;
    case 'TrainFront':
    case 'train':
      return Icons.train_outlined;
    case 'Baby':
    case 'baby':
      return Icons.child_care_outlined;
    case 'Flower2':
    case 'flower':
      return Icons.spa_outlined;
    case 'House':
    case 'Home':
    case 'home':
      return Icons.home_outlined;
    case 'Activity':
    case 'activity':
      return Icons.monitor_heart_outlined;
    case 'Stethoscope':
      return Icons.medical_services_outlined;
    case 'HeartPulse':
      return Icons.favorite_outline;
    case 'FlaskConical':
      return Icons.science_outlined;
    case 'Syringe':
      return Icons.vaccines_outlined;
    case 'ShieldHeart':
      return Icons.volunteer_activism_outlined;
    case 'Sparkles':
      return Icons.auto_awesome_outlined;
    case 'UserCheck':
      return Icons.how_to_reg_outlined;
    case 'ClipboardList':
      return Icons.assignment_outlined;
    case 'Crosshair':
      return Icons.my_location_outlined;
    case 'FileCheck':
      return Icons.fact_check_outlined;
    case 'Utensils':
      return Icons.restaurant_outlined;
    case 'Layers':
      return Icons.layers_outlined;
    case 'CheckCircle2':
      return Icons.check_circle_outline;
    case 'ShieldCheck':
      return Icons.verified_user_outlined;
    case 'Package':
      return Icons.inventory_2_outlined;
    case 'Wind':
      return Icons.air_outlined;
    case 'Trophy':
      return Icons.emoji_events_outlined;
    case 'MessageSquare':
      return Icons.chat_bubble_outline;
    default:
      return Icons.medical_information_outlined;
  }
}

class PrimaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  final IconData? trailingIcon;
  final Color? backgroundColor;

  const PrimaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.loading = false,
    this.trailingIcon,
    this.backgroundColor,
  });

  @override
  Widget build(BuildContext context) {
    final Color bg = backgroundColor ?? AppColors.primaryTeal;
    final bool enabled = onPressed != null && !loading;

    return TactilePressWrapper(
      enabled: enabled,
      child: SizedBox(
        width: double.infinity,
        height: 48,
        child: ElevatedButton(
          onPressed: enabled ? onPressed : null,
          style: ElevatedButton.styleFrom(
            backgroundColor: bg,
            disabledBackgroundColor: AppColors.cardBorder,
            foregroundColor: Colors.white,
            disabledForegroundColor: AppColors.secondaryText,
            elevation: 0,
            shape: const StadiumBorder(),
            padding: const EdgeInsets.symmetric(horizontal: 20),
          ),
          child: loading
              ? const Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    SizedBox(
                      width: 18,
                      height: 18,
                      child: CircularProgressIndicator(
                        strokeWidth: 2.2,
                        color: Colors.white,
                      ),
                    ),
                    SizedBox(width: 10),
                    Text(
                      'Processing...',
                      style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                    ),
                  ],
                )
              : Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Flexible(
                      child: Text(
                        label,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                      ),
                    ),
                    if (trailingIcon != null) ...[
                      const SizedBox(width: 8),
                      Icon(trailingIcon, size: 18),
                    ],
                  ],
                ),
        ),
      ),
    );
  }
}

class SecondaryButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final IconData? leadingIcon;
  final Color? textColor;

  const SecondaryButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.leadingIcon,
    this.textColor,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: double.infinity,
      height: 48,
      child: OutlinedButton(
        onPressed: onPressed,
        style: OutlinedButton.styleFrom(
          backgroundColor: Colors.white,
          foregroundColor: textColor ?? AppColors.primaryDark,
          side: const BorderSide(color: AppColors.cardBorder),
          shape: const StadiumBorder(),
          padding: const EdgeInsets.symmetric(horizontal: 18),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          mainAxisSize: MainAxisSize.min,
          children: [
            if (leadingIcon != null) ...[
              Icon(leadingIcon, size: 18),
              const SizedBox(width: 8),
            ],
            Flexible(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

enum StatusPillVariant { brand, success, warning, muted }

class StatusPill extends StatelessWidget {
  final String label;
  final StatusPillVariant variant;
  final IconData? icon;

  const StatusPill({
    super.key,
    required this.label,
    this.variant = StatusPillVariant.brand,
    this.icon,
  });

  @override
  Widget build(BuildContext context) {
    Color bg;
    Color fg;
    Color border;
    switch (variant) {
      case StatusPillVariant.brand:
        bg = AppColors.ambulanceBorderRed;
        fg = AppColors.ambulanceCrimson;
        border = AppColors.ambulanceBorderRed;
        break;
      case StatusPillVariant.success:
        bg = AppColors.primaryTealLight;
        fg = AppColors.successGreen;
        border = AppColors.successBorder;
        break;
      case StatusPillVariant.warning:
        bg = AppColors.warningLight;
        fg = AppColors.warningAmber;
        border = AppColors.warningBorder;
        break;
      case StatusPillVariant.muted:
        bg = AppColors.backgroundLight;
        fg = AppColors.secondaryText;
        border = AppColors.cardBorder;
        break;
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: fg),
            const SizedBox(width: 5),
          ],
          Text(
            label,
            style: TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w600,
              color: fg,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}

class DriverCard extends StatelessWidget {
  final String driverName;
  final double rating;

  /// Completed trips from the server; nothing is shown when unknown or zero.
  final int? completedTrips;
  final String vehiclePlate;
  final String supportType;

  const DriverCard({
    super.key,
    required this.driverName,
    required this.rating,
    this.completedTrips,
    required this.vehiclePlate,
    required this.supportType,
  });

  String get _initials {
    final parts = driverName.trim().split(RegExp(r'\s+')).where((e) => e.isNotEmpty).take(2).toList();
    if (parts.isEmpty) return 'DR';
    return parts.map((e) => e[0].toUpperCase()).join();
  }

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.cardBorder),
        boxShadow: [
          BoxShadow(
            color: AppColors.primaryDark.withAlpha(15),
            blurRadius: 12,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      child: LayoutBuilder(
        builder: (context, constraints) {
          final bool compact = constraints.maxWidth < 330;
          final leftRow = Row(
            children: [
              Stack(
                children: [
                  Container(
                    width: 46,
                    height: 46,
                    decoration: BoxDecoration(
                      color: AppColors.primaryTealLight,
                      shape: BoxShape.circle,
                      border: Border.all(color: Colors.white, width: 2),
                    ),
                    alignment: Alignment.center,
                    child: Text(
                      _initials,
                      style: const TextStyle(
                        fontWeight: FontWeight.w700,
                        fontSize: 16,
                        color: AppColors.primaryTeal,
                      ),
                    ),
                  ),
                  Positioned(
                    right: 0,
                    bottom: 0,
                    child: Container(
                      width: 12,
                      height: 12,
                      decoration: BoxDecoration(
                        color: AppColors.successGreen,
                        shape: BoxShape.circle,
                        border: Border.all(color: Colors.white, width: 2),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Flexible(
                          child: Text(
                            driverName,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: AppColors.primaryDark,
                            ),
                          ),
                        ),
                        const SizedBox(width: 6),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                          decoration: BoxDecoration(
                            color: AppColors.primaryTealLight,
                            borderRadius: BorderRadius.circular(999),
                          ),
                          child: const Text(
                            'Verified',
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w600,
                              color: AppColors.primaryTeal,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const Text(
                      'Ambulance Pilot',
                      style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                    Row(
                      children: [
                        const Icon(Icons.star, size: 13, color: AppColors.goldUnread),
                        const SizedBox(width: 3),
                        Text(
                          // 0 = nobody has rated this driver yet (no made-up score)
                          rating > 0 ? rating.toStringAsFixed(1) : 'New',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        if ((completedTrips ?? 0) > 0) ...[
                          const SizedBox(width: 4),
                          Text(
                            completedTrips == 1 ? '(1 trip)' : '($completedTrips trips)',
                            style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                          ),
                        ],
                      ],
                    ),
                  ],
                ),
              ),
            ],
          );

          final rightInfo = Column(
            crossAxisAlignment: compact ? CrossAxisAlignment.start : CrossAxisAlignment.end,
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                decoration: BoxDecoration(
                  color: AppColors.backgroundLight,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    const Icon(Icons.local_hospital_outlined, size: 14, color: AppColors.primaryTeal),
                    const SizedBox(width: 5),
                    Text(
                      vehiclePlate,
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 5),
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(Icons.medical_services_outlined, size: 13, color: AppColors.primaryTeal),
                  const SizedBox(width: 4),
                  Flexible(
                    child: Text(
                      supportType,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                    ),
                  ),
                ],
              ),
            ],
          );

          if (compact) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                leftRow,
                const Divider(height: 18, color: AppColors.cardBorder),
                rightInfo,
              ],
            );
          }

          return Row(
            children: [
              Expanded(child: leftRow),
              const SizedBox(width: 10),
              rightInfo,
            ],
          );
        },
      ),
    );
  }
}

class JourneyStep {
  final String id;
  final String label;
  final String? time;
  final bool isConfirmed;
  final bool isCurrent;

  const JourneyStep({
    required this.id,
    required this.label,
    this.time,
    required this.isConfirmed,
    this.isCurrent = false,
  });
}

class JourneyLineWidget extends StatelessWidget {
  final List<JourneyStep> steps;
  final bool vertical;

  const JourneyLineWidget({
    super.key,
    required this.steps,
    this.vertical = false,
  });

  @override
  Widget build(BuildContext context) {
    if (vertical) {
      return Column(
        children: [
          for (int i = 0; i < steps.length; i++)
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Column(
                  children: [
                    Container(
                      width: 18,
                      height: 18,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: steps[i].isConfirmed
                            ? AppColors.primaryTeal
                            : Colors.white,
                        border: Border.all(
                          color: steps[i].isConfirmed || steps[i].isCurrent
                              ? AppColors.primaryTeal
                              : AppColors.cardBorder,
                          width: 2,
                        ),
                      ),
                      child: steps[i].isConfirmed
                          ? const Icon(Icons.check, size: 11, color: Colors.white)
                          : null,
                    ),
                    if (i < steps.length - 1)
                      Container(
                        width: 2,
                        height: 28,
                        color: steps[i].isConfirmed && steps[i + 1].isConfirmed
                            ? AppColors.primaryTeal
                            : AppColors.cardBorder,
                      ),
                  ],
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Padding(
                    padding: const EdgeInsets.only(bottom: 14),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          steps[i].label,
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: steps[i].isCurrent || steps[i].isConfirmed
                                ? FontWeight.w700
                                : FontWeight.w500,
                            color: steps[i].isConfirmed || steps[i].isCurrent
                                ? AppColors.primaryDark
                                : AppColors.secondaryText,
                          ),
                        ),
                        if (steps[i].time != null && steps[i].time!.isNotEmpty)
                          Text(
                            steps[i].time!,
                            style: const TextStyle(
                              fontSize: 11.5,
                              color: AppColors.secondaryText,
                              fontFeatures: [FontFeature.tabularFigures()],
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ],
            ),
        ],
      );
    }

    return Row(
      children: [
        for (int i = 0; i < steps.length; i++) ...[
          Expanded(
            child: Column(
              children: [
                Row(
                  children: [
                    if (i > 0)
                      Expanded(
                        child: Container(
                          height: 2.5,
                          color: steps[i].isConfirmed
                              ? AppColors.primaryTeal
                              : AppColors.cardBorder,
                        ),
                      )
                    else
                      const Spacer(),
                    Container(
                      width: 16,
                      height: 16,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: steps[i].isConfirmed
                            ? AppColors.primaryTeal
                            : (steps[i].isCurrent ? Colors.white : AppColors.backgroundLight),
                        border: Border.all(
                          color: steps[i].isConfirmed || steps[i].isCurrent
                              ? AppColors.primaryTeal
                              : AppColors.cardBorder,
                          width: 2,
                        ),
                      ),
                      child: steps[i].isConfirmed
                          ? const Icon(Icons.check, size: 10, color: Colors.white)
                          : null,
                    ),
                    if (i < steps.length - 1)
                      Expanded(
                        child: Container(
                          height: 2.5,
                          color: steps[i + 1].isConfirmed
                              ? AppColors.primaryTeal
                              : AppColors.cardBorder,
                        ),
                      )
                    else
                      const Spacer(),
                  ],
                ),
                const SizedBox(height: 5),
                Text(
                  steps[i].label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 10,
                    fontWeight: steps[i].isCurrent ? FontWeight.w700 : FontWeight.w500,
                    color: steps[i].isCurrent
                        ? AppColors.primaryTeal
                        : (steps[i].isConfirmed ? AppColors.primaryDark : AppColors.secondaryText),
                  ),
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}

class TripProgress extends StatelessWidget {
  final String currentStage;

  const TripProgress({super.key, required this.currentStage});

  @override
  Widget build(BuildContext context) {
    const order = ['en_route', 'arrived', 'picked_up', 'in_transit', 'completed'];
    final idx = order.indexOf(currentStage);
    // 'driver_accepted': the driver has accepted but not set off; "En route" is next, not done yet.
    final accepted = currentStage == 'driver_accepted';
    final activeIdx = idx >= 0 ? idx : 0;

    final steps = [
      JourneyStep(id: 'en_route', label: 'En route', isConfirmed: !accepted && activeIdx >= 0, isCurrent: activeIdx == 0),
      JourneyStep(id: 'arrived', label: 'At pickup', isConfirmed: activeIdx >= 1, isCurrent: activeIdx == 1),
      JourneyStep(id: 'picked_up', label: 'Picked up', isConfirmed: activeIdx >= 2, isCurrent: activeIdx == 2),
      JourneyStep(id: 'in_transit', label: 'In transit', isConfirmed: activeIdx >= 3, isCurrent: activeIdx == 3),
      JourneyStep(id: 'completed', label: 'Completed', isConfirmed: activeIdx >= 4, isCurrent: activeIdx == 4),
    ];

    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: JourneyLineWidget(steps: steps),
    );
  }
}

class StepHeader extends StatelessWidget {
  final int currentStep;
  final int totalSteps;
  final String title;
  final VoidCallback onBack;
  final String? eyebrow;

  const StepHeader({
    super.key,
    required this.currentStep,
    this.totalSteps = 4,
    required this.title,
    required this.onBack,
    this.eyebrow,
  });

  @override
  Widget build(BuildContext context) {
    final double ratio = (currentStep / totalSteps).clamp(0.0, 1.0);
    return Container(
      color: Colors.white,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
            child: Row(
              children: [
                Semantics(button: true, label: 'Back', child: InkWell(
                  onTap: onBack,
                  borderRadius: BorderRadius.circular(999),
                  child: Container(
                    width: 42,
                    height: 42,
                    decoration: BoxDecoration(
                      color: AppColors.backgroundLight,
                      shape: BoxShape.circle,
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: const Icon(Icons.chevron_left, color: AppColors.primaryDark, size: 22),
                  ),
                )),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        eyebrow != null
                            ? '$eyebrow • Step $currentStep of $totalSteps'
                            : 'Step $currentStep of $totalSteps',
                        style: const TextStyle(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryTeal,
                          letterSpacing: 0.4,
                        ),
                      ),
                      Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          LinearProgressIndicator(
            value: ratio,
            minHeight: 4,
            backgroundColor: AppColors.cardBorder,
            valueColor: const AlwaysStoppedAnimation<Color>(AppColors.primaryTeal),
          ),
        ],
      ),
    );
  }
}

class SimpleScreenHeader extends StatelessWidget {
  final String title;
  final String? subtitle;
  final VoidCallback onBack;
  final Widget? trailing;

  const SimpleScreenHeader({
    super.key,
    required this.title,
    this.subtitle,
    required this.onBack,
    this.trailing,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
      decoration: const BoxDecoration(
        color: Colors.white,
        border: Border(bottom: BorderSide(color: AppColors.cardBorder)),
      ),
      child: Row(
        children: [
          Semantics(button: true, label: 'Back', child: InkWell(
            onTap: onBack,
            borderRadius: BorderRadius.circular(999),
            child: Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: AppColors.backgroundLight,
                shape: BoxShape.circle,
                border: Border.all(color: AppColors.cardBorder),
              ),
              child: const Icon(Icons.chevron_left, color: AppColors.primaryDark, size: 22),
            ),
          )),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (subtitle != null)
                  Text(
                    subtitle!,
                    style: const TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primaryTeal,
                    ),
                  ),
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryDark,
                  ),
                ),
              ],
            ),
          ),
          if (trailing != null) trailing!,
        ],
      ),
    );
  }
}

class OfflineBanner extends StatelessWidget {
  final String message;

  const OfflineBanner({
    super.key,
    this.message = 'Operating in offline mode. Viewing cached request data.',
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: BoxDecoration(
        color: AppColors.navCream,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Row(
        children: [
          const Icon(Icons.wifi_off_outlined, size: 18, color: AppColors.warningAmber),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w500,
                color: AppColors.warningAmber,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class EmptyStateCard extends StatelessWidget {
  final String title;
  final String description;
  final IconData icon;
  final String? actionText;
  final VoidCallback? onAction;

  const EmptyStateCard({
    super.key,
    required this.title,
    required this.description,
    required this.icon,
    this.actionText,
    this.onAction,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(24),
      decoration: BoxDecoration(
        color: AppColors.navCream,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: Column(
        children: [
          Container(
            width: 48,
            height: 48,
            decoration: BoxDecoration(
              color: AppColors.ambulanceBorderRed,
              borderRadius: BorderRadius.circular(12),
            ),
            child: Icon(icon, color: AppColors.ambulanceCrimson, size: 24),
          ),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: AppColors.primaryDark,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            description,
            textAlign: TextAlign.center,
            style: const TextStyle(
              fontSize: 13,
              color: AppColors.secondaryText,
              height: 1.4,
            ),
          ),
          if (actionText != null && onAction != null) ...[
            const SizedBox(height: 16),
            SizedBox(
              height: 42,
              child: ElevatedButton(
                onPressed: onAction,
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primaryTeal,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: const StadiumBorder(),
                  padding: const EdgeInsets.symmetric(horizontal: 20),
                ),
                child: Text(
                  actionText!,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
                ),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

Future<T?> showAppBottomSheet<T>({
  required BuildContext context,
  required String title,
  required Widget child,
}) {
  return showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.white,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (ctx) {
      return SafeArea(
        child: Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 12,
            bottom: 20 + MediaQuery.of(ctx).viewInsets.bottom,
          ),
          child: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    margin: const EdgeInsets.only(bottom: 14),
                    decoration: BoxDecoration(
                      color: AppColors.cardBorder,
                      borderRadius: BorderRadius.circular(999),
                    ),
                  ),
                ),
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        title,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                    ),
                    Semantics(button: true, label: 'Close', child: InkWell(
                      onTap: () => Navigator.of(ctx).pop(),
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        width: 40,
                        height: 40,
                        decoration: const BoxDecoration(
                          color: AppColors.backgroundLight,
                          shape: BoxShape.circle,
                        ),
                        child: const Icon(Icons.close, color: AppColors.secondaryText, size: 20),
                      ),
                    )),
                  ],
                ),
                const SizedBox(height: 14),
                child,
              ],
            ),
          ),
        ),
      );
    },
  );
}

class TactilePressWrapper extends StatefulWidget {
  final Widget child;
  final bool enabled;

  const TactilePressWrapper({
    super.key,
    required this.child,
    this.enabled = true,
  });

  @override
  State<TactilePressWrapper> createState() => _TactilePressWrapperState();
}

class _TactilePressWrapperState extends State<TactilePressWrapper> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) {
    final bool disableAnim = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    return Listener(
      onPointerDown: widget.enabled ? (_) => setState(() => _pressed = true) : null,
      onPointerUp: widget.enabled ? (_) => setState(() => _pressed = false) : null,
      onPointerCancel: widget.enabled ? (_) => setState(() => _pressed = false) : null,
      child: AnimatedScale(
        scale: (_pressed && widget.enabled) ? 0.97 : 1.0,
        duration: AppMotion.resolve(AppMotion.durPress, reduceMotion: disableAnim),
        curve: AppMotion.easeOut,
        child: widget.child,
      ),
    );
  }
}

class LivePulseDot extends StatefulWidget {
  final Color color;
  final bool animate;
  final double size;

  const LivePulseDot({
    super.key,
    required this.color,
    this.animate = true,
    this.size = 8,
  });

  @override
  State<LivePulseDot> createState() => _LivePulseDotState();
}

class _LivePulseDotState extends State<LivePulseDot> with SingleTickerProviderStateMixin {
  late AnimationController _ctrl;

  @override
  void initState() {
    super.initState();
    _ctrl = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 1400),
    );
    if (widget.animate) _ctrl.repeat();
  }

  @override
  void didUpdateWidget(covariant LivePulseDot oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.animate && !_ctrl.isAnimating) {
      _ctrl.repeat();
    } else if (!widget.animate && _ctrl.isAnimating) {
      _ctrl.stop();
      _ctrl.value = 0.0;
    }
  }

  @override
  void dispose() {
    _ctrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.animate) {
      return Container(
        width: widget.size,
        height: widget.size,
        decoration: BoxDecoration(color: widget.color, shape: BoxShape.circle),
      );
    }

    return SizedBox(
      width: widget.size * 2.2,
      height: widget.size * 2.2,
      child: Stack(
        alignment: Alignment.center,
        children: [
          AnimatedBuilder(
            animation: _ctrl,
            builder: (context, _) {
              final double scale = 1.0 + _ctrl.value * 1.2;
              final int alpha = ((1.0 - _ctrl.value) * 140).round().clamp(0, 255);
              return Transform.scale(
                scale: scale,
                child: Container(
                  width: widget.size,
                  height: widget.size,
                  decoration: BoxDecoration(
                    color: widget.color.withAlpha(alpha),
                    shape: BoxShape.circle,
                  ),
                ),
              );
            },
          ),
          Container(
            width: widget.size,
            height: widget.size,
            decoration: BoxDecoration(color: widget.color, shape: BoxShape.circle),
          ),
        ],
      ),
    );
  }
}

