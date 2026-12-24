import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../auth/af_api.dart';
import '../../../shared/af_app_data.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';

/// A doctor or nurse sets the hours they take home visits. Customers see free times from these hours in the
/// Home Services booking, once Ambulance First has verified the clinician.
class VisitHoursScreen extends StatefulWidget {
  const VisitHoursScreen({super.key});

  @override
  State<VisitHoursScreen> createState() => _VisitHoursScreenState();
}

const _days = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const _dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

class _Day {
  bool on = false;
  TimeOfDay start = const TimeOfDay(hour: 9, minute: 0);
  TimeOfDay end = const TimeOfDay(hour: 17, minute: 0);
}

String _hhmm(TimeOfDay t) => '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}';

TimeOfDay _parse(String v) {
  final p = v.split(':');
  return TimeOfDay(hour: int.parse(p[0]) % 24, minute: int.parse(p[1]));
}

class _VisitHoursScreenState extends State<VisitHoursScreen> {
  final _week = [for (var i = 0; i < 7; i++) _Day()];
  int _slotMinutes = 60;
  final _feeCtrl = TextEditingController();
  final _extraCtrl = TextEditingController();
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _status; // why customers can or cannot see them

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _feeCtrl.dispose();
    _extraCtrl.dispose();
    super.dispose();
  }

  void _apply(Map<String, dynamic> r) {
    _slotMinutes = (r['slotMinutes'] as num?)?.toInt() ?? 60;
    final fee = (r['feeRupees'] as num?)?.toInt();
    _feeCtrl.text = fee == null ? '' : '$fee';
    final extra = (r['extraHourRupees'] as num?)?.toInt();
    _extraCtrl.text = extra == null ? '' : '$extra';
    final days = (r['days'] as Map?) ?? const {};
    for (var i = 0; i < 7; i++) {
      final list = days[_days[i]] as List?;
      final d = _week[i];
      d.on = list != null && list.isNotEmpty;
      if (d.on) {
        final w = Map<String, dynamic>.from(list!.first as Map);
        d.start = _parse('${w['start']}');
        d.end = _parse('${w['end']}');
      }
    }
    _status = r['visibleToCustomers'] == true
        ? 'Customers can book you in these hours.'
        : '${r['reason'] ?? 'Customers cannot see you yet.'}';
  }

  Future<void> _load() async {
    try {
      final r = await AfAppData.myVisitHours();
      if (!mounted) return;
      setState(() => _apply(r));
    } on AfApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _save() async {
    setState(() {
      _saving = true;
      _error = null;
    });
    try {
      final fee = int.tryParse(_feeCtrl.text.trim());
      final extra = int.tryParse(_extraCtrl.text.trim());
      if ((_feeCtrl.text.trim().isNotEmpty && (fee == null || fee < 0)) ||
          (_extraCtrl.text.trim().isNotEmpty && (extra == null || extra < 0))) {
        setState(() {
          _saving = false;
          _error = 'Enter fares as whole numbers of rupees.';
        });
        return;
      }
      final r = await AfAppData.saveVisitHours({
        'slotMinutes': _slotMinutes,
        'feeRupees': fee,
        'extraHourRupees': extra,
        'days': {
          for (var i = 0; i < 7; i++)
            if (_week[i].on) _days[i]: [{'start': _hhmm(_week[i].start), 'end': _hhmm(_week[i].end)}],
        },
      });
      if (!mounted) return;
      setState(() => _apply(r));
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Home visit hours saved')));
    } on AfApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _pick(int i, bool start) async {
    final d = _week[i];
    final t = await showTimePicker(context: context, initialTime: start ? d.start : d.end);
    if (t == null) return;
    setState(() => start ? d.start = t : d.end = t);
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: AppColors.app,
      appBar: AppBar(title: const Text('Home visit hours'), backgroundColor: AppColors.app),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                if (_status != null)
                  AppCard(
                    child: Row(children: [
                      const Icon(LucideIcons.info, size: 18, color: AppColors.ink),
                      const SizedBox(width: 10),
                      Expanded(child: Text(_status!, style: const TextStyle(color: AppColors.ink, height: 1.4))),
                    ]),
                  ),
                const SizedBox(height: 12),
                AppCard(
                  child: Column(
                    children: [
                      for (var i = 0; i < 7; i++) ...[
                        Row(children: [
                          Expanded(child: Text(_dayNames[i], style: const TextStyle(fontWeight: FontWeight.w700))),
                          if (_week[i].on) ...[
                            TextButton(onPressed: () => _pick(i, true), child: Text(_week[i].start.format(context))),
                            const Text('to'),
                            TextButton(onPressed: () => _pick(i, false), child: Text(_week[i].end.format(context))),
                          ],
                          Switch(
                            key: Key('day-${_days[i]}'),
                            value: _week[i].on,
                            onChanged: (v) => setState(() => _week[i].on = v),
                          ),
                        ]),
                        if (i < 6) const Divider(height: 1),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 12),
                AppCard(
                  child: Row(children: [
                    const Expanded(child: Text('Length of each visit')),
                    DropdownButton<int>(
                      value: _slotMinutes,
                      items: const [30, 45, 60, 90, 120]
                          .map((m) => DropdownMenuItem(value: m, child: Text('$m min')))
                          .toList(),
                      onChanged: (v) => setState(() => _slotMinutes = v ?? 60),
                    ),
                  ]),
                ),
                const SizedBox(height: 12),
                AppCard(
                  child: Column(children: [
                    TextField(
                      controller: _feeCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Estimated fare, first hour (₹)',
                        helperText: 'You are paid per visit. Customers see your fare and can compare before booking.',
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _extraCtrl,
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(
                        labelText: 'Each extra hour (₹)',
                        helperText: 'Leave empty for half the first-hour fare.',
                      ),
                    ),
                  ]),
                ),
                if (_error != null) ...[
                  const SizedBox(height: 12),
                  Text(_error!, style: const TextStyle(color: AppColors.brick)),
                ],
                const SizedBox(height: 20),
                PrimaryButton(label: _saving ? 'Saving…' : 'Save hours', enabled: !_saving, onPressed: _save),
              ],
            ),
    );
  }
}
