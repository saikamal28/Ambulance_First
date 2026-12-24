/// The message to show for an error: a [StateError] without its "Bad state:" prefix.
String afReason(Object error) => error is StateError ? error.message : '$error';
