import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:geolocator/geolocator.dart';

import '../../auth/af_api.dart';
import '../../auth/af_session.dart';
import '../../shared/af_bus.dart';
import '../../shared/af_contract.dart';
import '../models/models.dart';
import 'driver_session.dart';
import 'driver_ratings.dart';
import 'assignment_repository.dart';
import 'directions_service.dart';
import 'driver_location_service.dart';
import 'driver_location_socket_service.dart';
import 'navigation_links.dart';
import 'trip_persistence.dart';
import 'trip_history_persistence.dart';

class DriverState extends ChangeNotifier {
  DutyStatus _dutyStatus = DutyStatus.available;
  DutyStatus get dutyStatus => _dutyStatus;

  bool get isOnDuty => _dutyStatus != DutyStatus.offDuty;

  final FlutterTts _tts = FlutterTts();
  bool _voiceGuidanceEnabled = true;
  bool get voiceGuidanceEnabled => _voiceGuidanceEnabled;

  ActiveTrip? _activeTrip;
  ActiveTrip? get activeTrip => _activeTrip;
  GpsObservation? get latestGpsObservation => _activeTrip?.driverGpsObservation;
  GeoCoordinate? _currentDriverLocation;
  GeoCoordinate? get currentDriverLocation =>
      _activeTrip?.driverLocation ?? _currentDriverLocation;
  final TripPersistence _tripPersistence;
  final AssignmentRepository _assignmentRepository;
  static const _unselectedDriverId = '__unselected__';
  final DriverLocationService _locationService;
  final DirectionsService _directionsService;
  final DriverLocationSocketService _locationSocketService =
      DriverLocationSocketService();
  final Duration gpsRefreshInterval;
  StreamSubscription<GeoCoordinate>? _positionSubscription;
  Timer? _gpsRefreshTimer;
  bool _isGpsRefreshInProgress = false;
  bool get isGpsRefreshInProgress => _isGpsRefreshInProgress;
  DateTime? _driverLocationUpdatedAt;
  DateTime? get driverLocationUpdatedAt => _driverLocationUpdatedAt;
  String? _driverLocationError;
  String? get driverLocationError => _driverLocationError;
  bool _isRestoringTrip = true;
  bool get isRestoringTrip => _isRestoringTrip;
  late final Future<void> ready;
  bool _disposed = false;
  bool _isRouteLoading = false;
  bool get isRouteLoading => _isRouteLoading;
  String? _navigationError;
  String? get navigationError => _navigationError;
  final TripHistoryPersistence? _tripHistoryPersistence;
  final List<TripHistoryEntry> _tripHistory = [];
  /// This driver's finished trips: the server's record (completed or cancelled bookings
  /// allocated to them), plus one just closed that the server has not echoed yet. Nothing is kept on the phone.
  List<TripHistoryEntry> get tripHistory {
    final id = _session?.id;
    if (id == null) return const [];
    final server = <TripHistoryEntry>[
      for (final b in AfBus.instance.bookings)
        if (b.allocation?.driverId == id && (b.status == AfStatus.completed || b.status == AfStatus.cancelled))
          TripHistoryEntry(
            bookingId: b.id,
            bookingRef: b.reference,
            driverSessionId: id,
            status: b.status == AfStatus.completed ? TripHistoryStatus.completed : TripHistoryStatus.cancelled,
            closedAt: DateTime.tryParse(b.updatedAt) ?? DateTime.tryParse(b.createdAt) ?? DateTime.now(),
          ),
    ];
    final ids = {for (final e in server) e.bookingId};
    final all = [
      ...server,
      ..._tripHistory.where((e) => e.driverSessionId == id && !ids.contains(e.bookingId)),
    ]..sort((a, b) => b.closedAt.compareTo(a.closedAt));
    return List.unmodifiable(all);
  }
  String? _tripHistoryError;
  String? get tripHistoryError => _tripHistoryError;
  DrivingRoute? _drivingRoute;
  DrivingRoute? get drivingRoute => _drivingRoute;

  static const _minimumRouteRecalculationMeters = 100.0;
  GeoCoordinate? _lastRoutedOrigin;
  int _routeRequestGeneration = 0;

  DriverProfile _profile = DriverProfile(
    name: 'Not signed in',
    driverId: '',
    title: 'Driver identity is not available',
    avatarUrl: '',
    licenceNumber: '',
    licenceExpiry: '',
    yearsExperience: 0,
    assignedAmbulance: 'No vehicle assigned',
    ambulancePlate: '',
    primaryCrewPartner: 'Not assigned',
    completedTripsCount: 0,
    ratingSummary: RatingSummary(
      tier: 'Unavailable',
      averageRating: 0,
      acceptanceRate: 0,
      cancellationRate: 0,
      totalTrips: 0,
    ),
  );
  DriverProfile get profile => _profile;

  /// Customer ratings of this driver (set by the app when a driver signs in; null when nobody is signed in).
  DriverRatingsController? get ratings => _ratings;
  DriverRatingsController? _ratings;
  set ratings(DriverRatingsController? value) {
    _ratings?.removeListener(_notifyState);
    _ratings = value;
    value?.addListener(_notifyState);
    _notifyState();
  }
  DriverSession? _session;
  DriverSession? get session => _session;
  bool get hasSession => _session != null;

  final List<Assignment> _assignments;
  List<Assignment> get assignments => List.unmodifiable(_assignments);
  Assignment? assignmentForCurrentDriver(String bookingId) {
    final assignment = _assignmentRepository.assignmentForDriver(
      _session?.id ?? _unselectedDriverId,
      bookingId,
    );
    if (assignment == null ||
        assignment.status == AssignmentStatus.cancelled ||
        assignment.status == AssignmentStatus.reassigned ||
        assignment.dispatchStatus == DispatchStatus.cancelled ||
        assignment.dispatchStatus == DispatchStatus.reassigned) {
      return null;
    }
    return assignment;
  }

