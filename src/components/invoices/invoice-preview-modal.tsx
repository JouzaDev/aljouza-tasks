'use client';

import React from 'react';
import {
  X,
  Printer,
  MessageCircle,
  CheckSquare,
  CheckCircle2,
  ArrowRightLeft,
  FileText,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { Invoice } from '@/lib/types/database';
import { Button } from '@/components/ui/button';

interface InvoicePreviewModalProps {
  invoice: Invoice | null;
  onClose: () => void;
  onConvertToFinal?: (invoice: Invoice) => Promise<void> | void;
  onMarkPaid?: (invoice: Invoice) => Promise<void> | void;
  actionLoading?: boolean;
}

export function InvoicePreviewModal({
  invoice,
  onClose,
  onConvertToFinal,
  onMarkPaid,
  actionLoading = false,
}: InvoicePreviewModalProps) {
  if (!invoice) return null;

  const isProforma = invoice.invoice_type === 'proforma';
  const formatMoney = (amount: number) =>
    new Intl.NumberFormat('ar-SA', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(
      amount
    ) + ' ر.س';

  const statusInfo: Record<string, { label: string; cls: string }> = {
    paid: {
      label: 'مدفوعة بالكامل',
      cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    },
    pending: {
      label: 'بانتظار السداد',
      cls: 'bg-amber-50 text-amber-700 border-amber-200',
    },
    proforma: {
      label: 'فاتورة مبدئية (عرض سعر)',
      cls: 'bg-purple-50 text-[#7c3aed] border-purple-200',
    },
    cancelled: {
      label: 'ملغاة',
      cls: 'bg-rose-50 text-rose-700 border-rose-200',
    },
  };

  const currentStatus = statusInfo[invoice.status] || statusInfo.pending;

  const buildWhatsAppUrl = () => {
    const cleanPhone = (invoice.client_phone || '').replace(/\D/g, '').replace(/^0/, '');
    const itemsText = invoice.items
      .map((it) => `- ${it.description} (${it.quantity} × ${it.unit_price} ر.س) = ${it.total} ر.س`)
      .join('\n');
    const docType = isProforma ? 'فاتورة مبدئية (عرض سعر)' : 'فاتورة خدمة';
    const text = `مرحباً ${invoice.client_name}،\nنرسل لكم تفاصيل ${docType} من منصة الجوزاء:\n\nرقم الفاتورة: ${invoice.invoice_number}\nالتاريخ: ${invoice.issue_date}\n${itemsText}\n\nالإجمالي المستحق: ${formatMoney(invoice.total_amount)}\n\nشكراً لتعاملكم مع منصة الجوزاء.`;
    return `https://wa.me/966${cleanPhone}?text=${encodeURIComponent(text)}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:static print:block print:p-0 print:overflow-visible">
      {/* Backdrop - Hidden when printing */}
      <div
        className="fixed inset-0 bg-[#18181c]/60 backdrop-blur-sm print:hidden"
        onClick={onClose}
      />

      {/* Printable Invoice Container */}
      <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-[#e2e8f0] z-10 my-6 overflow-hidden print:my-0 print:max-w-none print:rounded-none print:shadow-none print:border-0">
        {/* Top Action Bar - Hidden when printing */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#f8fafd] border-b border-[#e2e8f0] print:hidden">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-[#7c3aed]" />
            <span className="font-extrabold text-sm text-[#18181c]">
              معاينة واستخراج الفاتورة ({invoice.invoice_number})
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isProforma && onConvertToFinal && (
              <Button
                size="sm"
                variant="primary"
                isLoading={actionLoading}
                onClick={() => onConvertToFinal(invoice)}
                icon={<ArrowRightLeft className="w-3.5 h-3.5" />}
              >
                تحويل لنهائية
              </Button>
            )}

            {!isProforma && invoice.status === 'pending' && onMarkPaid && (
              <Button
                size="sm"
                variant="primary"
                isLoading={actionLoading}
                onClick={() => onMarkPaid(invoice)}
                icon={<CheckCircle2 className="w-3.5 h-3.5" />}
              >
                تأكيد السداد
              </Button>
            )}

            {invoice.client_phone && (
              <a
                href={buildWhatsAppUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-2xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>إرسال واتساب</span>
              </a>
            )}

            <Button
              size="sm"
              variant="secondary"
              onClick={() => window.print()}
              icon={<Printer className="w-4 h-4 text-[#7c3aed]" />}
            >
              طباعة / حفظ PDF
            </Button>

            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-[#e2e8f0]/60 text-[#627084] hover:text-[#18181c] cursor-pointer"
              aria-label="إغلاق"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Actual Invoice Sheet */}
        <div className="p-6 sm:p-10 space-y-8 bg-white text-[#18181c]" dir="rtl">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b-2 border-[#f1f3f7]">
            {/* Brand */}
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-[#f5f0ff] border border-[#e9d5ff] flex items-center justify-center shrink-0">
                <CheckSquare className="w-7 h-7 text-[#7c3aed]" />
              </div>
              <div>
                <h1 className="text-xl font-black text-[#18181c]">منصة الجوزاء</h1>
                <p className="text-xs text-[#627084] font-medium">
                  إدارة الخدمات والحلول الرقمية • aljouza.sa
                </p>
              </div>
            </div>

            {/* Invoice Meta */}
            <div className="text-right sm:text-left space-y-1.5">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-extrabold border bg-[#f5f0ff] text-[#7c3aed] border-[#e9d5ff]">
                {isProforma ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>فاتورة مبدئية (عرض سعر)</span>
                  </>
                ) : (
                  <>
                    <FileText className="w-3.5 h-3.5" />
                    <span>فاتورة خدمة</span>
                  </>
                )}
              </div>
              <p className="text-lg font-black text-[#18181c]" dir="ltr">
                {invoice.invoice_number}
              </p>
              <div>
                <span
                  className={`inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${currentStatus.cls}`}
                >
                  {currentStatus.label}
                </span>
              </div>
            </div>
          </div>

          {/* Client & Dates Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-[#f8fafd] p-5 rounded-2xl border border-[#f1f3f7]">
            <div className="space-y-1.5">
              <span className="text-[11px] font-bold text-[#8a94a6] block">بيانات العميل</span>
              <p className="text-base font-extrabold text-[#18181c]">{invoice.client_name}</p>
              {invoice.client_phone && (
                <p className="text-xs text-[#627084]" dir="ltr">
                  {invoice.client_phone}
                </p>
              )}
              {invoice.client_email && (
                <p className="text-xs text-[#627084]" dir="ltr">
                  {invoice.client_email}
                </p>
              )}
              <div className="pt-1">
                <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-lg bg-white border border-[#e2e8f0] text-[#627084]">
                  {invoice.is_external_client ? (
                    <>
                      <UserPlus className="w-3 h-3 text-[#7c3aed]" />
                      <span>فاتورة خارجية / عميل مبدئي</span>
                    </>
                  ) : (
                    <>
                      <UserCheck className="w-3 h-3 text-emerald-600" />
                      <span>مرتبطة بخدمة مسجلة</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            <div className="space-y-2 sm:text-left">
              <div>
                <span className="text-[11px] font-bold text-[#8a94a6] block">تاريخ الإصدار</span>
                <span className="text-sm font-bold text-[#18181c]">{invoice.issue_date}</span>
              </div>
              {invoice.due_date && (
                <div>
                  <span className="text-[11px] font-bold text-[#8a94a6] block">
                    {isProforma ? 'صلاحية العرض حتى' : 'تاريخ الاستحقاق'}
                  </span>
                  <span className="text-sm font-bold text-[#18181c]">{invoice.due_date}</span>
                </div>
              )}
              {invoice.issuer && (
                <div>
                  <span className="text-[11px] font-bold text-[#8a94a6] block">أُصدرت بواسطة</span>
                  <span className="text-xs font-semibold text-[#627084]">
                    {invoice.issuer.full_name}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          <div className="overflow-hidden rounded-2xl border border-[#e2e8f0]">
            <table className="w-full text-right text-sm">
              <thead className="bg-[#18181c] text-white text-xs">
                <tr>
                  <th className="py-3 px-4 font-bold w-12 text-center">#</th>
                  <th className="py-3 px-4 font-bold">الخدمة / البيان</th>
                  <th className="py-3 px-4 font-bold text-center w-20">الكمية</th>
                  <th className="py-3 px-4 font-bold text-left w-32">سعر الوحدة</th>
                  <th className="py-3 px-4 font-bold text-left w-32">الإجمالي</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f1f3f7]">
                {invoice.items.map((item, idx) => (
                  <tr key={item.id || idx} className="bg-white">
                    <td className="py-3.5 px-4 text-center text-xs font-bold text-[#8a94a6]">
                      {idx + 1}
                    </td>
                    <td className="py-3.5 px-4 font-bold text-[#18181c]">{item.description}</td>
                    <td className="py-3.5 px-4 text-center font-semibold text-[#627084]">
                      {item.quantity}
                    </td>
                    <td className="py-3.5 px-4 text-left font-semibold text-[#627084]">
                      {formatMoney(item.unit_price)}
                    </td>
                    <td className="py-3.5 px-4 text-left font-extrabold text-[#18181c]">
                      {formatMoney(item.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals & Notes */}
          <div className="flex flex-col sm:flex-row items-stretch justify-between gap-6">
            {/* Notes */}
            <div className="flex-1 bg-[#f8fafd] rounded-2xl p-4 border border-[#f1f3f7]">
              <span className="text-xs font-bold text-[#8a94a6] block mb-1.5">
                ملاحظات وشروط الفاتورة
              </span>
              <p className="text-xs text-[#627084] leading-relaxed whitespace-pre-line">
                {invoice.notes ||
                  (isProforma
                    ? 'هذه فاتورة مبدئية وعرض سعر استرشادي قبل بدء التنفيذ النهائي، ولا تُعد مطالبة مالية نهائية إلا بعد الاعتماد والتحويل.'
                    : 'شكراً لاختياركم منصة الجوزاء. نسعد دائماً بخدمتكم وتقديم أعلى جودة.')}
              </p>
            </div>

            {/* Calculation Summary */}
            <div className="w-full sm:w-72 bg-[#f5f0ff]/60 rounded-2xl p-5 border border-[#e9d5ff] space-y-2.5">
              <div className="flex items-center justify-between text-xs text-[#627084]">
                <span>المجموع الفرعي:</span>
                <span className="font-bold text-[#18181c]">{formatMoney(invoice.subtotal)}</span>
              </div>

              {invoice.discount_amount > 0 && (
                <div className="flex items-center justify-between text-xs text-emerald-700">
                  <span>الخصم:</span>
                  <span className="font-bold">- {formatMoney(invoice.discount_amount)}</span>
                </div>
              )}

              {invoice.tax_rate > 0 && (
                <div className="flex items-center justify-between text-xs text-[#627084]">
                  <span>ضريبة القيمة المضافة ({invoice.tax_rate}%):</span>
                  <span className="font-bold text-[#18181c]">{formatMoney(invoice.tax_amount)}</span>
                </div>
              )}

              <div className="pt-2.5 border-t border-[#d8b4fe] flex items-center justify-between">
                <span className="text-sm font-extrabold text-[#18181c]">الإجمالي النهائي:</span>
                <span className="text-lg font-black text-[#7c3aed]">
                  {formatMoney(invoice.total_amount)}
                </span>
              </div>
            </div>
          </div>

          {/* Footer Note */}
          <div className="pt-4 border-t border-[#f1f3f7] text-center text-[11px] text-[#8a94a6]">
            تم إصدار هذه الفاتورة إلكترونياً عبر نظام إدارة مهام وخدمات الجوزاء (taska.aljouza.sa)
          </div>
        </div>
      </div>
    </div>
  );
}
