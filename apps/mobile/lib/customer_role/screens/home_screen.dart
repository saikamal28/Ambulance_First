import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class HomeScreen extends StatefulWidget {
  const HomeScreen({super.key});

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  static const List<String> _cities = ['Hyderabad', 'Bengaluru', 'Secunderabad'];

  void _handleActiveBookingTap(AppState state, BookingData booking) {
    state.selectBooking(booking.id);
    if (booking.canTrackLive) {
      state.navigateTo(AppScreen.tripTracker);
    } else if (booking.status == BookingStatus.completed) {
      state.navigateTo(AppScreen.tripArrivalFeedback);
    } else if (booking.status == BookingStatus.quoteReady) {
      state.setSelectedQuoteId(null);
      state.navigateTo(AppScreen.quoteDetail);
    } else if (booking.status == BookingStatus.paymentDue) {
      state.navigateTo(AppScreen.paymentDue);
    } else {
      state.navigateTo(AppScreen.bookingDetail);
    }
  }

  void _showCitySheet(BuildContext context, AppState state) {
    showAppBottomSheet<void>(
      context: context,
      title: 'Current Region',
      child: Column(
        children: [
          for (final city in _cities)
            Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: InkWell(
                onTap: () {
                  state.setSelectedCity(city);
                  Navigator.of(context).pop();
                },
                borderRadius: BorderRadius.circular(14),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  decoration: BoxDecoration(
                    color: state.selectedCity == city
                        ? AppColors.primaryTealLight
                        : AppColors.backgroundLight,
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(
                      color: state.selectedCity == city
                          ? AppColors.primaryTeal
                          : AppColors.cardBorder,
                    ),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        city,
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: state.selectedCity == city
                              ? AppColors.primaryTeal
                              : AppColors.primaryDark,
                        ),
                      ),
                      if (state.selectedCity == city)
                        const Text(
                          'Active',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.primaryTeal,
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final booking = state.booking;
    final int unreadCount = state.unreadNotificationCount;
    final String firstName = state.userName.trim().split(RegExp(r'\s+')).first;

    return LayoutBuilder(
      builder: (context, constraints) {
        final bool narrow = constraints.maxWidth < 360;
        final double horizontalPad = narrow ? 12 : 16;

        return ScrollConfiguration(
          behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              horizontalPad,
              narrow ? 12 : 16,
              horizontalPad,
              108 + MediaQuery.of(context).padding.bottom,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // 1. Header Row: City Pill + Notification Bell + Profile Avatar
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    InkWell(
                      onTap: () => _showCitySheet(context, state),
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(999),
                          border: Border.all(color: AppColors.cardBorder),
                          boxShadow: [
                            BoxShadow(
                              color: AppColors.primaryDark.withAlpha(12),
                              blurRadius: 8,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(Icons.location_on_outlined,
                                size: 16, color: AppColors.primaryTeal),
                            const SizedBox(width: 6),
                            Text(
                              state.selectedCity,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            const SizedBox(width: 4),
                            const Icon(Icons.keyboard_arrow_down,
                                size: 16, color: AppColors.secondaryText),
                          ],
                        ),
                      ),
                    ),
                    Row(
                      children: [
                        Stack(
                          clipBehavior: Clip.none,
                          children: [
                            _HeaderIconButton(
                              icon: Icons.notifications_none_rounded,
                              tooltip: 'Notifications',
                              onTap: () => state.navigateTo(AppScreen.notifications),
                            ),
                            if (unreadCount > 0)
                              Positioned(
                                right: 10,
                                top: 10,
                                child: Container(
                                  width: 10,
                                  height: 10,
                                  decoration: BoxDecoration(
                                    color: AppColors.goldUnread,
                                    shape: BoxShape.circle,
                                    border: Border.all(color: Colors.white, width: 1.8),
                                  ),
                                ),
                              ),
                          ],
                        ),
                        const SizedBox(width: 8),
                        _HeaderIconButton(
                          icon: Icons.person_outline_rounded,
                          tooltip: 'Profile',
                          onTap: () => state.setTab(MainTab.profile),
                        ),
                      ],
                    ),
                  ],
                ),
                const SizedBox(height: 18),

                // 2. Brand & Greeting
                const Text(
                  'Ambulance First',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ambulanceCrimson,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Hi $firstName',
                  style: TextStyle(
                    fontSize: narrow ? 24 : 28,
                    fontWeight: FontWeight.w800,
                    color: AppColors.primaryDark,
                    letterSpacing: -0.5,
                  ),
                ),
                const SizedBox(height: 2),
                Text(
                  'Care is always within reach.',
                  style: TextStyle(
                    fontSize: narrow ? 13.5 : 15,
                    color: AppColors.secondaryText,
                  ),
                ),
                const SizedBox(height: 18),

                // 3. Hero Card with Care in Motion Van Asset
                Container(
                  width: double.infinity,
                  decoration: BoxDecoration(
                    color: AppColors.heroCream,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.cardBorder),
                    boxShadow: [
                      BoxShadow(
                        color: AppColors.primaryDark.withAlpha(15),
                        blurRadius: 16,
                        offset: const Offset(0, 4),
                      ),
                    ],
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Stack(
                    children: [
                      Positioned(
                        right: -6,
                        bottom: -4,
                        width: constraints.maxWidth >= 600
                            ? 260
                            : constraints.maxWidth * (narrow ? 0.42 : 0.46),
                        child: IgnorePointer(
                          child: Image.asset(
                            'assets/images/care_in_motion_van.png',
                            fit: BoxFit.contain,
                            errorBuilder: (ctx, err, stack) => const SizedBox.shrink(),
                          ),
                        ),
                      ),
                      Padding(
                        padding: EdgeInsets.all(narrow ? 16 : 20),
                        child: FractionallySizedBox(
                          widthFactor: narrow ? 0.64 : 0.60,
                          alignment: Alignment.centerLeft,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Ambulance & Home Care',
                                style: TextStyle(
                                  fontSize: narrow ? 17.5 : 20,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.primaryDark,
                                  height: 1.15,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                'Fast emergency transport and verified care at your doorstep.',
                                style: TextStyle(
                                  fontSize: narrow ? 12 : 13,
                                  color: AppColors.secondaryText,
                                  height: 1.35,
                                ),
                              ),
                              const SizedBox(height: 16),
                              TactilePressWrapper(
                                child: Container(
                                  height: 48,
                                  decoration: BoxDecoration(
                                    borderRadius: BorderRadius.circular(999),
                                    boxShadow: [
                                      BoxShadow(
                                        color: AppColors.primaryTeal.withAlpha(52),
                                        blurRadius: 14,
                                        offset: const Offset(0, 4),
                                      ),
                                    ],
                                  ),
                                  child: ElevatedButton(
                                    onPressed: () => state.navigateTo(AppScreen.serviceTypeSelect),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: AppColors.primaryTeal,
                                      foregroundColor: Colors.white,
                                      elevation: 0,
                                      shape: const StadiumBorder(),
                                      padding: EdgeInsets.symmetric(horizontal: narrow ? 16 : 22),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Text(
                                          'Book Now',
                                          style: TextStyle(
                                            fontSize: narrow ? 14 : 15,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                        const SizedBox(width: 8),
                                        const Icon(Icons.arrow_forward, size: 16),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),

                // 4. Three Fluid Quick-Action Cards
                Row(
                  children: [
                    Expanded(
                      child: _QuickActionTile(
                        narrow: narrow,
                        icon: Icons.calendar_today_outlined,
                        title: 'My Bookings',
                        description: 'View and track your trips',
                        onTap: () => state.setTab(MainTab.bookings),
                      ),
                    ),
                    SizedBox(width: narrow ? 6 : 10),
                    Expanded(
                      child: _QuickActionTile(
                        narrow: narrow,
                        icon: Icons.location_on_outlined,
                        title: 'Saved Places',
                        description: 'Quick access to locations',
                        onTap: () => state.navigateTo(AppScreen.savedLocations),
                      ),
                    ),
                    SizedBox(width: narrow ? 6 : 10),
                    Expanded(
                      child: _QuickActionTile(
                        narrow: narrow,
                        icon: Icons.warning_amber_rounded,
                        title: 'Emergency',
                        description: 'Immediate urgent care',
                        onTap: () => state.navigateTo(AppScreen.urgentHelp),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 22),

                // 5. Active Booking Section
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Text(
                      'Active Booking',
                      style: TextStyle(
                        fontSize: 17,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    if (state.bookings.isNotEmpty)
                      InkWell(
                        onTap: () => state.navigateTo(AppScreen.bookingDetail),
                        child: const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              'View All',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primaryTeal,
                              ),
                            ),
                            Icon(Icons.chevron_right, size: 18, color: AppColors.primaryTeal),
                          ],
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 12),

                if (state.bookings.isEmpty)
                  EmptyStateCard(
                    title: 'No active requests',
                    description:
                        'When you submit a transport request, you can follow its live status and driver details here.',
                    icon: Icons.calendar_today_outlined,
                    actionText: 'Request Transport',
                    onAction: () => state.setTab(MainTab.services),
                  )
                else
                  InkWell(
                    onTap: () => _handleActiveBookingTap(state, booking),
                    borderRadius: BorderRadius.circular(20),
                    child: Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: AppColors.navCream,
                        borderRadius: BorderRadius.circular(20),
                        border: Border.all(color: AppColors.cardBorder),
                        boxShadow: [
                          BoxShadow(
                            color: AppColors.primaryDark.withAlpha(14),
                            blurRadius: 14,
                            offset: const Offset(0, 4),
                          ),
                        ],
                      ),
                      child: _buildActiveBookingContent(context, state, booking),
                    ),
                  ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildActiveBookingContent(
    BuildContext context,
    AppState state,
    BookingData booking,
  ) {
    final s = booking.status;

    if (s == BookingStatus.enRoute ||
        s == BookingStatus.scheduled ||
        s == BookingStatus.arrived ||
        s == BookingStatus.pickedUp ||
        s == BookingStatus.inTransit) {
      String title = 'Driver arriving';
      String subtitle = 'Your ambulance is on the way';
      // No minutes until Operations or the driver sends them; the live tracker works them out from the GPS.
      final eta = booking.assignment?.etaMinutes ?? 0;
      String pillLabel = booking.assignment == null ? 'ETA pending' : eta > 0 ? 'ETA $eta min' : 'On the way';

      if (s == BookingStatus.arrived) {
        title = 'Ambulance at pickup';
        subtitle = 'Ambulance has arrived at pickup location';
        pillLabel = 'At pickup';
      } else if (s == BookingStatus.pickedUp) {
        title = 'Patient picked up';
        subtitle = 'Paramedic care active during loading';
        pillLabel = 'Picked up';
      } else if (s == BookingStatus.inTransit) {
        title = 'In transit to hospital';
        subtitle = 'Ambulance en route to hospital destination';
        pillLabel = 'In transit';
      }

      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: LivePulseDot(
                  color: AppColors.brightCoral,
                  size: 10,
                  animate: !state.isOffline && !state.reduceMotion,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppColors.ambulanceCrimson,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      subtitle,
                      style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ],
                ),
              ),
              StatusPill(label: pillLabel, variant: StatusPillVariant.brand),
            ],
          ),
          const SizedBox(height: 12),
          DriverCard(
            driverName: booking.assignment?.driverName ?? 'Driver not assigned yet',
            rating: booking.assignment?.driverRating ?? 0,
            completedTrips: booking.assignment?.completedTrips,
            vehiclePlate: booking.assignment?.vehiclePlate ?? '',
            supportType: booking.assignment?.supportType ?? '',
          ),
          const SizedBox(height: 10),
          TripProgress(currentStage: booking.status.rawValue),
        ],
      );
    }

    if (s == BookingStatus.pendingReview ||
        s == BookingStatus.inReview ||
        s == BookingStatus.awaitingAcceptance) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.ambulanceBorderRed,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(Icons.schedule, size: 17, color: AppColors.ambulanceCrimson),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      s.displayLabel,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    const Text(
                      'Customer Care is reviewing your request',
                      style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ],
                ),
              ),
              Text(
                'Ref ${booking.reference}',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.secondaryText,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          _whiteInfoBox(
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        booking.patient.age.isEmpty
                            ? booking.patient.name
                            : '${booking.patient.name} (${booking.patient.age})',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      Text(
                        booking.pickup.address,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  'Updated ${booking.lastUpdated}',
                  style: const TextStyle(
                    fontSize: 11.5,
                    color: AppColors.secondaryText,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
              ],
            ),
          ),
        ],
      );
    }

    if (s == BookingStatus.cancellationPending || s == BookingStatus.cancelled) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.backgroundLight,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: const Icon(Icons.schedule, size: 17, color: AppColors.secondaryText),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      s.displayLabel,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    Text(
                      s == BookingStatus.cancellationPending
                          ? 'Operations will confirm it and the update will appear here'
                          : 'This request has been cancelled',
                      style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ],
                ),
              ),
              StatusPill(label: s.displayLabel, variant: StatusPillVariant.muted),
            ],
          ),
          const SizedBox(height: 10),
          _whiteInfoBox(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text(
                    '${booking.patient.name} • ${booking.pickup.address}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                  ),
                ),
                const SizedBox(width: 8),
                Text(
                  'Ref ${booking.reference}',
                  style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                ),
              ],
            ),
          ),
        ],
      );
    }

    if (s == BookingStatus.quoteReady) {
      final int quoteAmt = booking.quote?.total ?? 0;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.primaryTealLight,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(Icons.description_outlined, size: 17, color: AppColors.primaryTeal),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Quote ready for review',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    Text(
                      'Customer Care generated ${booking.quote?.revision ?? "a quote"}',
                      style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ],
                ),
              ),
              const StatusPill(label: 'Action Needed', variant: StatusPillVariant.warning),
            ],
          ),
          const SizedBox(height: 10),
          _whiteInfoBox(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Transport Estimate',
                      style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                    Text(
                      '₹${formatInr(quoteAmt)}',
                      style: const TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w800,
                        color: AppColors.primaryDark,
                        fontFeatures: [FontFeature.tabularFigures()],
                      ),
                    ),
                  ],
                ),
                ElevatedButton(
                  onPressed: () {
                    state.setSelectedQuoteId(null);
                    state.navigateTo(AppScreen.quoteDetail);
                  },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primaryTeal,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: const StadiumBorder(),
                    minimumSize: const Size(0, 42),
                    padding: const EdgeInsets.symmetric(horizontal: 18),
                  ),
                  child: const Text('View quote', style: TextStyle(fontWeight: FontWeight.w600)),
                ),
              ],
            ),
          ),
        ],
      );
    }

    if (s == BookingStatus.quoteAccepted) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.primaryTealLight,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(Icons.check_circle_outline, size: 17, color: AppColors.primaryTeal),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Quote accepted',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    Text(
                      'Operations is assigning your ambulance. Payment follows trip completion.',
                      style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ],
                ),
              ),
              const StatusPill(label: 'Dispatching', variant: StatusPillVariant.brand),
            ],
          ),
        ],
      );
    }

    if (s == BookingStatus.paymentDue) {
      final int amt = booking.quote?.total ?? 0;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.warningLight,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(Icons.credit_card_outlined, size: 17, color: AppColors.warningAmber),
              ),
              const SizedBox(width: 10),
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Trip completed · Payment due',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    Text(
                      'Complete payment for your completed trip',
                      style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ],
                ),
              ),
              StatusPill(label: 'Pay ₹${formatInr(amt)}', variant: StatusPillVariant.warning),
            ],
          ),
          const SizedBox(height: 10),
          _whiteInfoBox(
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text('Trip completed', style: TextStyle(fontSize: 13, color: AppColors.secondaryText)),
                ElevatedButton(
                  onPressed: () => state.navigateTo(AppScreen.paymentDue),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppColors.primaryTeal,
                    foregroundColor: Colors.white,
                    elevation: 0,
                    shape: const StadiumBorder(),
                    minimumSize: const Size(0, 42),
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                  ),
                  child: const Text('Pay now', style: TextStyle(fontWeight: FontWeight.w600)),
                ),
              ],
            ),
          ),
        ],
      );
    }

    if (s == BookingStatus.paymentConfirmed) {
      final int amt = booking.payment?.amount ?? booking.quote?.total ?? 0;
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 34,
                height: 34,
                decoration: BoxDecoration(
                  color: AppColors.primaryTealLight,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(Icons.check_circle_outline, size: 17, color: AppColors.successGreen),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'Trip completed & paid',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryDark,
                      ),
                    ),
                    Text(
                      'Thank you. Payment of ₹${formatInr(amt)} has been confirmed.',
                      style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ],
                ),
              ),
              const StatusPill(label: 'Paid', variant: StatusPillVariant.success),
            ],
          ),
          const Divider(height: 18, color: AppColors.cardBorder),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text('Ref ${booking.reference}',
                  style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
              InkWell(
                onTap: () => state.navigateTo(AppScreen.paymentReceipt),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      'View payment receipt',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryTeal,
                      ),
                    ),
                    Icon(Icons.chevron_right, size: 16, color: AppColors.primaryTeal),
                  ],
                ),
              ),
            ],
          ),
        ],
      );
    }

    // Completed (with feedback prompt + post-trip Pay CTA)
    final bool isDeadBody = booking.serviceType == ServiceId.deadbody;
    final bool isDismissedOrSubmitted =
        (state.feedbackSubmittedMap[booking.id] ?? false) ||
        (state.feedbackPromptDismissedMap[booking.id] ?? false);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Trip completed${(!isDismissedOrSubmitted && !isDeadBody) ? ". Rate your trip" : ""}',
                    style: const TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: AppColors.primaryDark,
                    ),
                  ),
                  const SizedBox(height: 2),
                  Text(
                    booking.destination.address.isNotEmpty
                        ? booking.destination.address
                        : 'Delivered to destination',
                    style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                  ),
                ],
              ),
            ),
            const StatusPill(label: 'Completed', variant: StatusPillVariant.success),
          ],
        ),
        const Divider(height: 18, color: AppColors.cardBorder),
        if (!isDismissedOrSubmitted)
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              InkWell(
                onTap: () => state.navigateTo(AppScreen.tripArrivalFeedback),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      isDeadBody ? 'Share feedback' : 'Rate your trip',
                      style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: isDeadBody ? AppColors.secondaryText : AppColors.primaryTeal,
                      ),
                    ),
                    Icon(
                      Icons.chevron_right,
                      size: 16,
                      color: isDeadBody ? AppColors.secondaryText : AppColors.primaryTeal,
                    ),
                  ],
                ),
              ),
              InkWell(
                onTap: () => state.dismissFeedbackPrompt(booking.id),
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 6, vertical: 4),
                  child: Text(
                    'Dismiss',
                    style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                  ),
                ),
              ),
            ],
          )
        else
          const Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'View trip receipt & summary',
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: AppColors.primaryTeal,
                ),
              ),
              Icon(Icons.chevron_right, size: 16, color: AppColors.primaryTeal),
            ],
          ),
        if (booking.payment == null && booking.serviceType != ServiceId.rehab) ...[
          const Divider(height: 18, color: AppColors.cardBorder),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Payment due: ₹${formatInr(booking.quote?.total ?? 0)}',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppColors.warningAmber,
                ),
              ),
              ElevatedButton(
                onPressed: () => state.navigateTo(AppScreen.paymentDue),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppColors.primaryTeal,
                  foregroundColor: Colors.white,
                  elevation: 0,
                  shape: const StadiumBorder(),
                  minimumSize: const Size(0, 40),
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                ),
                child: const Text(
                  'Proceed to Payment',
                  style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600),
                ),
              ),
            ],
          ),
        ],
      ],
    );
  }

  Widget _whiteInfoBox({required Widget child}) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: AppColors.cardBorder),
      ),
      child: child,
    );
  }
}

