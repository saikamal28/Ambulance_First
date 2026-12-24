/// Screens never show database UUIDs: a readable code (AF-DRV-001, AF-2026-000006) is shown as it is,
/// a UUID is hidden (empty string) so the caller can show a name or nothing instead.
final RegExp _uuid = RegExp(r'[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}');

bool afLooksLikeUuid(String? id) => id != null && _uuid.hasMatch(id.trim());

String afDisplayId(String? id) => id == null || afLooksLikeUuid(id) ? '' : id.trim();
