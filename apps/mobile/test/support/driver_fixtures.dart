// Test-only driver fixtures. The app itself has no built-in drivers or trips.
import 'package:ambulance_first_unified/driver_role/models/models.dart';
import 'package:ambulance_first_unified/driver_role/services/assignment_repository.dart';
import 'package:ambulance_first_unified/driver_role/services/driver_session.dart';

class DriverSessions {
  static final List<DriverSession> available = [
    DriverSession(
      id: 'liam',
      profile: DriverProfile(
        name: 'Liam Scott',
        driverId: 'AF-DRV-049',
        title: 'Senior Emergency Medical Captain',
        avatarUrl: 'assets/images/driver_avatar.jpg',
        licenceNumber: 'DEMO-EMS-049',
        licenceExpiry: '16 Dec 2026',
        yearsExperience: 8,
        assignedAmbulance: 'Ambulance Unit 4 (ALS)',
        ambulancePlate: 'DEMO-049',
        primaryCrewPartner: 'Sarah Jenkins (Paramedic)',
        completedTripsCount: 1420,
        ratingSummary: RatingSummary(),
      ),
      assignments: [
        _assignment(
          id: 'liam-demo-001',
          bookingRef: 'AF-DEMO-101',
          pickupName: 'North Clinic',
          pickupAddress: 'Banjara Hills, Hyderabad',
          pickupLatitude: 17.4125,
          pickupLongitude: 78.4482,
          destinationName: 'Central Hospital',
          destinationAddress: 'Somajiguda, Hyderabad',
          destinationLatitude: 17.4239,
          destinationLongitude: 78.4621,
          priority: 'Urgent',
        ),
        _assignment(
          id: 'liam-demo-rehab-001',
          bookingRef: 'AF-DEMO-103',
          pickupName: 'North Clinic',
          pickupAddress: 'Banjara Hills, Hyderabad',
          pickupLatitude: 17.4125,
          pickupLongitude: 78.4482,
          destinationName: 'Step Forward Rehabilitation Centre',
          destinationAddress: 'Jubilee Hills, Hyderabad',
          destinationLatitude: 17.4312,
          destinationLongitude: 78.4071,
          priority: 'Standard',
          serviceType: 'Rehabilitation transfer',
          rehabilitationConnection: RehabilitationConnectionStatus.pending,
          rehabilitationCentreResponse: RehabilitationCentreResponse.pending,
          rehabilitationConfirmation: RehabilitationConfirmationStatus.pending,
        ),
        _assignment(
          id: 'liam-demo-002',
          bookingRef: 'AF-DEMO-102',
          pickupName: 'Westside Care Centre',
          pickupAddress: 'Jubilee Hills, Hyderabad',
          pickupLatitude: 17.4312,
          pickupLongitude: 78.4071,
          destinationName: 'City Medical Centre',
          destinationAddress: 'Ameerpet, Hyderabad',
          destinationLatitude: 17.4375,
          destinationLongitude: 78.4483,
          priority: 'Standard',
        ),
      ],
    ),
    DriverSession(
      id: 'maya',
      profile: DriverProfile(
        name: 'Maya Patel',
        driverId: 'AF-DRV-072',
        title: 'Emergency Medical Technician',
        avatarUrl: 'assets/images/driver_avatar.jpg',
        licenceNumber: 'DEMO-EMS-072',
        licenceExpiry: '22 Mar 2027',
        yearsExperience: 6,
        assignedAmbulance: 'Ambulance Unit 7 (BLS)',
        ambulancePlate: 'DEMO-072',
        primaryCrewPartner: 'Noah Reed (Paramedic)',
        completedTripsCount: 864,
        ratingSummary: RatingSummary(
          averageRating: 4.91,
          acceptanceRate: 96.2,
          cancellationRate: 1.1,
          totalTrips: 864,
        ),
      ),
      assignments: [
        _assignment(
          id: 'maya-demo-001',
          bookingRef: 'AF-DEMO-201',
          pickupName: 'Lakeside Family Clinic',
          pickupAddress: 'Kondapur, Hyderabad',
          pickupLatitude: 17.4634,
          pickupLongitude: 78.3568,
          destinationName: 'Metro General Hospital',
          destinationAddress: 'Madhapur, Hyderabad',
          destinationLatitude: 17.4483,
          destinationLongitude: 78.3915,
          priority: 'Standard',
        ),
      ],
    ),
    DriverSession(
      id: 'arjun',
      profile: DriverProfile(
        name: 'Arjun Rao',
        driverId: 'AF-DRV-108',
        title: 'Advanced Life Support Driver',
        avatarUrl: 'assets/images/driver_avatar.jpg',
        licenceNumber: 'DEMO-EMS-108',
        licenceExpiry: '08 Aug 2027',
        yearsExperience: 10,
        assignedAmbulance: 'Ambulance Unit 2 (ALS)',
        ambulancePlate: 'DEMO-108',
        primaryCrewPartner: 'Isha Menon (Paramedic)',
        completedTripsCount: 1932,
        ratingSummary: RatingSummary(
          averageRating: 4.99,
          acceptanceRate: 99.1,
          cancellationRate: 0.3,
          totalTrips: 1932,
        ),
      ),
      assignments: [
        _assignment(
          id: 'arjun-demo-001',
          bookingRef: 'AF-DEMO-301',
          pickupName: 'East District Clinic',
          pickupAddress: 'Uppal, Hyderabad',
          pickupLatitude: 17.4051,
          pickupLongitude: 78.5592,
          destinationName: 'Osmania General Hospital',
          destinationAddress: 'Afzal Gunj, Hyderabad',
          destinationLatitude: 17.3841,
          destinationLongitude: 78.4773,
          priority: 'Urgent',
        ),
        _assignment(
          id: 'arjun-demo-002',
          bookingRef: 'AF-DEMO-302',
          pickupName: 'Green Park Health Centre',
          pickupAddress: 'Tarnaka, Hyderabad',
          pickupLatitude: 17.4282,
          pickupLongitude: 78.5391,
          destinationName: 'Metro General Hospital',
          destinationAddress: 'Madhapur, Hyderabad',
          destinationLatitude: 17.4483,
          destinationLongitude: 78.3915,
          priority: 'Standard',
        ),
        _assignment(
          id: 'arjun-demo-003',
          bookingRef: 'AF-DEMO-303',
          pickupName: 'Southside Medical Clinic',
          pickupAddress: 'LB Nagar, Hyderabad',
          pickupLatitude: 17.3457,
          pickupLongitude: 78.5522,
          destinationName: 'Central Hospital',
          destinationAddress: 'Somajiguda, Hyderabad',
          destinationLatitude: 17.4239,
          destinationLongitude: 78.4621,
          priority: 'Standard',
        ),
      ],
    ),
  ];

