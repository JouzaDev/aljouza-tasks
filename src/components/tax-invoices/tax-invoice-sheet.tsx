'use client';

import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { ShieldCheck, Building2 } from 'lucide-react';
import { TaxInvoice } from '@/lib/types/database';
import {
  formatGregorianSlash,
  formatHijriDate,
  buildZatcaPhase1TlvBase64,
} from '@/lib/tax-invoice-utils';

export function useTaxInvoiceQr(invoice: TaxInvoice | null): {
  qrDataUrl: string;
  qrReady: boolean;
} {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [qrReady, setQrReady] = useState<boolean>(false);

  useEffect(() => {
    if (!invoice) {
      setQrDataUrl('');
      setQrReady(false);
      return;
    }

    let cancelled = false;
    setQrReady(false);

    const tlvPayload =
      invoice.qr_code_tlv ||
      buildZatcaPhase1TlvBase64({
        sellerName: invoice.seller.name,
        vatNumber: invoice.seller.vat_number || '',
        timestampIso: `${invoice.issue_date}T12:00:00Z`,
        totalWithVat: invoice.total_with_tax,
        vatAmount: invoice.tax_amount,
      });

    QRCode.toDataURL(tlvPayload, {
      width: 160,
      margin: 1,
      color: {
        dark: '#18181c',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) {
          setQrDataUrl(url);
          setQrReady(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrDataUrl('');
          setQrReady(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [invoice]);

  return { qrDataUrl, qrReady };
}

interface TaxInvoiceSheetProps {
  invoice: TaxInvoice;
  qrDataUrl: string;
  forceDesktopLayout?: boolean;
}

export const TaxInvoiceSheet = React.forwardRef<HTMLDivElement, TaxInvoiceSheetProps>(
  function TaxInvoiceSheet({ invoice, qrDataUrl, forceDesktopLayout = false }, ref) {
    const primaryColor = invoice.primary_color || '#18181c';
    const hijri = invoice.hijri_date || formatHijriDate(invoice.issue_date);
    const gregorian = formatGregorianSlash(invoice.issue_date);

    const formatMoney = (amount: number) =>
      new Intl.NumberFormat('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount) + ' ر.س';

    return (
      <div
        ref={ref}
        className={`${
          forceDesktopLayout ? 'w-[794px] p-10' : 'p-6 sm:p-10'
        } space-y-6 bg-white text-[#18181c]`}
        dir="rtl"
      >
        {/* Colored Top Accent Bar */}
        <div
          className="h-2.5 w-full rounded-full"
          style={{ backgroundColor: primaryColor }}
        />

        {/* Top Header: Logo + Seller Name + Document Meta + QR */}
        <div
          className={`flex ${
            forceDesktopLayout
              ? 'flex-row items-start'
              : 'flex-col sm:flex-row sm:items-start'
          } justify-between gap-6 pb-6 border-b border-[#e2e8f0]`}
        >
          {/* Seller Logo & Title */}
          <div className="flex items-start gap-4">
            {invoice.logo_url ? (
              <img
                src={invoice.logo_url}
                alt={invoice.seller.name}
                className="w-20 h-20 object-contain rounded-2xl border border-[#e2e8f0] bg-white p-1.5 shrink-0"
              />
            ) : (
              <div
                className="w-16 h-16 rounded-2xl flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: primaryColor }}
              >
                <Building2 className="w-8 h-8" />
              </div>
            )}

            <div className="space-y-1">
              <span
                className="inline-block text-[11px] font-extrabold px-2.5 py-0.5 rounded-lg text-white"
                style={{ backgroundColor: primaryColor }}
              >
                {invoice.buyer.vat_number ? 'فاتورة ضريبية' : 'فاتورة ضريبية مبسطة'}
              </span>
              <h1 className="text-xl font-black text-[#18181c]">{invoice.seller.name}</h1>
              {invoice.seller.vat_number && (
                <p className="text-xs text-[#627084] font-semibold">
                  الرقم الضريبي: <span dir="ltr">{invoice.seller.vat_number}</span>
                </p>
              )}
              {invoice.seller.cr_number && (
                <p className="text-xs text-[#627084]">
                  السجل التجاري: <span dir="ltr">{invoice.seller.cr_number}</span>
                </p>
              )}
            </div>
          </div>

          {/* Meta + ZATCA QR */}
          <div
            className={`flex items-center ${
              forceDesktopLayout ? 'justify-end' : 'justify-between sm:justify-end'
            } gap-5`}
          >
            <div className={`${forceDesktopLayout ? 'text-left' : 'text-right sm:text-left'} space-y-1.5`}>
              <div>
                <span className="text-[11px] text-[#8a94a6] font-bold block">رقم المستند</span>
                <span className="text-base font-black text-[#18181c]" dir="ltr">
                  {invoice.document_number}
                </span>
              </div>
              <div>
                <span className="text-[11px] text-[#8a94a6] font-bold block">تاريخ الإصدار</span>
                <span className="text-xs font-bold text-[#18181c] block" dir="ltr">
                  {gregorian}
                </span>
                {hijri && (
                  <span className="text-[11px] text-[#627084] block">{hijri}</span>
                )}
              </div>
            </div>

            {qrDataUrl && (
              <div className="p-1.5 rounded-2xl border border-[#e2e8f0] bg-white shrink-0">
                <img
                  src={qrDataUrl}
                  alt="ZATCA QR Code"
                  className="w-24 h-24 object-contain"
                />
              </div>
            )}
          </div>
        </div>

        {/* Seller & Buyer Cards */}
        <div className={`grid ${forceDesktopLayout ? 'grid-cols-2' : 'grid-cols-1 sm:grid-cols-2'} gap-4`}>
          {/* Seller Box */}
          <div className="p-4 rounded-2xl bg-[#f8fafd] border border-[#e2e8f0] space-y-1.5">
            <h3
              className="text-xs font-extrabold pb-1.5 border-b border-[#e2e8f0]"
              style={{ color: primaryColor }}
            >
              بيانات البائع
            </h3>
            <p className="text-sm font-extrabold text-[#18181c]">{invoice.seller.name}</p>
            {invoice.seller.vat_number && (
              <p className="text-xs text-[#627084]">
                الرقم الضريبي: <strong dir="ltr">{invoice.seller.vat_number}</strong>
              </p>
            )}
            {invoice.seller.cr_number && (
              <p className="text-xs text-[#627084]">
                السجل التجاري: <strong dir="ltr">{invoice.seller.cr_number}</strong>
              </p>
            )}
            {(invoice.seller.address || invoice.seller.city || invoice.seller.postal_code) && (
              <p className="text-xs text-[#627084]">
                العنوان:{' '}
                {[invoice.seller.address, invoice.seller.city, invoice.seller.postal_code]
                  .filter(Boolean)
                  .join(' - ')}
              </p>
            )}
            {(invoice.seller.phone || invoice.seller.email) && (
              <p className="text-xs text-[#627084]">
                {[invoice.seller.phone, invoice.seller.email].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>

          {/* Buyer Box */}
          <div className="p-4 rounded-2xl bg-[#f8fafd] border border-[#e2e8f0] space-y-1.5">
            <h3
              className="text-xs font-extrabold pb-1.5 border-b border-[#e2e8f0]"
              style={{ color: primaryColor }}
            >
              بيانات المشتري
            </h3>
            <p className="text-sm font-extrabold text-[#18181c]">{invoice.buyer.name}</p>
            {invoice.buyer.vat_number && (
              <p className="text-xs text-[#627084]">
                الرقم الضريبي: <strong dir="ltr">{invoice.buyer.vat_number}</strong>
              </p>
            )}
            {invoice.buyer.cr_number && (
              <p className="text-xs text-[#627084]">
                السجل التجاري: <strong dir="ltr">{invoice.buyer.cr_number}</strong>
              </p>
            )}
            {(invoice.buyer.address || invoice.buyer.city || invoice.buyer.postal_code) && (
              <p className="text-xs text-[#627084]">
                العنوان:{' '}
                {[invoice.buyer.address, invoice.buyer.city, invoice.buyer.postal_code]
                  .filter(Boolean)
                  .join(' - ')}
              </p>
            )}
            {(invoice.buyer.phone || invoice.buyer.email) && (
              <p className="text-xs text-[#627084]">
                {[invoice.buyer.phone, invoice.buyer.email].filter(Boolean).join(' • ')}
              </p>
            )}
          </div>
        </div>

        {/* Items Table */}
        <div className="overflow-hidden rounded-2xl border border-[#e2e8f0]">
          <table className="w-full text-right text-xs">
            <thead className="text-white" style={{ backgroundColor: primaryColor }}>
              <tr>
                <th className="py-3 px-4 font-bold w-10 text-center">#</th>
                <th className="py-3 px-4 font-bold">الوصف</th>
                <th className="py-3 px-4 font-bold text-center w-20">الكمية</th>
                <th className="py-3 px-4 font-bold text-left w-28">السعر</th>
                <th className="py-3 px-4 font-bold text-center w-20">خصم %</th>
                <th className="py-3 px-4 font-bold text-left w-32">الإجمالي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#e2e8f0]">
              {invoice.items.map((item, idx) => (
                <tr key={item.id || idx} className="bg-white">
                  <td className="py-3 px-4 text-center font-bold text-[#8a94a6]">{idx + 1}</td>
                  <td className="py-3 px-4 font-bold text-[#18181c]">{item.description}</td>
                  <td className="py-3 px-4 text-center text-[#627084]">{item.quantity}</td>
                  <td className="py-3 px-4 text-left text-[#627084]" dir="ltr">
                    {formatMoney(item.unit_price)}
                  </td>
                  <td className="py-3 px-4 text-center text-[#627084]">
                    {item.discount_percent || 0}%
                  </td>
                  <td className="py-3 px-4 text-left font-extrabold text-[#18181c]" dir="ltr">
                    {formatMoney(item.total)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals & Notes Row */}
        <div
          className={`grid ${
            forceDesktopLayout ? 'grid-cols-12' : 'grid-cols-1 sm:grid-cols-12'
          } gap-5 items-start`}
        >
          {/* Notes & Terms */}
          <div className={`${forceDesktopLayout ? 'col-span-7' : 'sm:col-span-7'} space-y-3`}>
            {invoice.notes && (
              <div className="p-3.5 rounded-2xl bg-[#f8fafd] border border-[#e2e8f0]">
                <span className="text-[11px] font-bold text-[#8a94a6] block mb-1">ملاحظات</span>
                <p className="text-xs text-[#18181c] whitespace-pre-line">{invoice.notes}</p>
              </div>
            )}
            {invoice.terms && (
              <div className="p-3.5 rounded-2xl bg-[#f8fafd] border border-[#e2e8f0]">
                <span className="text-[11px] font-bold text-[#8a94a6] block mb-1">
                  الشروط والأحكام
                </span>
                <p className="text-xs text-[#627084] whitespace-pre-line">{invoice.terms}</p>
              </div>
            )}
          </div>

          {/* Summary Box */}
          <div
            className={`${
              forceDesktopLayout ? 'col-span-5' : 'sm:col-span-5'
            } p-5 rounded-2xl border space-y-2.5 bg-[#f8fafd]`}
            style={{ borderColor: `${primaryColor}40` }}
          >
            <div className="flex items-center justify-between text-xs text-[#627084]">
              <span>المجموع الفرعي</span>
              <span className="font-bold text-[#18181c]" dir="ltr">
                {formatMoney(invoice.subtotal)}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-[#627084]">
              <span>المبلغ الخاضع للضريبة</span>
              <span className="font-bold text-[#18181c]" dir="ltr">
                {formatMoney(invoice.taxable_amount)}
              </span>
            </div>

            <div className="flex items-center justify-between text-xs text-[#627084]">
              <span>ضريبة القيمة المضافة ({invoice.tax_rate}%)</span>
              <span className="font-bold text-[#18181c]" dir="ltr">
                {formatMoney(invoice.tax_amount)}
              </span>
            </div>

            <div className="pt-2.5 border-t border-[#e2e8f0] flex items-center justify-between">
              <span className="text-sm font-extrabold text-[#18181c]">
                الإجمالي شامل الضريبة
              </span>
              <span
                className="text-lg font-black"
                style={{ color: primaryColor }}
                dir="ltr"
              >
                {formatMoney(invoice.total_with_tax)}
              </span>
            </div>

            <p className="text-[11px] text-[#627084] pt-1 leading-relaxed">
              <strong>المبلغ كتابة:</strong> {invoice.amount_in_words}
            </p>
          </div>
        </div>

        {/* Compliance Footer */}
        <div className="pt-4 border-t border-[#e2e8f0] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#627084]">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f8fafd] border border-[#e2e8f0]">
            <ShieldCheck className="w-3.5 h-3.5" style={{ color: primaryColor }} />
            <span className="font-bold">متوافق مع المرحلة الأولى للفوترة الإلكترونية</span>
          </div>
          <span>{invoice.seller.email || invoice.seller.phone || ''}</span>
        </div>
      </div>
    );
  }
);
