import 'package:flutter/material.dart';

import '../../auth/af_session.dart';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../core/theme/app_theme.dart';
import '../core/widgets.dart';
import '../features/appointments/appointment_detail_screen.dart';
import '../features/appointments/appointments_screen.dart';
import '../features/appointments/booking_detail_screen.dart';
import '../features/appointments/doctor_cancel_screen.dart';
import '../features/home/home_screen.dart';
import '../features/profile/profile_screen.dart';
import '../features/profile/earnings_screen.dart';
import '../features/profile/visit_hours_screen.dart';
import '../features/secondary/secondary_screens.dart';
import '../features/secondary/utility_screens.dart';
import '../domain/models.dart';
import '../state/app_state.dart';

/// A fresh router for each sign-in. It used to be one app-wide GoRouter, so the
/// next provider who signed in on the same phone (or the same person after a
/// password change) opened on whatever screen the last session ended on, such
/// as "You are signed out", and the "Go to sign-in" button there signed them out.
GoRouter buildProviderRouter() {
  final rootNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'root');
  final homeNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'home');
  final appointmentsNavigatorKey = GlobalKey<NavigatorState>(
    debugLabel: 'appointments',
  );
  final profileNavigatorKey = GlobalKey<NavigatorState>(debugLabel: 'profile');
  return GoRouter(
    navigatorKey: rootNavigatorKey,
    initialLocation: '/home',
    // Signed in: never land on a sign-in or signed-out page (a browser address
    // left over from the last session would otherwise open one).
    redirect: (context, state) =>
        AfSession.current != null && state.uri.path.startsWith('/auth-')
        ? '/home'
        : null,
    routes: [
      StatefulShellRoute.indexedStack(
        builder: (context, state, navigationShell) =>
            _ProviderShell(navigationShell: navigationShell),
        branches: [
          StatefulShellBranch(
            navigatorKey: homeNavigatorKey,
            routes: [
              GoRoute(
                path: '/home',
                pageBuilder: (context, state) =>
                    const NoTransitionPage(child: HomeScreen()),
              ),
            ],
          ),
          StatefulShellBranch(
            navigatorKey: appointmentsNavigatorKey,
            routes: [
              GoRoute(
                path: '/appointments',
                pageBuilder: (context, state) =>
                    const NoTransitionPage(child: AppointmentsScreen()),
              ),
            ],
          ),
          StatefulShellBranch(
            navigatorKey: profileNavigatorKey,
            routes: [
              GoRoute(
                path: '/profile',
                pageBuilder: (context, state) =>
                    const NoTransitionPage(child: ProfileScreen()),
              ),
            ],
          ),
        ],
      ),
      GoRoute(
        path: '/booking/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) =>
            BookingDetailScreen(bookingId: state.pathParameters['bookingId']!),
      ),
      GoRoute(
        path: '/appointment/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) => AppointmentDetailScreen(
          bookingId: state.pathParameters['bookingId']!,
        ),
      ),
      GoRoute(
        path: '/visit/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) => AppointmentDetailScreen(
          bookingId: state.pathParameters['bookingId']!,
        ),
      ),
      GoRoute(
        path: '/cancel/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) =>
            DoctorCancelScreen(bookingId: state.pathParameters['bookingId']!),
      ),
      GoRoute(
        path: '/rehab/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) =>
            RehabResponseScreen(bookingId: state.pathParameters['bookingId']!),
      ),
      GoRoute(
        path: '/replacement-pending/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) =>
            ReplacementScreen(bookingId: state.pathParameters['bookingId']!),
      ),
      GoRoute(
        path: '/replacement-confirmed/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) =>
            ReplacementScreen(bookingId: state.pathParameters['bookingId']!),
      ),
      GoRoute(
        path: '/notifications',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const NotificationsScreen(),
      ),
      GoRoute(
        path: '/overview',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const OverviewScreen(),
      ),
      GoRoute(
        path: '/verification',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, __) => InfoScreen(
          title: 'Verification status',
          subtitle: 'Authoritative clinical registry status for this provider identity.',
          icon: LucideIcons.shieldCheck,
          rows: [
            'Your verification status is shown on your profile. It comes from the Ambulance First registry.',
            'To update a credential, contact the Operations desk.',
          ],
          actionLabel: 'Contact Operations',
          onAction: () => context.push('/help'),
        ),
      ),
      GoRoute(
        path: '/account',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) => InfoScreen(
          title: 'Account & Security',
          subtitle: 'Manage your session and security preferences.',
          icon: LucideIcons.lock,
          rows: const [
            'Signed in on this device',
            'To change your password, sign out and use Forgot password.',
          ],
          actionLabel: 'Sign out from this device',
          onAction: AfSession.signOut,
        ),
      ),
      GoRoute(
        path: '/visit-hours',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const VisitHoursScreen(),
      ),
      GoRoute(
        path: '/earnings',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const EarningsScreen(),
      ),
      GoRoute(
        path: '/help',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const HelpScreen(),
      ),
      GoRoute(
        path: '/team',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const TeamRosterScreen(),
      ),
      GoRoute(
        path: '/report/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) =>
            ReportIssueScreen(bookingId: state.pathParameters['bookingId']!),
      ),
      GoRoute(
        path: '/reschedule/:bookingId',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) => ReschedulePreviewScreen(
          bookingId: state.pathParameters['bookingId']!,
        ),
      ),
      GoRoute(
        path: '/system/:variant',
        parentNavigatorKey: rootNavigatorKey,
        builder: (context, state) => SystemStateScreen(
          variant: state.pathParameters['variant']!,
          message: state.uri.queryParameters['message'],
        ),
      ),
      GoRoute(
        path: '/auth-launch',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const AuthScreen(mode: 'auth-launch'),
      ),
      GoRoute(
        path: '/auth-signin',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const AuthScreen(mode: 'auth-signin'),
      ),
      GoRoute(
        path: '/auth-code',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const AuthScreen(mode: 'auth-code'),
      ),
      GoRoute(
        path: '/auth-recover',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const AuthScreen(mode: 'auth-recover'),
      ),
      GoRoute(
        path: '/auth-ended',
        parentNavigatorKey: rootNavigatorKey,
        builder: (_, __) => const AuthScreen(mode: 'auth-ended'),
      ),
    ],
  );
}

