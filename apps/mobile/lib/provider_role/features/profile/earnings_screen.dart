import 'package:flutter/material.dart';

import '../../../auth/af_api.dart';
import '../../../shared/af_app_data.dart';
import '../../core/theme/app_theme.dart';
import '../../core/widgets.dart';

/// The provider's completed visits, their share of each (home visits keep a 10% platform share, rehabilitation
/// none) and the payouts Ambulance First has sent. Everything comes from GET /api/v1/providers/me/payouts.
class EarningsScreen extends StatefulWidget {
  const EarningsScreen({super.key});

  @override
  State<EarningsScreen> createState() => _EarningsScreenState();
}

class _EarningsScreenState extends State<EarningsScreen> {
  Map<String, dynamic>? _data;
  String? _error;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final d = await AfAppData.myPayouts();
      if (mounted) setState(() => (_data = d, _error = null));
    } on AfApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (_) {
      if (mounted) setState(() => _error = 'Could not load your earnings. Pull down to try again.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  static String _inr(Object? v) {
    final n = v is num ? v : 0;
    return '₹${n == n.roundToDouble() ? n.toInt() : n.toStringAsFixed(2)}';
  }

  @override
  Widget build(BuildContext context) {
    final d = _data;
    final earnings = [for (final e in (d?['earnings'] as List? ?? const [])) Map<String, dynamic>.from(e as Map)];
    final payouts = [for (final p in (d?['payouts'] as List? ?? const [])) Map<String, dynamic>.from(p as Map)];
    return Scaffold(
      backgroundColor: AppColors.app,
      appBar: AppBar(title: const Text('Earnings & payouts'), backgroundColor: AppColors.app),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            if (_loading && d == null)
              const Padding(padding: EdgeInsets.all(32), child: Center(child: CircularProgressIndicator()))
            else if (_error != null)
              AppCard(child: Text(_error!))
            else ...[
              AppCard(
                child: Row(
                  children: [
                    Expanded(child: _Stat(label: 'Due to you', value: _inr(d?['totalDue']))),
                    Expanded(child: _Stat(label: 'Paid out', value: _inr(d?['totalPaid']))),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              const Text('Completed visits', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
              const SizedBox(height: 8),
              if (earnings.isEmpty)
                const AppCard(
                    child: Text('No completed visits with a fee yet. Your share appears here once a visit is completed.'))
              else
                for (final e in earnings)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AppCard(
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('${e['bookingReference']} · ${e['serviceName'] ?? ''}',
                                    style: const TextStyle(fontWeight: FontWeight.w700)),
                                Text(
                                  'Fee ${_inr(e['fee'])} · platform ${_inr(e['platformShare'])}'
                                  '${e['clinicianName'] != null ? ' · ${e['clinicianName']}' : ''}',
                                  style: const TextStyle(fontSize: 12, color: AppColors.muted),
                                ),
                              ],
                            ),
                          ),
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            children: [
                              Text(_inr(e['providerShare']), style: const TextStyle(fontWeight: FontWeight.w800)),
                              Text(
                                e['status'] == 'PAID' ? 'Paid ${e['paidOn'] ?? ''}' : 'Due',
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: e['status'] == 'PAID' ? const Color(0xFF15803D) : const Color(0xFFB45309),
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
              if (payouts.isNotEmpty) ...[
                const SizedBox(height: 14),
                const Text('Payouts received', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                const SizedBox(height: 8),
                for (final p in payouts)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: AppCard(
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              '${p['paidOn'] ?? ''} · ${(p['method'] ?? '').toString().replaceAll('_', ' ')} · ref ${p['reference'] ?? ''}\n'
                              '${(p['bookingReferences'] as List? ?? const []).join(', ')}',
                              style: const TextStyle(fontSize: 12.5),
                            ),
                          ),
                          Text(_inr(p['amount']), style: const TextStyle(fontWeight: FontWeight.w800)),
                        ],
                      ),
                    ),
                  ),
              ],
            ],
          ],
        ),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
          const SizedBox(height: 4),
          Text(value, style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
        ],
      );
}
