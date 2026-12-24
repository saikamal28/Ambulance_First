import 'package:flutter/material.dart';

import '../auth/af_api.dart';
import 'af_app_data.dart';

/// "Collect payment" for the crew or the clinician at the door: shows what the customer still owes (from the
/// server) and records cash, UPI or card received. The customer and Operations see it at once.
class CollectPaymentCard extends StatefulWidget {
  const CollectPaymentCard({super.key, required this.bookingId, this.accent = const Color(0xFF0F766E)});

  final String bookingId;
  final Color accent;

  @override
  State<CollectPaymentCard> createState() => _CollectPaymentCardState();
}

class _CollectPaymentCardState extends State<CollectPaymentCard> {
  Map<String, dynamic>? _data;
  String? _error;
  bool _busy = false;
  String _method = 'cash';
  final _amount = TextEditingController();
  final _reference = TextEditingController();

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _amount.dispose();
    _reference.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (!AfApi.configured) return;
    try {
      final d = await AfAppData.bookingPayments(widget.bookingId);
      if (!mounted) return;
      setState(() {
        _data = d;
        _error = null;
        final due = d['due'] as num?;
        if (_amount.text.isEmpty && due != null && due > 0) _amount.text = _fmt(due);
      });
    } on AfApiException catch (e) {
      if (mounted) setState(() => _error = e.status == 404 ? null : e.message);
    } catch (_) {
      if (mounted) setState(() => _error = 'Could not load the amount due.');
    }
  }

  static String _fmt(num v) => v == v.roundToDouble() ? v.toInt().toString() : v.toStringAsFixed(2);

  Future<void> _record() async {
    final amount = num.tryParse(_amount.text.trim());
    if (amount == null || amount <= 0) {
      setState(() => _error = 'Enter the amount you received.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final d = await AfAppData.recordPayment(widget.bookingId,
          amount: amount, method: _method, reference: _method == 'cash' ? null : _reference.text);
      if (!mounted) return;
      setState(() {
        _data = d;
        _amount.clear();
        _reference.clear();
      });
      ScaffoldMessenger.maybeOf(context)?.showSnackBar(
        SnackBar(content: Text('₹${_fmt(amount)} recorded. The customer gets a receipt.')),
      );
    } on AfApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } catch (e) {
      if (mounted) setState(() => _error = 'Could not record the payment: $e');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _data;
    if (d == null && _error == null) return const SizedBox.shrink();
    final total = d?['total'] as num?;
    final paid = (d?['paid'] as num?) ?? 0;
    final due = d?['due'] as num?;
    final settled = total != null && (due ?? 0) <= 0;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 16),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: const Color(0xFFE2E8F0)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(Icons.payments_outlined, color: widget.accent),
              const SizedBox(width: 8),
              const Expanded(
                child: Text('Collect payment', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
              ),
              IconButton(onPressed: _busy ? null : _load, icon: const Icon(Icons.refresh, size: 20), tooltip: 'Refresh'),
            ],
          ),
          if (total == null)
            const Text('No accepted quote or visit fee yet, so there is nothing to collect.',
                style: TextStyle(fontSize: 12.5, color: Color(0xFF64748B)))
          else ...[
            Text(
              settled ? 'Paid in full (₹${_fmt(paid)})' : 'Due now: ₹${_fmt(due ?? 0)}  ·  total ₹${_fmt(total)}, paid ₹${_fmt(paid)}',
              style: TextStyle(fontSize: 13.5, fontWeight: FontWeight.w700, color: settled ? const Color(0xFF15803D) : null),
            ),
            if (!settled) ...[
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                children: [
                  for (final m in const [('cash', 'Cash'), ('upi', 'UPI'), ('card', 'Card')])
                    ChoiceChip(
                      label: Text(m.$2),
                      selected: _method == m.$1,
                      onSelected: _busy ? null : (_) => setState(() => _method = m.$1),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              TextField(
                controller: _amount,
                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                decoration: const InputDecoration(labelText: 'Amount received (₹)', border: OutlineInputBorder(), isDense: true),
              ),
              if (_method != 'cash') ...[
                const SizedBox(height: 10),
                TextField(
                  controller: _reference,
                  decoration: const InputDecoration(
                      labelText: 'UPI / card slip reference', border: OutlineInputBorder(), isDense: true),
                ),
              ],
              const SizedBox(height: 10),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: _busy ? null : _record,
                  style: FilledButton.styleFrom(backgroundColor: widget.accent),
                  child: Text(_busy ? 'Recording…' : 'Record payment received'),
                ),
              ),
            ],
          ],
          if (_error != null) ...[
            const SizedBox(height: 8),
            Text(_error!, style: const TextStyle(fontSize: 12, color: Color(0xFFB91C1C))),
          ],
        ],
      ),
    );
  }
}
