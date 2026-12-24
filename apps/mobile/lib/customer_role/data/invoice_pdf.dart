import 'dart:typed_data';

import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;

import '../models/booking.dart';

/// The invoice as a one-page PDF, from the figures the server sent.
/// Amounts are written "INR" because the PDF's built-in fonts have no rupee sign.
Future<Uint8List> buildInvoicePdf(InvoiceData invoice) {
  final muted = PdfColor.fromInt(0xFF5B6770);
  String latin(String s) => s.replaceAll('·', '-').replaceAll('•', '-').replaceAll(RegExp(r'[^\x20-\x7E]'), ' ').trim();

  pw.Widget row(String label, String value, {bool bold = false}) => pw.Padding(
        padding: const pw.EdgeInsets.symmetric(vertical: 4),
        child: pw.Row(
          mainAxisAlignment: pw.MainAxisAlignment.spaceBetween,
          children: [
            pw.Text(label, style: pw.TextStyle(fontSize: 11, color: bold ? PdfColors.black : muted)),
            pw.Text(latin(value),
                style: pw.TextStyle(fontSize: bold ? 14 : 11, fontWeight: bold ? pw.FontWeight.bold : null)),
          ],
        ),
      );

  final status = switch (invoice.status) { 'paid' => 'Paid', 'void' => 'Void', _ => 'Payment due' };
  final doc = pw.Document(title: invoice.invoiceNumber)
    ..addPage(pw.Page(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(48),
      build: (_) => pw.Column(
        crossAxisAlignment: pw.CrossAxisAlignment.start,
        children: [
          pw.Text(latin(invoice.issuerName), style: pw.TextStyle(fontSize: 20, fontWeight: pw.FontWeight.bold)),
          if (invoice.issuerGstin.isNotEmpty) pw.Text('GSTIN: ${invoice.issuerGstin}'),
          pw.SizedBox(height: 24),
          row('Invoice number', invoice.invoiceNumber),
          row('Booking', invoice.bookingRef),
          row('Date', invoice.issuedAt),
          row('Issued to', invoice.customerName),
          row('Service', invoice.serviceTitle),
          row('Status', status),
          pw.Divider(height: 28, color: PdfColors.grey400),
          row('Subtotal', 'INR ${invoice.subtotal}'),
          if (invoice.gstAmount > 0) row('GST (${invoice.gstRate}%)', 'INR ${invoice.gstAmount}'),
          pw.Divider(height: 28, color: PdfColors.grey400),
          row('Total', 'INR ${invoice.totalAmount}', bold: true),
        ],
      ),
    ));
  return doc.save();
}
