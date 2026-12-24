/** Screens never show database UUIDs. A readable code (AF-DRV-001, AF-2026-000006) is shown as it is. */
/** Any database UUID, alone or inside an id such as exc-<uuid>. */
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

export const looksLikeUuid = (id?: string | null): boolean => Boolean(id && UUID.test(id.trim()));

/** The id itself when it is readable; otherwise `fallback` (default: an empty string, i.e. show nothing). */
export const displayId = (id?: string | null, fallback = ''): string =>
  !id || looksLikeUuid(id) ? fallback : id.trim();
