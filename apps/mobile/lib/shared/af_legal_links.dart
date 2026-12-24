import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

import 'af_app_data.dart';

/// Opens the public privacy policy, terms or account-deletion page. Their addresses come from the server
/// (GET /api/v1/public/config: privacyUrl, termsUrl, deleteAccountUrl), so one setting on the server
/// (AF_DASHBOARD_URL) points every app at the right website.
enum AfLegalPage { privacy, terms, deleteAccount }

Future<void> openLegalPage(BuildContext context, AfLegalPage page) async {
  final messenger = ScaffoldMessenger.maybeOf(context);
  String? url;
  try {
    final cfg = await AfAppData.publicConfig();
    url = switch (page) {
      AfLegalPage.privacy => cfg['privacyUrl'],
      AfLegalPage.terms => cfg['termsUrl'],
      AfLegalPage.deleteAccount => cfg['deleteAccountUrl'],
    }
        ?.toString();
  } catch (_) {
    url = null;
  }
  final uri = url == null || url.isEmpty ? null : Uri.tryParse(url);
  final opened = uri != null && await launchUrl(uri, mode: LaunchMode.externalApplication);
  if (!opened) {
    messenger?.showSnackBar(const SnackBar(content: Text('Could not open the page. Check your connection and try again.')));
  }
}

/// Two links for profile and legal screens: Privacy policy, Terms of use.
class AfLegalLinks extends StatelessWidget {
  const AfLegalLinks({super.key});

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: 8,
      children: [
        TextButton.icon(
          onPressed: () => openLegalPage(context, AfLegalPage.privacy),
          icon: const Icon(Icons.privacy_tip_outlined, size: 18),
          label: const Text('Privacy policy'),
        ),
        TextButton.icon(
          onPressed: () => openLegalPage(context, AfLegalPage.terms),
          icon: const Icon(Icons.description_outlined, size: 18),
          label: const Text('Terms of use'),
        ),
      ],
    );
  }
}
