import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_map/flutter_map.dart';
import 'package:latlong2/latlong.dart';

import '../../shared/af_device_location.dart';
import '../../shared/af_places.dart';
import '../theme/app_colors.dart';
import 'common_widgets.dart';

/// Find a place like in a maps app: search by address, hospital or area, tap the map to drop a pin,
/// or use the phone's location. Every choice ends with an address and its coordinates.
class PlacePicker extends StatefulWidget {
  final String title;
  final String initialText;
  final VoidCallback onBack;
  final void Function(AfPlaceHit place) onPicked;
  final void Function(String message)? onMessage;

  const PlacePicker({
    super.key,
    required this.title,
    required this.onBack,
    required this.onPicked,
    this.initialText = '',
    this.onMessage,
  });

  @override
  State<PlacePicker> createState() => _PlacePickerState();
}

class _PlacePickerState extends State<PlacePicker> {
  static const _india = LatLng(20.5937, 78.9629);

  final _query = TextEditingController();
  final _map = MapController();
  Timer? _debounce;
  List<AfPlaceHit> _hits = const [];
  AfPlaceHit? _picked;
  bool _searching = false;
  bool _busy = false;
  String? _problem;
  final String _client = AfPlaces.newClientId();

  @override
  void initState() {
    super.initState();
    final t = widget.initialText.trim();
    if (t.isNotEmpty && !t.startsWith('My location')) {
      _query.text = t;
      _typed(t);
    }
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _query.dispose();
    super.dispose();
  }

  void _typed(String text) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 400), () async {
      if (!mounted) return;
      setState(() => _searching = true);
      final found = await AfPlaces.lookup(text, client: _client);
      if (!mounted || _query.text != text) return;
      setState(() {
        _searching = false;
        _hits = found.places;
        _problem = found.problem ??
            (found.places.isEmpty && text.trim().length >= 3 ? 'No places found. Try fewer words, like "Atmakur, Nandyal".' : null);
      });
    });
  }

  void _show(AfPlaceHit hit, {double zoom = 15}) {
    setState(() {
      _picked = hit;
      _hits = const [];
      _problem = null;
    });
    try {
      _map.move(LatLng(hit.lat, hit.lng), zoom);
    } catch (_) {
      // map not on screen yet; it opens centred on the pick
    }
  }

  Future<void> _pin(double lat, double lng, {String label = 'Pinned location'}) async {
    _show(AfPlaceHit(
      name: label,
      address: '$label (${lat.toStringAsFixed(5)}, ${lng.toStringAsFixed(5)})',
      city: '',
      state: '',
      pincode: '',
      lat: lat,
      lng: lng,
    ), zoom: 16);
    setState(() => _busy = true);
    final found = await AfPlaces.reverse(lat, lng);
    if (!mounted) return;
    setState(() => _busy = false);
    if (found != null) _show(found, zoom: 16);
  }

  Future<void> _useMyLocation() async {
    setState(() => _busy = true);
    final loc = await afCurrentLocation();
    if (!mounted) return;
    setState(() => _busy = false);
    if (loc == null) {
      widget.onMessage?.call(lastLocationError ?? 'Could not read your location.');
      return;
    }
    await _pin(loc.lat, loc.lng, label: 'My location');
  }

  @override
  Widget build(BuildContext context) {
    final picked = _picked;
    return Column(
      children: [
        SimpleScreenHeader(
          title: widget.title,
          subtitle: 'Search, tap the map, or use your location',
          onBack: widget.onBack,
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
          child: Column(
            children: [
              TextField(
                controller: _query,
                autofocus: widget.initialText.isEmpty,
                onChanged: _typed,
                textInputAction: TextInputAction.search,
                decoration: InputDecoration(
                  hintText: 'Search an address, hospital, area or town',
                  prefixIcon: const Icon(Icons.search, color: AppColors.primaryTeal),
                  suffixIcon: _query.text.isEmpty
                      ? null
                      : IconButton(
                          tooltip: 'Clear',
                          icon: const Icon(Icons.close, size: 18),
                          onPressed: () => setState(() {
                            _query.clear();
                            _hits = const [];
                            _problem = null;
                          }),
                        ),
                  fillColor: Colors.white,
                ),
              ),
              if (_searching || _busy) const LinearProgressIndicator(minHeight: 2),
              if (!_searching && _hits.isEmpty && _problem != null && _query.text.isNotEmpty)
                Padding(
                padding: const EdgeInsets.only(top: 6),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Icon(Icons.info_outline, size: 16, color: Colors.orange),
                    const SizedBox(width: 6),
                    Expanded(child: Text(_problem!, style: const TextStyle(fontSize: 11.5, color: Colors.black87))),
                  ],
                ),
              ),
              if (_hits.isNotEmpty)
                Container(
                  margin: const EdgeInsets.only(top: 6),
                  constraints: const BoxConstraints(maxHeight: 260),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: ListView(
                    shrinkWrap: true,
                    padding: EdgeInsets.zero,
                    children: [
                      for (final hit in _hits)
                        ListTile(
                          dense: true,
                          leading: const Icon(Icons.place_outlined, color: AppColors.primaryTeal, size: 20),
                          title: Text(hit.name, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                          subtitle: Text(hit.address,
                              maxLines: 2, overflow: TextOverflow.ellipsis, style: const TextStyle(fontSize: 11.5)),
                          onTap: () {
                            FocusScope.of(context).unfocus();
                            _query.text = hit.name;
                            _show(hit);
                          },
                        ),
                    ],
                  ),
                ),
              const SizedBox(height: 8),
              Align(
                alignment: Alignment.centerLeft,
                child: TextButton.icon(
                  onPressed: _busy ? null : _useMyLocation,
                  icon: const Icon(Icons.my_location_outlined, size: 16, color: AppColors.primaryTeal),
                  label: const Text('Use my current location',
                      style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700, color: AppColors.primaryTeal)),
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 16),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(16),
              child: FlutterMap(
                mapController: _map,
                options: MapOptions(
                  initialCenter: picked != null ? LatLng(picked.lat, picked.lng) : _india,
                  initialZoom: picked != null ? 15 : 4.5,
                  onTap: (_, point) => _pin(point.latitude, point.longitude),
                ),
                children: [
                  TileLayer(
                    urlTemplate: AfPlaces.tileUrl,
                    userAgentPackageName: 'com.ambulancefirst.app',
                  ),
                  if (picked != null)
                    MarkerLayer(markers: [
                      Marker(
                        point: LatLng(picked.lat, picked.lng),
                        width: 44,
                        height: 44,
                        alignment: Alignment.topCenter,
                        child: const Icon(Icons.location_on, color: AppColors.brightCoral, size: 44),
                      ),
                    ]),
                  SimpleAttributionLayer(builder: (_) => const Text('OpenStreetMap contributors')),
                ],
              ),
            ),
          ),
        ),
        Container(
          padding: EdgeInsets.fromLTRB(16, 12, 16, 16 + MediaQuery.of(context).padding.bottom),
          color: Colors.white,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                picked?.address ?? 'Search for the place or tap it on the map.',
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                    fontSize: 13,
                    fontWeight: picked == null ? FontWeight.w400 : FontWeight.w700,
                    color: picked == null ? AppColors.secondaryText : null),
              ),
              const SizedBox(height: 10),
              PrimaryButton(
                label: 'Use this location',
                onPressed: picked == null ? null : () => widget.onPicked(picked),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
