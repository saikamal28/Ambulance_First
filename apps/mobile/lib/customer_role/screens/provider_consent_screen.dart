import 'package:flutter/material.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class ProviderConsentScreen extends StatefulWidget {
  const ProviderConsentScreen({super.key});

  @override
  State<ProviderConsentScreen> createState() => _ProviderConsentScreenState();
}

class _ProviderConsentScreenState extends State<ProviderConsentScreen> {
  String _declineReason = 'Prefer different clinician';

  void _showDeclineSheet(BuildContext context, AppState state, BookingData b) {
    final reasons = [
      'Prefer different clinician',
      'Schedule no longer needed',
      'Prefer sharing details offline by phone',
    ];
    showAppBottomSheet<void>(
      context: context,
      title: 'Decline data sharing?',
      child: StatefulBuilder(
          builder: (context, setSheetState) => Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'If you decline sharing minimum clinical intake details, Operations will pause assignment for this provider.',
                    style: TextStyle(
                        fontSize: 12.5,
                        color: AppColors.secondaryText,
                        height: 1.4),
                  ),
                  const SizedBox(height: 12),
                  RadioGroup<String>(
                      groupValue: _declineReason,
                      onChanged: (v) {
                        if (v != null) setSheetState(() => _declineReason = v);
                      },
                      child: Column(children: [
                        for (final r in reasons)
                          RadioListTile<String>(
                            value: r,
                            activeColor: AppColors.primaryTeal,
                            title:
                                Text(r, style: const TextStyle(fontSize: 13)),
                          ),
                      ])),
                  const SizedBox(height: 12),
                  PrimaryButton(
                    label: 'Confirm Decline',
                    backgroundColor: AppColors.ambulanceCrimson,
                    onPressed: () async {
                      Navigator.of(context).pop();
                      if (!await state.declineProviderConsent(_declineReason, b.id)) return;
                      state.showToast(
                          'Consent declined. Operations will coordinate alternatives.');
                      state.goBack();
                    },
                  ),
                ],
              )),
    );
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final b = state.booking;
    final consent = b.consent;

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Provider Data Consent',
          subtitle: 'Ref ${b.reference} • ${consent?.version ?? "v1.0-2026"}',
          onBack: state.goBack,
        ),
        Expanded(
          child: ScrollConfiguration(
            behavior:
                ScrollConfiguration.of(context).copyWith(scrollbars: false),
            child: SingleChildScrollView(
              padding: EdgeInsets.fromLTRB(
                16,
                16,
                16,
                40 + MediaQuery.of(context).padding.bottom,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.navCream,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text(
                              'CONSENT REQUEST',
                              style: TextStyle(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: AppColors.primaryTeal,
                              ),
                            ),
                            StatusPill(
                              label: consent?.status == ConsentStatus.granted
                                  ? 'Granted'
                                  : (consent?.status == ConsentStatus.declined
                                      ? 'Declined'
                                      : 'Pending Review'),
                              variant: consent?.status == ConsentStatus.granted
                                  ? StatusPillVariant.success
                                  : (consent?.status == ConsentStatus.declined
                                      ? StatusPillVariant.brand
                                      : StatusPillVariant.warning),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          b.provider?.name ?? 'Verified Care Provider',
                          style: const TextStyle(
                              fontSize: 17, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          consent?.purpose ??
                              'To coordinate clinical home care services with the verified provider.',
                          style: const TextStyle(
                              fontSize: 13, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.cardBorder),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'MINIMUM DATA SHARED UPON APPROVAL',
                          style: TextStyle(
                              fontSize: 11.5, fontWeight: FontWeight.w800),
                        ),
                        const SizedBox(height: 10),
                        for (final item in (consent?.dataScope ??
                            const [
                              'Patient name and age',
                              'Service locality',
                              'Requested visit schedule',
                            ]))
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(
                              children: [
                                const Icon(Icons.verified_user_outlined,
                                    size: 16, color: AppColors.primaryTeal),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(item,
                                      style: const TextStyle(fontSize: 13)),
                                ),
                              ],
                            ),
                          ),
                        const Divider(height: 18, color: AppColors.cardBorder),
                        const Text(
                          'Financial records, saved payment cards, and unrelated trip logs are never shared with independent clinicians.',
                          style: TextStyle(
                              fontSize: 12, color: AppColors.secondaryText),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  if (consent?.status != ConsentStatus.granted) ...[
                    PrimaryButton(
                      label: 'Approve & Share Minimum Details',
                      onPressed: () async {
                        if (!await state.grantProviderConsent(b.id)) return;
                        state.showToast(
                            'Consent granted. Provider visit coordination proceeding.');
                        state.goBack();
                      },
                    ),
                    const SizedBox(height: 10),
                    SecondaryButton(
                      label: 'Decline Sharing',
                      textColor: AppColors.ambulanceCrimson,
                      onPressed: () => _showDeclineSheet(context, state, b),
                    ),
                  ] else
                    PrimaryButton(
                      label: 'Done',
                      onPressed: state.goBack,
                    ),
                ],
              ),
            ),
          ),
        ),
      ],
    );
  }
}
