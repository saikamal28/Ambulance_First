import '../models/models.dart';

class NavigationLinks {
  /// Opens driving directions in Google Maps without requiring an API key.
  static Uri googleMapsDirections({
    required GeoCoordinate origin,
    required GeoCoordinate destination,
  }) {
    if (!origin.isValid || !destination.isValid) {
      throw const FormatException(
        'Valid origin and destination coordinates are required for navigation.',
      );
    }
    return Uri.https('www.google.com', '/maps/dir/', {
      'api': '1',
      'origin': '${origin.latitude},${origin.longitude}',
      'destination': '${destination.latitude},${destination.longitude}',
      'travelmode': 'driving',
    });
  }
}
