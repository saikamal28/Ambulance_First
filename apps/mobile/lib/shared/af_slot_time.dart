/// Turns a visit slot the customer picked into the ISO 8601 time the server stores.
///
/// [dateId] is `yyyy-MM-dd`, [slot] a label such as `10:00 AM` or `2 PM`. Home visits are booked
/// in India time, so the result carries +05:30. Returns null when [slot] is not a clock time
/// (for example a window such as "Morning (8 AM – 12 PM)").
String? afSlotIso(String dateId, String slot) {
  if (!RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(dateId)) return null;
  final m = RegExp(r'^\s*(\d{1,2})(?::(\d{2}))?\s*([AaPp][Mm])\s*$').firstMatch(slot);
  if (m == null) return null;
  var hour = int.parse(m.group(1)!) % 12;
  final minute = int.parse(m.group(2) ?? '0');
  if (hour > 23 || minute > 59) return null;
  if (m.group(3)!.toLowerCase() == 'pm') hour += 12;
  String two(int v) => v.toString().padLeft(2, '0');
  return '${dateId}T${two(hour)}:${two(minute)}:00+05:30';
}

/// True when [v] is a date-time the server can read (ISO 8601).
bool afIsIsoDateTime(String? v) => v != null && DateTime.tryParse(v) != null;

