import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'services/driver_state.dart';
import 'theme/app_theme.dart';
import 'screens/home_screen.dart';
import 'screens/assignments_screen.dart';
import 'screens/profile_screen.dart';
import 'screens/trip_history_screen.dart';
import 'screens/location_gate_screen.dart';
import 'services/assignment_repository.dart';
import 'services/driver_session.dart';
import '../auth/af_api.dart';
import '../auth/af_session.dart';
import 'services/driver_ratings.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const DriverRoleApp());
}

/// Entry point for the Driver role when embedded in the unified application.
/// Keep the Driver's Provider container above its MaterialApp and every route.
class DriverRoleApp extends StatelessWidget {
  const DriverRoleApp({
    super.key,
    this.showSessionSelection = true,
    this.signedInDriverId,
  });

  final bool showSessionSelection;

  /// Driver id (AF-DRV-xxx) from the shared sign-in. The app shows only the bookings
  /// Operations allocated to this driver on the server.
  final String? signedInDriverId;

  @override
  Widget build(BuildContext context) {
    return MultiProvider(
      providers: [
        ChangeNotifierProvider<AssignmentRepository>(
          create: (_) => SharedBusAssignmentRepository(),
        ),
        ChangeNotifierProvider<DriverState>(
          create: (context) {
            final state = DriverState(
              assignmentRepository: context.read<AssignmentRepository>(),
            );
            final driverId = signedInDriverId;
            if (driverId != null) {
              final profile = driverProfileFromSignIn(driverId: driverId, name: AfSession.current?.name ?? '');
              state.startSession(DriverSession(id: driverId, profile: profile, assignments: const []));
              state.ratings = DriverRatingsController()..bind(driverId);
              if (AfApi.configured) {
                loadDriverProfile(profile).then(state.updateProfile).catchError((Object e) {
                  debugPrint('Driver profile not loaded: $e');
                });
              }
            }
            return state;
          },
        ),
      ],
      child: AmbulanceFirstApp(showSessionSelection: showSessionSelection),
    );
  }
}

class AmbulanceFirstApp extends StatelessWidget {
  const AmbulanceFirstApp({
    super.key,
    this.showSessionSelection = true,
  });

  @visibleForTesting
  final bool showSessionSelection;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Ambulance First – Driver App',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: showSessionSelection
          ? const _DriverSessionGate()
          : const MainNavigationShell(),
    );
  }
}

class _DriverSessionGate extends StatelessWidget {
  const _DriverSessionGate();

  @override
  Widget build(BuildContext context) {
    final state = context.watch<DriverState>();
    if (state.isRestoringTrip) {
      return const Scaffold(body: Center(child: CircularProgressIndicator()));
    }
    if (state.hasSession) return const MainNavigationShell();
    return Scaffold(
      body: SafeArea(
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(28),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'Sign in with your driver account to see your assignments.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 16, height: 1.5),
                ),
                const SizedBox(height: 16),
                FilledButton(onPressed: AfSession.signOut, child: const Text('Go to sign-in')),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class MainNavigationShell extends StatefulWidget {
  const MainNavigationShell({super.key});

  @override
  State<MainNavigationShell> createState() => _MainNavigationShellState();
}

class _MainNavigationShellState extends State<MainNavigationShell> {
  int _currentIndex = 0;

  final List<Widget> _screens = const [
    HomeScreen(),
    AssignmentsScreen(),
    TripHistoryScreen(),
    ProfileScreen(),
  ];

  @override
  Widget build(BuildContext context) {
    final state = context.watch<DriverState>();
    if (state.locationBlocked) {
      // On duty, location must stay on: nothing else works until it is back.
      return LocationGateScreen(
        message: state.locationBlockedReason,
        onContinue: () {},
        onRetry: state.retryDutyLocation,
      );
    }
    return Scaffold(
      body: _screens[_currentIndex],
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: Colors.white,
          border: const Border(
              top: BorderSide(color: AppColors.cardBorder, width: 1)),
          boxShadow: [
            BoxShadow(
              color: AppColors.navy.withValues(alpha: 0.06),
              blurRadius: 16,
              offset: const Offset(0, -3),
            ),
          ],
        ),
        child: BottomNavigationBar(
          currentIndex: _currentIndex,
          onTap: (index) => setState(() => _currentIndex = index),
          type: BottomNavigationBarType.fixed,
          backgroundColor: Colors.white,
          selectedItemColor: AppColors.green,
          unselectedItemColor: AppColors.textMuted,
          selectedLabelStyle:
              const TextStyle(fontWeight: FontWeight.bold, fontSize: 14),
          unselectedLabelStyle:
              const TextStyle(fontWeight: FontWeight.w500, fontSize: 13),
          elevation: 0,
          items: const [
            BottomNavigationBarItem(
                icon: Icon(Icons.home_rounded), label: 'Home'),
            BottomNavigationBarItem(
                icon: Icon(Icons.assignment_rounded), label: 'Assignments'),
            BottomNavigationBarItem(
                icon: Icon(Icons.history_rounded), label: 'History'),
            BottomNavigationBarItem(
                icon: Icon(Icons.person_rounded), label: 'Profile'),
          ],
        ),
      ),
    );
  }
}
