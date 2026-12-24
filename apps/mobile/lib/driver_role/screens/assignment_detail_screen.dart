import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../shared/af_reason.dart';
import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';
import 'active_trip_screen.dart';

class AssignmentDetailScreen extends StatefulWidget {
  final Assignment assignment;
  const AssignmentDetailScreen({super.key, required this.assignment});
  @override
  State<AssignmentDetailScreen> createState() => _AssignmentDetailScreenState();
}

class _AssignmentDetailScreenState extends State<AssignmentDetailScreen> {
  String reason = 'Too far from pickup location';
  final note = TextEditingController();
  final reasons = [
    'Too far from pickup location',
    'Vehicle equipment constraint / maintenance',
    'Shift ending / off-duty soon',
    'Medical / personal emergency',
    'Other operational reason'
  ];
  @override
  void dispose() {
    note.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final driverState = context.watch<DriverState>();
    final currentAssignment =
        driverState.assignmentForCurrentDriver(widget.assignment.id);
    final a = currentAssignment ?? widget.assignment;
    final canRespond = currentAssignment?.status == AssignmentStatus.assigned &&
        currentAssignment?.driverResponse == null;
    return Scaffold(
        appBar: AppBar(title: Text('Assignment ${a.bookingRef}')),
        body: ListView(padding: const EdgeInsets.all(16), children: [
          Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.cardBorder)),
              child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                        alignment: WrapAlignment.spaceBetween,
                        runSpacing: 4,
                        children: [
                          Text(a.bookingRef,
                              style: const TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w900,
                                  color: AppColors.navy)),
                          Chip(label: Text(a.priority.toUpperCase()))
                        ]),
                    if (currentAssignment?.status != AssignmentStatus.assigned)
                      Container(
                        width: double.infinity,
                        margin: const EdgeInsets.only(bottom: 10),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: AppColors.redLight,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          currentAssignment?.statusMessage ??
                              _statusLabel(currentAssignment?.status),
                          style: const TextStyle(
                            color: AppColors.emergencyRed,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ),
                    Text(a.serviceType,
                        style: const TextStyle(
                            color: AppColors.green,
                            fontWeight: FontWeight.w800)),
                    const SizedBox(height: 14),
                    _LocationBlock(title: 'Pickup Location', point: a.pickup),
                    const SizedBox(height: 10),
                    _LocationBlock(
                        title: 'Destination Bay', point: a.destination),
                    const Divider(height: 28),
                    const Text('TRANSPORT LOGISTICS & PATIENT NEEDS',
                        style: TextStyle(
                            fontWeight: FontWeight.w900,
                            fontSize: 11,
                            color: AppColors.textMuted,
                            letterSpacing: .6)),
                    const SizedBox(height: 12),
                    _DataRow(
                        'Allocated Vehicle',
                        a.allocatedVehicleName.isEmpty
                            ? 'Not allocated'
                            : a.allocatedVehicleName),
                    _DataRow(
                        'Vehicle ID',
                        a.allocatedVehicleId.isEmpty
                            ? 'Not available'
                            : a.allocatedVehicleId),
                    _DataRow(
                        'Medical Crew',
                        a.allocatedCrewName.isEmpty
                            ? driverState.profile.primaryCrewPartner
                            : a.allocatedCrewName),
                    _DataRow('Requested Time', a.requestedTimeLabel),
                    _DataRow('Allocated', a.allocatedTimeLabel),
                    _DataRow(
                      'Driver Response',
                      a.driverResponse?.name ?? 'No response',
                    ),
                    _DataRow('Vehicle Readiness', a.vehicleReadiness.name),
                    _DataRow('Dispatch', a.dispatchStatus.name),
                  ])),
          if (!canRespond && currentAssignment?.driverResponse != null)
            Padding(
              padding: const EdgeInsets.only(top: 12),
              child: Text(
                'Driver response recorded: ${currentAssignment!.driverResponse!.name} at ${currentAssignment.driverResponseAt?.toLocal()}',
                style: const TextStyle(
                  color: AppColors.textMuted,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          if (canRespond) ...[
            const SizedBox(height: 14),
            const Text('DECLINE REASON (IF DECLINING)',
                style: TextStyle(
                    fontWeight: FontWeight.w800,
                    fontSize: 11,
                    color: AppColors.textMuted)),
            const SizedBox(height: 8),
            DropdownButtonFormField<String>(
                isExpanded: true,
                initialValue: reason,
                items: reasons
                    .map((r) => DropdownMenuItem(
                        value: r,
                        child: Text(
                          r,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontSize: 12),
                        )))
                    .toList(),
                onChanged: (v) {
                  if (v != null) setState(() => reason = v);
                }),
            const SizedBox(height: 10),
            TextField(
                controller: note,
                maxLines: 2,
                decoration: const InputDecoration(
                    labelText: 'Additional note (optional)',
                    hintText: 'e.g. In heavy traffic heading west')),
            const SizedBox(height: 18),
            LayoutBuilder(
              builder: (context, constraints) {
                final declineButton = OutlinedButton.icon(
                  onPressed: () {
                    showDialog(
                      context: context,
                      builder: (ctx) => AlertDialog(
                        title: const Text('Decline assignment?'),
                        content: Text(
                            '$reason${note.text.trim().isEmpty ? '' : ' — ${note.text.trim()}'}'),
                        actions: [
                          TextButton(
                              onPressed: () => Navigator.pop(ctx),
                              child: const Text('Cancel')),
                          FilledButton(
                            onPressed: () async {
                              try {
                                await context
                                    .read<DriverState>()
                                    .declineAssignment(a.id);
                              } catch (error) {
                                if (!context.mounted) return;
                                ScaffoldMessenger.of(context).showSnackBar(
                                  SnackBar(
                                      content: Text(
                                          'Unable to respond to current assignment: ${afReason(error)}')),
                                );
                                if (ctx.mounted) Navigator.pop(ctx);
                                return;
                              }
                              if (ctx.mounted) Navigator.pop(ctx);
                            },
                            child: const Text('Confirm decline'),
                          ),
                        ],
                      ),
                    );
                  },
                  icon: const Icon(Icons.close, color: AppColors.emergencyRed),
                  label: const Text('Decline'),
                );
                final acceptButton = FilledButton.icon(
                  onPressed: () async {
                    try {
                      await context.read<DriverState>().acceptAssignment(a);
                    } catch (error) {
                      if (!context.mounted) return;
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(
                            content: Text('Unable to accept booking: ${afReason(error)}')),
                      );
                      return;
                    }
                    if (!context.mounted) return;
                    Navigator.pushReplacement(
                      context,
                      MaterialPageRoute(
                          builder: (_) => const ActiveTripScreen()),
                    );
                  },
                  icon: const Icon(Icons.check_circle_outline),
                  label: const Text('Accept & Navigate'),
                );

                if (constraints.maxWidth < 420) {
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      declineButton,
                      const SizedBox(height: 8),
                      acceptButton,
                    ],
                  );
                }
                return Row(
                  children: [
                    Expanded(child: declineButton),
                    const SizedBox(width: 10),
                    Expanded(child: acceptButton),
                  ],
                );
              },
            ),
            const SizedBox(height: 20),
          ]
        ]));
  }

  String _statusLabel(AssignmentStatus? status) {
    switch (status) {
      case AssignmentStatus.cancelled:
        return 'This assignment was cancelled by Operations.';
      case AssignmentStatus.reassigned:
        return 'This assignment changed and is no longer assigned to you.';
      case AssignmentStatus.assigned:
      case null:
        return 'This assignment is no longer current. Actions are unavailable.';
    }
  }
}

class _LocationBlock extends StatelessWidget {
  final String title;
  final LocationPoint point;
  const _LocationBlock({required this.title, required this.point});
  @override
  Widget build(BuildContext context) => Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
          color: const Color(0xFFF8FAFC),
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: AppColors.cardBorder)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(title.toUpperCase(),
            style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w800,
                color: AppColors.textMuted)),
        const SizedBox(height: 4),
        Text(point.name,
            style: const TextStyle(
                fontWeight: FontWeight.w800, color: AppColors.navy)),
        Text(point.address,
            style: const TextStyle(color: AppColors.textMuted, fontSize: 12)),
        if (point.contactPhone != null)
          Text('Contact: ${point.contactPhone}',
              style: const TextStyle(fontSize: 11))
      ]));
}

class _DataRow extends StatelessWidget {
  final String label, value;
  const _DataRow(this.label, this.value);
  @override
  Widget build(BuildContext context) => Padding(
      padding: const EdgeInsets.only(bottom: 10),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(label,
            style: const TextStyle(
                fontSize: 10,
                fontWeight: FontWeight.w800,
                color: AppColors.textMuted)),
        const SizedBox(height: 2),
        Text(value,
            style: const TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: AppColors.navy))
      ]));
}
