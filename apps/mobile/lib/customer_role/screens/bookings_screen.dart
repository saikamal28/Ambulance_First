import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../../shared/af_bus.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';
import '../../shared/af_app_data.dart' show afDisplayTime;

class BookingsScreen extends StatefulWidget {
  const BookingsScreen({super.key});

  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

class _BookingsScreenState extends State<BookingsScreen> {
  String _activeTab = 'active'; // 'active' | 'past'
  bool _isRefreshing = false;

  Future<void> _handleRefresh() async {
    final state = AppScope.read(context);
    setState(() => _isRefreshing = true);
    await Future.wait([AfBus.instance.refresh(), state.loadFromServer()]);
    if (!mounted) return;
    setState(() => _isRefreshing = false);
    final problem = AfBus.instance.lastError.value ?? state.loadError;
    if (problem != null) state.showToast(problem);
  }

  StatusPillVariant _statusVariant(BookingStatus status) {
    if (status == BookingStatus.completed || status == BookingStatus.paymentConfirmed) {
      return StatusPillVariant.success;
    }
    if (status == BookingStatus.quoteReady || status == BookingStatus.paymentDue) {
      return StatusPillVariant.warning;
    }
    if (status == BookingStatus.cancellationPending || status == BookingStatus.cancelled) {
      return StatusPillVariant.muted;
    }
    return StatusPillVariant.brand;
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);

    final activeBookings = state.bookings
        .where((b) =>
            b.status != BookingStatus.completed &&
            b.status != BookingStatus.paymentConfirmed &&
            b.status != BookingStatus.cancelled)
        .toList();
    final pastBookings = state.bookings
        .where((b) =>
            b.status == BookingStatus.completed ||
            b.status == BookingStatus.paymentConfirmed ||
            b.status == BookingStatus.cancelled)
        .toList();

    return LayoutBuilder(
      builder: (context, constraints) {
        final bool wide = constraints.maxWidth >= 700;
        final bool narrow = constraints.maxWidth < 360;

        return ScrollConfiguration(
          behavior: ScrollConfiguration.of(context).copyWith(scrollbars: false),
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(
              narrow ? 12 : 18,
              16,
              narrow ? 12 : 18,
              108 + MediaQuery.of(context).padding.bottom,
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Header & Refresh
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Bookings',
                          style: TextStyle(
                            fontSize: 24,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                            letterSpacing: -0.4,
                          ),
                        ),
                        Text(
                          'Transport & Home Care Requests',
                          style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                    InkWell(
                      onTap: _handleRefresh,
                      borderRadius: BorderRadius.circular(999),
                      child: Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: Colors.white,
                          shape: BoxShape.circle,
                          border: Border.all(color: AppColors.cardBorder),
                        ),
                        child: _isRefreshing
                            ? const Padding(
                                padding: EdgeInsets.all(12),
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: AppColors.primaryTeal,
                                ),
                              )
                            : const Icon(Icons.refresh, size: 19, color: AppColors.secondaryText, semanticLabel: 'Refresh'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                // Quotations Hub Entry Banner
                InkWell(
                  onTap: () => state.navigateTo(AppScreen.quotesList),
                  borderRadius: BorderRadius.circular(16),
                  child: Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Row(
                      children: [
                        Container(
                          width: 34,
                          height: 34,
                          decoration: BoxDecoration(
                            color: AppColors.infoBlueLight,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(Icons.file_copy_outlined,
                              size: 17, color: AppColors.infoBlue),
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Quotations Hub',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppColors.primaryDark,
                                ),
                              ),
                              Text(
                                'Operations-authored pricing (${state.quotes.length} total)',
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppColors.secondaryText,
                                ),
                              ),
                            ],
                          ),
                        ),
                        const Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              'View Quotes',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppColors.infoBlue,
                              ),
                            ),
                            Icon(Icons.chevron_right, size: 16, color: AppColors.infoBlue),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 12),