  DriverState({
    TripPersistence? tripPersistence,
    TripHistoryPersistence? tripHistoryPersistence,
    AssignmentRepository? assignmentRepository,
    DriverLocationService? locationService,
    DirectionsService? directionsService,
    List<Assignment>? assignments,
    this.gpsRefreshInterval = const Duration(seconds: 2),
  }) : _tripPersistence = tripPersistence ?? SharedPreferencesTripPersistence(),
       _tripHistoryPersistence = tripHistoryPersistence,
       _assignmentRepository =
           assignmentRepository ??
           LocalAssignmentRepository.forDriver(
             _unselectedDriverId,
             assignments ?? const <Assignment>[],
           ),
       _locationService = locationService ?? GeolocatorDriverLocationService(),
       _directionsService = directionsService ?? OsrmDirectionsService(),
       _assignments = List.of(assignments ?? const <Assignment>[]) {
    _assignmentRepository.addListener(_onAssignmentRepositoryChanged);
    ready = _restoreActiveTrip();
    _initTts();
  }

  Future<void> refreshDriverLocation({bool requestPermission = true}) async {
    final trip = _activeTrip;
    if (_disposed || _isGpsRefreshInProgress) return;

    _isGpsRefreshInProgress = true;
    try {
      final coordinate = await _locationService.getCurrentLocation(
        requestPermission: requestPermission,
      );
      if (_disposed) return;
      if (!coordinate.isValid) {
        throw const FormatException('The device GPS coordinates are invalid.');
      }
      _driverLocationError = null;
      if (trip != null && trip.navigationPhase != NavigationPhase.completed) {
        await _onLocationUpdate(coordinate);
      } else {
        _currentDriverLocation = coordinate;
        _driverLocationUpdatedAt = DateTime.now().toUtc();
        _postServerFix(coordinate);
        _notifyState();
      }
    } catch (error) {
      if (!_disposed) {
        _driverLocationError = 'Unable to refresh GPS location: $error';
        if (trip != null) _navigationError = _driverLocationError;
        _notifyState();
      }
    } finally {
      _isGpsRefreshInProgress = false;
    }
  }

  Future<void> recordDeviceGpsObservation(
    GeoCoordinate coordinate, {
    required DateTime observedAt,
  }) async {
    if (!coordinate.isValid) {
      throw const FormatException('The device GPS coordinates are invalid.');
    }
    final trip = _activeTrip;
    if (trip != null && trip.navigationPhase != NavigationPhase.completed) {
      await _onLocationUpdate(coordinate, observedAt: observedAt);
      return;
    }
    _currentDriverLocation = coordinate;
    _driverLocationUpdatedAt = observedAt.toUtc();
    _notifyState();
  }

  Future<void> startSession(DriverSession session) async {
    await ready;
    if (_session?.id == session.id) return;

    final activeTrip = _activeTrip;
    if (activeTrip != null && activeTrip.driverSessionId != session.id) {
      await _stopNavigationUpdates();
      await _tripPersistence.clear();
      _activeTrip = null;
      _drivingRoute = null;
      _lastRoutedOrigin = null;
      _navigationError = null;
      _currentDriverLocation = null;
      _driverLocationUpdatedAt = null;
      _dutyStatus = DutyStatus.available;
    }

    _assignmentRepository.removeListener(_onAssignmentRepositoryChanged);
    _session = session;
    _profile = session.profile;
    _assignmentRepository.addListener(_onAssignmentRepositoryChanged);
    _reportedAvailability = null;
    if (isOnDuty) _startDutyGps(); // signing in starts duty: location on, GPS every 120 s
    final restoredTrip = _activeTrip;
    if (restoredTrip?.driverSessionId == session.id) {
      final restoredAssignment = _assignmentRepository.assignmentForDriver(
        session.id,
        restoredTrip!.bookingId,
      );
      if (restoredAssignment?.driverResponse == DriverResponse.accepted &&
          restoredAssignment?.dispatchStatus != DispatchStatus.allocated &&
          restoredAssignment?.dispatchStatus != DispatchStatus.cancelled &&
          restoredAssignment?.dispatchStatus != DispatchStatus.reassigned) {
        await _publishTripUpdate(restoredTrip).catchError((Object e) => _navigationError = '$e');
      } else {
        await _stopNavigationUpdates();
        await _tripPersistence.clear();
        _activeTrip = null;
        _drivingRoute = null;
        _lastRoutedOrigin = null;
        _dutyStatus = DutyStatus.available;
      }
    }
    _onAssignmentRepositoryChanged();
  }

  /// Replaces the profile with the server's copy (see loadDriverProfile).
  void updateProfile(DriverProfile profile) {
    _profile = profile;
    _notifyState();
  }

  /// Reloads trips, assignments, acceptance and rating from the server (after a trip, on the duty beat).
  Future<void> refreshProfile() async {
    if (!_serverLinked || _disposed || _session == null) return;
    try {
      updateProfile(await loadDriverProfile(_profile));
    } catch (_) {
      // keep the last copy
    }
  }

  Future<void> endSession() async {
    await ready;
    _stopDutyGps();
    await _reportAvailability('offline', 'SIGN_OUT').catchError((_) => false);
    _reportedAvailability = null;
    await _stopNavigationUpdates();
    _assignmentRepository.removeListener(_onAssignmentRepositoryChanged);
    _session = null;
    _notifyState();
  }

