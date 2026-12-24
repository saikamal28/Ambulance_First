import 'package:flutter/material.dart';
import '../auth/af_accounts.dart';
import 'models/app_screen.dart';
import 'screens/auth_screen.dart';
import 'screens/booking_detail_screen.dart';
import 'screens/bookings_screen.dart';
import 'screens/help_center_screen.dart';
import 'screens/home_care_booking_flow.dart';
import 'screens/home_screen.dart';
import 'screens/invoices_screen.dart';
import 'screens/notifications_screen.dart';
import 'screens/payment_screen.dart';
import 'screens/privacy_legal_screen.dart';
import 'screens/profile_screen.dart';
import 'screens/profile_settings_screens.dart';
import 'screens/provider_consent_screen.dart';
import 'screens/provider_detail_screen.dart';
import 'screens/provider_directory_screen.dart';
import 'screens/provider_visit_screen.dart';
import 'screens/quote_screen.dart';
import 'screens/quotes_list_screen.dart';
import 'screens/rehab_centre_detail_screen.dart';
import 'screens/rehab_centres_screen.dart';
import 'screens/saved_locations_screen.dart';
import 'screens/service_type_select_screen.dart';
import 'screens/services_screen.dart';
import 'screens/transactions_screen.dart';
import 'screens/trip_tracker_screen.dart';
import 'screens/urgent_help_screen.dart';
import 'screens/wizard_screen.dart';
import 'state/app_state.dart';
import 'theme/app_motion.dart';
import 'theme/app_theme.dart';
import 'widgets/app_shell.dart';

void main() {
  runApp(const AmbulanceFirstApp());
}

class _NoScrollbarBehavior extends MaterialScrollBehavior {
  const _NoScrollbarBehavior();

  @override
  Widget buildScrollbar(
    BuildContext context,
    Widget child,
    ScrollableDetails details,
  ) {
    return child;
  }
}

class AmbulanceFirstApp extends StatefulWidget {
  const AmbulanceFirstApp({
    super.key,
    this.startAuthenticated = false,
    this.startAsGuest = false,
    this.account,
  });

  final bool startAuthenticated;

  /// Opens straight into the app without an account; one is created at the first booking.
  final bool startAsGuest;
  final AfAccount? account;

  @override
  State<AmbulanceFirstApp> createState() => _AmbulanceFirstAppState();
}

class _AmbulanceFirstAppState extends State<AmbulanceFirstApp> {
  late final AppState _state = AppState();

  @override
  void initState() {
    super.initState();
    if (widget.startAuthenticated) {
      _state.signInAsGuest();
      _state.isGuestUser = false;
      final account = widget.account;
      _state.userName = account?.name ?? '';
      if (account != null) {
        _state.customerId = account.subjectId;
        _state.userEmail = account.email;
        if (account.phone != null) _state.userMobile = account.phone!;
      }
    } else if (widget.startAsGuest) {
      _state.signInAsGuest();
      _state.customerId = 'GUEST';
      _state.userEmail = '';
      _state.userMobile = '';
    }
    _state.attachSharedBookings();
    _state.loadFromServer();
  }

  @override
  void dispose() {
    _state.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return AppScope(
      notifier: _state,
      child: Builder(
        builder: (context) {
          final state = AppScope.of(context);
          final theme = AppTheme.buildTheme(highContrast: state.highContrast);

          return MaterialApp(
            title: 'Ambulance First',
            debugShowCheckedModeBanner: false,
            scrollBehavior: const _NoScrollbarBehavior(),
            theme: theme,
            builder: (context, child) {
              final mq = MediaQuery.of(context);
              return MediaQuery(
                data: mq.copyWith(
                  // The phone's own text size counts too, up to what the screens have room for.
                  textScaler: mq.textScaler.clamp(minScaleFactor: state.largeText ? 1.25 : 1.0, maxScaleFactor: 1.3),
                ),
                child: child ?? const SizedBox.shrink(),
              );
            },
            home: PopScope(
              canPop: !state.canGoBack,
              onPopInvokedWithResult: (didPop, _) {
                if (!didPop && state.canGoBack) {
                  state.goBack();
                }
              },
              child: state.currentScreen == AppScreen.welcomeAuth
                  ? const AuthScreen()
                  : AppShell(
                      child: AnimatedSwitcher(
                        duration: AppMotion.resolve(
                          AppMotion.durBase,
                          reduceMotion: state.reduceMotion,
                        ),
                        switchInCurve: AppMotion.easeOut,
                        switchOutCurve: Curves.easeIn,
                        transitionBuilder: (child, anim) {
                          return FadeTransition(
                            opacity: anim,
                            child: SlideTransition(
                              position: Tween<Offset>(
                                begin: const Offset(0, 0.015),
                                end: Offset.zero,
                              ).animate(anim),
                              child: child,
                            ),
                          );
                        },
                        child: KeyedSubtree(
                          key: ValueKey('${state.currentScreen.name}_${state.activeTab.name}'),
                          child: _buildScreen(state),
                        ),
                      ),
                    ),
            ),
          );
        },
      ),
    );
  }

