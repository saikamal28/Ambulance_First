import '../models/booking.dart';
import '../models/service_catalog_models.dart';

/// Verified home-care clinicians and rehab centres, loaded from the API by [loadCareCatalogue].
/// Empty until then, and empty if none are registered.
final List<CareProvider> kAllProviders = [];

List<CareProvider> get kVerifiedHomeDoctors => kAllProviders
    .where((p) => p.category == ProviderCategory.doctorVisit && p.homeVisits && p.verified)
    .toList();

class ProviderCategoryOption {
  final ProviderCategory id;
  final String label;
  const ProviderCategoryOption({required this.id, required this.label});
}

const List<ProviderCategoryOption> kProviderCategories = [
  ProviderCategoryOption(id: ProviderCategory.all, label: 'All Providers'),
  ProviderCategoryOption(id: ProviderCategory.doctorVisit, label: 'Doctors'),
  ProviderCategoryOption(id: ProviderCategory.nursing, label: 'Nurses (RN / GNM)'),
  ProviderCategoryOption(id: ProviderCategory.elderCare, label: 'Elder Care & Attendants'),
  ProviderCategoryOption(id: ProviderCategory.physiotherapy, label: 'Physiotherapists'),
  ProviderCategoryOption(id: ProviderCategory.speechTherapy, label: 'Speech & Voice'),
  ProviderCategoryOption(id: ProviderCategory.rehab, label: 'Rehab Centres'),
];

CareProvider? getProviderById(String id) {
  for (final p in kAllProviders) {
    if (p.id == id) return p;
  }
  return null;
}

List<AvailableDate> getNext7Days() {
  const weekdaysShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const weekdaysFull = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
  ];
  const monthsShort = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  final base = DateTime.now();
  final List<AvailableDate> days = [];
  for (int i = 0; i < 7; i++) {
    final d = base.add(Duration(days: i));
    final yyyy = d.year.toString();
    final mm = d.month.toString().padLeft(2, '0');
    final dd = d.day.toString().padLeft(2, '0');
    final dateId = '$yyyy-$mm-$dd';
    final dayName = i == 0
        ? 'Today'
        : (i == 1 ? 'Tomorrow' : weekdaysShort[d.weekday - 1]);
    final monthStr = monthsShort[d.month - 1];
    final dateLabel = '$monthStr ${d.day}';
    final fullDateText =
        '${weekdaysFull[d.weekday - 1]}, ${d.day} $monthStr ${d.year}';
    days.add(AvailableDate(
      dateId: dateId,
      dayName: dayName,
      dateLabel: dateLabel,
      fullDateText: fullDateText,
      dayIndex: i,
    ));
  }
  return days;
}

int parseSlotToMinutes(String slot) {
  final trimmed = slot.trim().toUpperCase();
  final match = RegExp(r'^(\d{1,2}):(\d{2})\s*(AM|PM)$').firstMatch(trimmed);
  if (match == null) return 9999;
  int hours = int.parse(match.group(1)!);
  final minutes = int.parse(match.group(2)!);
  final ampm = match.group(3)!;
  if (ampm == 'PM' && hours < 12) hours += 12;
  if (ampm == 'AM' && hours == 12) hours = 0;
  return hours * 60 + minutes;
}

List<String> getDoctorSlotsForDate(
  CareProvider doctor,
  int dayIndex, {
  String? dateId,
}) {
  final slots = doctor.homeVisitSlots;
  if (slots == null) return [];
  if (dateId != null && slots.containsKey(dateId)) {
    return slots[dateId]!;
  }
  final key = 'day-$dayIndex';
  if (slots.containsKey(key)) return slots[key]!;
  final raw = '$dayIndex';
  if (slots.containsKey(raw)) return slots[raw]!;
  return [];
}
