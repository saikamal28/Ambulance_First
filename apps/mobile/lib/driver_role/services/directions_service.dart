import 'dart:convert';
import 'package:http/http.dart' as http;
import '../models/models.dart';

class DirectionsException implements Exception {
  final String message;
  const DirectionsException(this.message);
  @override
  String toString() => message;
}

class DrivingRoute {
  final List<GeoCoordinate> points;
  final int distanceMeters;
  final int durationSeconds;
  const DrivingRoute({
    required this.points,
    required this.distanceMeters,
    required this.durationSeconds,
  });
}

abstract interface class DirectionsService {
  Future<DrivingRoute> getDrivingRoute({
    required GeoCoordinate origin,
    required GeoCoordinate destination,
  });
}

/// OSRM-based driving directions. The public demo endpoint is for development
/// and limited testing; use a managed or self-hosted routing service in production.
class OsrmDirectionsService implements DirectionsService {
  OsrmDirectionsService({
    http.Client? client,
    this.baseUrl = 'https://router.project-osrm.org',
  }) : _client = client ?? http.Client();

  final http.Client _client;
  final String baseUrl;

  @override
  Future<DrivingRoute> getDrivingRoute({
    required GeoCoordinate origin,
    required GeoCoordinate destination,
  }) async {
    if (!origin.isValid || !destination.isValid) {
      throw const DirectionsException(
        'A valid GPS origin and booking destination are required for routing.',
      );
    }

    final uri = Uri.parse(baseUrl).replace(
      path: '/route/v1/driving/${origin.longitude},${origin.latitude};${destination.longitude},${destination.latitude}',
      queryParameters: const {
        'overview': 'full',
        'geometries': 'geojson',
        'steps': 'false',
      },
    );

    late final http.Response response;
    try {
      response = await _client.get(uri, headers: const {
        'Accept': 'application/json',
        'User-Agent': 'AmbulanceFirstDriver/1.0',
      }).timeout(const Duration(seconds: 20));
    } on Exception catch (error) {
      throw DirectionsException(
        'Unable to contact the routing service. Check your internet connection and retry. ($error)',
      );
    }

    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw DirectionsException(
        'OSRM routing request failed (${response.statusCode}). Please retry.',
      );
    }

    late final Map<String, dynamic> data;
    try {
      data = jsonDecode(response.body) as Map<String, dynamic>;
    } on FormatException {
      throw const DirectionsException(
        'The routing service returned an unreadable response.',
      );
    }

    if (data['code'] != 'Ok') {
      final message = data['message'] as String? ?? 'No driving route found.';
      throw DirectionsException('OSRM could not calculate this route: $message');
    }

    final routes = data['routes'] as List<dynamic>?;
    if (routes == null || routes.isEmpty) {
      throw const DirectionsException(
        'No driving route was returned for these trip locations.',
      );
    }

    final route = routes.first as Map<String, dynamic>;
    final geometry = route['geometry'] as Map<String, dynamic>?;
    final coordinates = geometry?['coordinates'] as List<dynamic>?;
    if (coordinates == null || coordinates.isEmpty) {
      throw const DirectionsException(
        'OSRM returned no route geometry. Retry navigation.',
      );
    }

    final points = coordinates.map((coordinate) {
      final pair = coordinate as List<dynamic>;
      if (pair.length < 2) {
        throw const FormatException('Invalid OSRM coordinate pair.');
      }
      return GeoCoordinate(
        latitude: (pair[1] as num).toDouble(),
        longitude: (pair[0] as num).toDouble(),
      );
    }).toList(growable: false);

    if (points.isEmpty || points.any((point) => !point.isValid)) {
      throw const DirectionsException(
        'OSRM returned invalid route geometry. Retry navigation.',
      );
    }

    final distance = (route['distance'] as num?)?.round();
    final duration = (route['duration'] as num?)?.round();
    if (distance == null || duration == null || distance < 0 || duration < 0) {
      throw const DirectionsException(
        'OSRM returned invalid distance or travel duration.',
      );
    }

    return DrivingRoute(
      points: points,
      distanceMeters: distance,
      durationSeconds: duration,
    );
  }

  void dispose() => _client.close();
}
