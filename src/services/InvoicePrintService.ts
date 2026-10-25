import * as Print from 'expo-print';
import * as FileSystem from 'expo-file-system/legacy';
import { DocumentLineRow, DocumentRow, getDocumentById } from './DocumentService';
import { shareUtilityFile } from './UtilitiesService';
import { queryFirst } from '../database/sqlite';
import { useSettingsStore } from '../store/useSettingsStore';
import { useBusinessProfileStore } from '../store/useBusinessProfileStore';

const INVOICE_PDF_DIR = `${FileSystem.documentDirectory || ''}invoices/`;

function escapeHtml(text?: string | number | null) {
  if (text === null || text === undefined) return '';
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatMoney(amount: number) {
  return `৳ ${Number(amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(dateStr?: string | null) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function getDocumentTitle(type: string): string {
  switch (type) {
    case 'sale':
      return 'SALES INVOICE';
    case 'purchase':
      return 'PURCHASE BILL';
    case 'sale_return':
      return 'CREDIT NOTE (SALE RETURN)';
    case 'purchase_return':
      return 'DEBIT NOTE (PURCHASE RETURN)';
    case 'estimate':
      return 'ESTIMATE / QUOTATION';
    case 'delivery_note':
      return 'DELIVERY NOTE / CHALLAN';
    case 'sale_order':
      return 'SALE ORDER';
    case 'purchase_order':
      return 'PURCHASE ORDER';
    default:
      return 'INVOICE';
  }
}

export async function generateDocumentHtml(companyId: string, invoiceId: string): Promise<{ html: string; document: DocumentRow }> {
  const data = await getDocumentById(companyId, invoiceId);
  if (!data) throw new Error('Document not found');
  const { document, lines } = data;

  const profile = useBusinessProfileStore.getState().profile;
  const settings = useSettingsStore.getState().settings;
  const company = settings.company;

  const businessName = profile?.businessName || company?.companyName || 'My Business';
  const businessAddress = profile?.address || company?.address || '';
  const businessPhone = profile?.phone1 || company?.phoneNumber || '';
  const businessEmail = profile?.email || company?.email || '';

  // Fetch party phone/address if available
  let partyPhone = '';
  let partyAddress = '';
  if (document.party_id) {
    const table = (document.type === 'purchase' || document.type === 'purchase_return') ? 'suppliers' : 'customers';
    const partyRow = await queryFirst<{ phone?: string; address?: string }>(
      `SELECT phone, address FROM ${table} WHERE id = ? AND company_id = ? LIMIT 1`,
      [document.party_id, companyId],
    );
    if (partyRow) {
      partyPhone = partyRow.phone || '';
      partyAddress = partyRow.address || '';
    }
  }

  const title = getDocumentTitle(document.type);
  const rowsHtml = lines
    .map(
      (line: DocumentLineRow, index: number) => `
      <tr>
        <td style="text-align: center; width: 35px;">${index + 1}</td>
        <td>
          <div style="font-weight: bold; color: #1e293b;">${escapeHtml(line.item_name)}</div>
          ${line.batch_no ? `<div style="font-size: 11px; color: #64748b;">Batch: ${escapeHtml(line.batch_no)}</div>` : ''}
        </td>
        <td style="text-align: center; width: 75px;">${escapeHtml(line.quantity)} ${escapeHtml(line.unit || 'PCS')}</td>
        <td style="text-align: right; width: 90px;">${formatMoney(line.rate)}</td>
        ${line.discount_amount ? `<td style="text-align: right; width: 70px;">-${formatMoney(line.discount_amount)}</td>` : ''}
        <td style="text-align: right; width: 100px; font-weight: bold;">${formatMoney(line.line_total)}</td>
      </tr>`,
    )
    .join('');

  const html = `
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${escapeHtml(document.invoice_no)}</title>
        <style>
          * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif; margin: 0; padding: 24px; color: #0f172a; background: #fff; font-size: 13px; line-height: 1.4; }
          .header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 20px; border-bottom: 2px solid #e2e8f0; }
          .brand-name { font-size: 24px; font-weight: 900; color: #087ea3; margin: 0 0 6px 0; }
          .brand-meta { color: #475569; font-size: 12px; margin: 2px 0; }
          .doc-badge { text-align: right; }
          .doc-title { font-size: 20px; font-weight: 900; color: #0f172a; margin: 0 0 6px 0; text-transform: uppercase; letter-spacing: 0.5px; }
          .doc-number { font-size: 14px; font-weight: 700; color: #087ea3; }
          .meta-grid { display: flex; justify-content: space-between; margin-top: 20px; padding: 14px 16px; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; }
          .meta-col { flex: 1; }
          .meta-label { font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 4px; }
          .meta-val { font-size: 13px; font-weight: 700; color: #1e293b; }
          table { width: 100%; border-collapse: collapse; margin-top: 24px; font-size: 12px; }
          th { background: #f1f5f9; color: #334155; font-weight: 800; text-transform: uppercase; font-size: 11px; padding: 10px 8px; border-bottom: 2px solid #cbd5e1; }
          td { padding: 10px 8px; border-bottom: 1px solid #e2e8f0; vertical-align: top; }
          .totals-section { display: flex; justify-content: flex-end; margin-top: 20px; }
          .totals-table { width: 280px; border-collapse: collapse; }
          .totals-table td { padding: 6px 8px; border: none; }
          .total-row { font-size: 15px; font-weight: 900; border-top: 2px solid #087ea3 !important; color: #087ea3; }
          .due-row { font-size: 14px; font-weight: 800; color: #d72752; }
          .notes-box { margin-top: 24px; padding: 12px; border-radius: 6px; background: #f8fafc; border-left: 4px solid #087ea3; font-size: 12px; color: #475569; }
          .footer { margin-top: 40px; display: flex; justify-content: space-between; align-items: flex-end; padding-top: 20px; border-top: 1px solid #e2e8f0; font-size: 11px; color: #94a3b8; }
          .sign-line { width: 160px; border-top: 1px dashed #64748b; text-align: center; padding-top: 6px; font-weight: 700; color: #475569; }
        </style>
      </head>
      <body>
        <div class="header">
          <div>
            <h1 class="brand-name">${escapeHtml(businessName)}</h1>
            ${businessAddress ? `<div class="brand-meta">${escapeHtml(businessAddress)}</div>` : ''}
            ${businessPhone ? `<div class="brand-meta">Phone: ${escapeHtml(businessPhone)}</div>` : ''}
            ${businessEmail ? `<div class="brand-meta">Email: ${escapeHtml(businessEmail)}</div>` : ''}
          </div>
          <div class="doc-badge">
            <div class="doc-title">${title}</div>
            <div class="doc-number"># ${escapeHtml(document.invoice_no)}</div>
            <div style="font-size: 12px; color: #64748b; margin-top: 4px;">Date: ${formatDate(document.invoice_date)}</div>
            ${document.due_date ? `<div style="font-size: 12px; color: #64748b;">Due Date: ${formatDate(document.due_date)}</div>` : ''}
          </div>
        </div>

        <div class="meta-grid">
          <div class="meta-col">
            <div class="meta-label">Bill To / Party:</div>
            <div class="meta-val">${escapeHtml(document.party_name || 'Walk-in Customer')}</div>
            ${partyPhone ? `<div style="color: #475569; font-size: 12px; margin-top: 2px;">Phone: ${escapeHtml(partyPhone)}</div>` : ''}
            ${partyAddress ? `<div style="color: #475569; font-size: 12px; margin-top: 2px;">${escapeHtml(partyAddress)}</div>` : ''}
          </div>
          <div class="meta-col" style="text-align: right;">
            <div class="meta-label">Payment Status:</div>
            <div class="meta-val" style="text-transform: uppercase; color: ${document.payment_status === 'paid' ? '#14a46b' : '#d72752'};">
              ${escapeHtml(document.payment_status || 'unpaid')}
            </div>
            ${document.reference_no ? `<div style="color: #64748b; font-size: 12px; margin-top: 2px;">Ref: ${escapeHtml(document.reference_no)}</div>` : ''}
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th style="text-align: center;">#</th>
              <th style="text-align: left;">Item Description</th>
              <th style="text-align: center;">Qty</th>
              <th style="text-align: right;">Rate</th>
              <th style="text-align: right;">Total</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>

        <div class="totals-section">
          <table class="totals-table">
            <tr>
              <td style="color: #64748b;">Subtotal:</td>
              <td style="text-align: right; font-weight: 700;">${formatMoney(document.subtotal)}</td>
            </tr>
            ${document.discount_total ? `<tr><td style="color: #64748b;">Discount:</td><td style="text-align: right; color: #d72752;">-${formatMoney(document.discount_total)}</td></tr>` : ''}
            ${document.tax_total ? `<tr><td style="color: #64748b;">Tax / VAT:</td><td style="text-align: right;">+${formatMoney(document.tax_total)}</td></tr>` : ''}
            <tr class="total-row">
              <td>Grand Total:</td>
              <td style="text-align: right;">${formatMoney(document.total)}</td>
            </tr>
            <tr>
              <td style="color: #64748b;">Paid Amount:</td>
              <td style="text-align: right; font-weight: 700; color: #14a46b;">${formatMoney(document.paid_amount)}</td>
            </tr>
            <tr class="due-row">
              <td>Balance Due:</td>
              <td style="text-align: right;">${formatMoney(document.balance_due)}</td>
            </tr>
          </table>
        </div>

        ${document.notes ? `<div class="notes-box"><strong>Notes / Terms:</strong><br />${escapeHtml(document.notes)}</div>` : ''}

        <div class="footer">
          <div>Thank you for your business! · Generated by Hisabi</div>
          <div class="sign-line">Authorized Signature</div>
        </div>
      </body>
    </html>
  `;

  return { html, document };
}

export async function printDocumentInvoice(companyId: string, invoiceId: string) {
  const { html } = await generateDocumentHtml(companyId, invoiceId);
  await Print.printAsync({ html });
}

export async function shareDocumentInvoice(companyId: string, invoiceId: string) {
  const { html, document } = await generateDocumentHtml(companyId, invoiceId);
  await FileSystem.makeDirectoryAsync(INVOICE_PDF_DIR, { intermediates: true }).catch(() => undefined);
  const pdf = await Print.printToFileAsync({ html });
  const fileName = `${document.invoice_no || 'invoice'}.pdf`;
  const targetUri = `${INVOICE_PDF_DIR}${fileName}`;
  await FileSystem.copyAsync({ from: pdf.uri, to: targetUri });
  await shareUtilityFile(targetUri, `Invoice ${document.invoice_no}`);
  return targetUri;
}
