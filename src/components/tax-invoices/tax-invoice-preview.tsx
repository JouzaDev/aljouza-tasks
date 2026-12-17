'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Printer,
  Download,
  ShieldCheck,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { TaxInvoice } from '@/lib/types/database';
import { Button } from '@/components/ui/button';
import { TaxInvoiceSheet, useTaxInvoiceQr } from './tax-invoice-sheet';
import { downloadElementAsPdf } from '@/lib/pdf-download';

interface TaxInvoicePreviewProps {
  invoice: TaxInvoice | null;
  onClose: () => void;
  onMarkPaid?: (invoice: TaxInvoice) => Promise<void> | void;
  actionLoading?: boolean;
  autoDownloadPdf?: boolean;
  onAutoDownloadDone?: () => void;
}

export function TaxInvoicePreview({
  invoice,
  onClose,
  onMarkPaid,
  actionLoading = false,
  autoDownloadPdf = false,
  onAutoDownloadDone,
}: TaxInvoicePreviewProps) {
  const { qrDataUrl, qrReady } = useTaxInvoiceQr(invoice);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const pdfSheetRef = useRef<HTMLDivElement | null>(null);

  const handleDownloadPdf = async () => {
    if (!invoice || !pdfSheetRef.current || downloadingPdf) return;
    setDownloadingPdf(true);
    setDownloadError(null);
    try {
      await downloadElementAsPdf(
        pdfSheetRef.current,
        `${invoice.document_number}-${invoice.seller.name}`
      );
    } catch (err) {
      console.error('Direct PDF generation failed:', err);
      setDownloadError('تعذر توليد ملف PDF مباشرة، يمكنك استخدام زر طباعة لاختيار حفظ كـ PDF.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  useEffect(() => {
    if (!autoDownloadPdf || !invoice || !qrReady) return;
    const timer = setTimeout(() => {
      if (pdfSheetRef.current) {
        handleDownloadPdf().finally(() => {
          onAutoDownloadDone?.();
        });
      }
    }, 80);
    return () => clearTimeout(timer);
  }, [autoDownloadPdf, invoice?.id, qrReady]);

  if (!invoice) return null;

  const primaryColor = invoice.primary_color || '#18181c';

  const handlePrint = () => {
    const prevTitle = document.title;
    document.title = `${invoice.document_number} - ${invoice.seller.name}`;
    window.print();
    setTimeout(() => {
      document.title = prevTitle;
    }, 500);
  };

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto print:static print:block print:p-0 print:overflow-visible">
        {/* Backdrop */}
        <div
          className="fixed inset-0 bg-[#18181c]/65 backdrop-blur-sm print:hidden"
          onClick={onClose}
        />

        {/* Dialog Sheet */}
        <div className="relative w-full max-w-4xl bg-white rounded-3xl shadow-2xl border border-[#e2e8f0] z-10 my-6 overflow-hidden print:my-0 print:max-w-none print:rounded-none print:shadow-none print:border-0">
          {/* Top Action Bar (hidden on print) */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-[#f8fafd] border-b border-[#e2e8f0] print:hidden">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5" style={{ color: primaryColor }} />
              <span className="font-extrabold text-sm text-[#18181c]">
                معاينة الفاتورة الضريبية ({invoice.document_number})
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {invoice.status === 'issued' && onMarkPaid && (
                <Button
                  size="sm"
                  variant="secondary"
                  isLoading={actionLoading}
                  onClick={() => onMarkPaid(invoice)}
                  icon={<CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                >
                  تأكيد التحصيل
                </Button>
              )}

              <button
                onClick={handleDownloadPdf}
                disabled={downloadingPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-2xl text-xs font-extrabold text-white shadow-sm transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: primaryColor }}
              >
                {downloadingPdf ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>{downloadingPdf ? 'جاري التحميل...' : 'تحميل PDF'}</span>
              </button>

              <Button
                size="sm"
                variant="outline"
                onClick={handlePrint}
                icon={<Printer className="w-3.5 h-3.5" />}
              >
                طباعة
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

          {downloadError && (
            <div className="px-6 py-2.5 bg-amber-50 border-b border-amber-200 text-xs font-bold text-amber-800 print:hidden">
              {downloadError}
            </div>
          )}

          {/* Visible Responsive Invoice Sheet */}
          <TaxInvoiceSheet invoice={invoice} qrDataUrl={qrDataUrl} />
        </div>
      </div>

      {/* Off-screen fixed A4 desktop-width sheet for crisp PDF capture on any device */}
      <div
        aria-hidden="true"
        className="fixed -left-[10000px] top-0 pointer-events-none bg-white print:hidden"
      >
        <TaxInvoiceSheet
          ref={pdfSheetRef}
          invoice={invoice}
          qrDataUrl={qrDataUrl}
          forceDesktopLayout
        />
      </div>
    </>
  );
}
