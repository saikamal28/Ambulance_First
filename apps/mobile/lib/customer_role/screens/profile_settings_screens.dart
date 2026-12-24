import 'package:flutter/material.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class EditProfileScreen extends StatefulWidget {
  const EditProfileScreen({super.key});

  @override
  State<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends State<EditProfileScreen> {
  late TextEditingController _nameCtrl;
  late TextEditingController _mobileCtrl;
  late TextEditingController _emailCtrl;
  bool _initialized = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (!_initialized) {
      final state = AppScope.read(context);
      _nameCtrl = TextEditingController(text: state.userName);
      _mobileCtrl = TextEditingController(text: state.userMobile);
      _emailCtrl = TextEditingController(text: state.userEmail);
      _initialized = true;
    }
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _mobileCtrl.dispose();
    _emailCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(title: 'Edit Profile', onBack: state.goBack),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              children: [
                TextField(
                  controller: _nameCtrl,
                  decoration: const InputDecoration(labelText: 'Full Name'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _mobileCtrl,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(
                      labelText: 'Mobile Number'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _emailCtrl,
                  readOnly: true,
                  decoration: const InputDecoration(
                    labelText: 'Email Address',
                    helperText: 'This is your sign-in. Contact Operations to change it.',
                  ),
                ),
                const SizedBox(height: 20),
                PrimaryButton(
                  label: 'Save Profile Changes',
                  onPressed: () async {
                    final saved = await state.updateUserProfile(
                      name: _nameCtrl.text.trim(),
                      mobile: _mobileCtrl.text.trim(),
                      email: _emailCtrl.text.trim(),
                    );
                    if (!saved) return;
                    state.showToast('Profile details updated.');
                    state.goBack();
                  },
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class EmergencyContactsScreen extends StatefulWidget {
  const EmergencyContactsScreen({super.key});

  @override
  State<EmergencyContactsScreen> createState() =>
      _EmergencyContactsScreenState();
}

class _EmergencyContactsScreenState extends State<EmergencyContactsScreen> {
  final _nameCtrl = TextEditingController();
  final _relCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();

  @override
  void dispose() {
    _nameCtrl.dispose();
    _relCtrl.dispose();
    _phoneCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Emergency Contacts',
          subtitle: '${state.emergencyContacts.length} contacts',
          onBack: state.goBack,
          trailing: IconButton(
            tooltip: 'Add',
            onPressed: () => _openAddSheet(context, state),
            icon: const Icon(Icons.add_circle_outline,
                color: AppColors.primaryTeal),
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            children: [
              for (final ec in state.emergencyContacts)
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(
                          color: AppColors.primaryTealLight,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(Icons.contact_phone_outlined,
                            color: AppColors.primaryTeal, size: 20),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    ec.name,
                                    style: const TextStyle(
                                      fontSize: 14.5,
                                      fontWeight: FontWeight.w700,
                                      color: AppColors.primaryDark,
                                    ),
                                  ),
                                ),
                                if (ec.primary)
                                  const StatusPill(
                                    label: 'Primary',
                                    variant: StatusPillVariant.success,
                                  ),
                              ],
                            ),
                            Text(
                              '${ec.relation} • ${ec.phone}',
                              style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.secondaryText),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'Remove ${ec.name}',
                        onPressed: () {
                          state.removeEmergencyContact(ec.id);
                          state.showToast('Removed ${ec.name}.');
                        },
                        icon: const Icon(Icons.delete_outline,
                            color: AppColors.mutedText),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 8),
              SecondaryButton(
                label: 'Add Emergency Contact',
                leadingIcon: Icons.add,
                onPressed: () => _openAddSheet(context, state),
              ),
            ],
          ),
        ),
      ],
    );
  }

  void _openAddSheet(BuildContext context, AppState state) {
    showAppBottomSheet(
      context: context,
      title: 'Add Emergency Contact',
      child: Column(
        children: [
          TextField(
            controller: _nameCtrl,
            decoration: const InputDecoration(labelText: 'Full Name'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _relCtrl,
            decoration:
                const InputDecoration(labelText: 'Relationship / Doctor'),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: _phoneCtrl,
            keyboardType: TextInputType.phone,
            decoration: const InputDecoration(labelText: 'Mobile Number'),
          ),
          const SizedBox(height: 16),
          PrimaryButton(
            label: 'Save Contact',
            onPressed: () async {
              if (_nameCtrl.text.trim().isEmpty ||
                  _phoneCtrl.text.trim().isEmpty) {
                state.showToast('Enter the name and mobile number.');
                return;
              }
              final sheet = Navigator.of(context);
              final saved = await state.addEmergencyContact(
                EmergencyContact(
                  id: 'ec-${DateTime.now().millisecondsSinceEpoch}',
                  name: _nameCtrl.text.trim(),
                  relation: _relCtrl.text.trim().isEmpty
                      ? 'Family'
                      : _relCtrl.text.trim(),
                  phone: _phoneCtrl.text.trim(),
                ),
              );
              if (!saved) return;
              _nameCtrl.clear();
              _relCtrl.clear();
              _phoneCtrl.clear();
              sheet.pop();
              state.showToast('Emergency contact saved.');
            },
          ),
        ],
      ),
    );
  }
}

