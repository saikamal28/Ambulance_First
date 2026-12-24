import 'package:flutter/material.dart';
import '../theme/app_colors.dart';

class NotchedNavBar extends StatefulWidget {
  final int selectedIndex;
  final ValueChanged<int> onTabSelected;
  final bool showLabels;
  final bool reduceMotion;

  const NotchedNavBar({
    super.key,
    required this.selectedIndex,
    required this.onTabSelected,
    this.showLabels = true,
    this.reduceMotion = false,
  });

  @override
  State<NotchedNavBar> createState() => _NotchedNavBarState();
}

class _NotchedNavBarState extends State<NotchedNavBar> with TickerProviderStateMixin {
  late AnimationController _animController;
  late AnimationController _circlePopController;
  late Animation<double> _cxAnimation;
  late Animation<double> _circleScaleAnimation;

  double _previousCx = 0;
  double _targetCx = 0;
  double _lastBarWidth = 0;

  static const List<IconData> _tabIcons = [
    Icons.home_outlined,
    Icons.layers_outlined,
    Icons.grid_view_outlined,
    Icons.person_outline,
  ];

  static const List<String> _tabLabels = [
    'Home',
    'Bookings',
    'Services',
    'Profile',
  ];

  @override
  void initState() {
    super.initState();
    _animController = AnimationController(
      vsync: this,
      duration: Duration(milliseconds: widget.reduceMotion ? 1 : 380),
    );
    _circlePopController = AnimationController(
      vsync: this,
      duration: Duration(milliseconds: widget.reduceMotion ? 1 : 350),
    );

    _circleScaleAnimation = TweenSequence<double>([
      TweenSequenceItem(tween: Tween(begin: 0.85, end: 1.08), weight: 50),
      TweenSequenceItem(tween: Tween(begin: 1.08, end: 1.0), weight: 50),
    ]).animate(CurvedAnimation(
      parent: _circlePopController,
      curve: Curves.easeInOut,
    ));

    _circlePopController.value = 1.0;
  }