  static DriverSession byId(String id) =>
      available.firstWhere((session) => session.id == id);
}

class DemoVehicleFixture {
  final String id;
  final String name;
  final String assignedDriverId;
  final VehicleReadiness readiness;

  const DemoVehicleFixture({
    required this.id,
    required this.name,
    required this.assignedDriverId,
    this.readiness = VehicleReadiness.ready,
  });
}

class DemoFleetFixtures {
  static final List<DriverSession> drivers = List.unmodifiable(
    DriverSessions.available,
  );

  static final List<DemoVehicleFixture> vehicles = List.unmodifiable([
    for (final session in drivers)
      DemoVehicleFixture(
        id: session.profile.ambulancePlate,
        name: session.profile.assignedAmbulance,
        assignedDriverId: session.id,
      ),
  ]);

  static DemoVehicleFixture? vehicleById(String id) {
    for (final vehicle in vehicles) {
      if (vehicle.id == id) return vehicle;
    }
    return null;
  }

  static DriverSession? driverById(String id) {
    for (final driver in drivers) {
      if (driver.id == id) return driver;
    }
    return null;
  }
}

Assignment _assignment({
  required String id,
  required String bookingRef,
  required String pickupName,
  required String pickupAddress,
  required double pickupLatitude,
  required double pickupLongitude,
  required String destinationName,
  required String destinationAddress,
  required double destinationLatitude,
  required double destinationLongitude,
  required String priority,
  String serviceType = 'Inter-facility transfer',
  RehabilitationConnectionStatus rehabilitationConnection =
      RehabilitationConnectionStatus.notApplicable,
  RehabilitationCentreResponse rehabilitationCentreResponse =
      RehabilitationCentreResponse.notApplicable,
  RehabilitationConfirmationStatus rehabilitationConfirmation =
      RehabilitationConfirmationStatus.notApplicable,
}) => Assignment(
  id: id,
  bookingRef: bookingRef,
  priority: priority,
  serviceType: serviceType,
  pickup: LocationPoint(
    name: pickupName,
    address: pickupAddress,
    lat: pickupLatitude,
    lng: pickupLongitude,
  ),
  destination: LocationPoint(
    name: destinationName,
    address: destinationAddress,
    lat: destinationLatitude,
    lng: destinationLongitude,
  ),
  rehabilitationConnection: rehabilitationConnection,
  rehabilitationCentreResponse: rehabilitationCentreResponse,
  rehabilitationConfirmation: rehabilitationConfirmation,
  vehicleReadiness: VehicleReadiness.ready,
);


/// The test fleet's assignments, keyed by driver session id.
LocalAssignmentRepository seededAssignmentRepository() => LocalAssignmentRepository.withAssignments({
      for (final session in DriverSessions.available)
        session.id: [
          for (final assignment in session.assignments)
            assignment.copyWith(
              assignedDriverId: session.id,
              allocatedVehicleId: session.profile.ambulancePlate,
              allocatedVehicleName: session.profile.assignedAmbulance,
              allocatedCrewName: session.profile.primaryCrewPartner,
            ),
        ],
    });