class SavedPatientsScreen extends StatefulWidget {
  const SavedPatientsScreen({super.key});

  @override
  State<SavedPatientsScreen> createState() => _SavedPatientsScreenState();
}

class _SavedPatientsScreenState extends State<SavedPatientsScreen> {
  final _nameCtrl = TextEditingController();
  final _ageCtrl = TextEditingController();
  final _relCtrl = TextEditingController();
  final _notesCtrl = TextEditingController();
  String _gender = 'Female';

  @override
  void dispose() {
    _nameCtrl.dispose();
    _ageCtrl.dispose();
    _relCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Saved Patients',
          subtitle: '${state.savedPatients.length} patient profiles',
          onBack: state.goBack,
          trailing: IconButton(
            tooltip: 'Add a person',
            onPressed: () => _openAddPatientSheet(context, state),
            icon: const Icon(Icons.person_add_alt_1_outlined,
                color: AppColors.primaryTeal),
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            children: [
              for (final p in state.savedPatients)
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: const BoxDecoration(
                          color: AppColors.primaryTealLight,
                          shape: BoxShape.circle,
                        ),
                        alignment: Alignment.center,
                        child: Text(
                          p.name.isNotEmpty ? p.name[0].toUpperCase() : 'P',
                          style: const TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryTeal,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${p.name} (${p.age} yrs, ${p.gender})',
                              style: const TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              p.relationship,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: AppColors.primaryTeal,
                              ),
                            ),
                            if (p.mobilityNotes.isNotEmpty) ...[
                              const SizedBox(height: 4),
                              Text(
                                p.mobilityNotes,
                                style: const TextStyle(
                                  fontSize: 12.5,
                                  color: AppColors.secondaryText,
                                  height: 1.4,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      IconButton(
                        tooltip: 'Remove ${p.name}',
                        onPressed: () async {
                          if (await state.removeSavedPatient(p.id)) state.showToast('Removed ${p.name}.');
                        },
                        icon: const Icon(Icons.delete_outline,
                            color: AppColors.mutedText),
                      ),
                    ],
                  ),
                ),
              const SizedBox(height: 8),
              SecondaryButton(
                label: 'Add Patient Profile',
                leadingIcon: Icons.add,
                onPressed: () => _openAddPatientSheet(context, state),
              ),
            ],
          ),
        ),
      ],
    );
  }

  void _openAddPatientSheet(BuildContext context, AppState state) {
    showAppBottomSheet(
      context: context,
      title: 'Add Patient Profile',
      child: StatefulBuilder(
        builder: (ctx, setSheetState) {
          return Column(
            children: [
              TextField(
                controller: _nameCtrl,
                decoration:
                    const InputDecoration(labelText: 'Patient Full Name'),
              ),
              const SizedBox(height: 10),
              Row(
                children: [
                  Expanded(
                    child: TextField(
                      controller: _ageCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Age'),
                    ),
                  ),
                  const SizedBox(width: 10),
                  Expanded(
                    child: DropdownButtonFormField<String>(
                      initialValue: _gender,
                      decoration: const InputDecoration(labelText: 'Gender'),
                      items: const [
                        DropdownMenuItem(
                            value: 'Female', child: Text('Female')),
                        DropdownMenuItem(value: 'Male', child: Text('Male')),
                        DropdownMenuItem(value: 'Other', child: Text('Other')),
                      ],
                      onChanged: (v) {
                        if (v != null) setSheetState(() => _gender = v);
                      },
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _relCtrl,
                decoration: const InputDecoration(
                    labelText: 'Relationship (e.g., Parent, Self)'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _notesCtrl,
                maxLines: 2,
                decoration: const InputDecoration(
                    labelText: 'Mobility / Clinical Notes'),
              ),
              const SizedBox(height: 16),
              PrimaryButton(
                label: 'Save Patient Profile',
                onPressed: () async {
                  if (_nameCtrl.text.trim().isEmpty || int.tryParse(_ageCtrl.text.trim()) == null) {
                    state.showToast('Enter the patient name and age.');
                    return;
                  }
                  final saved = await state.addSavedPatient(
                    SavedPatient(
                      id: 'pat-${DateTime.now().millisecondsSinceEpoch}',
                      name: _nameCtrl.text.trim(),
                      age: _ageCtrl.text.trim(),
                      gender: _gender,
                      relationship: _relCtrl.text.trim().isEmpty
                          ? 'Family Member'
                          : _relCtrl.text.trim(),
                      mobilityNotes: _notesCtrl.text.trim(),
                    ),
                  );
                  if (!saved || !mounted) return;
                  _nameCtrl.clear();
                  _ageCtrl.clear();
                  _relCtrl.clear();
                  _notesCtrl.clear();
                  if (ctx.mounted) Navigator.of(ctx).pop();
                  state.showToast('Saved patient profile.');
                },
              ),
            ],
          );
        },
      ),
    );
  }
}

class PreferencesScreen extends StatelessWidget {
  const PreferencesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'App Preferences',
          subtitle: 'Display & Accessibility',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Accessibility & Display',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.primaryDark,
                  ),
                ),
                const SizedBox(height: 10),
                Material(
                  color: Colors.white,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(20),
                    side: const BorderSide(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    children: [
                      SwitchListTile(
                        value: state.highContrast,
                        activeThumbColor: AppColors.primaryTeal,
                        title: const Text('High Contrast Mode'),
                        subtitle: const Text(
                            'Stronger borders and darker contrast ratios'),
                        onChanged: state.setHighContrast,
                      ),
                      const Divider(height: 1, color: AppColors.cardBorder),
                      SwitchListTile(
                        value: state.largeText,
                        activeThumbColor: AppColors.primaryTeal,
                        title: const Text('Large Text (125%)'),
                        subtitle: const Text(
                            'Scales interface typography up across all screens'),
                        onChanged: state.setLargeText,
                      ),
                      const Divider(height: 1, color: AppColors.cardBorder),
                      SwitchListTile(
                        value: state.reduceMotion,
                        activeThumbColor: AppColors.primaryTeal,
                        title: const Text('Reduce Motion'),
                        subtitle: const Text(
                            'Disables cross-fade and transition animations'),
                        onChanged: state.setReduceMotion,
                      ),
                      const Divider(height: 1, color: AppColors.cardBorder),
                      SwitchListTile(
                        value: state.showTabLabels,
                        activeThumbColor: AppColors.primaryTeal,
                        title: const Text('Show Bottom Navigation Labels'),
                        subtitle: const Text(
                            'Keep text labels visible beneath tab icons'),
                        onChanged: state.setShowTabLabels,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class SecuritySessionsScreen extends StatelessWidget {
  const SecuritySessionsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
            title: 'Security & Active Sessions', onBack: state.goBack),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: const Row(
                    children: [
                      Icon(Icons.phone_android_outlined,
                          color: AppColors.primaryTeal, size: 26),
                      SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'This Device (Current Session)',
                              style: TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            Text(
                              'Signed in and active now',
                              style: TextStyle(
                                  fontSize: 12, color: AppColors.secondaryText),
                            ),
                          ],
                        ),
                      ),
                      StatusPill(
                          label: 'Active', variant: StatusPillVariant.success),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                SecondaryButton(
                  label: 'Sign Out From All Devices',
                  textColor: AppColors.errorRed,
                  onPressed: () async {
                    final problem = await state.signOutEverywhere();
                    if (problem != null) state.showToast(problem);
                  },
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class CoverageCheckScreen extends StatefulWidget {
  const CoverageCheckScreen({super.key});

  @override
  State<CoverageCheckScreen> createState() => _CoverageCheckScreenState();
}

class _CoverageCheckScreenState extends State<CoverageCheckScreen> {
  final _insurerCtrl = TextEditingController();
  final _policyCtrl = TextEditingController();
  bool _checked = false;

  @override
  void dispose() {
    _insurerCtrl.dispose();
    _policyCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Insurance & Coverage Check',
          subtitle: 'Reimbursement Guidance',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                TextField(
                  controller: _insurerCtrl,
                  decoration: const InputDecoration(
                      labelText: 'Insurer / Corporate TPA Name'),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _policyCtrl,
                  decoration: const InputDecoration(
                    labelText: 'Policy Number / Employee ID',
                    hintText: 'As printed on your policy card',
                  ),
                ),
                const SizedBox(height: 16),
                PrimaryButton(
                  label: 'Check Reimbursement Documentation Requirements',
                  onPressed: () => setState(() => _checked = true),
                ),
                if (_checked) ...[
                  const SizedBox(height: 16),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: AppColors.primaryTealLight,
                      borderRadius: BorderRadius.circular(18),
                      border: Border.all(color: AppColors.successBorder),
                    ),
                    child: const Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'GST Invoice Eligible for Reimbursement Claims',
                          style: TextStyle(
                            fontSize: 14.5,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        SizedBox(height: 6),
                        Text(
                          'Most Indian indemnity policies reimburse emergency road ambulance transfers up to policy sub-limits when submitted with our GSTIN invoice and trip completion record.',
                          style: TextStyle(
                            fontSize: 12.5,
                            color: AppColors.secondaryText,
                            height: 1.45,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}
