import 'dart:async';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../auth/af_api.dart';
import '../../shared/af_app_data.dart';
import '../services/driver_state.dart';
import '../theme/app_theme.dart';

final _uuid = RegExp(r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$');

/// The driver's emergency button: confirms, sends the alert to every operator and supervisor
/// (in the dashboard and by push), then shows whether Operations has acknowledged it.
Future<void> showSosDialog(BuildContext context) {
  return showDialog<void>(context: context, builder: (_) => const _SosDialog());
}

class _SosDialog extends StatefulWidget {
  const _SosDialog();
  @override
  State<_SosDialog> createState() => _SosDialogState();
}

class _SosDialogState extends State<_SosDialog> {
  final _note = TextEditingController();
  Map<String, dynamic>? _alert;
  bool _sending = false;
  bool _loading = true;
  String? _error;
  String? _opsPhone;
  Timer? _poll;

  @override
  void initState() {
    super.initState();
    _loadExisting();
  }

  Future<void> _loadExisting() async {
    try {
      final config = await AfAppData.publicConfig();
      final phone = config['operationsPhone'];
      if (phone is String && phone.trim().isNotEmpty) _opsPhone = phone.trim();
    } catch (_) {}
    try {
      _alert = await AfAppData.mySos();
      if (_alert != null) _startPolling();
    } catch (_) {}
    if (mounted) setState(() => _loading = false);
  }

  void _startPolling() {
    _poll?.cancel();
    _poll = Timer.periodic(const Duration(seconds: 8), (_) async {
      try {
        final a = await AfAppData.mySos();
        if (mounted) setState(() => _alert = a);
        if (a == null) _poll?.cancel();
      } catch (_) {}
    });
  }

  Future<void> _send() async {
    final state = context.read<DriverState>();
    final here = state.currentDriverLocation;
    final bookingId = state.activeTrip?.bookingId;
    setState(() {
      _sending = true;
      _error = null;
    });
    try {
      final a = await AfAppData.raiseSos(
        lat: here?.latitude,
        lng: here?.longitude,
        note: _note.text,
        bookingId: bookingId != null && _uuid.hasMatch(bookingId) ? bookingId : null,
      );
      setState(() => _alert = a);
      _startPolling();
    } on AfApiException catch (e) {
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  void dispose() {
    _poll?.cancel();
    _note.dispose();
    super.dispose();
  }

  Widget _callOps() => _opsPhone == null
      ? const SizedBox.shrink()
      : TextButton.icon(
          onPressed: () => launchUrl(Uri(scheme: 'tel', path: _opsPhone)),
          icon: const Icon(Icons.call),
          label: Text('Call Operations $_opsPhone'),
        );

  @override
  Widget build(BuildContext context) {
    final a = _alert;
    final Widget content;
    if (_loading) {
      content = const SizedBox(height: 60, child: Center(child: CircularProgressIndicator()));
    } else if (!AfApi.configured) {
      content = const Text('This app is not connected to the Ambulance First server. Call the Operations desk.');
    } else if (a != null) {
      final acked = a['status'] == 'ACKNOWLEDGED';
      content = Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Icon(acked ? Icons.check_circle : Icons.campaign, color: acked ? AppColors.green : AppColors.emergencyRed),
          const SizedBox(width: 8),
          Expanded(
            child: Text(acked ? 'Operations is responding' : 'Operations has been alerted',
                style: const TextStyle(fontWeight: FontWeight.w800)),
          ),
        ]),
        const SizedBox(height: 8),
        Text(acked
            ? '${a['acknowledgedBy'] ?? 'Operations'} has your alert${a['acknowledgeNote'] != null ? ': ${a['acknowledgeNote']}' : '.'}'
            : 'Every operator and supervisor on duty can see your alert and location. Stay safe and keep your phone with you.'),
        const SizedBox(height: 4),
        Text('Alert ${a['id']}', style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
        _callOps(),
      ]);
    } else {
      content = Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
        const Text('Send an emergency alert to Operations with your location?'),
        const SizedBox(height: 10),
        TextField(
          controller: _note,
          maxLength: 300,
          decoration: const InputDecoration(labelText: 'What is happening? (optional)'),
        ),
        if (_error != null) Text(_error!, style: const TextStyle(color: AppColors.emergencyRed)),
        const Text('In a life-threatening situation also call 112.', style: TextStyle(fontSize: 12, color: AppColors.textMuted)),
        _callOps(),
      ]);
    }
    return AlertDialog(
      title: const Text('Emergency SOS'),
      content: SingleChildScrollView(child: content),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Close')),
        if (!_loading && a == null && AfApi.configured)
          FilledButton(
            style: FilledButton.styleFrom(backgroundColor: AppColors.emergencyRed),
            onPressed: _sending ? null : _send,
            child: Text(_sending ? 'Sending…' : 'Send SOS'),
          ),
      ],
    );
  }
}