  void _onAssignmentRepositoryChanged() {
    if (_disposed) return;
    final driverId = _session?.id ?? _unselectedDriverId;
    final currentTrip = _activeTrip;
    if (currentTrip != null) {
      final latest = _assignmentRepository.assignmentForDriver(
        driverId,
        currentTrip.bookingId,
      );
      if (latest == null ||
          latest.status == AssignmentStatus.cancelled ||
          latest.status == AssignmentStatus.reassigned ||
          latest.dispatchStatus == DispatchStatus.cancelled ||
          latest.dispatchStatus == DispatchStatus.reassigned) {
        if (latest?.status == AssignmentStatus.cancelled ||
            latest?.dispatchStatus == DispatchStatus.cancelled) {
          unawaited(_recordCancelledTrip(currentTrip));
        }
        _activeTrip = null;
        _drivingRoute = null;
        _lastRoutedOrigin = null;
        _dutyStatus = DutyStatus.available;
        _navigationError =
            latest?.statusMessage ??
            'This booking is no longer assigned to this driver.';
        unawaited(_stopNavigationUpdates());
        unawaited(_clearRevokedActiveTrip());
      }
    }

    if (_activeTrip == null && _session != null) {
      final running = _assignmentRepository.runningTrip(driverId);
      if (running != null) {
        _activeTrip = running;
        _dutyStatus = DutyStatus.onTrip;
        _navigationError = null;
        // Accepted, but the app closed before the trip started on the server.
        unawaited(_publishTripUpdate(running).catchError((Object e) => _navigationError = '$e'));
      }
    }

    _assignments
      ..clear()
      ..addAll(
        _assignmentRepository
            .assignmentsForDriver(driverId)
            .where(
              (item) =>
                  item.status == AssignmentStatus.assigned &&
                  item.dispatchStatus != DispatchStatus.cancelled &&
                  item.dispatchStatus != DispatchStatus.reassigned &&
                  item.driverResponse == null,
            ),
      );
    _notifyState();
  }

  Future<void> _clearRevokedActiveTrip() async {
    try {
      await _tripPersistence.clear();
    } catch (error) {
      _navigationError = 'Unable to clear the outdated saved trip: $error';
      _notifyState();
    }
  }

  Future<void> _stopNavigationUpdates() async {
    _routeRequestGeneration++;
    await _positionSubscription?.cancel();
    _positionSubscription = null;
    _gpsRefreshTimer?.cancel();
    _gpsRefreshTimer = null;
    await _locationSocketService.disconnect();
  }

  Future<void> _restoreActiveTrip() async {
    try {
      _tripHistory
        ..clear()
        ..addAll(await _tripHistoryPersistence?.load() ?? const []);
      await clearTripHistoryOnPhone();
    } catch (error) {
      _tripHistoryError = 'Unable to load trip history: $error';
    }
    try {
      var restored = await _tripPersistence.load();
      if (restored != null) {
        if (restored.isLegacyDemo) {
          await _tripPersistence.clear();
          return;
        }
        final sharedUpdate = _assignmentRepository.tripUpdateForBooking(
          restored.bookingId,
        );
        if (sharedUpdate != null &&
            sharedUpdate.driverSessionId == restored.driverSessionId) {
          restored = sharedUpdate;
        }
        restored.validate();
        if (restored.driverLocation?.isValid == false) {
          restored.driverLocation = null;
          restored.driverLocationObservedAt = null;
          restored.driverLocationSource = null;
        }
        _activeTrip = restored;
        _currentDriverLocation = restored.driverLocation;
        _driverLocationUpdatedAt = restored.driverLocationObservedAt;
        _dutyStatus = DutyStatus.onTrip;
      }
    } catch (error) {
      _navigationError = 'Unable to restore the saved trip: $error';
    } finally {
      _isRestoringTrip = false;
      _notifyState();
    }
  }

  Future<void> _recordTripHistory(
    ActiveTrip trip,
    TripHistoryStatus status,
  ) async {
    final driverSession = _session;
    if (driverSession == null ||
        (trip.driverSessionId != null &&
            trip.driverSessionId != driverSession.id)) {
      return;
    }
    final entry = TripHistoryEntry(
      bookingId: trip.bookingId,
      bookingRef: trip.bookingRef,
      driverSessionId: driverSession.id,
      status: status,
      closedAt: DateTime.now().toUtc(),
    );
    try {
      await _tripHistoryPersistence?.save(entry);
      _tripHistory.removeWhere(
        (existing) =>
            existing.bookingId == entry.bookingId &&
            existing.driverSessionId == entry.driverSessionId,
      );
      _tripHistory.insert(0, entry);
      _tripHistoryError = null;
      _notifyState();
    } catch (error) {
      _tripHistoryError = 'Unable to update trip history: $error';
      _notifyState();
      rethrow;
    }
  }

  Future<void> _recordCancelledTrip(ActiveTrip trip) async {
    try {
      await _recordTripHistory(trip, TripHistoryStatus.cancelled);
    } catch (error) {
      if (_disposed) return;
      _navigationError = 'Trip was cancelled, but the history was not updated: $error';
      _notifyState();
    }
  }

  Future<void> acceptAssignment(Assignment assignment) async {
    if (_activeTrip != null) {
      throw StateError(
        'Close the active booking before accepting another assignment.',
      );
    }
    final driverId = _session?.id ?? _unselectedDriverId;
    final assignedBooking = _assignmentRepository.assignmentForDriver(
      driverId,
      assignment.id,
    );
    if (assignedBooking == null ||
        assignedBooking.status != AssignmentStatus.assigned ||
        assignedBooking.driverResponse != null) {
      throw StateError(
        'This assignment is no longer current. Refresh before continuing.',
      );
    }
    if (assignedBooking.vehicleReadiness != VehicleReadiness.ready) {
      throw StateError('The allocated vehicle is not marked ready.');
    }
    if (assignedBooking.isRehabilitation &&
        (assignedBooking.rehabilitationConnection !=
                RehabilitationConnectionStatus.connected ||
            assignedBooking.rehabilitationCentreResponse !=
                RehabilitationCentreResponse.accepted ||
            assignedBooking.rehabilitationConfirmation !=
                RehabilitationConfirmationStatus.confirmed)) {
      throw StateError(
        'Centre connection, centre acceptance, and customer confirmation are required before transport.',
      );
    }
    final trip = assignedBooking.toActiveTrip(
      medicalCrew: assignedBooking.allocatedCrewName.isEmpty
          ? _profile.primaryCrewPartner
          : assignedBooking.allocatedCrewName,
      driverSessionId: _session?.id,
      allocatedVehicleId: _profile.ambulancePlate,
      allocatedVehicleName: _profile.assignedAmbulance,
    );
    trip.validate();
    final previousTrip = _activeTrip;
    final previousDuty = _dutyStatus;
    _assignments.removeWhere((item) => item.id == assignment.id);
    _activeTrip = trip;
    _drivingRoute = null;
    _lastRoutedOrigin = null;
    _dutyStatus = DutyStatus.onTrip;
    _navigationError = null;
    try {
      await _tripPersistence.save(trip);
      await _assignmentRepository.recordDriverResponse(
        driverId: driverId,
        bookingId: assignment.id,
        response: DriverResponse.accepted,
      );
      await _publishTripUpdate(trip);
    } catch (error) {
      _activeTrip = previousTrip;
      _dutyStatus = previousDuty;
      _onAssignmentRepositoryChanged(); // shows the booking as the server holds it
      _navigationError = 'Unable to save the active booking: $error';
      _notifyState();
      rethrow;
    }
    speak('Assignment accepted. Navigating to pickup.');
    _notifyState();
  }