class _HeaderIconButton extends StatelessWidget {
  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  const _HeaderIconButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: tooltip,
      button: true,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(999),
        child: Container(
          width: 44,
          height: 44,
          decoration: BoxDecoration(
            color: Colors.white,
            shape: BoxShape.circle,
            border: Border.all(color: AppColors.cardBorder),
            boxShadow: [
              BoxShadow(
                color: AppColors.primaryDark.withAlpha(12),
                blurRadius: 8,
                offset: const Offset(0, 2),
              ),
            ],
          ),
          child: Icon(icon, color: AppColors.primaryDark, size: 20),
        ),
      ),
    );
  }
}

class _QuickActionTile extends StatelessWidget {
  final bool narrow;
  final IconData icon;
  final String title;
  final String description;
  final VoidCallback onTap;

  const _QuickActionTile({
    required this.narrow,
    required this.icon,
    required this.title,
    required this.description,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(18),
      child: Container(
        padding: EdgeInsets.all(narrow ? 10 : 12),
        decoration: BoxDecoration(
          color: AppColors.heroCream,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: AppColors.cardBorder),
          boxShadow: [
            BoxShadow(
              color: AppColors.primaryDark.withAlpha(10),
              blurRadius: 10,
              offset: const Offset(0, 3),
            ),
          ],
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: narrow ? 34 : 38,
              height: narrow ? 34 : 38,
              decoration: BoxDecoration(
                color: AppColors.ambulanceBorderRed,
                borderRadius: BorderRadius.circular(11),
              ),
              child: Icon(icon, size: narrow ? 18 : 20, color: AppColors.ambulanceCrimson),
            ),
            const SizedBox(height: 10),
            Text(
              title,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: narrow ? 12.5 : 13.5,
                fontWeight: FontWeight.w700,
                color: AppColors.primaryDark,
                height: 1.15,
              ),
            ),
            const SizedBox(height: 3),
            Text(
              description,
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                fontSize: narrow ? 10.5 : 11.5,
                color: AppColors.secondaryText,
                height: 1.25,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