  Widget _buildScreen(AppState state) {
    switch (state.currentScreen) {
      case AppScreen.main:
        switch (state.activeTab) {
          case MainTab.home:
            return const HomeScreen();
          case MainTab.bookings:
            return const BookingsScreen();
          case MainTab.services:
            return const ServicesScreen(initialShowDetail: false);
          case MainTab.profile:
            return const ProfileScreen();
        }
      case AppScreen.urgentHelp:
        return const UrgentHelpScreen();
      case AppScreen.serviceTypeSelect:
        return const ServiceTypeSelectScreen();
      case AppScreen.serviceDetail:
        return const ServicesScreen(initialShowDetail: true);
      case AppScreen.wizardStep1:
      case AppScreen.wizardStep2:
      case AppScreen.wizardStep3:
      case AppScreen.wizardMapPicker:
      case AppScreen.wizardStep4:
      case AppScreen.wizardSubmitted:
      case AppScreen.careWizardStep1:
      case AppScreen.careWizardStep2:
      case AppScreen.careSubmitted:
      case AppScreen.rehabServiceRequest:
      case AppScreen.inquiryModal:
      case AppScreen.inquirySubmitted:
        return const WizardScreen();
      case AppScreen.homeServiceRequest:
        return const HomeCareBookingFlow();
      case AppScreen.rehabCentres:
        return const RehabCentresScreen();
      case AppScreen.rehabCentreDetail:
        return const RehabCentreDetailScreen();
      case AppScreen.providerDirectory:
        return const ProviderDirectoryScreen();
      case AppScreen.providerDetail:
        return const ProviderDetailScreen();
      case AppScreen.providerConsent:
        return const ProviderConsentScreen();
      case AppScreen.providerVisit:
        return const ProviderVisitScreen();
      case AppScreen.bookingDetail:
        return const BookingDetailScreen();
      case AppScreen.quotesList:
        return const QuotesListScreen();
      case AppScreen.quoteDetail:
        return const QuoteScreen();
      case AppScreen.paymentDue:
      case AppScreen.paymentMethods:
      case AppScreen.paymentProvider:
      case AppScreen.paymentProcessing:
      case AppScreen.paymentReceipt:
      case AppScreen.paymentProblem:
        return PaymentFlowScreen(screen: state.currentScreen);
      case AppScreen.transactions:
        return const TransactionsScreen();
      case AppScreen.refundDetail:
        return const RefundDetailScreen();
      case AppScreen.invoicesList:
        return const InvoicesListScreen();
      case AppScreen.invoiceDetail:
        return const InvoiceDetailScreen();
      case AppScreen.tripTracker:
        return const TripTrackerScreen();
      case AppScreen.tripArrivalFeedback:
        return const TripArrivalFeedbackScreen();
      case AppScreen.notifications:
        return const NotificationsScreen();
      case AppScreen.savedLocations:
        return const SavedLocationsScreen();
      case AppScreen.savedPatients:
        return const SavedPatientsScreen();
      case AppScreen.editProfile:
        return const EditProfileScreen();
      case AppScreen.emergencyContacts:
        return const EmergencyContactsScreen();
      case AppScreen.preferences:
        return const PreferencesScreen();
      case AppScreen.securitySessions:
        return const SecuritySessionsScreen();
      case AppScreen.privacyCenter:
        return const PrivacyCenterScreen();
      case AppScreen.privacyPolicy:
        return const PrivacyPolicyScreen();
      case AppScreen.termsConditions:
        return const TermsConditionsScreen();
      case AppScreen.accountDeletion:
      case AppScreen.publicDeletion:
        return const AccountDeletionScreen();
      case AppScreen.helpCenter:
        return const HelpCenterScreen();
      case AppScreen.supportCaseDetail:
        return const SupportCaseDetailScreen();
      case AppScreen.coverageCheck:
        return const CoverageCheckScreen();
      case AppScreen.welcomeAuth:
        return const AuthScreen();
    }
  }
}
