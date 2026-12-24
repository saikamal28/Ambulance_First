import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import '../models/models.dart';

class DriverLocationException implements Exception {
  final String message;

  /// Location is on and allowed, but the phone has no fix yet (indoors, in a tunnel).
  final bool noFix;
  const DriverLocationException(this.message, {this.noFix = false});

  @override
  String toString() => message;
}

abstract interface class DriverLocationService {
  Future<GeoCoordinate> getCurrentLocation({bool requestPermission = true});
  Stream<GeoCoordinate> positionStream();
}

class GeolocatorDriverLocationService implements DriverLocationService {
  Future<void> _ensurePermission({required bool requestPermission}) async {
    if (!await Geolocator.isLocationServiceEnabled()) {
      throw const DriverLocationException(
          'Location services are turned off. Enable GPS and retry.');
    }

    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied && requestPermission) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied) {
      throw const DriverLocationException(
          'Location permission was denied. Allow location access to navigate.');
    }
    if (permission == LocationPermission.deniedForever) {
      throw const DriverLocationException(
          'Location permission is blocked. Enable it in app settings to navigate.');
    }
    if (permission != LocationPermission.whileInUse &&
        permission != LocationPermission.always) {
      throw const DriverLocationException(
          'Location permission is unavailable. Allow location access to navigate.');
    }
  }

  GeoCoordinate _coordinate(Position position) {
    // speed is m/s (negative = unknown); heading is only meaningful while moving (above ~3.6 km/h).
    final speed = position.speed.isFinite && position.speed >= 0 ? position.speed : null;
    final moving = speed != null && speed >= 1.0;
    final heading = position.heading;
    final coordinate = GeoCoordinate(
      latitude: position.latitude,
      longitude: position.longitude,
      speedKmh: speed == null ? null : speed * 3.6,
      headingDegrees: moving && heading.isFinite && heading >= 0 && heading <= 360 ? heading : null,
      accuracyMeters: position.accuracy.isFinite && position.accuracy >= 0 ? position.accuracy : null,
    );
    if (!coordinate.isValid) {
      throw const DriverLocationException(
          'The device returned invalid GPS coordinates. Retry location.');
    }
    return coordinate;
  }

  @override
  Future<GeoCoordinate> getCurrentLocation({
    bool requestPermission = true,
  }) async {
    await _ensurePermission(requestPermission: requestPermission);
    try {
      return _coordinate(
        await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high,
          timeLimit: const Duration(seconds: 15),
        ),
      );
    } on LocationServiceDisabledException {
      throw const DriverLocationException(
          'Location services are turned off. Enable GPS and retry.');
    } on PermissionDeniedException {
      throw const DriverLocationException(
          'Location permission is required to navigate.');
    } catch (error) {
      throw DriverLocationException('Unable to get a GPS fix: $error', noFix: true);
    }
  }

  @override
  Stream<GeoCoordinate> positionStream() async* {
    await _ensurePermission(requestPermission: false);
    yield* Geolocator.getPositionStream(
      locationSettings: trackingSettings(defaultTargetPlatform),
    ).map(_coordinate);
  }

  /// Settings that keep GPS coming while the phone is locked or another app (such as Google Maps) is open.
  /// Android runs a foreground service with a permanent notification; iOS uses the location background mode.
  @visibleForTesting
  static LocationSettings trackingSettings(TargetPlatform platform) {
    if (!kIsWeb && platform == TargetPlatform.android) {
      return AndroidSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 5,
        intervalDuration: const Duration(seconds: 3),
        foregroundNotificationConfig: const ForegroundNotificationConfig(
          notificationTitle: 'Ambulance First: you are on duty',
          notificationText: 'Your location is shared with Operations, and with the patient during a trip.',
          notificationChannelName: 'Duty location',
          enableWakeLock: true,
          enableWifiLock: true,
          setOngoing: true,
        ),
      );
    }
    if (!kIsWeb && platform == TargetPlatform.iOS) {
      return AppleSettings(
        accuracy: LocationAccuracy.high,
        distanceFilter: 5,
        activityType: ActivityType.automotiveNavigation,
        pauseLocationUpdatesAutomatically: false,
        allowBackgroundLocationUpdates: true,
        showBackgroundLocationIndicator: true,
      );
    }
    return const LocationSettings(accuracy: LocationAccuracy.high, distanceFilter: 5);
  }
}
