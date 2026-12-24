import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../shared/af_reason.dart';
import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';
import 'active_trip_screen.dart';

class RehabilitationCoordinationScreen extends StatelessWidget {
  final Assignment assignment;

  const RehabilitationCoordinationScreen({
    super.key,
    required this.assignment,
  });

  @override
  Widget build(BuildContext context) {
    final driverState = context.watch<DriverState>();
    final current =
        driverState.assignmentForCurrentDriver(assignment.id) ?? assignment;
    final canConfirm = current.rehabilitationCentreResponse ==
            RehabilitationCentreResponse.accepted &&
        current.rehabilitationConfirmation ==
            RehabilitationConfirmationStatus.pending;
    final canTransport = current.rehabilitationConnection ==
            RehabilitationConnectionStatus.connected &&
        current.rehabilitationCentreResponse ==
            RehabilitationCentreResponse.accepted &&
        current.rehabilitationConfirmation ==
            RehabilitationConfirmationStatus.confirmed &&
        current.status == AssignmentStatus.assigned;

    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: Text('Rehabilitation ${current.bookingRef}'),
          bottom: const TabBar(
            isScrollable: true,
            tabs: [
              Tab(text: 'Coordination'),
              Tab(text: 'Centre response'),
              Tab(text: 'Confirmation'),
            ],
          ),
        ),
        body: SafeArea(
          child: Column(
            children: [
              Container(
                width: double.infinity,
                margin: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.amberLight,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: AppColors.warningAmber),
                ),
                child: const Text(
                  'Each step you record here is added to the booking timeline, so Operations sees it straight away.',
                  style: TextStyle(
                    color: AppColors.textPrimary,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              Expanded(
                child: TabBarView(
                  children: [
                    _WorkflowView(
                      icon: Icons.hub_outlined,
                      title: 'Centre-led coordination',
                      description:
                          'Operations connects the rehabilitation centre before the centre reviews the proposed transfer.',
                      status:
                          _connectionLabel(current.rehabilitationConnection),
                      onPrimary: current.rehabilitationConnection ==
                              RehabilitationConnectionStatus.pending
                          ? () => _save(context, driverState.connectRehabilitationCentre(current.id))
                          : null,
                      primaryLabel: 'Connect centre',
                    ),
                    _WorkflowView(
                      icon: Icons.medical_services_outlined,
                      title: 'Centre/provider response',
                      description:
                          'The centre response is recorded on this booking and is visible in the confirmation view.',
                      status: _centreResponseLabel(
                        current.rehabilitationCentreResponse,
                      ),
                      onPrimary: current.rehabilitationConnection ==
                                  RehabilitationConnectionStatus.connected &&
                              current.rehabilitationCentreResponse ==
                                  RehabilitationCentreResponse.pending
                          ? () => _save(context, driverState.recordRehabilitationCentreResponse(
                                current.id,
                                accepted: true,
                              ))
                          : null,
                      primaryLabel: 'Centre accepts',
                      onSecondary: current.rehabilitationConnection ==
                                  RehabilitationConnectionStatus.connected &&
                              current.rehabilitationCentreResponse ==
                                  RehabilitationCentreResponse.pending
                          ? () => _save(context, driverState.recordRehabilitationCentreResponse(
                                current.id,
                                accepted: false,
                              ))
                          : null,
                      secondaryLabel: 'Centre declines',
                    ),
                    _WorkflowView(
                      icon: Icons.fact_check_outlined,
                      title: 'Customer confirmation',
                      description:
                          'Customer confirmation is available only after the centre accepts. Transport stays blocked until confirmation.',
                      status: _confirmationLabel(
                        current.rehabilitationConfirmation,
                      ),
                      onPrimary: canConfirm
                          ? () => _save(context, driverState.recordRehabilitationConfirmation(
                                current.id,
                                confirmed: true,
                              ))
                          : null,
                      primaryLabel: 'Confirm rehabilitation booking',
                      onSecondary: canConfirm
                          ? () => _save(context, driverState.recordRehabilitationConfirmation(
                                current.id,
                                confirmed: false,
                              ))
                          : null,
                      secondaryLabel: 'Decline confirmation',
                      footer: canTransport
                          ? FilledButton.icon(
                              onPressed: () async {
                                try {
                                  await context
                                      .read<DriverState>()
                                      .acceptAssignment(current);
                                } catch (error) {
                                  if (!context.mounted) return;
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        'Unable to accept rehabilitation transfer: ${afReason(error)}',
                                      ),
                                    ),
                                  );
                                  return;
                                }
                                if (!context.mounted) return;
                                Navigator.pushReplacement(
                                  context,
                                  MaterialPageRoute(
                                    builder: (_) => const ActiveTripScreen(),
                                  ),
                                );
                              },
                              icon: const Icon(Icons.navigation_outlined),
                              label: const Text('Accept & navigate'),
                            )
                          : null,
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _connectionLabel(RehabilitationConnectionStatus status) =>
      switch (status) {
        RehabilitationConnectionStatus.notApplicable => 'Not applicable',
        RehabilitationConnectionStatus.pending => 'Awaiting centre connection',
        RehabilitationConnectionStatus.connected => 'Centre connected',
      };

  /// The buttons move on when the server has the step; a refusal is shown and nothing changes.
  Future<void> _save(BuildContext context, Future<void> step) async {
    final messenger = ScaffoldMessenger.of(context);
    try {
      await step;
    } catch (error) {
      messenger.showSnackBar(SnackBar(content: Text('Not saved: ${afReason(error)}')));
    }
  }

  String _centreResponseLabel(RehabilitationCentreResponse status) =>
      switch (status) {
        RehabilitationCentreResponse.notApplicable => 'Not applicable',
        RehabilitationCentreResponse.pending => 'Awaiting centre response',
        RehabilitationCentreResponse.accepted => 'Centre accepted',
        RehabilitationCentreResponse.declined => 'Centre declined',
      };

  String _confirmationLabel(RehabilitationConfirmationStatus status) =>
      switch (status) {
        RehabilitationConfirmationStatus.notApplicable => 'Not applicable',
        RehabilitationConfirmationStatus.pending => 'Awaiting confirmation',
        RehabilitationConfirmationStatus.confirmed => 'Confirmed',
        RehabilitationConfirmationStatus.declined => 'Confirmation declined',
      };
}

class _WorkflowView extends StatelessWidget {
  final IconData icon;
  final String title;
  final String description;
  final String status;
  final VoidCallback? onPrimary;
  final String primaryLabel;
  final VoidCallback? onSecondary;
  final String? secondaryLabel;
  final Widget? footer;

  const _WorkflowView({
    required this.icon,
    required this.title,
    required this.description,
    required this.status,
    required this.primaryLabel,
    this.onPrimary,
    this.onSecondary,
    this.secondaryLabel,
    this.footer,
  });

  @override
  Widget build(BuildContext context) => ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Icon(icon, size: 36, color: AppColors.green),
          const SizedBox(height: 12),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: AppColors.textPrimary,
              fontSize: 20,
              fontWeight: FontWeight.w800,
            ),
          ),
          const SizedBox(height: 8),
          Text(
            description,
            textAlign: TextAlign.center,
            style: const TextStyle(color: AppColors.textMuted, height: 1.45),
          ),
          const SizedBox(height: 20),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: AppColors.cardBorder),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'CURRENT STATE',
                  style: TextStyle(
                    color: AppColors.textMuted,
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  status,
                  style: const TextStyle(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 18),
          FilledButton(
            onPressed: onPrimary,
            child: Text(primaryLabel),
          ),
          if (secondaryLabel != null) ...[
            const SizedBox(height: 8),
            OutlinedButton(
              onPressed: onSecondary,
              child: Text(secondaryLabel!),
            ),
          ],
          if (footer != null) ...[
            const SizedBox(height: 16),
            footer!,
          ],
        ],
      );
}
