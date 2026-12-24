import '../../auth/af_api.dart';
import '../../auth/af_session.dart';
import '../../shared/af_app_data.dart';
import '../models/booking.dart';
import '../models/service_catalog_models.dart';
import 'contacts_data.dart';
import 'home_services_data.dart';
import 'providers_data.dart';
import 'rehab_data.dart';

/// Fills [kAllProviders], [kRehabCenters] and [kOperationsContact] from the API.
///
/// Only verified providers and published, verified centres come back. Nothing is invented:
/// a field the server does not have stays empty, and the lists stay empty when nobody is registered.
Future<void> loadCareCatalogue() async {
  // Doctors and nurses who visit homes: public, so a guest booking sees them too.
  final cliniciansLoading = AfAppData.homeClinicians().catchError(
      (Object _) => <Map<String, dynamic>>[], // keep going: the rest of the catalogue may still load
      test: (e) => e is AfApiException);
  if (AfSession.accessToken == null) {
    // A guest: only the public part (the rest needs a signed-in account).
    final clinicians = await cliniciansLoading;
    kAllProviders
      ..clear()
      ..addAll(clinicians.map(_clinician));
    return;
  }
  final results = await Future.wait([
    AfAppData.directoryProviders(),
    AfAppData.homeCareServices(),
    AfAppData.rehabCentres(),
    cliniciansLoading,
  ]);
  final providers = results[0];
  final services = results[1];
  final centres = results[2];
  final clinicians = results[3];

  final servicesByProvider = <String, List<Map<String, dynamic>>>{};
  for (final s in services) {
    servicesByProvider.putIfAbsent('${s['providerId']}', () => []).add(s);
  }

  final rehab = [for (final c in centres) _centre(c)];
  kRehabCenters
    ..clear()
    ..addAll(rehab);

  kAllProviders
    ..clear()
    ..addAll(clinicians.map(_clinician))
    ..addAll(rehab.map(_centreAsProvider))
    ..addAll([
      for (final p in providers)
        if ((p['group'] ?? '') != 'rehabilitation') _provider(p, servicesByProvider['${p['id']}'] ?? const []),
    ]);
}

/// Loads the Operations desk phone (works before sign-in).
Future<void> loadOperationsContact() async {
  final cfg = await AfAppData.publicConfig();
  final phone = (cfg['operationsPhone'] ?? '').toString().trim();
  final hours = (cfg['operationsHours'] ?? '').toString().trim();
  kOperationsContact = ContactInfo(
    id: 'operations-desk',
    label: 'Ambulance First Operations Desk',
    phone: phone,
    phoneTel: phone.replaceAll(RegExp(r'[^\d+]'), ''),
    verified: true,
    verificationNotice: hours.isEmpty ? 'Operations Desk' : 'Operations Desk, $hours',
    description: 'Central operations desk for request review, transport quotes, and care coordination.',
  );
}

String _s(Object? v) => (v ?? '').toString();

const _groupRole = {
  'doctor': 'Doctor',
  'nurse': 'Nurse',
  'lab': 'Lab technician',
  'attendant': 'Attendant & Caregiver',
  'dietitian': 'Dietitian',
  'equipment_delivery': 'Equipment & Medicines',
};

/// A verified Home Care provider (any of the six types) from /public/home-clinicians, with their fare. Their id is
/// the professional's id: the server routes a booking for them to their provider.
CareProvider _clinician(Map<String, dynamic> c) {
  final group = _s(c['group']).isEmpty ? (_s(c['type']) == 'doctor' ? 'doctor' : 'nurse') : _s(c['group']);
  final isDoctor = group == 'doctor';
  final role = _groupRole[group] ?? 'Home Care';
  final slots = <String, List<String>>{
    for (final e in (c['slots'] as Map? ?? const {}).entries) '${e.key}': [for (final s in e.value as List) '$s'],
  };
  final qual = [_s(c['qualification']), _s(c['specialization'])].where((e) => e.isNotEmpty).join(' • ');
  return CareProvider(
    id: _s(c['id']),
    name: _s(c['name']),
    providerType: ProviderType.independentClinician,
    category: isDoctor
        ? ProviderCategory.doctorVisit
        : group == 'attendant'
            ? ProviderCategory.elderCare
            : ProviderCategory.nursing,
    homeServiceCategories: [for (final cat in kHomeServicesCategories) if (cat.primaryProvider == group) cat.id],
    professionalRole: role,
    tagline: _s(c['specialization']).isEmpty ? role : _s(c['specialization']),
    qualificationOrType: qual.isEmpty ? role : qual,
    experienceYears: (c['yearsOfExperience'] as num?)?.toInt(),
    about: '',
    city: _s(c['city']),
    area: _s(c['city']),
    phone: '',
    phoneTel: '',
    verified: true,
    homeVisits: true,
    languages: const [],
    servicesOffered: const [],
    homeVisitSlots: slots,
    visitFee: ((c['firstHourRupees'] ?? c['feeRupees']) as num?)?.toInt(),
    extraHourFee: (c['extraHourRupees'] as num?)?.toInt(),
    homeCareGroup: group,
  );
}

