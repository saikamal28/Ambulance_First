import 'package:flutter/material.dart';
import 'package:printing/printing.dart';

import '../data/invoice_pdf.dart';
import '../models/app_screen.dart';
import '../models/booking.dart';
import '../state/app_state.dart';
import '../theme/app_colors.dart';
import '../widgets/common_widgets.dart';

class InvoicesListScreen extends StatelessWidget {
  const InvoicesListScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    return Column(
      children: [
        SimpleScreenHeader(
          title: 'Invoices',
          subtitle: '${state.invoices.length} invoices',
          onBack: state.goBack,
        ),
        Expanded(
          child: state.invoices.isEmpty
              ? const Padding(
                  padding: EdgeInsets.all(16),
                  child: EmptyStateCard(
                    title: 'No invoices generated yet',
                    description: 'Your invoice appears here once the trip payment is recorded.',
                    icon: Icons.description_outlined,
                  ),
                )
              : ListView.separated(
                  padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
                  itemCount: state.invoices.length,
                  separatorBuilder: (_, __) => const SizedBox(height: 12),
                  itemBuilder: (ctx, i) {
                    final inv = state.invoices[i];
                    return InkWell(
                      onTap: () {
                        state.setSelectedInvoiceId(inv.id);
                        state.navigateTo(AppScreen.invoiceDetail);
                      },
                      borderRadius: BorderRadius.circular(18),
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: Colors.white,
                          borderRadius: BorderRadius.circular(18),
                          border: Border.all(color: AppColors.cardBorder),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  inv.invoiceNumber,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryTeal,
                                  ),
                                ),
                                StatusPill(
                                  label: inv.status == 'paid'
                                      ? 'Paid'
                                      : (inv.status == 'void' ? 'Void' : 'Payment due'),
                                  variant: inv.status == 'paid'
                                      ? StatusPillVariant.success
                                      : StatusPillVariant.warning,
                                ),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text(
                              inv.serviceTitle,
                              style: const TextStyle(
                                fontSize: 14.5,
                                fontWeight: FontWeight.w700,
                                color: AppColors.primaryDark,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Ref #${inv.bookingRef} • ${inv.issuedAt}',
                              style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                            ),
                            const Divider(height: 18, color: AppColors.cardBorder),
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(
                                  inv.gstAmount > 0 ? 'Total amount (incl. GST)' : 'Total amount',
                                  style: const TextStyle(fontSize: 12, color: AppColors.secondaryText),
                                ),
                                Text(
                                  '₹${formatInr(inv.totalAmount)}',
                                  style: const TextStyle(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: AppColors.primaryDark,
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
        ),
      ],
    );
  }
}

class InvoiceDetailScreen extends StatelessWidget {
  const InvoiceDetailScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final state = AppScope.of(context);
    InvoiceData? inv;
    for (final item in state.invoices) {
      if (item.id == state.selectedInvoiceId) {
        inv = item;
        break;
      }
    }
    inv ??= state.invoices.isNotEmpty ? state.invoices.first : null;

    if (inv == null) {
      return Column(
        children: [
          SimpleScreenHeader(title: 'Invoice Detail', onBack: state.goBack),
          const Expanded(
            child: Padding(
              padding: EdgeInsets.all(16),
              child: EmptyStateCard(
                title: 'Invoice unavailable',
                description: 'No invoice matched the selected ID.',
                icon: Icons.description_outlined,
              ),
            ),
          ),
        ],
      );
    }

    final invoice = inv;

    return Column(
      children: [
        SimpleScreenHeader(
          title: invoice.invoiceNumber,
          subtitle: 'Ref #${invoice.bookingRef}',
          onBack: state.goBack,
        ),
        Expanded(
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 32),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: AppColors.cardBorder),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        invoice.issuerName,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        '${invoice.issuerGstin.isEmpty ? '' : 'GSTIN: ${invoice.issuerGstin}\n'}Issued to: ${invoice.customerName}',
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppColors.secondaryText,
                          height: 1.45,
                        ),
                      ),
                      const Divider(height: 22, color: AppColors.cardBorder),
                      Text(
                        invoice.serviceTitle,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primaryDark,
                        ),
                      ),
                      const SizedBox(height: 12),
                      _InvRow('Subtotal', '₹${formatInr(invoice.subtotal)}'),
                      if (invoice.gstAmount > 0)
                        _InvRow('GST (${invoice.gstRate}%)', '₹${formatInr(invoice.gstAmount)}'),
                      const Divider(height: 18, color: AppColors.cardBorder),
                      _InvRow('Grand Total', '₹${formatInr(invoice.totalAmount)}', bold: true),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                PrimaryButton(
                  label: 'Save or share PDF',
                  trailingIcon: Icons.ios_share_outlined,
                  onPressed: () async {
                    try {
                      await Printing.sharePdf(bytes: await buildInvoicePdf(invoice), filename: invoice.pdfFilename);
                    } catch (_) {
                      state.showToast('The invoice PDF could not be opened. Please try again.');
                    }
                  },
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}

class _InvRow extends StatelessWidget {
  final String label;
  final String value;
  final bool bold;

  const _InvRow(this.label, this.value, {this.bold = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: bold ? FontWeight.w700 : FontWeight.w500,
              color: bold ? AppColors.primaryDark : AppColors.secondaryText,
            ),
          ),
          Text(
            value,
            style: TextStyle(
              fontSize: bold ? 16 : 13.5,
              fontWeight: bold ? FontWeight.w800 : FontWeight.w600,
              color: AppColors.primaryDark,
              fontFeatures: const [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}
