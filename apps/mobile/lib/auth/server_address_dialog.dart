import 'package:flutter/material.dart';

import 'af_api.dart';

/// Lets a tester point the app at another server, for example a new Cloudflare tunnel address.
/// Returns true when the address changed.
Future<bool> showServerAddressDialog(BuildContext context) async =>
    await showDialog<bool>(context: context, builder: (_) => const _ServerAddressDialog()) ?? false;

class _ServerAddressDialog extends StatefulWidget {
  const _ServerAddressDialog();

  @override
  State<_ServerAddressDialog> createState() => _ServerAddressDialogState();
}

class _ServerAddressDialogState extends State<_ServerAddressDialog> {
  final _address = TextEditingController(text: AfApi.baseUrl);
  bool _checking = false;
  String? _error;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _checking = true;
      _error = null;
    });
    final error = await AfApi.changeServer(_address.text);
    if (!mounted) return;
    if (error == null) {
      Navigator.of(context).pop(true);
      return;
    }
    setState(() {
      _checking = false;
      _error = error;
    });
  }

  Future<void> _reset() async {
    await AfApi.resetServer();
    if (mounted) Navigator.of(context).pop(true);
  }

  @override
  Widget build(BuildContext context) {
    return AlertDialog(
      title: const Text('Server address'),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Paste the address of the running backend, for example the https://….trycloudflare.com '
              'address from the tunnel window.'),
          const SizedBox(height: 14),
          TextField(
            key: const Key('server-address-field'),
            controller: _address,
            enabled: !_checking,
            autocorrect: false,
            enableSuggestions: false,
            keyboardType: TextInputType.url,
            onSubmitted: (_) => _save(),
            decoration: InputDecoration(labelText: 'Address', errorText: _error, errorMaxLines: 4),
          ),
        ],
      ),
      actions: [
        TextButton(onPressed: _checking ? null : _reset, child: const Text('Use default')),
        TextButton(onPressed: _checking ? null : () => Navigator.of(context).pop(false), child: const Text('Cancel')),
        FilledButton(
          key: const Key('server-address-save'),
          onPressed: _checking ? null : _save,
          child: Text(_checking ? 'Checking…' : 'Check and save'),
        ),
      ],
    );
  }
}