                if (state.isOffline)
                  const OfflineBanner(
                    message: 'Offline mode. Viewing locally cached transport history.',
                  ),

                // Segmented Control
                Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(
                    color: AppColors.navCream,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: AppColors.ambulanceBorderRed),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: _SegmentButton(
                          label: 'Upcoming / Active (${activeBookings.length})',
                          selected: _activeTab == 'active',
                          onTap: () => setState(() => _activeTab = 'active'),
                        ),
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: _SegmentButton(
                          label: 'Past Records (${pastBookings.length})',
                          selected: _activeTab == 'past',
                          onTap: () => setState(() => _activeTab = 'past'),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),

                if (_isRefreshing)
                  const Center(
                    child: Padding(
                      padding: EdgeInsets.symmetric(vertical: 40),
                      child: CircularProgressIndicator(color: AppColors.primaryTeal),
                    ),
                  )
                else if (_activeTab == 'active')
                  activeBookings.isEmpty
                      ? EmptyStateCard(
                          title: 'No active trips',
                          description:
                              'You do not have any transport or care requests currently in review or transit.',
                          icon: Icons.layers_outlined,
                          actionText: 'Book a service',
                          onAction: () => state.setTab(MainTab.services),
                        )
                      : _buildResponsiveCards(
                          wide: wide,
                          children: [
                            for (final b in activeBookings)
                              _buildActiveCard(context, state, b),
                          ],
                        )
                else
                  pastBookings.isEmpty
                      ? const EmptyStateCard(
                          title: 'No past trips',
                          description: 'Completed and cancelled journeys will be listed here.',
                          icon: Icons.layers_outlined,
                        )
                      : _buildResponsiveCards(
                          wide: wide,
                          children: [
                            for (final b in pastBookings)
                              _buildPastCard(context, state, b),
                          ],
                        ),
              ],
            ),
          ),
        );
      },
    );
  }

  Widget _buildResponsiveCards({required bool wide, required List<Widget> children}) {
    if (!wide) {
      return Column(
        children: [
          for (int i = 0; i < children.length; i++) ...[
            children[i],
            if (i < children.length - 1) const SizedBox(height: 12),
          ],
        ],
      );
    }

    final rows = <Widget>[];
    for (int i = 0; i < children.length; i += 2) {
      rows.add(
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: children[i]),
              const SizedBox(width: 12),
              Expanded(
                child: i + 1 < children.length ? children[i + 1] : const SizedBox.shrink(),
              ),
            ],
          ),
        ),
      );
    }
    return Column(children: rows);
  }

  Widget _buildActiveCard(BuildContext context, AppState state, BookingData b) {
    final bool isHomeCare = b.serviceType == ServiceId.home;
    final bool isRehab = b.serviceType == ServiceId.rehab;

    if (isHomeCare) {
      return InkWell(
        onTap: () {
          state.selectBooking(b.id);
          state.navigateTo(AppScreen.bookingDetail);
        },
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.homeCareLightGreen,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.homeCareBorderGreen),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.homeCareBorderGreen,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.favorite_outline,
                        color: AppColors.homeCareTeal, size: 20),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              b.reference,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryDark,
                                fontFeatures: [FontFeature.tabularFigures()],
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppColors.homeCareBorderGreen,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Text(
                                'HOME CARE',
                                style: TextStyle(
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.homeCareTeal,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const Text(
                          'At-Doorstep Clinician Visit',
                          style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  StatusPill(
                    label: b.status.displayLabel,
                    variant: _statusVariant(b.status),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    b.formattedPrivatePatientName,
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                  ),
                  const Text('·', style: TextStyle(color: AppColors.secondaryText)),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppColors.homeCareBorderGreen,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      b.scheduledTime == null ? 'Time to be confirmed' : afDisplayTime(b.scheduledTime),
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: AppColors.homeCareTeal,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppColors.homeCareBorderGreen),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _miniRow(Icons.person_outline, 'Clinician:',
                        b.provider?.name ?? 'Operations Assigned Clinician',
                        accent: AppColors.homeCareTeal, boldValue: true),
                    const SizedBox(height: 4),
                    _miniRow(Icons.auto_awesome_outlined, 'Care:', b.serviceName ?? 'Home Care',
                        accent: AppColors.homeCareTeal),
                    const SizedBox(height: 4),
                    _miniRow(Icons.location_on_outlined, 'Home:', b.pickup.address,
                        accent: AppColors.homeCareTeal),
                  ],
                ),
              ),
              if (b.consent?.status == ConsentStatus.requested) ...[
                const SizedBox(height: 10),
                InkWell(
                  onTap: () {
                    state.selectBooking(b.id);
                    state.navigateTo(AppScreen.providerConsent);
                  },
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: AppColors.rehabBorderYellow),
                    ),
                    child: const Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          'Consent Review Pending',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: AppColors.warningAmber,
                          ),
                        ),
                        Text(
                          'Review →',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.warningAmber,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
              const Divider(height: 18, color: AppColors.homeCareBorderGreen),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text('Updated ${b.lastUpdated}',
                        style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                  ),
                  const SizedBox(width: 8),
                  const Text(
                    'View Care Details ›',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.homeCareTeal,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    }

    if (isRehab) {
      return InkWell(
        onTap: () {
          state.selectBooking(b.id);
          state.navigateTo(AppScreen.bookingDetail);
        },
        borderRadius: BorderRadius.circular(20),
        child: Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: AppColors.rehabLightYellow,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: AppColors.rehabBorderYellow),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: AppColors.rehabPillYellow,
                      borderRadius: BorderRadius.circular(12),
                    ),
                    child: const Icon(Icons.apartment_outlined,
                        color: AppColors.rehabAmber, size: 20),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              b.reference,
                              style: const TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: AppColors.rehabPillYellow,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: const Text(
                                'REHAB',
                                style: TextStyle(
                                  fontSize: 9.5,
                                  fontWeight: FontWeight.w800,
                                  color: AppColors.rehabAmber,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const Text(
                          'Specialized Clinical Rehabilitation',
                          style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  StatusPill(
                    label: b.status.displayLabel,
                    variant: _statusVariant(b.status),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 6,
                runSpacing: 4,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text(
                    b.formattedPrivatePatientName,
                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                  ),
                  const Text('·', style: TextStyle(color: AppColors.secondaryText)),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                    decoration: BoxDecoration(
                      color: AppColors.rehabPillYellow,
                      borderRadius: BorderRadius.circular(6),
                    ),
                    child: Text(
                      b.scheduledTime == null ? 'Time to be confirmed' : afDisplayTime(b.scheduledTime),
                      style: const TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        color: AppColors.rehabAmber,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(10),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: AppColors.rehabBorderYellow),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _miniRow(
                      Icons.apartment_outlined,
                      'Centre:',
                      b.rehabCenter?.name ?? b.provider?.name ?? 'Centre to be confirmed',
                      accent: AppColors.rehabAmber,
                      boldValue: true,
                    ),
                    const SizedBox(height: 4),
                    _miniRow(
                      Icons.monitor_heart_outlined,
                      'Discipline:',
                      b.serviceName ?? 'Rehabilitation',
                      accent: AppColors.rehabAmber,
                    ),
                    const SizedBox(height: 4),
                    _miniRow(
                      Icons.location_on_outlined,
                      'Facility:',
                      b.rehabCenter?.address ?? b.destination.address,
                      accent: AppColors.rehabAmber,
                    ),
                  ],
                ),
              ),
              const Divider(height: 18, color: AppColors.rehabBorderYellow),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Expanded(
                    child: Text('Updated ${b.lastUpdated}',
                        style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                  ),
                  const SizedBox(width: 8),
                  const Text(
                    'View Rehab Details ›',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.rehabAmber,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      );
    }

    // AMBULANCE / TRANSPORT CARD (Light Red Theme)
    return InkWell(
      onTap: () {
        state.selectBooking(b.id);
        state.navigateTo(AppScreen.bookingDetail);
      },
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: AppColors.ambulanceLightRed,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppColors.ambulanceBorderRed),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: AppColors.ambulanceBorderRed,
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: const Icon(Icons.local_hospital_outlined,
                      color: AppColors.ambulanceCrimson, size: 20),
                ),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Text(
                            b.reference,
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w800,
                              color: AppColors.primaryDark,
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                            decoration: BoxDecoration(
                              color: AppColors.ambulanceBorderRed,
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: const Text(
                              'AMBULANCE',
                              style: TextStyle(
                                fontSize: 9.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.ambulanceCrimson,
                              ),
                            ),
                          ),
                        ],
                      ),
                      Text(
                        b.serviceName ?? 'Road Medical Transport',
                        style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                      ),
                    ],
                  ),
                ),
                StatusPill(
                  label: b.status.displayLabel,
                  variant: _statusVariant(b.status),
                ),
              ],
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 6,
              runSpacing: 4,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Text(
                  b.formattedPrivatePatientName,
                  style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                ),
                const Text('·', style: TextStyle(color: AppColors.secondaryText)),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                  decoration: BoxDecoration(
                    color: AppColors.ambulanceBorderRed,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    b.isUrgent ? 'Urgent' : 'Planned trip',
                    style: const TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ambulanceCrimson,
                    ),
                  ),
                ),
                if (b.assignment?.supportType != null) ...[
                  const Text('·', style: TextStyle(color: AppColors.secondaryText)),
                  Text(
                    b.assignment!.supportType,
                    style: const TextStyle(fontSize: 11.5, fontWeight: FontWeight.w600),
                  ),
                ],
              ],
            ),
            const SizedBox(height: 10),
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: Colors.white,
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: AppColors.ambulanceBorderRed),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 8,
                        height: 8,
                        decoration: const BoxDecoration(
                          color: AppColors.primaryTeal,
                          shape: BoxShape.circle,
                        ),
                      ),
                      const SizedBox(width: 8),
                      const Text('Pickup: ',
                          style: TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                      Expanded(
                        child: Text(
                          b.pickup.address,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                        ),
                      ),
                    ],
                  ),
                  if (b.destination.address.isNotEmpty) ...[
                    const SizedBox(height: 5),
                    Row(
                      children: [
                        Container(
                          width: 8,
                          height: 8,
                          decoration: const BoxDecoration(
                            color: AppColors.ambulanceCrimson,
                            shape: BoxShape.circle,
                          ),
                        ),
                        const SizedBox(width: 8),
                        const Text('Hospital: ',
                            style: TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                        Expanded(
                          child: Text(
                            b.destination.address,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                          ),
                        ),
                      ],
                    ),
                  ],
                ],
              ),
            ),
            const Divider(height: 18, color: AppColors.ambulanceBorderRed),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Expanded(
                  child: Text('Updated ${b.lastUpdated}',
                      style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                ),
                const SizedBox(width: 8),
                if (b.status == BookingStatus.paymentDue)
                  InkWell(
                    onTap: () {
                      state.selectBooking(b.id);
                      state.navigateTo(AppScreen.paymentDue);
                    },
                    child: const Text(
                      'Proceed to Payment ›',
                      style: TextStyle(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryTeal,
                      ),
                    ),
                  )
                else
                  const Text(
                    'View Ambulance Details ›',
                    style: TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.ambulanceCrimson,
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildPastCard(BuildContext context, AppState state, BookingData b) {
    final bool isDeadBody = b.serviceType == ServiceId.deadbody;
    final bool isDismissedOrSubmitted =
        (state.feedbackSubmittedMap[b.id] ?? false) ||
        (state.feedbackPromptDismissedMap[b.id] ?? false);

    final String heading = b.status == BookingStatus.paymentConfirmed
        ? 'Trip completed & paid'
        : b.status == BookingStatus.completed
            ? 'Trip completed${(!isDismissedOrSubmitted && !isDeadBody) ? ". Rate your trip" : ""}'
            : '${b.formattedPrivatePatientName} · ${b.serviceName ?? "Transport"}';

    return InkWell(
      onTap: () {
        state.selectBooking(b.id);
        state.navigateTo(AppScreen.bookingDetail);
      },
      borderRadius: BorderRadius.circular(20),
      child: Container(
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: AppColors.cardBorder),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(
                  b.reference,
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryDark,
                    fontFeatures: [FontFeature.tabularFigures()],
                  ),
                ),
                StatusPill(label: b.status.displayLabel, variant: _statusVariant(b.status)),
              ],
            ),
            const SizedBox(height: 8),
            Text(
              heading,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w700,
                color: AppColors.primaryDark,
              ),
            ),
            const SizedBox(height: 4),
            Text(
              '${b.pickup.address} → ${b.destination.address}',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
            ),
            if (b.status == BookingStatus.completed && !isDismissedOrSubmitted) ...[
              const Divider(height: 18, color: AppColors.cardBorder),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  InkWell(
                    onTap: () {
                      state.selectBooking(b.id);
                      state.navigateTo(AppScreen.tripArrivalFeedback);
                    },
                    child: Text(
                      isDeadBody ? 'Share feedback ›' : 'Rate your trip ›',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: isDeadBody ? AppColors.secondaryText : AppColors.primaryTeal,
                      ),
                    ),
                  ),
                  InkWell(
                    onTap: () => state.dismissFeedbackPrompt(b.id),
                    child: const Text(
                      'Dismiss',
                      style: TextStyle(fontSize: 12, color: AppColors.secondaryText),
                    ),
                  ),
                ],
              ),
            ],
            if (b.status == BookingStatus.completed &&
                b.payment == null &&
                b.serviceType != ServiceId.rehab) ...[
              const Divider(height: 18, color: AppColors.cardBorder),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Payment due: ₹${formatInr(b.quote?.total ?? 0)}',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: AppColors.warningAmber,
                    ),
                  ),
                  InkWell(
                    onTap: () {
                      state.selectBooking(b.id);
                      state.navigateTo(AppScreen.paymentDue);
                    },
                    child: const Text(
                      'Pay now ›',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppColors.primaryTeal,
                      ),
                    ),
                  ),
                ],
              ),
            ],
            const Divider(height: 18, color: AppColors.cardBorder),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text(b.createdAt,
                    style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
                Text(
                  b.serviceName ?? 'Road Ambulance',
                  style: const TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryDark,
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _miniRow(
    IconData icon,
    String label,
    String value, {
    required Color accent,
    bool boldValue = false,
  }) {
    return Row(
      children: [
        Icon(icon, size: 14, color: accent),
        const SizedBox(width: 6),
        Text(label, style: const TextStyle(fontSize: 12, color: AppColors.secondaryText)),
        const SizedBox(width: 4),
        Expanded(
          child: Text(
            value,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12,
              fontWeight: boldValue ? FontWeight.w700 : FontWeight.w500,
              color: AppColors.primaryDark,
            ),
          ),
        ),
      ],
    );
  }
}

class _SegmentButton extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _SegmentButton({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        height: 42,
        alignment: Alignment.center,
        padding: const EdgeInsets.symmetric(horizontal: 6),
        decoration: BoxDecoration(
          color: selected ? Colors.white : Colors.transparent,
          borderRadius: BorderRadius.circular(12),
          boxShadow: selected
              ? [
                  BoxShadow(
                    color: AppColors.primaryDark.withAlpha(14),
                    blurRadius: 6,
                    offset: const Offset(0, 2),
                  ),
                ]
              : null,
        ),
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            fontSize: 12.5,
            fontWeight: FontWeight.w700,
            color: selected ? AppColors.primaryDark : AppColors.secondaryText,
          ),
        ),
      ),
    );
  }
}