  @override
  void didUpdateWidget(covariant NotchedNavBar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.reduceMotion != widget.reduceMotion) {
      _animController.duration = Duration(milliseconds: widget.reduceMotion ? 1 : 380);
      _circlePopController.duration = Duration(milliseconds: widget.reduceMotion ? 1 : 350);
    }
    if (oldWidget.selectedIndex != widget.selectedIndex && !widget.reduceMotion) {
      _circlePopController.forward(from: 0.0);
    }
  }

  @override
  void dispose() {
    _animController.dispose();
    _circlePopController.dispose();
    super.dispose();
  }

  double _calculateCx(double totalWidth, int index) {
    final double pad = totalWidth < 350 ? 14.0 : 24.0;
    final double half = totalWidth < 350 ? 36.0 : 42.0;
    final double tabWidth = (totalWidth - 2 * pad) / 4;
    final double rawCx = pad + (index + 0.5) * tabWidth;
    final double minCx = 20.0 + half * 0.85;
    final double maxCx = totalWidth - 20.0 - half * 0.85;
    return rawCx.clamp(minCx, maxCx);
  }

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, constraints) {
        final double barWidth = constraints.maxWidth.clamp(280.0, 420.0);
        final double pad = barWidth < 350 ? 14.0 : 24.0;
        final double half = barWidth < 350 ? 36.0 : 42.0;
        final double newTargetCx = _calculateCx(barWidth, widget.selectedIndex);

        if (_previousCx == 0 || (_lastBarWidth - barWidth).abs() > 1.0) {
          _lastBarWidth = barWidth;
          _previousCx = newTargetCx;
          _targetCx = newTargetCx;
          _cxAnimation = AlwaysStoppedAnimation(newTargetCx);
        } else if ((_targetCx - newTargetCx).abs() > 0.1) {
          _previousCx = _cxAnimation.value;
          _targetCx = newTargetCx;
          if (widget.reduceMotion) {
            _cxAnimation = AlwaysStoppedAnimation(newTargetCx);
          } else {
            _cxAnimation = Tween<double>(begin: _previousCx, end: _targetCx).animate(
              CurvedAnimation(parent: _animController, curve: Curves.easeOutCubic),
            );
            _animController.forward(from: 0.0);
          }
        }

        final double tabWidth = (barWidth - 2 * pad) / 4;
        final double circleDiameter = barWidth < 350 ? 48.0 : 52.0;

        return Center(
          child: SizedBox(
            width: barWidth,
            height: 86.0,
            child: AnimatedBuilder(
              animation: Listenable.merge([_animController, _circlePopController]),
              builder: (context, child) {
                final double currentCx = _cxAnimation.value;

                return Stack(
                  clipBehavior: Clip.none,
                  children: [
                    // 1. Notched Bar Body
                    Positioned(
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: 72,
                      child: CustomPaint(
                        size: Size(barWidth, 72),
                        painter: NotchedBarPainter(cx: currentCx, half: half),
                      ),
                    ),

                    // 2. Active Lifted Circle
                    Positioned(
                      top: 0,
                      left: currentCx - (circleDiameter / 2),
                      child: Transform.scale(
                        scale: widget.reduceMotion ? 1.0 : _circleScaleAnimation.value,
                        child: Container(
                          width: circleDiameter,
                          height: circleDiameter,
                          decoration: BoxDecoration(
                            color: AppColors.navCream,
                            shape: BoxShape.circle,
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.primaryDark.withAlpha(30),
                                offset: const Offset(0, 4),
                                blurRadius: 12,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),

                    // 3. Tab Buttons & Icons
                    for (int i = 0; i < 4; i++)
                      Positioned(
                        left: pad + i * tabWidth,
                        width: tabWidth,
                        top: 0,
                        bottom: 0,
                        child: GestureDetector(
                          behavior: HitTestBehavior.opaque,
                          onTap: () => widget.onTabSelected(i),
                          child: _buildTabButton(i, barWidth),
                        ),
                      ),
                  ],
                );
              },
            ),
          ),
        );
      },
    );
  }

  Widget _buildTabButton(int index, double barWidth) {
    final bool isActive = widget.selectedIndex == index;
    final Duration posDuration =
        widget.reduceMotion ? Duration.zero : const Duration(milliseconds: 300);

    final double iconTop = isActive
        ? 14.0
        : (widget.showLabels ? 28.0 : 38.0);

    return Stack(
      alignment: Alignment.topCenter,
      children: [
        AnimatedPositioned(
          duration: posDuration,
          curve: Curves.easeOutBack,
          top: iconTop,
          child: AnimatedScale(
            duration: widget.reduceMotion ? Duration.zero : const Duration(milliseconds: 220),
            scale: isActive ? 1.08 : 1.0,
            child: Icon(
              _tabIcons[index],
              size: barWidth < 350 ? 22 : 24,
              color: isActive ? AppColors.primaryTeal : AppColors.secondaryText,
              semanticLabel: _tabLabels[index],
            ),
          ),
        ),
        if (widget.showLabels)
          Positioned(
            bottom: 10,
            left: 2,
            right: 2,
            child: Text(
              _tabLabels[index],
              textAlign: TextAlign.center,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: barWidth < 350 ? 10 : 11,
                fontWeight: isActive ? FontWeight.w700 : FontWeight.w600,
                color: isActive ? AppColors.primaryTeal : AppColors.secondaryText,
              ),
            ),
          ),
      ],
    );
  }
}

class NotchedBarPainter extends CustomPainter {
  final double cx;
  final double half;

  NotchedBarPainter({required this.cx, this.half = 42.0});

  @override
  void paint(Canvas canvas, Size size) {
    final double w = size.width;
    const double h = 72.0;
    const double r = 24.0;
    const double d = 44.0;

    final path = Path();
    path.moveTo(r, 0);
    path.lineTo((cx - half).clamp(r, w - r), 0);
    path.cubicTo(cx - half + 20.0, 0, cx - 25.0, d, cx, d);
    path.cubicTo(cx + 25.0, d, cx + half - 20.0, 0, (cx + half).clamp(r, w - r), 0);
    path.lineTo(w - r, 0);
    path.quadraticBezierTo(w, 0, w, r);
    path.lineTo(w, h - r);
    path.quadraticBezierTo(w, h, w - r, h);
    path.lineTo(r, h);
    path.quadraticBezierTo(0, h, 0, h - r);
    path.lineTo(0, r);
    path.quadraticBezierTo(0, 0, r, 0);
    path.close();

    final shadowPaint = Paint()
      ..color = AppColors.primaryDark.withAlpha(26)
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 12);
    canvas.drawPath(path.shift(const Offset(0, 6)), shadowPaint);

    final fillPaint = Paint()
      ..color = AppColors.navCream
      ..style = PaintingStyle.fill;
    canvas.drawPath(path, fillPaint);
  }

  @override
  bool shouldRepaint(covariant NotchedBarPainter oldDelegate) =>
      oldDelegate.cx != cx || oldDelegate.half != half;
}