  Future<void> declineAssignment(String assignmentId) async {
    final driverId = _session?.id ?? _unselectedDriverId;
    await _assignmentRepository.recordDriverResponse(
      driverId: driverId,
      bookingId: assignmentId,
      response: DriverResponse.declined,
    );
  }

  Future<void> connectRehabilitationCentre(String bookingId) =>
      _assignmentRepository.connectRehabilitationCentre(bookingId);

  Future<void> recordRehabilitationCentreResponse(
    String bookingId, {
    required bool accepted,
  }) => _assignmentRepository.recordRehabilitationCentreResponse(
    bookingId,
    accepted: accepted,
  );

  Future<void> recordRehabilitationConfirmation(
    String bookingId, {
    required bool confirmed,
  }) => _assignmentRepository.recordRehabilitationConfirmation(
    bookingId,
    confirmed: confirmed,
  );

  bool _isActiveTripCurrent() {
    final trip = _activeTrip;
    if (trip == null) return false;
    final driverId = _session?.id ?? _unselectedDriverId;
    final assignment = _assignmentRepository.assignmentForDriver(
      driverId,
      trip.bookingId,
    );
    return assignment != null &&
        assignment.driverResponse == DriverResponse.accepted &&
        assignment.dispatchStatus != DispatchStatus.allocated &&
        assignment.dispatchStatus != DispatchStatus.cancelled &&
        assignment.dispatchStatus != DispatchStatus.reassigned &&
        assignment.assignedDriverId == driverId;
  }

  Future<void> _initTts() async {
    try {
      await _tts.setLanguage('en-US');
      await _tts.setSpeechRate(0.9);
    } catch (_) {}
  }

  // ---------------------------------------------------------------- duty GPS
  //
  // While on duty the phone's location must stay on: the app sends a GPS fix every 120 s (Operations
  // uses it for nearest-driver dispatch) and checks every 15 s that location is still on. If it goes
  // off, the app is blocked behind the location screen and Operations is alerted.

  static const dutyGpsInterval = Duration(seconds: 120);
  static const _locationCheckInterval = Duration(seconds: 15);

  Timer? _dutyGpsTimer;

  /// Open for the whole time on duty. It keeps the phone's location service running, so the timers and the
  /// trip updates carry on while the phone is locked or Google Maps is in front.
  StreamSubscription<GeoCoordinate>? _dutyPositions;
  AppLifecycleListener? _lifecycle;
  Timer? _locationCheckTimer;
  bool _locationBlocked = false;
  String? _locationBlockedReason;
  String? _reportedAvailability;
  String? _dutyError;

  /// True while on duty with location off: the app shows only the location screen.
  bool get locationBlocked => _locationBlocked && isOnDuty && _session != null;
  String? get locationBlockedReason => _locationBlockedReason;

  /// The server refused a duty change (for example going off duty during a trip).
  String? get dutyError => _dutyError;

  bool get _serverLinked => AfApi.configured && AfSession.accessToken != null;

  /// False when the server could not be reached.
  Future<bool> _reportAvailability(String status, String reason) async {
    if (!_serverLinked || _reportedAvailability == '$status/$reason') return true;
    try {
      await AfApi.authed('PUT', '/api/v1/drivers/me/availability', body: {'status': status, 'reason': reason});
      _reportedAvailability = '$status/$reason';
      _dutyError = null;
      return true;
    } on AfApiException catch (e) {
      _dutyError = e.message;
      if (e.status == 0 || e.status >= 500) return false; // no connection: try again on the next tick
      rethrow;
    }
  }

  void _startDutyGps() {
    if (!_serverLinked || _disposed) return;
    _dutyGpsTimer?.cancel();
    _locationCheckTimer?.cancel();
    _dutyGpsTimer = Timer.periodic(dutyGpsInterval, (_) => unawaited(_dutyGpsTick()));
    _locationCheckTimer = Timer.periodic(_locationCheckInterval, (_) => unawaited(_checkLocationStillOn()));
    _lifecycle ??= AppLifecycleListener(onResume: () => unawaited(_dutyGpsTick()));
    unawaited(_dutyGpsTick());
  }

  void _listenWhileOnDuty() {
    if (_dutyPositions != null || _disposed || !isOnDuty || _session == null) return;
    // Android does not let an app start a location service from the background: wait until it is opened again.
    final lifecycle = WidgetsBinding.instance.lifecycleState;
    if (lifecycle != null && lifecycle != AppLifecycleState.resumed) return;
    _dutyPositions = _locationService.positionStream().listen(
      _onDutyPosition,
      onError: (Object _) => _stopDutyPositions(),
      onDone: () => _dutyPositions = null,
    );
  }

  void _stopDutyPositions() {
    final open = _dutyPositions;
    _dutyPositions = null;
    unawaited(open?.cancel());
  }

  /// A fix while waiting for a booking. During a trip the trip's own updates handle it.
  void _onDutyPosition(GeoCoordinate c) {
    if (_disposed || !isOnDuty || _positionSubscription != null || !c.isValid) return;
    _currentDriverLocation = c;
    _driverLocationUpdatedAt = DateTime.now().toUtc();
    _driverLocationError = null;
    _postServerFix(c);
    _notifyState();
  }

