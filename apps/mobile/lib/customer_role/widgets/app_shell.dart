import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import 'notched_nav_bar.dart';

class AppShell extends StatelessWidget {
  final Widget child;

  const AppShell({super.key, required this.child});

  int _tabToIndex(MainTab tab) {
    switch (tab) {
      case MainTab.home:
        return 0;
      case MainTab.bookings:
        return 1;
      case MainTab.services:
        return 2;
      case MainTab.profile:
        return 3;
    }
  }

  MainTab _indexToTab(int idx) {
    switch (idx) {
      case 0:
        return MainTab.home;
      case 1:
        return MainTab.bookings;
      case 2:
        return MainTab.services;
      case 3:
      default:
        return MainTab.profile;
    }
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final double width = MediaQuery.of(context).size.width;
    final bool isDesktop = width >= 768.0;
    final bool showMobileNav = !isDesktop && state.isTabBarVisible;

    return PopScope(
      canPop: !state.canGoBack,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop && state.canGoBack) {
          state.goBack();
        }
      },
      child: Scaffold(
        backgroundColor: state.highContrast ? Colors.white : AppColors.backgroundLight,
        body: SafeArea(
          bottom: false,
          child: Stack(
            children: [
              Column(
                children: [
                  if (isDesktop && state.isTabBarVisible) _buildDesktopTopNav(context, state),
                  Expanded(
                    child: Align(
                      alignment: Alignment.topCenter,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 896),
                        child: child,
                      ),
                    ),
                  ),
                ],
              ),

              // Floating Mobile Bottom Tab Bar (under 768px)
              if (showMobileNav)
                Positioned(
                  left: 8,
                  right: 8,
                  bottom: 8 + MediaQuery.of(context).padding.bottom,
                  child: NotchedNavBar(
                    selectedIndex: _tabToIndex(state.activeTab),
                    showLabels: state.showTabLabels,
                    reduceMotion: state.reduceMotion,
                    onTabSelected: (idx) => state.setTab(_indexToTab(idx)),
                  ),
                ),

              // Toast banner overlay with smooth transition
              Positioned(
                top: isDesktop ? 74 : 12,
                left: 16,
                right: 16,
                child: AnimatedSwitcher(
                  duration: state.reduceMotion
                      ? Duration.zero
                      : const Duration(milliseconds: 240),
                  switchInCurve: const Cubic(0.23, 1.0, 0.32, 1.0),
                  switchOutCurve: Curves.easeIn,
                  transitionBuilder: (child, anim) => FadeTransition(
                    opacity: anim,
                    child: SlideTransition(
                      position: Tween<Offset>(
                        begin: const Offset(0, -0.25),
                        end: Offset.zero,
                      ).animate(anim),
                      child: child,
                    ),
                  ),
                  child: state.toastMessage == null
                      ? const SizedBox.shrink()
                      : Center(
                          key: ValueKey(state.toastMessage),
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 460),
                            child: Material(
                              color: Colors.transparent,
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                                decoration: BoxDecoration(
                                  color: AppColors.primaryDark,
                                  borderRadius: BorderRadius.circular(16),
                                  boxShadow: [
                                    BoxShadow(
                                      color: Colors.black.withAlpha(45),
                                      blurRadius: 16,
                                      offset: const Offset(0, 6),
                                    ),
                                  ],
                                ),
                                child: Row(
                                  children: [
                                    const Icon(Icons.info_outline, color: Colors.white, size: 18),
                                    const SizedBox(width: 10),
                                    Expanded(
                                      child: Text(
                                        state.toastMessage!,
                                        style: const TextStyle(
                                          color: Colors.white,
                                          fontSize: 13,
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
                                    ),
                                    InkWell(
                                      onTap: state.clearToast,
                                      child: const Icon(Icons.close, color: Colors.white70, size: 18, semanticLabel: 'Close'),
                                    ),
                                  ],
                                ),
                              ),
                            ),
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

  Widget _buildDesktopTopNav(BuildContext context, AppState state) {
    final tabs = [
      (MainTab.home, 'Home', Icons.home_outlined),
      (MainTab.bookings, 'Bookings', Icons.layers_outlined),
      (MainTab.services, 'Services', Icons.grid_view_outlined),
      (MainTab.profile, 'Profile', Icons.person_outline),
    ];

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 10),
      decoration: const BoxDecoration(
        color: AppColors.navCream,
        border: Border(bottom: BorderSide(color: AppColors.cardBorder)),
      ),
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 896),
          child: Row(
            children: [
              InkWell(
                onTap: () => state.setTab(MainTab.home),
                child: const Row(
                  children: [
                    Icon(Icons.local_hospital, color: AppColors.ambulanceCrimson, size: 24),
                    SizedBox(width: 8),
                    Text(
                      'Ambulance First',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryDark,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              for (final t in tabs) ...[
                const SizedBox(width: 6),
                InkWell(
                  onTap: () => state.setTab(t.$1),
                  borderRadius: BorderRadius.circular(999),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                    decoration: BoxDecoration(
                      color: state.activeTab == t.$1 ? Colors.white : Colors.transparent,
                      borderRadius: BorderRadius.circular(999),
                      border: state.activeTab == t.$1
                          ? Border.all(color: AppColors.cardBorder)
                          : null,
                    ),
                    child: Row(
                      children: [
                        Icon(
                          t.$3,
                          size: 18,
                          color: state.activeTab == t.$1
                              ? AppColors.primaryTeal
                              : AppColors.secondaryText,
                        ),
                        const SizedBox(width: 6),
                        Text(
                          t.$2,
                          style: TextStyle(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                            color: state.activeTab == t.$1
                                ? AppColors.primaryTeal
                                : AppColors.secondaryText,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
