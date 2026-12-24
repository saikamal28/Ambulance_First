import '../auth/af_api.dart';

/// Typed-free helpers for the app-data endpoints (backend/app/routers/app_data.py).
///
/// Every call returns what the server has. When the server has nothing, lists are empty and
/// counts are 0: the apps never fill in sample data.
class AfAppData {
  AfAppData._();

  static List<Map<String, dynamic>> _list(Map<String, dynamic> res, String key) =>
      [for (final x in (res[key] as List? ?? const [])) Map<String, dynamic>.from(x as Map)];

  static Future<List<Map<String, dynamic>>> _get(String path, String key) async {
    if (!AfApi.configured) return const [];
    return _list(await AfApi.authed('GET', path), key);
  }

  // ---------------------------------------------------------------- public
  /// Operations contact and the live rate card. Works before sign-in.
  static Future<Map<String, dynamic>> publicConfig() async {
    if (!AfApi.configured) return const {};
    return AfApi.authed('GET', '/api/v1/public/config');
  }

  // ---------------------------------------------------------------- customer
  static Future<Map<String, dynamic>> customerProfile() => AfApi.authed('GET', '/api/v1/me/customer-profile');
  static Future<Map<String, dynamic>> saveCustomerProfile(Map<String, dynamic> body) =>
      AfApi.authed('PUT', '/api/v1/me/customer-profile', body: body);
  static Future<Map<String, dynamic>> updateMe({String? name, String? phone}) => AfApi.authed('PUT', '/api/v1/auth/me',
      body: {if (name != null && name.trim().isNotEmpty) 'name': name.trim(), if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim()});

  /// Display and alert settings, stored with the account.
  static Future<void> savePreference(String name, bool value) => AfApi.authed('PUT', '/api/v1/auth/me', body: {name: value});

  static Future<List<Map<String, dynamic>>> addresses() => _get('/api/v1/me/addresses', 'addresses');
  static Future<Map<String, dynamic>> addAddress(Map<String, dynamic> body) =>
      AfApi.authed('POST', '/api/v1/me/addresses', body: body);
  static Future<void> deleteAddress(String id) => AfApi.authed('DELETE', '/api/v1/me/addresses/$id');

  /// People the customer saved to book for: {patients, hidden, saved}. `saved` is false until stored once.
  static Future<Map<String, dynamic>> savedPatients() => AfApi.authed('GET', '/api/v1/me/patients');
  static Future<Map<String, dynamic>> savePatients(List<Map<String, dynamic>> patients, List<String> hidden) =>
      AfApi.authed('PUT', '/api/v1/me/patients', body: {'patients': patients, 'hidden': hidden});

  static Future<List<Map<String, dynamic>>> supportTickets() => _get('/api/v1/me/support-tickets', 'tickets');
  static Future<Map<String, dynamic>> openTicket(Map<String, dynamic> body) =>
      AfApi.authed('POST', '/api/v1/me/support-tickets', body: body);

  static Future<Map<String, dynamic>> replyToTicket(String id, String message) =>
      AfApi.authed('POST', '/api/v1/me/support-tickets/$id/messages', body: {'message': message});

  /// Deletes the account (customer) or sends a deletion request (driver, provider). Returns {status, message}.
  static Future<Map<String, dynamic>> deleteAccount(String password, {String? reason}) =>
      AfApi.authed('POST', '/api/v1/me/delete-account', body: {
        'password': password,
        'confirm': 'DELETE',
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      });

  /// Everything the server holds about the signed-in person.
  static Future<Map<String, dynamic>> exportMyData() => AfApi.authed('GET', '/api/v1/me/export');

  static Future<List<Map<String, dynamic>>> payments() => _get('/api/v1/me/payments', 'payments');
  static Future<List<Map<String, dynamic>>> invoices() => _get('/api/v1/me/invoices', 'invoices');

  static Future<List<Map<String, dynamic>>> notifications() => _get('/api/v1/notifications', 'notifications');
  static Future<void> markNotificationRead(String id) => AfApi.authed('PUT', '/api/v1/notifications/$id/read');
  static Future<void> markAllNotificationsRead() => AfApi.authed('PUT', '/api/v1/notifications/read-all');