  void _stopDutyGps() {
    _stopDutyPositions();
    _lifecycle?.dispose();
    _lifecycle = null;
    _dutyGpsTimer?.cancel();
    _dutyGpsTimer = null;
    _locationCheckTimer?.cancel();
    _locationCheckTimer = null;
    _locationBlocked = false;
  }

  /// Reads a fresh fix and sends it; turns the block on or off and tells the server.
  Future<void> _dutyGpsTick() async {
    if (_disposed || !isOnDuty || _session == null) return;
    unawaited(refreshProfile());
    try {
      final c = await _locationService.getCurrentLocation(requestPermission: true);
      if (!c.isValid) throw const FormatException('invalid fix');
      _currentDriverLocation = c;
      _driverLocationUpdatedAt = DateTime.now().toUtc();
      _driverLocationError = null;
      _lastServerFixAt = null; // the duty beat always goes through
      _postServerFix(c);
      _listenWhileOnDuty();
      if (_locationBlocked || _reportedAvailability == null || _reportedAvailability!.startsWith('unavailable')) {
        _locationBlocked = false;
        _locationBlockedReason = null;
        await _reportAvailability('available', _reportedAvailability == null ? 'DUTY_ON' : 'LOCATION_ON')
            .catchError((_) => false);
      }
    } catch (e) {
      if (e is DriverLocationException && e.noFix) {
        // Weak signal, not switched off: stay on duty and let the running updates bring the next fix.
        _driverLocationError = 'Waiting for a GPS signal. Move near a window or outside.';
        _listenWhileOnDuty();
        if (_reportedAvailability == null) await _reportAvailability('available', 'DUTY_ON').catchError((_) => false);
        _notifyState();
        return;
      }
      await _locationLost('Location is off or not allowed. Turn on location to stay on duty.');
    }
    _notifyState();
  }

