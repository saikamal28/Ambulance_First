/// Build-time configuration for the optional FastAPI live-location channel.
///
/// Example:
/// flutter run \\
///   --dart-define=DRIVER_WS_URL=wss://api.example.com/ws/driver/location \\
///   --dart-define=DRIVER_AUTH_TOKEN=&lt;short-lived-token&gt;
///
/// Never commit real tokens or production URLs containing credentials.
class DriverBackendConfig {
  static const String websocketUrl = String.fromEnvironment(
    'DRIVER_WS_URL',
    defaultValue: '',
  );

  static const String authToken = String.fromEnvironment(
    'DRIVER_AUTH_TOKEN',
    defaultValue: '',
  );

  static bool get liveLocationEnabled =>
      websocketUrl.trim().isNotEmpty && authToken.trim().isNotEmpty;
}