  // ---------------------------------------------------------------- catalogue
  static Future<List<Map<String, dynamic>>> directoryProviders() => _get('/api/v1/directory', 'providers');
  static Future<List<Map<String, dynamic>>> homeCareServices() => _get('/api/v1/catalog/home-care-services', 'services');
  static Future<List<Map<String, dynamic>>> rehabCentres() => _get('/api/v1/catalog/rehab-centres', 'centres');
  /// Verified doctors and nurses with home-visit times (works before sign-in).
  static Future<List<Map<String, dynamic>>> homeClinicians() => _get('/api/v1/public/home-clinicians', 'clinicians');
  /// The signed-in doctor's or nurse's weekly home-visit hours.
  static Future<Map<String, dynamic>> myVisitHours() => AfApi.authed('GET', '/api/v1/providers/me/visit-hours');
  static Future<Map<String, dynamic>> saveVisitHours(Map<String, dynamic> body) =>
      AfApi.authed('PUT', '/api/v1/providers/me/visit-hours', body: body);

  // ---------------------------------------------------------------- driver and provider
  static Future<Map<String, dynamic>> driverMe() => AfApi.authed('GET', '/api/v1/drivers/me');
  static Future<Map<String, dynamic>> providerMe() => AfApi.authed('GET', '/api/v1/providers/me');

  // ---------------------------------------------------------------- driver: SOS, checks, audits
  /// Alerts every operator and supervisor at once. Location falls back to the last GPS fix on the server.
  static Future<Map<String, dynamic>> raiseSos({double? lat, double? lng, String? note, String? bookingId}) =>
      AfApi.authed('POST', '/api/v1/drivers/me/sos', body: {
        if (lat != null) 'lat': lat,
        if (lng != null) 'lng': lng,
        if (note != null && note.trim().isNotEmpty) 'note': note.trim(),
        if (bookingId != null && bookingId.isNotEmpty) 'bookingId': bookingId,
      });

  /// The driver's latest alert that is not resolved yet, or null.
  static Future<Map<String, dynamic>?> mySos() async {
    if (!AfApi.configured) return null;
    final res = await AfApi.authed('GET', '/api/v1/drivers/me/sos');
    final sos = res['sos'];
    return sos is Map ? Map<String, dynamic>.from(sos) : null;
  }

  static Future<Map<String, dynamic>> submitVehicleCheck(List<Map<String, dynamic>> items, {String? remarks}) =>
      AfApi.authed('POST', '/api/v1/drivers/me/vehicle-checks',
          body: {'items': items, if (remarks != null && remarks.trim().isNotEmpty) 'remarks': remarks.trim()});

  static Future<Map<String, dynamic>> submitMedicineAudit(List<Map<String, dynamic>> items,
          {String? remarks, String? startedAt, String? catalogueVersion}) =>
      AfApi.authed('POST', '/api/v1/drivers/me/medicine-audits', body: {
        'items': items,
        if (remarks != null && remarks.trim().isNotEmpty) 'remarks': remarks.trim(),
        if (startedAt != null) 'startedAt': startedAt,
        if (catalogueVersion != null) 'catalogueVersion': catalogueVersion,
      });

  /// Latest vehicle check and medicine audit this driver submitted ({vehicleCheck, medicineAudit}).
  static Future<Map<String, dynamic>> myReports() => AfApi.authed('GET', '/api/v1/drivers/me/reports');

  // ---------------------------------------------------------------- provider actions
  static Future<Map<String, dynamic>> proposeReschedule(String bookingId, String visitSlot, {String? visitDate, String? reason}) =>
      AfApi.authed('POST', '/api/v1/bookings/$bookingId/reschedule', body: {
        'visitSlot': visitSlot,
        if (visitDate != null) 'visitDate': visitDate,
        if (reason != null && reason.trim().isNotEmpty) 'reason': reason.trim(),
      });

