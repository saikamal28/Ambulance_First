import 'package:web_socket_channel/web_socket_channel.dart';

WebSocketChannel connectDriverLocationSocket(Uri uri, String authToken) {
  throw UnsupportedError(
    'Browser WebSockets cannot set Authorization headers. '
    'Live-location token authentication is only supported on native targets.',
  );
}
