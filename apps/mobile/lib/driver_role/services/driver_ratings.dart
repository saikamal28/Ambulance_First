import 'package:flutter/foundation.dart';

import '../../auth/af_api.dart';
import '../../shared/af_bus.dart';
import '../../shared/af_contract.dart';

/// One customer review as the driver sees it: no customer name.
class DriverReview {
  const DriverReview({
    required this.rating,
    required this.createdAt,
    this.tags = const [],
    this.comment,
    this.bookingReference,
  });
  final int rating;
  final List<String> tags;
  final String? comment;
  final String createdAt;
  final String? bookingReference;

  factory DriverReview.fromJson(Map<String, dynamic> j) => DriverReview(
        rating: (j['rating'] as num?)?.toInt() ?? 0,
        tags: ((j['tags'] as List?) ?? const []).map((e) => e.toString()).toList(),
        comment: j['comment'] as String?,
        createdAt: (j['createdAt'] ?? '').toString(),
        bookingReference: j['bookingReference'] as String?,
      );
}

class DriverRatingSummary {
  const DriverRatingSummary({
    this.average,
    this.count = 0,
    this.distribution = const {},
    this.topTags = const [],
    this.reviews = const [],
  });
  final double? average; // null until the first review
  final int count;
  final Map<int, int> distribution; // stars -> reviews
  final List<MapEntry<String, int>> topTags;
  final List<DriverReview> reviews; // newest first

  static const empty = DriverRatingSummary();

  /// Builds the summary from reviews (demo mode, where the bookings are on the device).
  factory DriverRatingSummary.fromReviews(List<DriverReview> reviews) {
    if (reviews.isEmpty) return empty;
    final dist = <int, int>{for (var s = 5; s >= 1; s--) s: 0};
    final tags = <String, int>{};
    for (final r in reviews) {
      dist[r.rating] = (dist[r.rating] ?? 0) + 1;
      for (final t in r.tags) {
        tags[t] = (tags[t] ?? 0) + 1;
      }
    }
    final sum = reviews.fold<int>(0, (a, r) => a + r.rating);
    final top = tags.entries.toList()..sort((a, b) => b.value.compareTo(a.value));
    return DriverRatingSummary(
      average: double.parse((sum / reviews.length).toStringAsFixed(2)),
      count: reviews.length,
      distribution: dist,
      topTags: top.take(6).toList(),
      reviews: reviews,
    );
  }

  factory DriverRatingSummary.fromApi(Map<String, dynamic> res) {
    final s = Map<String, dynamic>.from((res['summary'] as Map?) ?? const {});
    final dist = Map<String, dynamic>.from((s['distribution'] as Map?) ?? const {});
    return DriverRatingSummary(
      average: (s['averageRating'] as num?)?.toDouble(),
      count: (s['ratingCount'] as num?)?.toInt() ?? 0,
      distribution: {for (final e in dist.entries) int.parse(e.key): (e.value as num).toInt()},
      topTags: [
        for (final t in (s['topTags'] as List?) ?? const [])
          MapEntry((t as Map)['tag'].toString(), (t['count'] as num).toInt()),
      ],
      reviews: [
        for (final r in (res['reviews'] as List?) ?? const [])
          DriverReview.fromJson(Map<String, dynamic>.from(r as Map)),
      ],
    );
  }
}

/// The signed-in driver's ratings, kept up to date as customers review trips.
///
/// With the API: GET /api/v1/drivers/me/reviews (the server leaves out reviews Operations hid).
/// Demo mode: read from the shared bookings this driver was allocated to.
class DriverRatingsController extends ChangeNotifier {
  DriverRatingsController({AfBus? bus}) : _bus = bus ?? AfBus.instance;

  final AfBus _bus;
  String? _driverId;
  bool _listening = false;
  bool _disposed = false;
  int _lastReviewCount = -1;

  DriverRatingSummary summary = DriverRatingSummary.empty;
  bool loading = false;
  String? error;

  /// Starts (or switches) to a driver, e.g. AF-DRV-049.
  void bind(String driverId) {
    if (_driverId == driverId) return;
    _driverId = driverId;
    summary = DriverRatingSummary.empty;
    _lastReviewCount = -1;
    if (!_listening) {
      _bus.addListener(_onBus);
      _listening = true;
    }
    refresh();
  }

  void _onBus() {
    // Only reload when a review was added or hidden, not on every location ping.
    final count = _bus.bookings.where((b) => b.review != null).length;
    if (count != _lastReviewCount || !_bus.remote) refresh();
  }

  Future<void> refresh() async {
    final id = _driverId;
    if (id == null || id.isEmpty) return;
    _lastReviewCount = _bus.bookings.where((b) => b.review != null).length;
    if (_bus.remote) {
      loading = true;
      _notify();
      try {
        summary = DriverRatingSummary.fromApi(await AfApi.authed('GET', '/api/v1/drivers/me/reviews'));
        error = null;
      } on AfApiException catch (e) {
        error = e.message;
      }
      loading = false;
      _notify();
      return;
    }
    await _bus.ready;
    final mine = _bus.bookings
        .where((b) => b.allocation?.driverId == id && b.review != null && !b.review!.hidden)
        .map((b) => DriverReview(
              rating: b.review!.rating,
              tags: b.review!.tags,
              comment: b.review!.comment,
              createdAt: b.review!.createdAt,
              bookingReference: b.reference,
            ))
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    summary = DriverRatingSummary.fromReviews(mine);
    error = null;
    _notify();
  }

  static String tagLabel(String tag) => AfReviewTag.label(tag);

  void _notify() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    if (_listening) _bus.removeListener(_onBus);
    super.dispose();
  }
}
