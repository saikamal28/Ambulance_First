import 'dart:async';

import 'package:flutter/material.dart';
import '../models/service_catalog_models.dart';
import '../state/app_state.dart';
import '../../shared/af_device_location.dart';
import '../../shared/af_places.dart';
import '../theme/app_colors.dart';

class DynamicIntakeForm extends StatefulWidget {
  final List<IntakeField> fields;
  final Map<String, dynamic> formData;
  final void Function(String fieldId, dynamic value) onChange;
  final void Function(String targetFieldId)? onOpenMapPicker;

  const DynamicIntakeForm({
    super.key,
    required this.fields,
    required this.formData,
    required this.onChange,
    this.onOpenMapPicker,
  });

  @override
  State<DynamicIntakeForm> createState() => _DynamicIntakeFormState();
}

class _DynamicIntakeFormState extends State<DynamicIntakeForm> {
  final Map<String, TextEditingController> _controllers = {};
  final Map<String, List<AfPlaceHit>> _suggestions = {};
  final Map<String, Timer> _searchTimers = {};
  final Map<String, bool> _searching = {};
  final Map<String, String?> _searchProblems = {};
  final Map<String, String> _searchClients = {};

  final _pins = AfAddressPins();

  /// Typed address: a flat number or landmark added to a located address keeps its exact pin. When the
  /// address itself changes, the old coordinates are dropped and the text is looked up after a short pause.
  void _addressTyped(String fieldId, String text) {
    double? coord(String key) => double.tryParse('${widget.formData[key] ?? ''}');
    final pin = _pins.afterEdit(
      fieldId,
      text,
      before: '${widget.formData[fieldId] ?? ''}',
      lat: coord('${fieldId}_lat'),
      lng: coord('${fieldId}_lng'),
    );
    widget.onChange(fieldId, text);
    widget.onChange('${fieldId}_lat', pin?.lat);
    widget.onChange('${fieldId}_lng', pin?.lng);
    _searchTimers[fieldId]?.cancel();
    if (pin != null) {
      setState(() {
        _suggestions[fieldId] = const [];
        _searching[fieldId] = false;
      });
      return;
    }
    _searchTimers[fieldId] = Timer(const Duration(milliseconds: 450), () async {
      if (!mounted) return;
      setState(() => _searching[fieldId] = true);
      final found = await AfPlaces.lookup(text, client: _searchClients.putIfAbsent(fieldId, AfPlaces.newClientId));
      if (!mounted) return;
      if (_controllers[fieldId]?.text != text) return; // the customer kept typing
      setState(() {
        _searching[fieldId] = false;
        _suggestions[fieldId] = found.places;
        _searchProblems[fieldId] = found.problem;
      });
    });
  }

  void _placePicked(String fieldId, AfPlaceHit hit, TextEditingController ctrl) {
    _searchTimers[fieldId]?.cancel();
    ctrl.text = hit.address;
    widget.onChange(fieldId, hit.address);
    widget.onChange('${fieldId}_city', hit.city);
    widget.onChange('${fieldId}_pincode', hit.pincode);
    widget.onChange('${fieldId}_lat', hit.lat);
    widget.onChange('${fieldId}_lng', hit.lng);
    setState(() => _suggestions[fieldId] = const []);
    FocusScope.of(context).unfocus();
  }

  TextEditingController _controllerFor(String id, String initialValue) {
    final existing = _controllers[id];
    if (existing != null) {
      if (existing.text != initialValue && !existing.selection.isValid) {
        existing.text = initialValue;
      }
      return existing;
    }
    final ctrl = TextEditingController(text: initialValue);
    _controllers[id] = ctrl;
    return ctrl;
  }

  @override
  void didUpdateWidget(covariant DynamicIntakeForm oldWidget) {
    super.didUpdateWidget(oldWidget);
    for (final field in widget.fields) {
      final val = (widget.formData[field.id] ?? '').toString();
      final existing = _controllers[field.id];
      if (existing != null && existing.text != val && val.isNotEmpty) {
        // Keep programmatic updates like "Use my location" or Map Picker synced
        existing.value = TextEditingValue(
          text: val,
          selection: TextSelection.collapsed(offset: val.length),
        );
      }
    }
  }

