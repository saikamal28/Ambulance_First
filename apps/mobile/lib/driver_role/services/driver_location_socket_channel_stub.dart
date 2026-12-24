import 'package:web_socket_channel/web_socket_channel.dart';

WebSocketChannel connectDriverLocationSocket(Uri uri, String authToken) {
  throw UnsupportedError(
    'Live-location WebSockets are not supported on this platform.',
  );
}