class _ProviderShell extends ConsumerWidget {
  const _ProviderShell({required this.navigationShell});
  final StatefulNavigationShell navigationShell;
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final state = ref.watch(appStateProvider);
    final newCount = state.scopedBookings
        .where((booking) => booking.state == BookingState.newRequest)
        .length;
    return Scaffold(
      backgroundColor: AppColors.app,
      body: navigationShell,
      bottomNavigationBar: SafeArea(
        top: false,
        child: FloatingTabBar(
          selectedIndex: navigationShell.currentIndex,
          newCount: newCount,
          onSelected: (index) => navigationShell.goBranch(
            index,
            initialLocation: index == navigationShell.currentIndex,
          ),
        ),
      ),
    );
  }
}

class AppRoot extends ConsumerStatefulWidget {
  const AppRoot({super.key});
  @override
  ConsumerState<AppRoot> createState() => _AppRootState();
}

class _AppRootState extends ConsumerState<AppRoot> {
  final GoRouter _router = buildProviderRouter();

  @override
  void dispose() {
    _router.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!providerMockSessionAllowed) {
      return MaterialApp(
        title: 'Ambulance First Provider',
        debugShowCheckedModeBanner: false,
        theme: buildAppTheme(),
        home: const _ProviderBackendGate(),
      );
    }
    final toast = ref.watch(appStateProvider.select((state) => state.toast));
    return MaterialApp.router(
      title: 'Ambulance First Provider',
      debugShowCheckedModeBanner: false,
      theme: buildAppTheme(),
      routerConfig: _router,
      builder: (context, child) => Stack(
        children: [
          child ?? const SizedBox.shrink(),
          if (toast != null)
            Positioned(
              left: 16,
              right: 16,
              bottom: 92,
              child: IgnorePointer(
                child: Material(
                  color: AppColors.ink,
                  borderRadius: BorderRadius.circular(18),
                  elevation: 6,
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 17,
                      vertical: 13,
                    ),
                    child: Text(
                      toast,
                      textAlign: TextAlign.center,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 13,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _ProviderBackendGate extends StatelessWidget {
  const _ProviderBackendGate();

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: AppColors.app,
    body: SafeArea(
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 520),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(Icons.lock_outline, size: 54, color: AppColors.ink),
                const SizedBox(height: 18),
                const Text(
                  'Please sign in',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 24,
                    fontWeight: FontWeight.w900,
                    color: AppColors.ink,
                  ),
                ),
                const SizedBox(height: 10),
                const Text(
                  'Sign in with your provider account on the Ambulance First sign-in screen.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: AppColors.muted, height: 1.5),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}
