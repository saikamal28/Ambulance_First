import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../shared/af_reason.dart';
import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';
import 'assignment_detail_screen.dart';
import 'active_trip_screen.dart';
import 'rehabilitation_coordination_screen.dart';


class AssignmentsScreen extends StatelessWidget {
  const AssignmentsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final driverState = context.watch<DriverState>();
    final assignments = driverState.assignments;
    final titleFontSize = _responsiveFontSize(context, 20);

    return Scaffold(
      appBar: AppBar(
        title: Text(
          'Dispatches & Missions',
          style: TextStyle(
            fontSize: titleFontSize,
            fontWeight: FontWeight.bold,
          ),
        ),
      ),
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: assignments.isEmpty
                  ? Center(
                      child: Padding(
                        padding: const EdgeInsets.all(28),
                        child: Text(
                          driverState.activeTrip != null
                              ? 'No new dispatches. Your current trip ${driverState.activeTrip!.bookingRef} is on the Home tab.'
                              : 'No bookings are assigned to you yet. New dispatches from Operations appear here.',
                          textAlign: TextAlign.center,
                          style: TextStyle(
                            color: AppColors.textMuted,
                            fontSize: _responsiveFontSize(context, 16),
                            height: 1.5,
                          ),
                        ),
                      ),
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: assignments.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 12),
                      itemBuilder: (context, index) {
                        final item = assignments[index];
                        final isUrgent = item.priority == 'Urgent';
                        final canRespond =
                            item.status == AssignmentStatus.assigned &&
                            item.driverResponse == null &&
                            item.vehicleReadiness == VehicleReadiness.ready &&
                            (!item.isRehabilitation ||
                                item.rehabilitationConfirmation ==
                                    RehabilitationConfirmationStatus.confirmed);

                        return Container(
                          padding: const EdgeInsets.all(16),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(22),
                            border: Border.all(color: AppColors.cardBorder),
                            boxShadow: [
                              BoxShadow(
                                color: AppColors.navy.withValues(alpha: 0.04),
                                blurRadius: 10,
                                offset: const Offset(0, 3),
                              ),
                            ],
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Wrap(
                                spacing: 8,
                                runSpacing: 6,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                children: [
                                  Text(
                                    item.bookingRef,
                                    style: TextStyle(
                                      fontSize: _responsiveFontSize(
                                        context,
                                        18,
                                      ),
                                      fontWeight: FontWeight.w900,
                                      color: AppColors.textPrimary,
                                    ),
                                  ),
                                  if (isUrgent)
                                    Container(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 2,
                                      ),
                                      decoration: BoxDecoration(
                                        color: AppColors.redLight,
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        'URGENT',
                                        style: TextStyle(
                                          fontSize: _responsiveFontSize(
                                            context,
                                            12,
                                          ),
                                          fontWeight: FontWeight.w900,
                                          color: AppColors.emergencyRed,
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                              if (item.status != AssignmentStatus.assigned) ...[
                                const SizedBox(height: 8),
                                Container(
                                  width: double.infinity,
                                  padding: const EdgeInsets.all(10),
                                  decoration: BoxDecoration(
                                    color:
                                        item.status ==
                                                AssignmentStatus.cancelled ||
                                            item.status ==
                                                AssignmentStatus.reassigned
                                        ? AppColors.redLight
                                        : AppColors.greenLight,
                                    borderRadius: BorderRadius.circular(10),
                                  ),
                                  child: Text(
                                    item.statusMessage ??
                                        _assignmentStatusLabel(item),
                                    style: TextStyle(
                                      color:
                                          item.status ==
                                                  AssignmentStatus.cancelled ||
                                              item.status ==
                                                  AssignmentStatus.reassigned
                                          ? AppColors.emergencyRed
                                          : AppColors.green,
                                      fontWeight: FontWeight.w800,
                                    ),
                                  ),
                                ),
                              ],
                              if (item.isRehabilitation) ...[
                                const SizedBox(height: 8),
                                _rehabilitationStatus(item),
                              ],
                              const SizedBox(height: 4),
                              Text(
                                item.serviceType,
                                style: TextStyle(
                                  fontSize: _responsiveFontSize(context, 14),
                                  fontWeight: FontWeight.bold,
                                  color: AppColors.green,
                                ),
                              ),
                              const SizedBox(height: 8),
                              _allocationDetails(item),
                              const SizedBox(height: 8),
                              _assignmentLifecycleDetails(item),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  const Icon(
                                    Icons.location_on_rounded,
                                    color: AppColors.navy,
                                    size: 20,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          item.pickup.name,
                                          style: TextStyle(
                                            fontWeight: FontWeight.bold,
                                            fontSize: _responsiveFontSize(
                                              context,
                                              16,
                                            ),
                                          ),
                                        ),
                                        Text(
                                          item.pickup.address,
                                          style: TextStyle(
                                            fontSize: _responsiveFontSize(
                                              context,
                                              14,
                                            ),
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  const Icon(
                                    Icons.local_hospital_rounded,
                                    color: AppColors.green,
                                    size: 20,
                                  ),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          item.destination.name,
                                          style: TextStyle(
                                            fontWeight: FontWeight.bold,
                                            fontSize: _responsiveFontSize(
                                              context,
                                              16,
                                            ),
                                          ),
                                        ),
                                        Text(
                                          item.destination.address,
                                          style: TextStyle(
                                            fontSize: _responsiveFontSize(
                                              context,
                                              14,
                                            ),
                                            color: AppColors.textMuted,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                              const Divider(height: 20),
                              Wrap(
                                alignment: WrapAlignment.spaceBetween,
                                runSpacing: 8,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                children: [
                                  Text(
                                    'Allocated ${item.allocatedTimeLabel}',
                                    style: TextStyle(
                                      fontSize: _responsiveFontSize(
                                        context,
                                        14,
                                      ),
                                      color: AppColors.textMuted,
                                    ),
                                  ),
                                  OutlinedButton(
                                    onPressed: () => Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                        builder: (_) => item.isRehabilitation
                                            ? RehabilitationCoordinationScreen(
                                                assignment: item,
                                              )
                                            : AssignmentDetailScreen(
                                                assignment: item,
                                              ),
                                      ),
                                    ),
                                    child: Text(
                                      item.isRehabilitation
                                          ? 'Rehabilitation workflow'
                                          : 'View details',
                                    ),
                                  ),
                                  ElevatedButton(
                                    onPressed: canRespond
                                        ? () async {
                                            try {
                                              await driverState
                                                  .acceptAssignment(item);
                                            } catch (error) {
                                              if (!context.mounted) return;
                                              ScaffoldMessenger.of(
                                                context,
                                              ).showSnackBar(
                                                SnackBar(
                                                  content: Text(
                                                    'Unable to accept current booking: ${afReason(error)}',
                                                  ),
                                                ),
                                              );
                                              return;
                                            }
                                            if (!context.mounted) return;
                                            Navigator.push(
                                              context,
                                              MaterialPageRoute(
                                                builder: (_) =>
                                                    const ActiveTripScreen(),
                                              ),
                                            );
                                          }
                                        : null,
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: AppColors.green,
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 16,
                                        vertical: 8,
                                      ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                    ),
                                    child: Text(
                                      canRespond
                                          ? 'Accept & Navigate'
                                          : item.isRehabilitation &&
                                                item.status ==
                                                    AssignmentStatus.assigned
                                          ? 'Awaiting confirmations'
                                          : _assignmentStatusLabel(item),
                                      style: TextStyle(
                                        fontSize: _responsiveFontSize(
                                          context,
                                          14,
                                        ),
                                        fontWeight: FontWeight.bold,
                                        color: Colors.white,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        );
                      },
                    ),
            ),
          ],
        ),
      ),
    );
  }

  double _responsiveFontSize(BuildContext context, double baseSize) {
    final width = MediaQuery.sizeOf(context).width;
    final scale = (width / 390).clamp(0.9, 1.2);
    return baseSize * scale;
  }

  Widget _allocationDetails(Assignment assignment) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        'Vehicle  ${assignment.allocatedVehicleName.isEmpty ? 'Not allocated' : assignment.allocatedVehicleName} · ${assignment.allocatedVehicleId.isEmpty ? 'ID unavailable' : assignment.allocatedVehicleId}',
        style: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w700,
          color: AppColors.textPrimary,
        ),
      ),
      const SizedBox(height: 3),
      Text(
        'Crew  ${assignment.allocatedCrewName.isEmpty ? 'Not allocated' : assignment.allocatedCrewName}',
        style: const TextStyle(fontSize: 12, color: AppColors.textMuted),
      ),
    ],
  );

  Widget _assignmentLifecycleDetails(Assignment assignment) => Wrap(
    spacing: 12,
    runSpacing: 6,
    children: [
      _lifecycleField(
        'Driver response',
        assignment.driverResponse?.name ?? 'No response',
      ),
      _lifecycleField('Vehicle readiness', assignment.vehicleReadiness.name),
      _lifecycleField('Dispatch', assignment.dispatchStatus.name),
    ],
  );

  Widget _lifecycleField(String label, String value) => Text(
    '$label: $value',
    style: const TextStyle(
      fontSize: 11,
      fontWeight: FontWeight.w700,
      color: AppColors.textMuted,
    ),
  );

  Widget _rehabilitationStatus(Assignment assignment) => Wrap(
    spacing: 6,
    runSpacing: 6,
    children: [
      _statusChip(
        'Centre ${_connectionLabel(assignment.rehabilitationConnection)}',
      ),
      _statusChip(
        'Response ${_centreResponseLabel(assignment.rehabilitationCentreResponse)}',
      ),
      _statusChip(
        'Confirmation ${_confirmationLabel(assignment.rehabilitationConfirmation)}',
      ),
    ],
  );

  Widget _statusChip(String label) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
    decoration: BoxDecoration(
      color: AppColors.greenLight,
      borderRadius: BorderRadius.circular(8),
    ),
    child: Text(
      label,
      style: const TextStyle(
        fontSize: 11,
        fontWeight: FontWeight.w700,
        color: AppColors.textPrimary,
      ),
    ),
  );

  String _connectionLabel(RehabilitationConnectionStatus status) =>
      switch (status) {
        RehabilitationConnectionStatus.notApplicable => 'Not applicable',
        RehabilitationConnectionStatus.pending => 'Pending',
        RehabilitationConnectionStatus.connected => 'Connected',
      };

  String _centreResponseLabel(RehabilitationCentreResponse status) =>
      switch (status) {
        RehabilitationCentreResponse.notApplicable => 'Not applicable',
        RehabilitationCentreResponse.pending => 'Pending',
        RehabilitationCentreResponse.accepted => 'Accepted',
        RehabilitationCentreResponse.declined => 'Declined',
      };

  String _confirmationLabel(RehabilitationConfirmationStatus status) =>
      switch (status) {
        RehabilitationConfirmationStatus.notApplicable => 'Not applicable',
        RehabilitationConfirmationStatus.pending => 'Pending',
        RehabilitationConfirmationStatus.confirmed => 'Confirmed',
        RehabilitationConfirmationStatus.declined => 'Declined',
      };

  String _assignmentStatusLabel(Assignment assignment) {
    if (assignment.driverResponse != null) {
      return assignment.driverResponse == DriverResponse.accepted
          ? 'Accepted; awaiting dispatch'
          : 'Declined by you';
    }
    final status = assignment.status;
    switch (status) {
      case AssignmentStatus.assigned:
        return 'Assigned';
      case AssignmentStatus.cancelled:
        return 'Assignment cancelled';
      case AssignmentStatus.reassigned:
        return 'Assignment changed';
    }
  }
}
