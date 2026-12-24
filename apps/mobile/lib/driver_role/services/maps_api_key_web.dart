import 'dart:js_interop';

@JS('__AMBULANCE_MAPS_API_KEY__')
external JSString? get _mapsApiKey;

@JS('__AMBULANCE_MAPS_API_READY__')
external JSBoolean? get _mapsApiReady;

@JS('__AMBULANCE_MAPS_API_AUTH_FAILED__')
external JSBoolean? get _mapsApiAuthFailed;

String get configuredMapsApiKey =>
    _mapsApiReady?.toDart == true ? _mapsApiKey?.toDart ?? '' : '';

bool get mapsApiAuthorizationFailed => _mapsApiAuthFailed?.toDart == true;