  @override
  void dispose() {
    for (final t in _searchTimers.values) {
      t.cancel();
    }
    for (final c in _controllers.values) {
      c.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        for (final field in widget.fields)
          if (evaluateCondition(field.showWhen, widget.formData))
            _buildField(context, state, field),
      ],
    );
  }

  Widget _buildField(BuildContext context, AppState state, IntakeField field) {
    final dynamic val = widget.formData[field.id];
    final bool isRequired = field.requiredField ||
        (field.requiredWhen != null &&
            evaluateCondition(field.requiredWhen, widget.formData));

    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: RichText(
                  text: TextSpan(
                    style: const TextStyle(
                      fontSize: 13.5,
                      fontWeight: FontWeight.w700,
                      color: AppColors.primaryDark,
                    ),
                    children: [
                      TextSpan(text: field.label),
                      if (isRequired && !field.optional)
                        const TextSpan(
                            text: ' *',
                            style:
                                TextStyle(color: AppColors.ambulanceCrimson)),
                      if (field.optional)
                        const TextSpan(
                          text: ' (Optional)',
                          style: TextStyle(
                              fontWeight: FontWeight.w400,
                              fontSize: 12,
                              color: AppColors.secondaryText),
                        ),
                    ],
                  ),
                ),
              ),
              if (field.allowUnsure)
                TextButton(
                  onPressed: () {
                    final current = val == 'Unsure / Will share later';
                    widget.onChange(
                        field.id, current ? '' : 'Unsure / Will share later');
                  },
                  style: TextButton.styleFrom(
                    minimumSize: const Size(0, 32),
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                  ),
                  child: Text(
                    val == 'Unsure / Will share later' ? 'Clear' : 'Unsure',
                    style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.primaryTeal),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 6),
          _buildInputWidget(context, state, field, val),
          if (field.why != null && field.why!.isNotEmpty) ...[
            const SizedBox(height: 4),
            Text(
              field.why!,
              style: const TextStyle(
                  fontSize: 11.5, color: AppColors.secondaryText, height: 1.35),
            ),
          ],
          if (field.id == 'child_age_unit' &&
              (val ?? '').toString().toLowerCase().contains('day'))
            _buildAgeNicuAlert(val.toString()),
          if (field.id == 'breathing_normal' && val == 'No')
            _buildBreathingAlert(state),
        ],
      ),
    );
  }

  Widget _buildAgeNicuAlert(String val) {
    final numMatch = RegExp(r'\d+').firstMatch(val);
    final days = int.tryParse(numMatch?.group(0) ?? '') ?? 99;
    if (days >= 28) return const SizedBox.shrink();
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: AppColors.warningLight,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.warningBorder),
      ),
      child: const Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.info_outline, size: 16, color: AppColors.warningAmber),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'Newborn under 28 days detected. Customer Care coordinates NICU transport incubator verification.',
              style: TextStyle(fontSize: 12, color: AppColors.primaryDark),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildBreathingAlert(AppState state) {
    return Container(
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.ambulanceLightRed,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.ambulanceCrimson.withAlpha(90)),
      ),
      child: const Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(Icons.warning_amber_rounded,
              size: 18, color: AppColors.ambulanceCrimson),
          SizedBox(width: 8),
          Expanded(
            child: Text(
              'If the child is struggling to breathe or unresponsive, dial National Emergency Services (112) immediately.',
              style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: AppColors.ambulanceCrimson),
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildInputWidget(
      BuildContext context, AppState state, IntakeField field, dynamic val) {
    switch (field.type) {
      case FieldType.chips:
        final options = field.options ?? [];
        return Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final opt in options)
              ChoiceChip(
                label: Text(opt),
                selected: val == opt,
                selectedColor: AppColors.primaryTealLight,
                backgroundColor: Colors.white,
                side: BorderSide(
                  color:
                      val == opt ? AppColors.primaryTeal : AppColors.cardBorder,
                ),
                labelStyle: TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: val == opt
                      ? AppColors.primaryTeal
                      : AppColors.primaryDark,
                ),
                onSelected: (_) => widget.onChange(field.id, opt),
              ),
          ],
        );

      case FieldType.multiselect:
        final options = field.options ?? [];
        final List<String> selected =
            val is List ? val.map((e) => e.toString()).toList() : <String>[];
        return Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final opt in options)
              FilterChip(
                label: Text(opt),
                selected: selected.contains(opt),
                selectedColor: AppColors.primaryTealLight,
                backgroundColor: Colors.white,
                side: BorderSide(
                  color: selected.contains(opt)
                      ? AppColors.primaryTeal
                      : AppColors.cardBorder,
                ),
                labelStyle: TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: selected.contains(opt)
                      ? AppColors.primaryTeal
                      : AppColors.primaryDark,
                ),
                onSelected: (isSel) {
                  final next = List<String>.from(selected);
                  if (isSel) {
                    next.add(opt);
                  } else {
                    next.remove(opt);
                  }
                  widget.onChange(field.id, next);
                },
              ),
          ],
        );

      case FieldType.radio:
        final options = field.options ?? [];
        return Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final opt in options)
              ChoiceChip(
                label: Text(opt),
                selected: val == opt,
                selectedColor: AppColors.primaryTealLight,
                backgroundColor: Colors.white,
                side: BorderSide(
                  color:
                      val == opt ? AppColors.primaryTeal : AppColors.cardBorder,
                ),
                onSelected: (_) => widget.onChange(field.id, opt),
              ),
          ],
        );

      case FieldType.toggle:
        final bool boolVal = val == true;
        return Container(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: AppColors.cardBorder),
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(boolVal ? 'Yes' : 'No',
                  style: const TextStyle(fontWeight: FontWeight.w600)),
              Switch(
                value: boolVal,
                activeThumbColor: AppColors.primaryTeal,
                onChanged: (v) => widget.onChange(field.id, v),
              ),
            ],
          ),
        );

      case FieldType.address:
        final ctrl = _controllerFor(field.id, (val ?? '').toString());
        return Column(
          children: [
            Row(
              children: [
                Expanded(
                  child: SizedBox(
                    height: 44,
                    child: OutlinedButton.icon(
                      onPressed: () async {
                        final loc = await afCurrentLocation();
                        if (loc == null) {
                          state.showToast(lastLocationError ?? 'Could not read your location.');
                          return;
                        }
                        final found = await AfPlaces.reverse(loc.lat, loc.lng);
                        final text = found?.address ?? loc.text;
                        widget.onChange(field.id, text);
                        widget.onChange('${field.id}_lat', loc.lat);
                        widget.onChange('${field.id}_lng', loc.lng);
                        if (found != null && found.city.isNotEmpty) widget.onChange('${field.id}_city', found.city);
                        if (found != null && found.pincode.isNotEmpty) widget.onChange('${field.id}_pincode', found.pincode);
                        ctrl.text = text;
                        setState(() => _suggestions[field.id] = const []);
                        state.showToast('Location set. Please add the house or flat number.');
                      },
                      icon: const Icon(Icons.near_me_outlined,
                          size: 15, color: AppColors.primaryTeal),
                      label: const Text(
                        'Use my location',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.primaryTeal),
                      ),
                      style: OutlinedButton.styleFrom(
                        backgroundColor: AppColors.backgroundLight,
                        side: const BorderSide(color: AppColors.cardBorder),
                        shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: SizedBox(
                    height: 44,
                    child: OutlinedButton.icon(
                      onPressed: () {
                        if (widget.onOpenMapPicker != null) {
                          widget.onOpenMapPicker!(field.id);
                        } else {
                          state.setMapTargetField(field.id);
                          state.navigateTo(
                              state.currentScreen); // fallback safety
                        }
                      },
                      icon: const Icon(Icons.location_on_outlined,
                          size: 15, color: AppColors.primaryTeal),
                      label: const Text(
                        'Locate on map',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppColors.primaryDark),
                      ),
                      style: OutlinedButton.styleFrom(
                        backgroundColor: AppColors.backgroundLight,
                        side: const BorderSide(color: AppColors.cardBorder),
                        shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12)),
                      ),
                    ),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            TextField(
              controller: ctrl,
              maxLines: 2,
              onChanged: (v) => _addressTyped(field.id, v),
              decoration: InputDecoration(
                hintText: field.placeholder ??
                    'Type the area, hospital or town and pick it from the list',
                fillColor: Colors.white,
              ),
            ),
            if (_searching[field.id] == true)
              const Padding(
                padding: EdgeInsets.only(top: 6),
                child: LinearProgressIndicator(minHeight: 2),
              ),
            if (_searching[field.id] != true && _searchProblems[field.id] != null)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(Icons.info_outline, size: 16, color: Colors.orange),
                    const SizedBox(width: 6),
                    Expanded(child: Text('${_searchProblems[field.id]} You can still type the full address.', style: const TextStyle(fontSize: 11.5, color: Colors.black87))),
                  ],
                ),
              ),
            if ((_suggestions[field.id] ?? const []).isNotEmpty)
              Container(
                margin: const EdgeInsets.only(top: 6),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: AppColors.cardBorder),
                ),
                child: Column(
                  children: [
                    for (final hit in _suggestions[field.id]!)
                      ListTile(
                        dense: true,
                        leading: const Icon(Icons.place_outlined, size: 18, color: AppColors.primaryTeal),
                        title: Text(hit.name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                        subtitle: Text(hit.address,
                            maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
                        onTap: () => _placePicked(field.id, hit, ctrl),
                      ),
                  ],
                ),
              ),
            if (ctrl.text.trim().isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Row(
                  children: [
                    Icon(
                      widget.formData['${field.id}_lat'] != null ? Icons.check_circle : Icons.info_outline,
                      size: 14,
                      color: widget.formData['${field.id}_lat'] != null ? AppColors.primaryTeal : AppColors.secondaryText,
                    ),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        widget.formData['${field.id}_lat'] != null
                            ? 'Located on the map'
                            : 'Pick the place from the list so the distance can be worked out',
                        style: const TextStyle(fontSize: 11.5, color: AppColors.secondaryText),
                      ),
                    ),
                  ],
                ),
              ),
          ],
        );

      case FieldType.longtext:
        final ctrl = _controllerFor(field.id, (val ?? '').toString());
        return TextField(
          controller: ctrl,
          maxLines: 3,
          onChanged: (v) => widget.onChange(field.id, v),
          decoration: InputDecoration(
            hintText: field.placeholder ?? 'Enter details...',
            fillColor: Colors.white,
          ),
        );

      case FieldType.date:
        final ctrl = _controllerFor(field.id, (val ?? '').toString());
        return TextField(
          controller: ctrl,
          onChanged: (v) => widget.onChange(field.id, v),
          decoration: const InputDecoration(
            hintText: 'YYYY-MM-DD',
            fillColor: Colors.white,
            suffixIcon: Icon(Icons.calendar_today_outlined,
                size: 18, color: AppColors.primaryTeal),
          ),
        );

      default:
        final ctrl = _controllerFor(field.id, (val ?? '').toString());
        return TextField(
          controller: ctrl,
          keyboardType: field.type == FieldType.number
              ? TextInputType.number
              : (field.type == FieldType.phone
                  ? TextInputType.phone
                  : TextInputType.text),
          onChanged: (v) => widget.onChange(field.id, v),
          decoration: InputDecoration(
            hintText: field.placeholder ?? 'Enter ${field.label.toLowerCase()}',
            fillColor: Colors.white,
          ),
        );
    }
  }
}
