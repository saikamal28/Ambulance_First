import 'package:flutter/material.dart';
import '../theme/app_theme.dart';

class HelpScreen extends StatelessWidget {
  const HelpScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Driver Help & Support', style: TextStyle(fontWeight: FontWeight.bold))),
    body: ListView(padding: const EdgeInsets.all(16), children: [
      Container(padding: const EdgeInsets.all(18), decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(20), border: Border.all(color: AppColors.cardBorder)),
        child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(Icons.support_agent_rounded, size: 42, color: AppColors.green), SizedBox(height: 12),
          Text('Need assistance?', style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: AppColors.textPrimary)),
          SizedBox(height: 8), Text('Use your organization-approved Customer Care or dispatch contact. Contact details have not been configured in this conversion.', style: TextStyle(color: AppColors.textMuted, height: 1.5)),
        ])),
      const SizedBox(height: 12),
      const _HelpRow(icon: Icons.assignment_outlined, title: 'Assignment issue', detail: 'If an assignment is missing or has changed, refresh and contact dispatch through the approved channel.'),
      const _HelpRow(icon: Icons.location_on_outlined, title: 'GPS or location issue', detail: 'Enable device location, grant the required permission, and retry the location readiness check.'),
      const _HelpRow(icon: Icons.medical_services_outlined, title: 'Vehicle readiness issue', detail: 'Follow your organization’s approved vehicle inspection and escalation procedure.'),
      const _HelpRow(icon: Icons.wifi_off_rounded, title: 'Network issue', detail: 'Do not assume trip updates have been saved while offline. Confirm status with dispatch when connectivity returns.'),
    ]),
  );
}

class _HelpRow extends StatelessWidget {
  final IconData icon; final String title; final String detail;
  const _HelpRow({required this.icon, required this.title, required this.detail});
  @override
  Widget build(BuildContext context) => Card(margin: const EdgeInsets.only(bottom: 10), child: ListTile(
    leading: Icon(icon, color: AppColors.navy), title: Text(title, style: const TextStyle(fontWeight: FontWeight.bold)),
    subtitle: Padding(padding: const EdgeInsets.only(top: 6), child: Text(detail, style: const TextStyle(height: 1.4))),
    isThreeLine: true,
  ));
}
