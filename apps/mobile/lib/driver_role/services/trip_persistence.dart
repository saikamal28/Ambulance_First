import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/models.dart';

abstract interface class TripPersistence {
  Future<ActiveTrip?> load();
  Future<void> save(ActiveTrip trip);
  Future<void> clear();
}

/// Stores only a booking identifier and stage. Full trip, patient, address,
/// contact, crew and GPS data must be re-fetched from the authenticated server.
class SharedPreferencesTripPersistence implements TripPersistence {
  static const _legacyActiveTripKey = 'active_trip_v1';
  static const _tripPointerKey = 'active_trip_pointer_v2';

  @override
  Future<ActiveTrip?> load() async {
    final preferences = await SharedPreferences.getInstance();
    // Erase any legacy payload that may contain patient/address/clinical data.
    await preferences.remove(_legacyActiveTripKey);
    // A pointer alone cannot authorize or reconstruct a trip. The backend must
    // re-fetch and validate the active assignment after authentication.
    return null;
  }

  @override
  Future<void> save(ActiveTrip trip) async {
    final preferences = await SharedPreferences.getInstance();
    final saved = await preferences.setString(
      _tripPointerKey,
      jsonEncode({
        'bookingId': trip.bookingId,
        'stage': trip.stage.name,
        'savedAtUtc': DateTime.now().toUtc().toIso8601String(),
      }),
    );
    if (!saved) throw StateError('The active booking reference could not be saved.');
  }

  @override
  Future<void> clear() async {
    final preferences = await SharedPreferences.getInstance();
    await preferences.remove(_legacyActiveTripKey);
    await preferences.remove(_tripPointerKey);
  }
}
