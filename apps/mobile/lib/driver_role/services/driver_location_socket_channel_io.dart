import 'package:web_socket_channel/io.dart';

IOWebSocketChannel connectDriverLocationSocket(Uri uri, String authToken) {
  return IOWebSocketChannel.connect(
    uri,
    headers: {'Authorization': 'Bearer $authToken'},
  );
}
