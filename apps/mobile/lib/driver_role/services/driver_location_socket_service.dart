import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:web_socket_channel/web_socket_channel.dart';

import '../models/models.dart';
import 'driver_backend_config.dart';
import 'driver_location_socket_channel_stub.dart'
    if (dart.library.io) 'driver_location_socket_channel_io.dart'
    if (dart.library.html) 'driver_location_socket_channel_web.dart'
    as socket_transport;

/// Optional WebSocket transport for the FastAPI live-location endpoint.
///
/// Local/demo mode continues to work when DRIVER_WS_URL or the auth token
/// is not supplied. The backend must authenticate the Bearer token and
/// validate that the authenticated driver owns the active trip.
class DriverLocationSocketService {
  WebSocketChannel? _channel;
  String? _connectedTripId;
  bool _connecting = false;

  bool get isEnabled => DriverBackendConfig.liveLocationEnabled;
  bool get isConnected => _channel != null && _connectedTripId != null;

  Future<void> connect({
    required String driverId,
    required String tripId,
  }) async {
    if (!isEnabled || driverId.trim().isEmpty || tripId.trim().isEmpty) {
      return;
    }
    if (_connectedTripId == tripId && _channel != null) return;
    if (_connecting) return;

    _connecting = true;
    await disconnect();

    try {
      final channel = socket_transport.connectDriverLocationSocket(
        Uri.parse(DriverBackendConfig.websocketUrl),
        DriverBackendConfig.authToken,
      );
      await channel.ready.timeout(const Duration(seconds: 10));
      _channel = channel;
      _connectedTripId = tripId;

      channel.stream.listen(
        (_) {},
        onError: (Object error) {
          debugPrint('Driver location WebSocket error: $error');
          _clearIfCurrent(channel);
        },
        onDone: () => _clearIfCurrent(channel),
        cancelOnError: true,
      );

      debugPrint('Driver location WebSocket connected for trip $tripId');
    } catch (error) {
      debugPrint('Driver location WebSocket connection failed: $error');
      await disconnect();
    } finally {
      _connecting = false;
    }
  }

  /// Reconnects when needed, then sends the newest GPS observation.
  Future<void> publishLocation({
    required String driverId,
    required String tripId,
    required GeoCoordinate coordinate,
    double? heading,
    double? speed,
    double? accuracy,
    DateTime? recordedAt,
  }) async {
    if (!isEnabled) return;

    if (!isConnected || _connectedTripId != tripId) {
      await connect(driverId: driverId, tripId: tripId);
    }

    final channel = _channel;
    if (channel == null || _connectedTripId != tripId) return;

    final payload = <String, Object?>{
      'event': 'driver.location',
      'driver_id': driverId,
      'trip_id': tripId,
      'latitude': coordinate.latitude,
      'longitude': coordinate.longitude,
      'heading': heading,
      'speed_mps': speed,
      'accuracy_m': accuracy,
      'recorded_at': (recordedAt ?? DateTime.now().toUtc())
          .toUtc()
          .toIso8601String(),
    };

    try {
      channel.sink.add(jsonEncode(payload));
    } catch (error) {
      debugPrint('Unable to send driver location: $error');
      _clearIfCurrent(channel);
    }
  }

  void _clearIfCurrent(WebSocketChannel channel) {
    if (identical(_channel, channel)) {
      _channel = null;
      _connectedTripId = null;
    }
  }

  Future<void> disconnect() async {
    final oldChannel = _channel;
    _channel = null;
    _connectedTripId = null;
    if (oldChannel != null) {
      try {
        await oldChannel.sink.close();
      } catch (error) {
        debugPrint('WebSocket close failed: $error');
      }
    }
  }
}
