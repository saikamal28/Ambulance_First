import 'package:geolocator/geolocator.dart';

/// The phone's real position, for "Use my location" buttons.
///
/// Returns null with [lastLocationError] set when location is off or not allowed. There is no
/// street-address lookup yet (that needs a geocoding service), so callers fill the field with the
/// coordinates and the customer adds the house or flat details.
String? lastLocationError;

Future<({double lat, double lng, String text})?> afCurrentLocation() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) {
      lastLocationError = 'Turn on location services, or type the address.';
      return null;
    }
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) permission = await Geolocator.requestPermission();
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
      lastLocationError = 'Location permission was not given. Please type the address.';
      return null;
    }
    final p = await Geolocator.getCurrentPosition(
      desiredAccuracy: LocationAccuracy.high,
      timeLimit: const Duration(seconds: 15),
    );
    lastLocationError = null;
    return (
      lat: p.latitude,
      lng: p.longitude,
      text: 'My location (${p.latitude.toStringAsFixed(5)}, ${p.longitude.toStringAsFixed(5)})',
    );
  } catch (_) {
    lastLocationError = 'Could not read your location. Please type the address.';
    return null;
  }
}
