import 'package:flutter_test/flutter_test.dart';
import 'package:ambulance_first_unified/shared/af_slot_time.dart';

void main() {
  test('slot labels become ISO times in India time', () {
    expect(afSlotIso('2026-12-16', '10:00 AM'), '2026-12-16T10:00:00+05:30');
    expect(afSlotIso('2026-12-16', '12:30 PM'), '2026-12-16T12:30:00+05:30');
    expect(afSlotIso('2026-12-16', '12:00 AM'), '2026-12-16T00:00:00+05:30');
    expect(afSlotIso('2026-12-16', '7 pm'), '2026-12-16T19:00:00+05:30');
  });
  test('windows and labels are not times', () {
    expect(afSlotIso('2026-12-16', 'Morning (8 AM – 12 PM)'), isNull);
    expect(afSlotIso('Dec 16', '10:00 AM'), isNull);
    expect(afIsIsoDateTime('Dec 16 at 10:00 AM'), isFalse);
    expect(afIsIsoDateTime('2026-12-16T10:00:00+05:30'), isTrue);
  });
}
