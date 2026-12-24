import 'package:flutter/material.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../../shared/af_device_location.dart';
import '../../shared/af_places.dart';
import '../widgets/common_widgets.dart';

class SavedLocationsScreen extends StatefulWidget {
  const SavedLocationsScreen({super.key});

  @override
  State<SavedLocationsScreen> createState() => _SavedLocationsScreenState();
}

class _SavedLocationsScreenState extends State<SavedLocationsScreen> {
  bool _showAddForm = false;
  final _titleCtrl = TextEditingController();
  final _addrCtrl = TextEditingController();
  final _cityCtrl = TextEditingController(text: 'Hyderabad');
  final _pinCtrl = TextEditingController();

  @override
  void dispose() {
    _titleCtrl.dispose();
    _addrCtrl.dispose();
    _cityCtrl.dispose();
    _pinCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    final mapValue = state.serviceFormData['saved_location_address']?.toString() ?? '';
    if (mapValue.isNotEmpty && _addrCtrl.text != mapValue) {
      _addrCtrl.text = mapValue;
      _addrCtrl.selection = TextSelection.collapsed(offset: mapValue.length);
    }

    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Saved Places',
          subtitle: '${state.savedLocations.length} saved addresses',
          onBack: state.goBack,
          trailing: IconButton(
            onPressed: () => setState(() => _showAddForm = !_showAddForm),
            icon: Icon(
              _showAddForm ? Icons.close : Icons.add_circle_outline,
              color: AppColors.primaryTeal,
            ),
            tooltip: 'Add location',
          ),
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (_showAddForm) ...[
                  Container(
                    width: double.infinity,
                    margin: const EdgeInsets.only(bottom: 16),
                    padding: const EdgeInsets.all(16),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(20),
                      border: Border.all(color: AppColors.primaryTeal.withAlpha(90)),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Add Saved Place',
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w800,
                            color: AppColors.primaryDark,
                          ),
                        ),
                        const SizedBox(height: 12),
                        TextField(
                          controller: _titleCtrl,
                          decoration: const InputDecoration(
                            labelText: 'Label (e.g., Home, Parents House)',
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: _addrCtrl,
                          maxLines: 2,
                          onChanged: (v) => state.updateServiceFormData('saved_location_address', v),
                          decoration: const InputDecoration(
                            labelText: 'Street Address & Locality',
                          ),
                        ),
                        const SizedBox(height: 8),
                        // U11: Both "Use my location" and "Locate on map" buttons
                        Row(
                          children: [
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () async {
                                  final loc = await afCurrentLocation();
                                  if (loc == null) {
                                    state.showToast(lastLocationError ?? 'Could not read your location.');
                                    return;
                                  }
                                  final found = await AfPlaces.reverse(loc.lat, loc.lng);
                                  if (!mounted) return;
                                  final text = found?.address ?? loc.text;
                                  _addrCtrl.text = text;
                                  if (found != null && found.city.isNotEmpty) _cityCtrl.text = found.city;
                                  if (found != null && found.pincode.isNotEmpty) _pinCtrl.text = found.pincode;
                                  state.updateServiceFormData('saved_location_address', text);
                                  state.showToast('Location set. Please add the house or flat number.');
                                },
                                icon: const Icon(Icons.my_location_outlined, size: 16),
                                label: const Text(
                                  'Use my location',
                                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: OutlinedButton.icon(
                                onPressed: () {
                                  state.setMapTargetField('saved_location_address');
                                  state.navigateTo(AppScreen.wizardMapPicker);
                                },
                                icon: const Icon(Icons.map_outlined, size: 16),
                                label: const Text(
                                  'Locate on map',
                                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _cityCtrl,
                                decoration: const InputDecoration(labelText: 'City'),
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: TextField(
                                controller: _pinCtrl,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(labelText: 'Pincode'),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        PrimaryButton(
                          label: 'Save Address',
                          onPressed: () async {
                            if (_titleCtrl.text.trim().isEmpty || _addrCtrl.text.trim().isEmpty) {
                              state.showToast('Please provide a label and street address.');
                              return;
                            }
                            final saved = await state.addSavedLocation(
                              SavedLocation(
                                id: 'loc-${DateTime.now().millisecondsSinceEpoch}',
                                title: _titleCtrl.text.trim(),
                                address: _addrCtrl.text.trim(),
                                city: _cityCtrl.text.trim().isEmpty
                                    ? state.selectedCity
                                    : _cityCtrl.text.trim(),
                                pincode: _pinCtrl.text.trim(),
                              ),
                            );
                            if (!saved || !mounted) return;
                            state.updateServiceFormData('saved_location_address', '');
                            _titleCtrl.clear();
                            _addrCtrl.clear();
                            _pinCtrl.clear();
                            setState(() => _showAddForm = false);
                            state.showToast('Address added to Saved Places.');
                          },
                        ),
                      ],
                    ),
                  ),
                ],
                if (state.savedLocations.isEmpty)
                  EmptyStateCard(
                    title: 'No saved addresses yet',
                    description: 'Save frequent home or hospital addresses for faster emergency pickup.',
                    icon: Icons.location_on_outlined,
                    actionText: 'Add New Address',
                    onAction: () => setState(() => _showAddForm = true),
                  )
                else
                  for (final loc in state.savedLocations)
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
                            width: 42,
                            height: 42,
                            decoration: BoxDecoration(
                              color: AppColors.ambulanceLightRed,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: const Icon(Icons.location_on_outlined,
                                color: AppColors.ambulanceCrimson, size: 22),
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
                                        loc.title,
                                        style: const TextStyle(
                                          fontSize: 14.5,
                                          fontWeight: FontWeight.w700,
                                          color: AppColors.primaryDark,
                                        ),
                                      ),
                                    ),
                                    if (loc.isDefault)
                                      const StatusPill(
                                        label: 'Default',
                                        variant: StatusPillVariant.success,
                                      ),
                                  ],
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  '${loc.address}, ${loc.city} ${loc.pincode}',
                                  style: const TextStyle(
                                    fontSize: 12.5,
                                    color: AppColors.secondaryText,
                                    height: 1.4,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            onPressed: () {
                              state.removeSavedLocation(loc.id);
                              state.showToast('Removed ${loc.title}.');
                            },
                            icon: const Icon(Icons.delete_outline, color: AppColors.mutedText),
                            tooltip: 'Remove address',
                          ),
                        ],
                      ),
                    ),
                if (!_showAddForm && state.savedLocations.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  SecondaryButton(
                    label: 'Add New Address',
                    leadingIcon: Icons.add,
                    onPressed: () => setState(() => _showAddForm = true),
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
