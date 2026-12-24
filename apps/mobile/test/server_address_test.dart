import 'package:ambulance_first_unified/auth/af_api.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_location_service.dart';
import 'package:ambulance_first_unified/shared/af_places.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:geolocator/geolocator.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  group('server address', () {
    setUp(() {
      SharedPreferences.setMockInitialValues({});
      AfApi.baseUrl = 'http://192.168.0.162:8000';
    });

    test('accepts what people paste', () {
      expect(AfApi.normalizeServer('  https://calm-river.trycloudflare.com/ '), 'https://calm-river.trycloudflare.com');
      expect(AfApi.normalizeServer('calm-river.trycloudflare.com'), 'https://calm-river.trycloudflare.com');
      expect(AfApi.normalizeServer('192.168.0.162:8000'), 'http://192.168.0.162:8000');
      expect(AfApi.normalizeServer('http://192.168.0.162:8000/health'), 'http://192.168.0.162:8000');
      expect(AfApi.normalizeServer(''), isNull);
      expect(AfApi.normalizeServer('hello'), isNull);
      expect(AfApi.normalizeServer('ftp://a.example.com'), isNull);
    });

    test('is used and remembered only when the server answers', () async {
      AfApi.client = MockClient((r) async => http.Response('{"status":"ok"}', 200));
      expect(await AfApi.changeServer('https://calm-river.trycloudflare.com'), isNull);
      expect(AfApi.baseUrl, 'https://calm-river.trycloudflare.com');

      AfApi.client = MockClient((r) async => http.Response('<html>tunnel not found</html>', 530));
      expect(await AfApi.changeServer('https://old-tunnel.trycloudflare.com'), contains('not the Ambulance First server'));
      expect(AfApi.baseUrl, 'https://calm-river.trycloudflare.com');

      AfApi.baseUrl = 'http://192.168.0.162:8000';
      await AfApi.loadSavedServer();
      expect(AfApi.baseUrl, 'https://calm-river.trycloudflare.com');
    });
  });

  test('the pickup pin stays when words are added and goes when the address changes', () {
    final pins = AfAddressPins();
    const located = 'Banjara Hills, Hyderabad';
    final kept = pins.afterEdit('pickup', 'Flat 302, Banjara Hills, Hyderabad', before: located, lat: 17.42, lng: 78.43);
    expect(kept?.lat, 17.42);
    expect(pins.afterEdit('pickup', 'Flat 302, Madhapur', before: 'Flat 302, Banjara Hills, Hyderabad', lat: 17.42, lng: 78.43), isNull);
  });

  test('on Android the duty GPS runs as a foreground service with the screen locked', () {
    final s = GeolocatorDriverLocationService.trackingSettings(TargetPlatform.android) as AndroidSettings;
    expect(s.foregroundNotificationConfig, isNotNull);
    expect(s.foregroundNotificationConfig!.enableWakeLock, isTrue);
  });
}