  Future<void> _checkLocationStillOn() async {
    if (_disposed || !isOnDuty || _session == null || _locationBlocked) return;
    try {
      final service = await Geolocator.isLocationServiceEnabled();
      final permission = await Geolocator.checkPermission();
      if (!service) {
        await _locationLost('Location services are turned off. Turn them on to stay on duty.');
      } else if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
        await _locationLost('Location permission was removed. Allow location for Ambulance First to stay on duty.');
      } else if (_reportedAvailability == null) {
        // The server has not heard "on duty" yet (it was not reachable): without it no trip can be allocated.
        await _reportAvailability('available', 'DUTY_ON').catchError((_) => false);
      }
    } catch (_) {
      // plugin not available (tests): the 120 s fix catches it
    }
    _notifyState();
  }

  Future<void> _locationLost(String reason) async {
    _locationBlockedReason = reason;
    if (_locationBlocked) return;
    _locationBlocked = true;
    speak('Location is off. Turn on location to stay on duty.');
    await _reportAvailability('unavailable', 'LOCATION_OFF').catchError((_) => false);
  }

  /// "I've turned it on" on the location screen.
  Future<void> retryDutyLocation() => _dutyGpsTick();

  Future<void> toggleDuty() async {
    _dutyError = null;
    if (_dutyStatus == DutyStatus.offDuty) {
      _dutyStatus = DutyStatus.available;
      _reportedAvailability = null;
      speak('Duty status set to on duty. Ready to respond.');
      _notifyState();
      _startDutyGps();
    } else {
      final previous = _dutyStatus;
      _dutyStatus = DutyStatus.offDuty;
      _notifyState();
      try {
        if (await _reportAvailability('offline', 'DUTY_OFF')) {
          _stopDutyGps();
          speak('Duty status set to off duty.');
        } else {
          // Operations would still see this driver as available and send trips.
          _dutyStatus = previous;
          _dutyError = 'No connection, so you are still on duty. Try again when you are online.';
        }
      } on AfApiException {
        _dutyStatus = previous; // e.g. a trip is still running
      }
      _notifyState();
    }
  }

  void toggleVoiceGuidance() {
    _voiceGuidanceEnabled = !_voiceGuidanceEnabled;
    if (_voiceGuidanceEnabled) {
      speak('Voice navigation guidance enabled.');
    } else {
      unawaited(_runTtsOperation(_tts.stop()));
    }
    _notifyState();
  }

  Future<void> startNavigationUpdates() async {
    final trip = _activeTrip;
    if (_disposed ||
        trip == null ||
        trip.navigationPhase == NavigationPhase.completed ||
        _gpsRefreshTimer != null) {
      return;
    }
    try {
      // Live backend publishing is optional until FastAPI is configured.
      // Demo mode and local GPS navigation remain available without it.
      await _locationSocketService.connect(
        driverId: _profile.driverId,
        tripId: trip.bookingId,
      );
      GeoCoordinate? current;
      try {
        current = await _locationService.getCurrentLocation();
      } on DriverLocationException catch (e) {
        // No signal yet (indoors, in a basement): start listening anyway, so the first fix goes out when it comes.
        if (!e.noFix) rethrow;
        _navigationError = 'Waiting for a GPS signal. Move near a window or outside.';
        _notifyState();
      }
      if (_disposed ||
          _activeTrip != trip ||
          _gpsRefreshTimer != null ||
          trip.navigationPhase == NavigationPhase.completed) {
        return;
      }
      if (current != null) {
        // A failed send must not stop the updates below: the next fix tries again.
        await _applyDriverLocation(current, recalculateRoute: false).catchError(_handleGpsUpdateError);
      }
      if (_disposed ||
          _activeTrip != trip ||
          trip.navigationPhase == NavigationPhase.completed) {
        return;
      }
      if (current != null) unawaited(_calculateRoute(trip, current));
      _gpsRefreshTimer = Timer.periodic(
        gpsRefreshInterval,
        (_) => unawaited(_refreshDriverLocation(trip)),
      );
      _positionSubscription = _locationService.positionStream().listen(
        (position) => unawaited(
          _onLocationUpdate(position).catchError(_handleGpsUpdateError),
        ),
        onError: (Object error) {
          unawaited(_positionSubscription?.cancel());
          _positionSubscription = null;
          _navigationError = 'Live GPS updates stopped: $error';
          _notifyState();
        },
        onDone: () => _positionSubscription = null, // the on-duty updates take over
      );
    } catch (error) {
      if (_disposed) return;
      _navigationError = error.toString();
      _notifyState();
    }
  }

  Future<void> retryNavigation() async {
    if (_gpsRefreshTimer == null) {
      await startNavigationUpdates();
    } else {
      await refreshNavigationRoute();
    }
  }

  Future<void> refreshNavigationRoute() async {
    final requestGeneration = ++_routeRequestGeneration;
    _isRouteLoading = true;
    _navigationError = null;
    _notifyState();
    try {
      final trip = _activeTrip;
      if (trip == null) {
        throw StateError('There is no active booking to navigate.');
      }
      trip.validate();
      if (trip.navigationPhase == NavigationPhase.completed) {
        throw StateError('Navigation is unavailable after trip completion.');
      }
      final navigationPhase = trip.navigationPhase;
      final destination = trip.navigationDestination.coordinate;
      if (destination == null) {
        throw const FormatException(
          'The selected navigation phase has no valid destination coordinates.',
        );
      }
      final origin = await _locationService.getCurrentLocation();
      if (_disposed) {
        throw StateError('Navigation ended before a GPS fix was obtained.');
      }
      if (_activeTrip != trip || trip.navigationPhase != navigationPhase) {
        throw StateError(
          'The active booking or navigation phase changed. Retry navigation.',
        );
      }
      if (!origin.isValid) {
        throw const FormatException(
          'Current GPS location is missing or invalid. Navigation was not opened.',
        );
      }
      final observedAt = DateTime.now().toUtc();
      trip.recordDriverLocation(
        origin,
        source: GpsObservationSource.device,
        observedAt: observedAt,
      );
      _currentDriverLocation = origin;
      _driverLocationUpdatedAt = observedAt;
      await _publishTripUpdate(trip);
      await _tripPersistence.save(trip);
      if (requestGeneration != _routeRequestGeneration) return;
      _isRouteLoading = false;
      await _calculateRoute(trip, origin);
    } catch (error) {
      if (requestGeneration == _routeRequestGeneration) {
        _drivingRoute = null;
        _navigationError = error.toString();
        _isRouteLoading = false;
      }
    } finally {
      _notifyState();
    }
  }

  Future<Uri> prepareNavigation() async {
    final trip = _activeTrip;
    if (trip == null) {
      throw StateError('There is no active booking to navigate.');
    }
    if (!_isActiveTripCurrent()) {
      throw StateError(
        'This booking has changed or been cancelled. Navigation is unavailable.',
      );
    }
    trip.validate();
    if (trip.navigationPhase == NavigationPhase.completed) {
      throw StateError('Navigation is unavailable after trip completion.');
    }
    final navigationPhase = trip.navigationPhase;
    final origin = await _locationService.getCurrentLocation();
    if (_disposed) {
      throw StateError('Navigation ended before a GPS fix was obtained.');
    }
    if (_activeTrip != trip || trip.navigationPhase != navigationPhase) {
      throw StateError(
        'The active booking or navigation phase changed. Retry navigation.',
      );
    }
    if (!origin.isValid) {
      throw const FormatException(
        'Current GPS location is missing or invalid. Navigation was not opened.',
      );
    }
    final destination = trip.navigationDestination.coordinate;
    if (destination == null) {
      throw const FormatException(
        'The selected navigation phase has no valid destination coordinates.',
      );
    }
    final observedAt = DateTime.now().toUtc();
    trip.recordDriverLocation(
      origin,
      source: GpsObservationSource.device,
      observedAt: observedAt,
    );
    _currentDriverLocation = origin;
    _driverLocationUpdatedAt = observedAt;
    await _publishTripUpdate(trip);
    await _tripPersistence.save(trip);
    unawaited(_calculateRoute(trip, origin));
    _notifyState();
    return NavigationLinks.googleMapsDirections(
      origin: origin,
      destination: destination,
    );
  }

  Uri navigationUriFromLatestFix() {
    final trip = _activeTrip;
    if (trip == null) {
      throw StateError('There is no active booking to navigate.');
    }
    if (!_isActiveTripCurrent()) {
      throw StateError(
        'This booking has changed or been cancelled. Navigation is unavailable.',
      );
    }
    trip.validate();
    if (trip.navigationPhase == NavigationPhase.completed) {
      throw StateError('Navigation is unavailable after trip completion.');
    }
    final origin = trip.driverLocation;
    if (origin == null || !origin.isValid) {
      throw const FormatException(
        'A current driver location is not available yet. Wait for a GPS fix and retry.',
      );
    }
    final destination = trip.navigationDestination.coordinate;
    if (destination == null) {
      throw const FormatException(
        'The selected navigation phase has no valid destination coordinates.',
      );
    }
    return NavigationLinks.googleMapsDirections(
      origin: origin,
      destination: destination,
    );
  }

  DateTime? _lastServerFixAt;

  /// How often a GPS fix goes to the server. During a trip the customer watches the ambulance move on
  /// their live map, so fixes go every few seconds; off trip, Operations only needs a slower update.
  static const serverFixIntervalOnTrip = Duration(seconds: 3);
  static const serverFixIntervalOffTrip = Duration(seconds: 10);

  /// Sends the GPS fix to the server: the driver's latest position for Operations, and the trip breadcrumb
  /// and live map for the customer during a trip.
  void _postServerFix(GeoCoordinate c, {DateTime? observedAt}) {
    if (!AfApi.configured || AfSession.accessToken == null || !c.isValid) return;
    final now = DateTime.now();
    final onTrip = _activeTrip != null && _activeTrip!.navigationPhase != NavigationPhase.completed;
    final every = onTrip ? serverFixIntervalOnTrip : serverFixIntervalOffTrip;
    if (_lastServerFixAt != null && now.difference(_lastServerFixAt!) < every) return;
    _lastServerFixAt = now;
    unawaited(AfApi.authed('POST', '/api/v1/drivers/me/location', body: {
      'lat': c.latitude,
      'lng': c.longitude,
      if (c.speedKmh != null) 'speedKmh': c.speedKmh,
      if (c.headingDegrees != null) 'headingDegrees': c.headingDegrees,
      if (c.accuracyMeters != null) 'accuracyMeters': c.accuracyMeters,
      'observedAt': (observedAt ?? now).toUtc().add(AfApi.serverAhead).toIso8601String(),
    }).then((_) {}, onError: (_) {}));
  }

  Future<void> _onLocationUpdate(
    GeoCoordinate coordinate, {
    DateTime? observedAt,
  }) async {
    _postServerFix(coordinate, observedAt: observedAt);
    final trip = _activeTrip;
    if (_disposed ||
        trip == null ||
        trip.navigationPhase == NavigationPhase.completed ||
        !coordinate.isValid) {
      return;
    }
    final previousOrigin = _lastRoutedOrigin;
    final movedEnough =
        previousOrigin == null ||
        _distanceMeters(previousOrigin, coordinate) >=
            _minimumRouteRecalculationMeters;
    final fixObservedAt = (observedAt ?? DateTime.now()).toUtc();
    trip.recordDriverLocation(
      coordinate,
      source: GpsObservationSource.device,
      observedAt: fixObservedAt,
    );
    _currentDriverLocation = coordinate;
    _driverLocationUpdatedAt = fixObservedAt;
    await _publishTripUpdate(trip);
    await _tripPersistence.save(trip);
    unawaited(_locationSocketService.publishLocation(
      driverId: _profile.driverId,
      tripId: trip.bookingId,
      coordinate: coordinate,
      recordedAt: fixObservedAt,
    ));
    _notifyState();
    if (movedEnough) {
      await _calculateRoute(trip, coordinate);
    }
  }

  void _handleGpsUpdateError(Object error) {
    if (_disposed) return;
    _driverLocationError = 'Unable to publish the latest GPS fix: $error';
    _navigationError = _driverLocationError;
    _notifyState();
  }

  Future<void> _refreshDriverLocation(ActiveTrip trip) async {
    if (_disposed ||
        _activeTrip != trip ||
        trip.navigationPhase == NavigationPhase.completed ||
        _isGpsRefreshInProgress) {
      return;
    }

    _isGpsRefreshInProgress = true;
    try {
      final coordinate = await _locationService.getCurrentLocation(
        requestPermission: false,
      );
      if (_disposed || _activeTrip != trip) return;
      _navigationError = null;
      await _onLocationUpdate(coordinate);
    } catch (error) {
      if (_activeTrip == trip && !_disposed) {
        _navigationError = 'Unable to refresh GPS location: $error';
        _notifyState();
      }
    } finally {
      _isGpsRefreshInProgress = false;
    }
  }

  Future<void> _applyDriverLocation(
    GeoCoordinate coordinate, {
    required bool recalculateRoute,
  }) async {
    final trip = _activeTrip;
    if (trip == null) return;
    if (!coordinate.isValid) {
      throw const FormatException('The device GPS coordinates are invalid.');
    }
    final observedAt = DateTime.now().toUtc();
    _lastServerFixAt = null; // the trip's first fix goes straight to the server (the customer's map)
    _postServerFix(coordinate, observedAt: observedAt);
    trip.recordDriverLocation(
      coordinate,
      source: GpsObservationSource.device,
      observedAt: observedAt,
    );
    _currentDriverLocation = coordinate;
    _driverLocationUpdatedAt = observedAt;
    await _publishTripUpdate(trip);
    await _tripPersistence.save(trip);
    unawaited(_locationSocketService.publishLocation(
      driverId: _profile.driverId,
      tripId: trip.bookingId,
      coordinate: coordinate,
      recordedAt: observedAt,
    ));
    _notifyState();
    if (recalculateRoute) {
      await _calculateRoute(trip, coordinate);
    }
  }

  Future<void> _calculateRoute(ActiveTrip trip, GeoCoordinate origin) async {
    if (_disposed ||
        _activeTrip != trip ||
        trip.navigationPhase == NavigationPhase.completed) {
      return;
    }
    final destination = trip.navigationDestination.coordinate;
    if (destination == null) {
      _drivingRoute = null;
      _navigationError =
          'The active navigation phase has no valid destination coordinates.';
      _notifyState();
      return;
    }
    final requestGeneration = ++_routeRequestGeneration;
    _lastRoutedOrigin = origin;
    _isRouteLoading = true;
    _navigationError = null;
    _notifyState();
    try {
      final route = await _directionsService.getDrivingRoute(
        origin: origin,
        destination: destination,
      );
      if (_activeTrip == trip && requestGeneration == _routeRequestGeneration) {
        _drivingRoute = route;
      }
    } catch (error) {
      if (_activeTrip == trip && requestGeneration == _routeRequestGeneration) {
        _drivingRoute = null;
        _navigationError = error.toString();
      }
    } finally {
      if (requestGeneration == _routeRequestGeneration) {
        _isRouteLoading = false;
      }
      _notifyState();
    }
  }

  double _distanceMeters(GeoCoordinate first, GeoCoordinate second) {
    const earthRadiusMeters = 6371000.0;
    final latitudeDelta = (second.latitude - first.latitude) * math.pi / 180;
    final longitudeDelta = (second.longitude - first.longitude) * math.pi / 180;
    final firstLatitude = first.latitude * math.pi / 180;
    final secondLatitude = second.latitude * math.pi / 180;
    final value =
        math.pow(math.sin(latitudeDelta / 2), 2) +
        math.cos(firstLatitude) *
            math.cos(secondLatitude) *
            math.pow(math.sin(longitudeDelta / 2), 2);
    return 2 * earthRadiusMeters * math.asin(math.sqrt(value));
  }

  Future<void> advanceTrip() async {
    final trip = _activeTrip;
    if (trip == null) return;
    if (!_isActiveTripCurrent()) {
      _onAssignmentRepositoryChanged();
      throw StateError(
        'This booking has changed or been cancelled. Trip actions are unavailable.',
      );
    }

    final (next, label, spoken) = switch (trip.stage) {
      TripStage.enRouteToPickup => (TripStage.arrivedAtPickup, 'Arrived at Pickup', 'Arrived at pickup point.'),
      TripStage.arrivedAtPickup => (TripStage.patientLoaded, 'Patient Loaded', 'Patient loaded and secured.'),
      TripStage.patientLoaded => (
          TripStage.inTransit,
          'In Transit to Bay',
          'Transit initiated. Navigating to ${trip.destination.name}.',
        ),
      TripStage.inTransit => (
          TripStage.arrivedAtHospital,
          'Arrived at Hospital',
          'Arrived at destination hospital bay.',
        ),
      TripStage.arrivedAtHospital => throw StateError(
          'Trip completion is blocked until the server records the handover and confirms the terminal trip status.',
        ),
      TripStage.handoverCompleted => (null, '', ''),
    };
    if (next == null) {
      await completeHandover(); // recorded already: closes the trip
      return;
    }

    final previous = trip.stage;
    final milestone = _milestone(label);
    trip.stage = next;
    trip.milestones.add(milestone);
    try {
      await _publishTripUpdate(trip);
    } catch (_) {
      // Not on the server, so the trip has not moved on.
      trip.stage = previous;
      trip.milestones.remove(milestone);
      _notifyState();
      rethrow;
    }
    speak(spoken);
    if (_activeTrip == trip) {
      await _tripPersistence.save(trip);
      _drivingRoute = null;
      _lastRoutedOrigin = null;
      if (trip.navigationPhase != NavigationPhase.completed) {
        unawaited(refreshNavigationRoute());
      } else {
        await _positionSubscription?.cancel();
        _positionSubscription = null;
        _gpsRefreshTimer?.cancel();
        _gpsRefreshTimer = null;
      }
    }
    _notifyState();
  }

  /// [note]: who received the patient, where, and the checklist; it is saved on the booking's timeline.
  Future<void> completeHandover({String? note}) async {
    if (!hasSession) {
      throw StateError('Sign in with your driver account to complete a handover.');
    }

    final trip = _activeTrip;
    if (trip == null) {
      throw StateError('There is no active booking to complete.');
    }
    if (!_isActiveTripCurrent()) {
      _onAssignmentRepositoryChanged();
      throw StateError(
        'This booking has changed or been cancelled. Handover is unavailable.',
      );
    }
    if (trip.stage != TripStage.arrivedAtHospital &&
        trip.stage != TripStage.handoverCompleted) {
      throw StateError(
        'Confirm arrival at the receiving facility before completing handover.',
      );
    }

    if (trip.stage == TripStage.arrivedAtHospital) {
      trip.stage = TripStage.handoverCompleted;
      trip.milestones.add(_milestone('Handover Completed', note: note));
      try {
        await _tripPersistence.save(trip);
      } catch (error) {
        trip.stage = TripStage.arrivedAtHospital;
        trip.milestones.removeLast();
        throw StateError('Unable to save the handover: $error');
      }

      try {
        await _publishTripUpdate(trip);
      } catch (error) {
        trip.stage = TripStage.arrivedAtHospital;
        trip.milestones.removeLast();
        try {
          await _tripPersistence.save(trip);
        } catch (rollbackError) {
          throw StateError(
            'Unable to record or roll back the handover: '
            '$error; $rollbackError',
          );
        }
        rethrow;
      }
    }

    await _recordTripHistory(trip, TripHistoryStatus.completed);
    await _stopNavigationUpdates();
    try {
      await _tripPersistence.clear();
    } catch (error) {
      _notifyState();
      throw StateError(
        'Handover is complete, but the saved trip could not be cleared. '
        'Retry to finish closing this trip: $error',
      );
    }

    _activeTrip = null;
    _dutyStatus = DutyStatus.available;
    _drivingRoute = null;
    _lastRoutedOrigin = null;
    speak('Handover completed. You are available for the next dispatch.');
    _notifyState();
    // the server finishes the trip a moment after the last status change
    if (_serverLinked) unawaited(Future<void>.delayed(const Duration(seconds: 3), refreshProfile));
  }

  Milestone _milestone(String label, {String? note}) {
    final occurredAt = DateTime.now().toUtc();
    return Milestone(
      label: label,
      note: note,
      timestamp: occurredAt.toIso8601String(),
      occurredAt: occurredAt,
    );
  }

  Future<void> _publishTripUpdate(ActiveTrip trip) {
    return _assignmentRepository.publishTripUpdate(
      driverId: _session?.id ?? _unselectedDriverId,
      trip: trip,
    );
  }

  @override
  void dispose() {
    _disposed = true;
    _ratings?.removeListener(_notifyState);
    _ratings?.dispose();
    _assignmentRepository.removeListener(_onAssignmentRepositoryChanged);
    _routeRequestGeneration++;
    unawaited(_positionSubscription?.cancel());
    _gpsRefreshTimer?.cancel();
    _stopDutyGps();
    unawaited(_locationSocketService.disconnect());
    super.dispose();
  }

  void speak(String text) {
    if (!_voiceGuidanceEnabled) return;
    unawaited(_runTtsOperation(_tts.speak(text)));
  }

  Future<void> _runTtsOperation(Future<dynamic> operation) async {
    try {
      await operation;
    } catch (error) {
      debugPrint('Voice guidance failed: $error');
    }
  }

  void deleteAccount() {
    _stopDutyGps();
    _routeRequestGeneration++;
    _dutyStatus = DutyStatus.offDuty;
    _activeTrip = null;
    _assignmentRepository.removeListener(_onAssignmentRepositoryChanged);
    _drivingRoute = null;
    _navigationError = null;
    unawaited(_positionSubscription?.cancel());
    _positionSubscription = null;
    _gpsRefreshTimer?.cancel();
    _gpsRefreshTimer = null;
    unawaited(_locationSocketService.disconnect());
    unawaited(_tripPersistence.clear());
    _notifyState();
  }

  void _notifyState() {
    if (!_disposed) {
      notifyListeners();
    }
  }
}