  /// The provider's proposed new time waiting for the customer, or null.
  static Future<Map<String, dynamic>?> rescheduleProposal(String bookingId) async {
    final res = await AfApi.authed('GET', '/api/v1/bookings/$bookingId/reschedule');
    final p = res['proposal'];
    return p is Map ? Map<String, dynamic>.from(p) : null;
  }

  static Future<Map<String, dynamic>> answerReschedule(String bookingId, {required bool accept}) =>
      AfApi.authed('POST', '/api/v1/bookings/$bookingId/reschedule/answer', body: {'accept': accept});

  /// A doctor cancels a home visit. The server refuses inside 2 hours of the start (TOO_LATE_TO_CANCEL).
  static Future<Map<String, dynamic>> providerCancel(String bookingId, String reason) =>
      AfApi.authed('POST', '/api/v1/bookings/$bookingId/provider-cancel', body: {'reason': reason});

  static Future<List<Map<String, dynamic>>> team() => _get('/api/v1/providers/me/team', 'members');

  // ---------------------------------------------------------------- payments
  /// {total, paid, due, onlineAvailable, payments[]} for one booking.
  static Future<Map<String, dynamic>> bookingPayments(String bookingId) =>
      AfApi.authed('GET', '/api/v1/bookings/$bookingId/payments');

  /// The driver or clinician records money taken at the door (cash, UPI or card) on their own booking.
  static Future<Map<String, dynamic>> recordPayment(String bookingId,
          {required num amount, required String method, String? reference}) =>
      AfApi.authed('POST', '/api/v1/bookings/$bookingId/payments', body: {
        'amount': amount,
        'method': method,
        if (reference != null && reference.trim().isNotEmpty) 'reference': reference.trim(),
      });

  /// The provider's completed visits, their share of each and payouts received ({earnings, payouts, totalDue, totalPaid}).
  static Future<Map<String, dynamic>> myPayouts() => AfApi.authed('GET', '/api/v1/providers/me/payouts');

  /// A Razorpay payment link for what is still due ({linkUrl, ...}). 503 when online payment is off.
  static Future<Map<String, dynamic>> paymentLink(String bookingId) =>
      AfApi.authed('POST', '/api/v1/bookings/$bookingId/payment-link', body: const {});
}

/// "12 Dec 2026, 4:30 PM" in the device's local time, or '' for null.
String afDisplayTime(String? iso) {
  if (iso == null || iso.isEmpty) return '';
  final t = DateTime.tryParse(iso)?.toLocal();
  if (t == null) return iso;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  final h = t.hour % 12 == 0 ? 12 : t.hour % 12;
  final m = t.minute.toString().padLeft(2, '0');
  return '${t.day} ${months[t.month - 1]} ${t.year}, $h:$m ${t.hour < 12 ? 'AM' : 'PM'}';
}

/// Whole rupees from a JSON number (null means 0).
int afRupees(Object? v) => v is num ? v.round() : (num.tryParse('${v ?? ''}')?.round() ?? 0);

const _weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const _monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// The current Monday-to-Sunday week as (weekday, day of month, yyyy-mm-dd).
List<(String, String, String)> afCurrentWeek([DateTime? now]) {
  final today = now ?? DateTime.now();
  final monday = DateTime(today.year, today.month, today.day).subtract(Duration(days: today.weekday - 1));
  return [
    for (var i = 0; i < 7; i++)
      () {
        final d = monday.add(Duration(days: i));
        return (_weekdays[i], '${d.day}', d.toIso8601String().split('T').first);
      }(),
  ];
}

/// Time-slot choices on the next [days] days, e.g. "Thu 6 Nov · 10:00 AM – 11:00 AM IST".
List<String> afUpcomingSlots({int days = 3, List<String> windows = const ['10:00 AM – 11:00 AM', '02:00 PM – 03:00 PM', '11:00 AM – 12:00 PM']}) {
  final today = DateTime.now();
  return [
    for (var i = 0; i < days; i++)
      () {
        final d = DateTime(today.year, today.month, today.day).add(Duration(days: i + 1));
        return '${_weekdays[d.weekday - 1]} ${d.day} ${_monthNames[d.month - 1]} · ${windows[i % windows.length]} IST';
      }(),
  ];
}
