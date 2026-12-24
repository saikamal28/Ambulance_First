import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';
import '../models/models.dart';

/// The signed-in driver: who they are and the assignments the app started with.
class DriverSession {
  final String id;
  final DriverProfile profile;
  final List<Assignment> assignments;

  DriverSession({
    required this.id,
    required this.profile,
    required List<Assignment> assignments,
  }) : assignments = List.unmodifiable(assignments);
}

/// Profile shown before /drivers/me answers: only what the sign-in told us.
DriverProfile driverProfileFromSignIn({required String driverId, required String name}) => DriverProfile(
      name: name,
      driverId: driverId,
      title: 'Ambulance driver',
      avatarUrl: '',
      licenceNumber: '',
      licenceExpiry: '',
      yearsExperience: 0,
      assignedAmbulance: 'No vehicle assigned',
      ambulancePlate: '',
      primaryCrewPartner: 'Assigned by Operations per trip',
      completedTripsCount: 0,
      ratingSummary: RatingSummary(),
    );

/// The driver's own record from the API (GET /api/v1/drivers/me). Throws AfApiException on failure.
Future<DriverProfile> loadDriverProfile(DriverProfile current) async {
  final r = await AfAppData.driverMe();
  final v = r['vehicle'] is Map ? Map<String, dynamic>.from(r['vehicle'] as Map) : null;
  final joined = DateTime.tryParse('${r['joinedAt'] ?? ''}');
  return DriverProfile(
    name: '${r['name'] ?? current.name}',
    driverId: '${r['id'] ?? current.driverId}',
    title: (r['providerName'] ?? '') == '' ? 'Ambulance driver' : 'Ambulance driver, ${r['providerName']}',
    avatarUrl: '',
    licenceNumber: '${r['licenceNumber'] ?? ''}',
    licenceExpiry: afDisplayTime(r['licenceExpiry'] as String?).split(',').first,
    yearsExperience: joined == null ? 0 : DateTime.now().difference(joined).inDays ~/ 365,
    assignedAmbulance: v == null
        ? 'No vehicle assigned'
        : [v['name'], v['tier']].where((x) => (x ?? '').toString().isNotEmpty).join(' · '),
    ambulancePlate: '${v?['registrationNumber'] ?? ''}',
    primaryCrewPartner: 'Assigned by Operations per trip',
    completedTripsCount: (r['completedTrips'] as num?)?.toInt() ?? 0,
    ratingSummary: RatingSummary(
      averageRating: (r['averageRating'] as num?)?.toDouble() ?? 0,
      totalTrips: (r['completedTrips'] as num?)?.toInt() ?? 0,
      totalAssignments: (r['totalAssignments'] as num?)?.toInt() ?? 0,
      acceptanceRate: (r['acceptanceRate'] as num?)?.toDouble() ?? 0,
    ),
    phone: '${r['phone'] ?? ''}',
    email: '${r['email'] ?? ''}',
    providerName: '${r['providerName'] ?? ''}',
    verification: '${r['verification'] ?? ''}',
    joinedOn: afDisplayTime(r['joinedAt'] as String?).split(',').first,
    vehicleBase: [v?['baseLocation'], v?['baseCity']].where((x) => (x ?? '').toString().isNotEmpty).join(', '),
  );
}

bool get driverApiConfigured => AfApi.configured;
