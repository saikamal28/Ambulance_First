import 'package:shared_preferences/shared_preferences.dart';

import '../models/models.dart';

/// Trip history comes from the server. Tests use this to follow what is recorded when a trip closes.
abstract interface class TripHistoryPersistence {
  Future<List<TripHistoryEntry>> load();
  Future<void> save(TripHistoryEntry entry);
}

/// Older versions kept a copy of the history on the phone. It is not read any more, so it is removed.
Future<void> clearTripHistoryOnPhone() async =>
    (await SharedPreferences.getInstance()).remove('local_demo_trip_history_v1');
