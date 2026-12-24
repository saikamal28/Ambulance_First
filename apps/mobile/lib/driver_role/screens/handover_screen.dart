import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../shared/af_reason.dart';
import '../../shared/collect_payment_card.dart';
import '../models/models.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';

class HandoverScreen extends StatefulWidget {
  const HandoverScreen({super.key});

  @override
  State<HandoverScreen> createState() => _HandoverScreenState();
}

class _HandoverScreenState extends State<HandoverScreen> {
  // Empty until the crew fills them in: nothing is pre-filled or pre-ticked.
  final _nurseController = TextEditingController();
  final _departmentController = TextEditingController();
  bool _oxygenTransferred = false;
  bool _ecgRecordsHanded = false;
  bool _belongingsAccounted = false;
  bool _isSubmitting = false;

  @override
  void dispose() {
    _nurseController.dispose();
    _departmentController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = context.watch<DriverState>();
    final trip = state.activeTrip;
    final hasArrived =
        trip?.stage == TripStage.arrivedAtHospital ||
        trip?.stage == TripStage.handoverCompleted;
    final checklistComplete =
        _oxygenTransferred && _ecgRecordsHanded && _belongingsAccounted;
    final detailsComplete =
        _nurseController.text.trim().isNotEmpty &&
        _departmentController.text.trim().isNotEmpty;
    final canComplete =
        state.hasSession &&
        hasArrived &&
        checklistComplete &&
        detailsComplete &&
        !_isSubmitting;

    return Scaffold(
      appBar: AppBar(
        title: const Text(
          'Clinical Patient Handover',
          style: TextStyle(fontWeight: FontWeight.bold),
        ),
      ),
      body: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: AppColors.greenLight,
                  borderRadius: BorderRadius.circular(20),
                  border: Border.all(color: AppColors.greenBorder),
                ),
                child: const Row(
                  children: [
                    Icon(
                      Icons.verified_user_rounded,
                      color: AppColors.green,
                      size: 28,
                    ),
                    SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Handover Checklist',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              fontSize: 14,
                              color: AppColors.textPrimary,
                            ),
                          ),
                          Text(
                            'Completing it marks the trip complete for Operations and the customer.',
                            style: TextStyle(
                              fontSize: 11,
                              color: AppColors.textMuted,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.amberLight,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.warningAmber),
                ),
                child: const Text(
                  'Complete every item with the receiving team. Completing the handover marks the trip complete on the server.',
                  style: TextStyle(
                    fontSize: 12,
                    height: 1.45,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              // Money still owed on this trip (from the server); cash/UPI/card taken here reaches Operations at once.
              if (trip != null && hasArrived) CollectPaymentCard(bookingId: trip.bookingId, accent: AppColors.green),
              const Text(
                'Receiving Staff Details',
                style: TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 13,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 6),
              TextField(
                controller: _nurseController,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: 'Receiving Nurse / Attending Physician',
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                  filled: true,
                  fillColor: Colors.white,
                ),
              ),
              const SizedBox(height: 12),
              TextField(
                controller: _departmentController,
                onChanged: (_) => setState(() {}),
                decoration: InputDecoration(
                  labelText: 'Receiving Bay / Ward',
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                  filled: true,
                  fillColor: Colors.white,
                ),
              ),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: AppColors.amberLight,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.warningAmber),
                ),
                child: const Text(
                  'Clinical notes and patient vitals must not be entered or stored in the Driver app. Follow the receiving facility\'s approved clinical handover process outside this platform.',
                  style: TextStyle(
                    fontSize: 12,
                    height: 1.45,
                    color: AppColors.textPrimary,
                  ),
                ),
              ),
              const SizedBox(height: 16),
              const Text(
                'Clinical Transfer Checklist',
                style: TextStyle(
                  fontWeight: FontWeight.bold,
                  fontSize: 13,
                  color: AppColors.textPrimary,
                ),
              ),
              const SizedBox(height: 8),
              _buildCheckbox(
                'Oxygen supply transferred to wall supply',
                _oxygenTransferred,
                (val) => setState(() => _oxygenTransferred = val!),
              ),
              _buildCheckbox(
                'En route ECG telemetry transferred',
                _ecgRecordsHanded,
                (val) => setState(() => _ecgRecordsHanded = val!),
              ),
              _buildCheckbox(
                'Patient personal belongings accounted for',
                _belongingsAccounted,
                (val) => setState(() => _belongingsAccounted = val!),
              ),
              const SizedBox(height: 20),
              Text(
                !state.hasSession
                    ? 'Sign in with your driver account to complete the handover.'
                    : trip == null
                    ? 'There is no active trip to complete.'
                    : !hasArrived
                    ? 'Confirm arrival at the receiving facility from the active trip before completing handover.'
                    : !detailsComplete
                    ? 'Enter the receiving staff member and bay or ward.'
                    : !checklistComplete
                    ? 'Complete each checklist item before closing this trip.'
                    : trip.stage == TripStage.handoverCompleted
                    ? 'The handover is recorded. Finish closing the trip.'
                    : 'All set. You can now complete the handover.',
                style: const TextStyle(
                  fontSize: 12,
                  height: 1.4,
                  color: AppColors.textMuted,
                ),
              ),
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                height: 54,
                child: FilledButton.icon(
                  onPressed: canComplete ? _completeHandover : null,
                  icon: _isSubmitting
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Icon(Icons.check_circle_rounded),
                  label: Text(
                    _isSubmitting
                        ? 'Completing handover…'
                        : trip?.stage == TripStage.handoverCompleted
                        ? 'Finish trip'
                        : 'Complete handover',
                    style: const TextStyle(
                      fontWeight: FontWeight.bold,
                      fontSize: 15,
                    ),
                  ),
                  style: FilledButton.styleFrom(
                    backgroundColor: AppColors.green,
                    disabledBackgroundColor: AppColors.textSubtle,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(16),
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 24),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _completeHandover() async {
    setState(() => _isSubmitting = true);
    try {
      await context.read<DriverState>().completeHandover(
        note: 'Received by ${_nurseController.text.trim()} at ${_departmentController.text.trim()}. '
            'Checklist: oxygen transferred, ECG records handed over, belongings accounted for.',
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Handover completed. Operations and the customer can see the trip is complete.',
          ),
        ),
      );
      Navigator.of(context).pop();
    } catch (error) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Unable to complete handover: ${afReason(error)}')),
      );
      setState(() => _isSubmitting = false);
    }
  }

  Widget _buildCheckbox(
    String title,
    bool value,
    ValueChanged<bool?> onChanged,
  ) {
    return Container(
      margin: const EdgeInsets.only(bottom: 8),
      child: Material(
        color: Colors.white,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: AppColors.cardBorder),
        ),
        clipBehavior: Clip.antiAlias,
        child: CheckboxListTile(
          title: Text(
            title,
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
          ),
          value: value,
          onChanged: onChanged,
          activeColor: AppColors.green,
          controlAffinity: ListTileControlAffinity.leading,
        ),
      ),
    );
  }
}
