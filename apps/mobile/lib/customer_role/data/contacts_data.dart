import 'package:url_launcher/url_launcher.dart';

import '../models/service_catalog_models.dart';

const ContactInfo kEmergencyContact = ContactInfo(
  id: 'emergency-national',
  label: 'National Emergency Services',
  phone: '112',
  phoneTel: '112',
  verified: true,
  verificationNotice: 'National Emergency Dispatch (India)',
  description: 'For acute life-threatening situations like cardiac arrest or severe trauma.',
);

/// The Operations desk, from the server setting contact.operations (Admin > Settings).
/// The phone is empty until it loads, or if Admin has not set it.
ContactInfo kOperationsContact = const ContactInfo(
  id: 'operations-desk',
  label: 'Ambulance First Operations Desk',
  phone: '',
  phoneTel: '',
  verified: true,
  verificationNotice: 'Operations Desk',
  description: 'Central operations desk for request review, transport quotes, and care coordination.',
);

/// The Operations phone for display, with a plain note while Admin has not set one.
String get operationsPhoneText =>
    kOperationsContact.phone.isEmpty ? '(number not set yet)' : kOperationsContact.phone;

/// Opens the phone dialler. Returns a message to show when it cannot, or null.
Future<String?> dialNumber(String phone) async {
  final tel = phone.replaceAll(RegExp(r'[^\d+]'), '');
  if (tel.isEmpty) return 'The Operations phone number has not been set yet.';
  try {
    if (await launchUrl(Uri(scheme: 'tel', path: tel))) return null;
  } catch (_) {}
  return 'Could not open the dialler. Please call $phone.';
}