ProviderCategory _category(String group) => switch (group) {
      'doctor' => ProviderCategory.doctorVisit,
      'nurse' => ProviderCategory.nursing,
      'attendant' || 'elder_care' => ProviderCategory.elderCare,
      'physiotherapist' || 'physiotherapy' => ProviderCategory.physiotherapy,
      'speech' => ProviderCategory.speechTherapy,
      'rehabilitation' => ProviderCategory.rehab,
      _ => ProviderCategory.nursing,
    };

CareProvider _provider(Map<String, dynamic> p, List<Map<String, dynamic>> services) {
  final phone = _s(p['phone']);
  return CareProvider(
    id: _s(p['id']),
    name: _s(p['name']),
    providerType: ProviderType.independentClinician,
    category: _category(_s(p['group'])),
    homeServiceCategories: [for (final s in services) _s(s['category'])].where((e) => e.isNotEmpty).toSet().toList(),
    tagline: _s(p['category']),
    qualificationOrType: _s(p['category']),
    about: '',
    city: _s(p['city']),
    area: _s(p['area']),
    phone: phone,
    phoneTel: phone.replaceAll(RegExp(r'[^\d+]'), ''),
    verified: true,
    homeVisits: true,
    languages: const [],
    servicesOffered: [for (final s in services) _s(s['name'])],
  );
}

RehabCenter _centre(Map<String, dynamic> c) {
  final phone = _s(c['phone']);
  final services = [for (final s in (c['services'] as List? ?? const [])) Map<String, dynamic>.from(s as Map)];
  return RehabCenter(
    id: _s(c['id']),
    city: _s(c['city']),
    name: _s(c['name']),
    tagline: '',
    about: '',
    area: _s(c['city']),
    address: _s(c['address']),
    pincode: _s(c['postalCode']),
    lat: (c['latitude'] as num?)?.toDouble(),
    lng: (c['longitude'] as num?)?.toDouble(),
    phone: phone,
    phoneTel: phone.replaceAll(RegExp(r'[^\d+]'), ''),
    email: c['email'] as String?,
    hours: const [],
    focusAreas: const [],
    rehabCategories: [for (final s in services) _s(s['category'])].where((e) => e.isNotEmpty).toSet().toList(),
    programmes: [
      for (final s in services) {'name': _s(s['name']), 'summary': _s(s['description'])},
    ],
    facilities: const [],
    languages: const [],
    homeVisits: false,
    doctorReferral: 'not_required',
    verified: true,
  );
}

CareProvider _centreAsProvider(RehabCenter rc) => CareProvider(
      id: rc.id,
      name: rc.name,
      providerType: ProviderType.organization,
      category: ProviderCategory.rehab,
      rehabCategories: rc.rehabCategories,
      professionalRole: 'Rehabilitation Centre',
      tagline: rc.tagline,
      qualificationOrType: 'Rehabilitation Centre',
      about: rc.about,
      city: rc.city,
      area: rc.area,
      address: rc.address,
      pincode: rc.pincode,
      phone: rc.phone,
      phoneTel: rc.phoneTel,
      email: rc.email,
      verified: rc.verified,
      homeVisits: rc.homeVisits,
      languages: rc.languages,
      servicesOffered: rc.programmes.map((p) => p['name'] ?? '').where((e) => e.isNotEmpty).toList(),
      facilities: rc.facilities,
      hours: rc.hours,
      doctorReferral: rc.doctorReferral,
    );
