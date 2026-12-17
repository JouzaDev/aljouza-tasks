'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getCurrentUser } from '@/lib/supabase/actions';
import {
  getTaxSellerProfiles,
  saveTaxSellerProfile,
  deleteTaxSellerProfile,
  getTaxInvoices,
  createTaxInvoice,
  updateTaxInvoiceStatus,
  deleteTaxInvoice,
  getTaxInvoiceReport,
} from '@/lib/supabase/tax-invoice-actions';
import { Header } from '@/components/layout/header';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Modal } from '@/components/ui/modal';
import { TaxInvoicePreview } from '@/components/tax-invoices/tax-invoice-preview';
import { TaxInvoiceSheet, useTaxInvoiceQr } from '@/components/tax-invoices/tax-invoice-sheet';
import { downloadElementAsPdf } from '@/lib/pdf-download';
import {
  formatGregorianSlash,
  formatHijriDate,
  numberToArabicWords,
} from '@/lib/tax-invoice-utils';
import {
  ShieldCheck,
  FilePlus2,
  FileText,
  BarChart3,
  Plus,
  Trash2,
  Download,
  Printer,
  RotateCcw,
  Calendar,
  Building2,
  Upload,
  Palette,
  Save,
  CheckCircle2,
  Eye,
  Copy,
  Search,
  AlertTriangle,
  X,
  Loader2,
} from 'lucide-react';
import {
  Profile,
  TaxSellerProfile,
  TaxInvoice,
  TaxInvoiceReport,
} from '@/lib/types/database';

interface DraftTaxItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount_percent: number;
}

const PRESET_COLORS = [
  { label: 'فحمي', value: '#18181c' },
  { label: 'بنفسجي', value: '#7c3aed' },
  { label: 'أزرق', value: '#2563eb' },
  { label: 'زمردي', value: '#059669' },
  { label: 'كحلي', value: '#0f172a' },
  { label: 'ذهبي داكن', value: '#b45309' },
  { label: 'عنابي', value: '#9f1239' },
];

export default function TaxInvoicesPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [sellerProfiles, setSellerProfiles] = useState<TaxSellerProfile[]>([]);
  const [invoices, setInvoices] = useState<TaxInvoice[]>([]);
  const [report, setReport] = useState<TaxInvoiceReport | null>(null);
  const [loading, setLoading] = useState(true);

  // Isolated section tabs: 'create' | 'history' | 'reports'
  const [activeTab, setActiveTab] = useState<'create' | 'history' | 'reports'>('create');

  // Preview Modal & Direct PDF Download state
  const [previewInvoice, setPreviewInvoice] = useState<TaxInvoice | null>(null);
  const [autoDownloadPreview, setAutoDownloadPreview] = useState(false);
  const [downloadingInvoice, setDownloadingInvoice] = useState<TaxInvoice | null>(null);
  const { qrDataUrl: directQrUrl, qrReady: directQrReady } = useTaxInvoiceQr(downloadingInvoice);
  const directPdfRef = useRef<HTMLDivElement | null>(null);
  const [actionLoading, setActionLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Active Seller Profile / Branding State
  const [selectedSellerId, setSelectedSellerId] = useState<string>('');
  const [primaryColor, setPrimaryColor] = useState<string>('#18181c');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [savingSeller, setSavingSeller] = useState(false);
  const [sellerSavedNotice, setSellerSavedNotice] = useState<string | null>(null);

  // Document Meta
  const todayStr = new Date().toISOString().split('T')[0];
  const [documentNumber, setDocumentNumber] = useState('INV-2026-001');
  const [issueDate, setIssueDate] = useState(todayStr);

  // Seller Form Fields
  const [sellerName, setSellerName] = useState('');
  const [sellerVat, setSellerVat] = useState('');
  const [sellerCr, setSellerCr] = useState('');
  const [sellerAddress, setSellerAddress] = useState('');
  const [sellerCity, setSellerCity] = useState('');
  const [sellerPostal, setSellerPostal] = useState('');
  const [sellerPhone, setSellerPhone] = useState('');
  const [sellerEmail, setSellerEmail] = useState('');

  // Buyer Form Fields
  const [buyerName, setBuyerName] = useState('');
  const [buyerVat, setBuyerVat] = useState('');
  const [buyerCr, setBuyerCr] = useState('');
  const [buyerAddress, setBuyerAddress] = useState('');
  const [buyerCity, setBuyerCity] = useState('');
  const [buyerPostal, setBuyerPostal] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerEmail, setBuyerEmail] = useState('');

  // Items, Tax & Notes
  const [items, setItems] = useState<DraftTaxItem[]>([
    { id: 'row-1', description: '', quantity: 1, unit_price: 0, discount_percent: 0 },
  ]);
  const [taxRate, setTaxRate] = useState<number>(15);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // History Search & Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [historySellerFilter, setHistorySellerFilter] = useState('all');

  // Report Filters
  const currentYear = new Date().getFullYear();
  const [reportYear, setReportYear] = useState<number>(currentYear);
  const [reportSellerFilter, setReportSellerFilter] = useState<string>('all');

  // Delete confirmation modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const computeNextDocNumber = (existingInvoices: TaxInvoice[]) => {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    let maxSeq = 0;
    existingInvoices.forEach((inv) => {
      if (inv.document_number?.startsWith(prefix)) {
        const num = parseInt(inv.document_number.replace(prefix, ''), 10);
        if (!isNaN(num) && num > maxSeq) maxSeq = num;
      }
    });
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
  };

  const applySellerProfile = (profile: TaxSellerProfile) => {
    setSelectedSellerId(profile.id);
    setSellerName(profile.business_name);
    setSellerVat(profile.vat_number);
    setSellerCr(profile.cr_number || '');
    setSellerAddress(profile.address || '');
    setSellerCity(profile.city || '');
    setSellerPostal(profile.postal_code || '');
    setSellerPhone(profile.phone || '');
    setSellerEmail(profile.email || '');
    setPrimaryColor(profile.primary_color || '#18181c');
    setLogoUrl(profile.logo_url || null);
  };

  const loadData = async (yr = reportYear, sFilter = reportSellerFilter) => {
    try {
      const [u, profilesList, invList, rep] = await Promise.all([
        getCurrentUser(),
        getTaxSellerProfiles(),
        getTaxInvoices(),
        getTaxInvoiceReport({ year: yr, sellerName: sFilter }),
      ]);
      setCurrentUser(u);
      setSellerProfiles(profilesList);
      setInvoices(invList);
      setReport(rep);

      if (profilesList.length > 0 && !sellerName) {
        const def = profilesList.find((p) => p.is_default) || profilesList[0];
        applySellerProfile(def);
      }
      setDocumentNumber((prev) =>
        prev === 'INV-2026-001' ? computeNextDocNumber(invList) : prev
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!loading) {
      getTaxInvoiceReport({ year: reportYear, sellerName: reportSellerFilter }).then(
        setReport
      );
    }
  }, [reportYear, reportSellerFilter]);

  useEffect(() => {
    if (!downloadingInvoice || !directQrReady) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      if (!directPdfRef.current || cancelled) return;
      downloadElementAsPdf(
        directPdfRef.current,
        `${downloadingInvoice.document_number}-${downloadingInvoice.seller.name}`
      )
        .catch((err) => {
          console.error('Row PDF download error:', err);
        })
        .finally(() => {
          if (!cancelled) setDownloadingInvoice(null);
        });
    }, 80);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [downloadingInvoice?.id, directQrReady]);

  // Real-time financial calculations
  const calculations = useMemo(() => {
    const subtotal = items.reduce((sum, it) => {
      const line = (Number(it.quantity) || 0) * (Number(it.unit_price) || 0);
      const disc = Math.min(100, Math.max(0, Number(it.discount_percent) || 0));
      return sum + line * (1 - disc / 100);
    }, 0);
    const roundedSubtotal = Math.round(subtotal * 100) / 100;
    const taxableAmount = roundedSubtotal;
    const safeTaxRate = Math.max(0, Number(taxRate) || 0);
    const taxAmount = Math.round(taxableAmount * (safeTaxRate / 100) * 100) / 100;
    const totalWithTax = Math.round((taxableAmount + taxAmount) * 100) / 100;
    const amountInWords = numberToArabicWords(totalWithTax);

    return {
      subtotal: roundedSubtotal,
      taxableAmount,
      taxAmount,
      totalWithTax,
      amountInWords,
    };
  }, [items, taxRate]);

  if (loading || !currentUser) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-[#7c3aed] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isManager = currentUser.role === 'manager';

  const formatMoney = (val: number) =>
    new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(val) + ' ر.س';

  // Logo Upload Handler (resizes/converts image to crisp Data URL)
  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setLogoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  // Save current seller info as a reusable business identity (Update existing or create new)
  const handleSaveSellerPreset = async (asNewBusiness = false) => {
    if (!sellerName.trim() || !sellerVat.trim()) {
      setSellerSavedNotice('يرجى إدخال اسم المنشأة والرقم الضريبي قبل الحفظ.');
      return;
    }
    setSavingSeller(true);
    try {
      const saved = await saveTaxSellerProfile({
        id: asNewBusiness ? undefined : selectedSellerId || undefined,
        business_name: sellerName.trim(),
        vat_number: sellerVat.trim(),
        cr_number: sellerCr.trim() || null,
        address: sellerAddress.trim() || null,
        city: sellerCity.trim() || null,
        postal_code: sellerPostal.trim() || null,
        phone: sellerPhone.trim() || null,
        email: sellerEmail.trim() || null,
        logo_url: logoUrl,
        primary_color: primaryColor,
        is_default: !asNewBusiness,
      });
      setSelectedSellerId(saved.id);
      const updatedProfiles = await getTaxSellerProfiles();
      setSellerProfiles(updatedProfiles);
      setSellerSavedNotice(
        asNewBusiness
          ? `تمت إضافة اسم العمل الجديد «${saved.business_name}» وحفظ شعاره ولونه.`
          : `تم تحديث بيانات وشعار «${saved.business_name}» بنجاح.`
      );
      setTimeout(() => setSellerSavedNotice(null), 4000);
    } finally {
      setSavingSeller(false);
    }
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `row-${Date.now()}-${prev.length}`,
        description: '',
        quantity: 1,
        unit_price: 0,
        discount_percent: 0,
      },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleUpdateItem = (id: string, field: keyof DraftTaxItem, value: string | number) => {
    setItems((prev) => prev.map((it) => (it.id === id ? { ...it, [field]: value } : it)));
  };

  const handleResetDocument = () => {
    setDocumentNumber(computeNextDocNumber(invoices));
    setIssueDate(new Date().toISOString().split('T')[0]);
    setBuyerName('');
    setBuyerVat('');
    setBuyerCr('');
    setBuyerAddress('');
    setBuyerCity('');
    setBuyerPostal('');
    setBuyerPhone('');
    setBuyerEmail('');
    setItems([
      { id: `row-${Date.now()}`, description: '', quantity: 1, unit_price: 0, discount_percent: 0 },
    ]);
    setNotes('');
    setTerms('');
  };

  const handleIssueAndOpen = async (e?: React.FormEvent, shouldDownloadPdf = true) => {
    if (e) e.preventDefault();
    setFormError(null);
    const validItems = items.filter((it) => it.description.trim().length > 0);
    if (!sellerName.trim() || !sellerVat.trim()) {
      setFormError('يرجى إدخال اسم المنشأة البائعة والرقم الضريبي.');
      return;
    }
    if (!buyerName.trim()) {
      setFormError('يرجى إدخال اسم المشتري قبل الحفظ أو التحميل.');
      return;
    }
    if (validItems.length === 0) {
      setFormError('يرجى إضافة وصف لبند واحد على الأقل في المستند.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await createTaxInvoice({
        document_number: documentNumber.trim(),
        issue_date: issueDate,
        seller_profile_id: selectedSellerId || null,
        seller: {
          name: sellerName.trim(),
          vat_number: sellerVat.trim(),
          cr_number: sellerCr.trim() || null,
          address: sellerAddress.trim() || null,
          city: sellerCity.trim() || null,
          postal_code: sellerPostal.trim() || null,
          phone: sellerPhone.trim() || null,
          email: sellerEmail.trim() || null,
        },
        buyer: {
          name: buyerName.trim(),
          vat_number: buyerVat.trim() || null,
          cr_number: buyerCr.trim() || null,
          address: buyerAddress.trim() || null,
          city: buyerCity.trim() || null,
          postal_code: buyerPostal.trim() || null,
          phone: buyerPhone.trim() || null,
          email: buyerEmail.trim() || null,
        },
        logo_url: logoUrl,
        primary_color: primaryColor,
        items: validItems,
        tax_rate: Number(taxRate) || 0,
        notes: notes.trim() || null,
        terms: terms.trim() || null,
        status: 'issued',
      });

      await loadData();
      setDocumentNumber(computeNextDocNumber([created, ...invoices]));
      setAutoDownloadPreview(shouldDownloadPdf);
      setPreviewInvoice(created);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDuplicateToEditor = (inv: TaxInvoice) => {
    setSellerName(inv.seller.name);
    setSellerVat(inv.seller.vat_number || '');
    setSellerCr(inv.seller.cr_number || '');
    setSellerAddress(inv.seller.address || '');
    setSellerCity(inv.seller.city || '');
    setSellerPostal(inv.seller.postal_code || '');
    setSellerPhone(inv.seller.phone || '');
    setSellerEmail(inv.seller.email || '');
    setPrimaryColor(inv.primary_color || '#18181c');
    setLogoUrl(inv.logo_url || null);

    setBuyerName(inv.buyer.name);
    setBuyerVat(inv.buyer.vat_number || '');
    setBuyerCr(inv.buyer.cr_number || '');
    setBuyerAddress(inv.buyer.address || '');
    setBuyerCity(inv.buyer.city || '');
    setBuyerPostal(inv.buyer.postal_code || '');
    setBuyerPhone(inv.buyer.phone || '');
    setBuyerEmail(inv.buyer.email || '');

    setItems(
      inv.items.map((it, i) => ({
        id: `dup-${Date.now()}-${i}`,
        description: it.description,
        quantity: it.quantity,
        unit_price: it.unit_price,
        discount_percent: it.discount_percent,
      }))
    );
    setTaxRate(inv.tax_rate);
    setNotes(inv.notes || '');
    setTerms(inv.terms || '');
    setDocumentNumber(computeNextDocNumber(invoices));
    setIssueDate(new Date().toISOString().split('T')[0]);
    setActiveTab('create');
  };

  const handleMarkPaid = async (inv: TaxInvoice) => {
    setActionLoading(true);
    try {
      await updateTaxInvoiceStatus(inv.id, 'paid');
      if (previewInvoice?.id === inv.id) {
        setPreviewInvoice({ ...inv, status: 'paid' });
      }
      await loadData();
    } finally {
      setActionLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setSubmitting(true);
    try {
      await deleteTaxInvoice(deleteTargetId);
      setDeleteModalOpen(false);
      setDeleteTargetId(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered history list
  const filteredHistory = invoices.filter((inv) => {
    if (historySellerFilter !== 'all' && inv.seller.name !== historySellerFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      inv.document_number.toLowerCase().includes(q) ||
      inv.seller.name.toLowerCase().includes(q) ||
      inv.buyer.name.toLowerCase().includes(q) ||
      (inv.buyer.vat_number || '').includes(q)
    );
  });

  // Unique seller names across profiles and saved invoices
  const uniqueSellerNames = Array.from(
    new Set([
      ...sellerProfiles.map((p) => p.business_name),
      ...invoices.map((i) => i.seller.name),
    ])
  ).filter(Boolean);

  // Available years for report filter
  const yearsSet = new Set<number>([currentYear, 2026, 2025]);
  invoices.forEach((i) => {
    const y = parseInt((i.issue_date || '').slice(0, 4), 10);
    if (!isNaN(y) && y > 2020) yearsSet.add(y);
  });
  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  const handleExportReportCsv = () => {
    if (!report) return;
    const header =
      'رقم المستند,تاريخ الإصدار,التاريخ الهجري,البائع,الرقم الضريبي للبائع,المشتري,الرقم الضريبي للمشتري,المجموع الفرعي,نسبة الضريبة,قيمة الضريبة,الإجمالي شامل الضريبة,الحالة';
    const rows = report.invoices.map(
      (inv) =>
        `"${inv.document_number}","${inv.issue_date}","${inv.hijri_date || ''}","${
          inv.seller.name
        }","${inv.seller.vat_number || ''}","${inv.buyer.name}","${
          inv.buyer.vat_number || ''
        }",${inv.subtotal},${inv.tax_rate},${inv.tax_amount},${inv.total_with_tax},"${
          inv.status === 'paid' ? 'محصلة' : 'صادرة'
        }"`
    );
    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [header, ...rows].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    link.download = `zatca-tax-invoices-${reportYear}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const hijriPreview = formatHijriDate(issueDate);
  const gregorianPreview = formatGregorianSlash(issueDate);

  return (
    <>
      <div className={previewInvoice ? 'print:hidden space-y-6' : 'space-y-6'}>
        {/* Header */}
        <div className="print:hidden">
          <Header currentUser={currentUser} />
        </div>

        {/* Isolated Module Top Bar & Navigation Tabs */}
        <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 print:hidden">
          <div>
            <div className="flex items-center gap-2.5">
              <div
                className="w-10 h-10 rounded-2xl flex items-center justify-center text-white shrink-0 transition-colors"
                style={{ backgroundColor: primaryColor }}
              >
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-extrabold text-[#18181c] flex items-center gap-2">
                  <span>قسم الفواتير الضريبية (ZATCA)</span>
                  <Badge variant="purple" size="sm">
                    قسم مستقل
                  </Badge>
                </h2>
                <p className="text-xs text-[#8a94a6] mt-0.5">
                  توليد فواتير ضريبية متوافقة مع المرحلة الأولى، حفظ هويات العمل المتعددة والشعار والألوان، وتقارير ضريبية شاملة
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 bg-[#f4f7fb] p-1.5 rounded-2xl border border-[#e2e8f0]">
            <button
              onClick={() => setActiveTab('create')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'create'
                  ? 'bg-[#18181c] text-white shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>إنشاء فاتورة ضريبية</span>
            </button>

            <button
              onClick={() => setActiveTab('history')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'history'
                  ? 'bg-[#18181c] text-white shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>سجل الفواتير ({invoices.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('reports')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'reports'
                  ? 'bg-[#18181c] text-white shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>التقارير الضريبية</span>
            </button>
          </div>
        </div>

        {/* TAB 1: CREATE TAX INVOICE (Matching the attached reference model) */}
        {activeTab === 'create' && (
          <form onSubmit={handleIssueAndOpen} className="space-y-6">
            {/* Business Identity Switcher + Logo + Primary Color Bar */}
            <div className="bg-white p-5 rounded-3xl border border-[#e2e8f0] shadow-xs space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#f1f3f7]">
                <div>
                  <h3 className="text-sm font-extrabold text-[#18181c] flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-[#7c3aed]" />
                    <span>هوية المنشأة (اسمي العمل)، الشعار واللون الأساسي</span>
                  </h3>
                  <p className="text-[11px] text-[#8a94a6] mt-0.5">
                    اختر اسم العمل المحفوظ للتعبئة التلقائية، أو ارفع الشعار وغيّر اللون الأساسي للفاتورة
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={savingSeller}
                    onClick={() => handleSaveSellerPreset(false)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f4f7fb] hover:bg-[#e2e8f0] text-xs font-bold text-[#18181c] transition-colors cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#7c3aed]" />
                    <span>تحديث المنشأة الحالية</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingSeller}
                    onClick={() => handleSaveSellerPreset(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f5f0ff] hover:bg-[#ede9fe] text-xs font-bold text-[#7c3aed] transition-colors cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>حفظ كاسم عمل جديد</span>
                  </button>
                </div>
              </div>

              {sellerSavedNotice && (
                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{sellerSavedNotice}</span>
                </div>
              )}

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                {/* Switch between saved businesses */}
                <div className="lg:col-span-5 space-y-1.5">
                  <span className="text-[11px] font-bold text-[#627084] block">
                    المنشآت المحفوظة (التبديل السريع):
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {sellerProfiles.map((sp) => {
                      const active = selectedSellerId === sp.id;
                      return (
                        <button
                          key={sp.id}
                          type="button"
                          onClick={() => applySellerProfile(sp)}
                          className={`inline-flex items-center gap-2 px-3 py-2 rounded-2xl text-xs font-bold border transition-all cursor-pointer ${
                            active
                              ? 'bg-[#18181c] text-white border-[#18181c] shadow-xs'
                              : 'bg-[#f8fafd] text-[#18181c] border-[#e2e8f0] hover:border-[#7c3aed]'
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full border border-white/60 shrink-0"
                            style={{ backgroundColor: sp.primary_color || '#18181c' }}
                          />
                          <span>{sp.business_name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Primary Color Picker */}
                <div className="lg:col-span-4 space-y-1.5">
                  <span className="text-[11px] font-bold text-[#627084] flex items-center gap-1">
                    <Palette className="w-3.5 h-3.5" />
                    <span>اللون الأساسي للفاتورة:</span>
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {PRESET_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => setPrimaryColor(c.value)}
                        title={c.label}
                        className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                          primaryColor.toLowerCase() === c.value.toLowerCase()
                            ? 'scale-110 ring-2 ring-offset-2 ring-[#7c3aed] border-white'
                            : 'border-white shadow-xs hover:scale-105'
                        }`}
                        style={{ backgroundColor: c.value }}
                      />
                    ))}
                    <label
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl border border-[#e2e8f0] bg-[#f8fafd] text-[11px] font-bold text-[#627084] cursor-pointer"
                      title="اختيار لون مخصص"
                    >
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                      />
                      <span dir="ltr">{primaryColor}</span>
                    </label>
                  </div>
                </div>

                {/* Company Logo Upload */}
                <div className="lg:col-span-3 space-y-1.5">
                  <span className="text-[11px] font-bold text-[#627084] block">شعار الشركة:</span>
                  <div className="flex items-center gap-2.5">
                    {logoUrl ? (
                      <div className="relative group">
                        <img
                          src={logoUrl}
                          alt="شعار الشركة"
                          className="w-11 h-11 rounded-xl object-contain border border-[#e2e8f0] bg-white p-1"
                        />
                        <button
                          type="button"
                          onClick={() => setLogoUrl(null)}
                          className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center shadow-xs cursor-pointer"
                          title="إزالة الشعار"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ) : null}

                    <input
                      ref={logoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleLogoUpload}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => logoInputRef.current?.click()}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-2xl border border-dashed border-[#cbd5e1] bg-[#f8fafd] hover:bg-[#f1f5f9] text-xs font-bold text-[#18181c] transition-colors cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#7c3aed]" />
                      <span>{logoUrl ? 'تغيير الشعار' : 'رفع شعار الشركة'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Main Invoice Card (Matching the attached reference form) */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-[#e2e8f0] shadow-xs space-y-8">
              {/* 1. تفاصيل المستند */}
              <section className="space-y-4">
                <h3 className="text-base font-extrabold text-[#18181c]">تفاصيل المستند</h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      رقم المستند
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={documentNumber}
                      onChange={(e) => setDocumentNumber(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm font-semibold bg-white text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      تاريخ الإصدار
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-[#627084] pointer-events-none" />
                      <input
                        type="date"
                        required
                        value={issueDate}
                        onChange={(e) => setIssueDate(e.target.value)}
                        className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm font-semibold bg-white text-left"
                      />
                    </div>
                    <p className="text-[11px] text-[#8a94a6] mt-1.5 font-medium" dir="rtl">
                      {gregorianPreview} {hijriPreview ? `• ${hijriPreview}` : ''}
                    </p>
                  </div>
                </div>
              </section>

              {/* 2. بيانات البائع */}
              <section className="space-y-4 pt-2 border-t border-[#f1f3f7]">
                <h3 className="text-base font-extrabold text-[#18181c]">بيانات البائع</h3>

                <div>
                  <label className="block text-xs font-bold text-[#627084] mb-1.5">
                    الاسم <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={sellerName}
                    onChange={(e) => setSellerName(e.target.value)}
                    placeholder="مثال: مؤسسة المسار الذكي التجارية"
                    className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      الرقم الضريبي <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      dir="ltr"
                      value={sellerVat}
                      onChange={(e) => setSellerVat(e.target.value)}
                      placeholder="3XXXXXXXXXXXXX3"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      السجل التجاري
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={sellerCr}
                      onChange={(e) => setSellerCr(e.target.value)}
                      placeholder="70XXXXXXXX"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#627084] mb-1.5">العنوان</label>
                  <input
                    type="text"
                    value={sellerAddress}
                    onChange={(e) => setSellerAddress(e.target.value)}
                    placeholder="مثال: القصيم - بريدة"
                    className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">المدينة</label>
                    <input
                      type="text"
                      value={sellerCity}
                      onChange={(e) => setSellerCity(e.target.value)}
                      placeholder="المدينة"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-[#eff6ff]/60"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      الرمز البريدي
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={sellerPostal}
                      onChange={(e) => setSellerPostal(e.target.value)}
                      placeholder="51411"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">الجوال</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={sellerPhone}
                      onChange={(e) => setSellerPhone(e.target.value)}
                      placeholder="05XXXXXXXX"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      البريد الإلكتروني
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      value={sellerEmail}
                      onChange={(e) => setSellerEmail(e.target.value)}
                      placeholder="info@company.sa"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>
                </div>
              </section>

              {/* 3. بيانات المشتري */}
              <section className="space-y-4 pt-4 border-t border-[#f1f3f7]">
                <h3 className="text-base font-extrabold text-[#18181c]">بيانات المشتري</h3>

                <div>
                  <label className="block text-xs font-bold text-[#627084] mb-1.5">
                    الاسم <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="مثال: مركز قدراتي"
                    className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      الرقم الضريبي
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={buyerVat}
                      onChange={(e) => setBuyerVat(e.target.value)}
                      placeholder="3XXXXXXXXXXXXX3"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      السجل التجاري
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={buyerCr}
                      onChange={(e) => setBuyerCr(e.target.value)}
                      placeholder="XXXXXXXXXX"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#627084] mb-1.5">العنوان</label>
                  <input
                    type="text"
                    value={buyerAddress}
                    onChange={(e) => setBuyerAddress(e.target.value)}
                    className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">المدينة</label>
                    <input
                      type="text"
                      value={buyerCity}
                      onChange={(e) => setBuyerCity(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      الرمز البريدي
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={buyerPostal}
                      onChange={(e) => setBuyerPostal(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">الجوال</label>
                    <input
                      type="tel"
                      dir="ltr"
                      value={buyerPhone}
                      onChange={(e) => setBuyerPhone(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      البريد الإلكتروني
                    </label>
                    <input
                      type="email"
                      dir="ltr"
                      value={buyerEmail}
                      onChange={(e) => setBuyerEmail(e.target.value)}
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30 text-sm bg-white text-left"
                    />
                  </div>
                </div>
              </section>

              {/* 4. بنود المستند + ملخص الضريبة والإجراءات (مطابق للصورة 3) */}
              <section className="pt-4 border-t border-[#f1f3f7] grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
                {/* Right Column (Items + Notes/Terms) */}
                <div className="xl:col-span-8 space-y-6">
                  <div className="space-y-3">
                    <h3 className="text-base font-extrabold text-[#18181c]">بنود المستند</h3>

                    {/* Table Column Headers (Desktop) */}
                    <div className="hidden sm:grid grid-cols-12 gap-2.5 px-2 text-xs font-bold text-[#8a94a6]">
                      <div className="col-span-5">الوصف</div>
                      <div className="col-span-2 text-center">الكمية</div>
                      <div className="col-span-2 text-center">السعر</div>
                      <div className="col-span-1 text-center">خصم %</div>
                      <div className="col-span-2 text-left pl-6">الإجمالي</div>
                    </div>

                    <div className="space-y-2.5">
                      {items.map((item) => {
                        const lineRaw =
                          (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
                        const lineNet =
                          lineRaw *
                          (1 - Math.min(100, Math.max(0, Number(item.discount_percent) || 0)) / 100);

                        return (
                          <div
                            key={item.id}
                            className="grid grid-cols-12 gap-2.5 items-center py-2 border-b border-[#f1f3f7]"
                          >
                            {/* Description */}
                            <div className="col-span-12 sm:col-span-5">
                              <input
                                type="text"
                                required
                                value={item.description}
                                onChange={(e) =>
                                  handleUpdateItem(item.id, 'description', e.target.value)
                                }
                                placeholder="وصف الخدمة أو المنتج..."
                                className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
                              />
                            </div>

                            {/* Quantity */}
                            <div className="col-span-4 sm:col-span-2">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.quantity}
                                onChange={(e) =>
                                  handleUpdateItem(
                                    item.id,
                                    'quantity',
                                    Math.max(0, Number(e.target.value))
                                  )
                                }
                                className="w-full px-3 py-2.5 rounded-2xl border border-[#e2e8f0] text-sm text-center bg-white focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
                              />
                            </div>

                            {/* Unit Price */}
                            <div className="col-span-4 sm:col-span-2 relative">
                              <input
                                type="number"
                                min="0"
                                step="any"
                                dir="ltr"
                                value={item.unit_price}
                                onChange={(e) =>
                                  handleUpdateItem(
                                    item.id,
                                    'unit_price',
                                    Math.max(0, Number(e.target.value))
                                  )
                                }
                                className="w-full px-3 pl-8 py-2.5 rounded-2xl border border-[#e2e8f0] text-sm bg-white text-left focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
                              />
                              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[10px] text-[#8a94a6] pointer-events-none">
                                ر.س
                              </span>
                            </div>

                            {/* Discount % */}
                            <div className="col-span-4 sm:col-span-1 relative">
                              <input
                                type="number"
                                min="0"
                                max="100"
                                dir="ltr"
                                value={item.discount_percent}
                                onChange={(e) =>
                                  handleUpdateItem(
                                    item.id,
                                    'discount_percent',
                                    Math.min(100, Math.max(0, Number(e.target.value)))
                                  )
                                }
                                className="w-full px-2 pl-5 py-2.5 rounded-2xl border border-[#e2e8f0] text-sm bg-white text-left focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
                              />
                              <span className="absolute left-2 top-1/2 -translate-y-1/2 text-[10px] text-[#8a94a6] pointer-events-none">
                                %
                              </span>
                            </div>

                            {/* Line Total + Delete */}
                            <div className="col-span-12 sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                              <span className="text-xs font-extrabold text-[#18181c]" dir="ltr">
                                {formatMoney(lineNet)}
                              </span>
                              <button
                                type="button"
                                disabled={items.length <= 1}
                                onClick={() => handleRemoveItem(item.id)}
                                className="p-1.5 rounded-xl text-[#8a94a6] hover:text-rose-600 hover:bg-rose-50 disabled:opacity-30 transition-colors cursor-pointer"
                                title="حذف البند"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Full-width Add Item button */}
                    <button
                      type="button"
                      onClick={handleAddItem}
                      className="w-full py-3 rounded-2xl border border-[#e2e8f0] hover:border-[#7c3aed] hover:bg-[#f8fafd] text-xs font-bold text-[#18181c] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                    >
                      <Plus className="w-4 h-4" />
                      <span>إضافة بند</span>
                    </button>
                  </div>

                  {/* ملاحظات وشروط */}
                  <div className="space-y-3 pt-2">
                    <h3 className="text-base font-extrabold text-[#18181c]">ملاحظات وشروط</h3>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="ملاحظات"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
                    />
                    <textarea
                      rows={2}
                      value={terms}
                      onChange={(e) => setTerms(e.target.value)}
                      placeholder="الشروط والأحكام"
                      className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
                    />
                  </div>
                </div>

                {/* Left Column (Tax Rate, Summary Box, ZATCA Badge, Action Buttons) */}
                <div className="xl:col-span-4 space-y-4">
                  {/* نسبة الضريبة */}
                  <div>
                    <label className="block text-xs font-bold text-[#627084] mb-1.5">
                      نسبة الضريبة
                    </label>
                    <div className="relative">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="any"
                        dir="ltr"
                        value={taxRate}
                        onChange={(e) => setTaxRate(Math.max(0, Number(e.target.value)))}
                        className="w-full px-4 pl-10 py-3 rounded-2xl border border-[#e2e8f0] text-sm font-bold bg-white text-left focus:outline-none focus:ring-2 focus:ring-[#7c3aed]/30"
                      />
                      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs text-[#8a94a6] font-bold">
                        %
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <button
                        type="button"
                        onClick={() => setTaxRate(15)}
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border cursor-pointer ${
                          taxRate === 15
                            ? 'bg-[#18181c] text-white border-[#18181c]'
                            : 'bg-[#f8fafd] text-[#627084] border-[#e2e8f0]'
                        }`}
                      >
                        15% (الضريبة القياسية)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTaxRate(0)}
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border cursor-pointer ${
                          taxRate === 0
                            ? 'bg-[#18181c] text-white border-[#18181c]'
                            : 'bg-[#f8fafd] text-[#627084] border-[#e2e8f0]'
                        }`}
                      >
                        0% (معفى / صفري)
                      </button>
                    </div>
                  </div>

                  {/* Summary Totals Card */}
                  <div className="p-5 rounded-3xl border border-[#e2e8f0] bg-white space-y-3 shadow-xs">
                    <div className="flex items-center justify-between text-xs text-[#627084]">
                      <span>المجموع الفرعي</span>
                      <span className="font-bold text-[#18181c]" dir="ltr">
                        {formatMoney(calculations.subtotal)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#627084]">
                      <span>المبلغ الخاضع للضريبة</span>
                      <span className="font-bold text-[#18181c]" dir="ltr">
                        {formatMoney(calculations.taxableAmount)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs text-[#627084]">
                      <span>ضريبة القيمة المضافة ({taxRate}%)</span>
                      <span className="font-bold text-[#18181c]" dir="ltr">
                        {formatMoney(calculations.taxAmount)}
                      </span>
                    </div>

                    <div className="pt-3 border-t border-[#f1f3f7] flex items-center justify-between">
                      <span className="text-sm font-extrabold text-[#18181c]">
                        الإجمالي شامل الضريبة
                      </span>
                      <span
                        className="text-xl font-black"
                        style={{ color: primaryColor }}
                        dir="ltr"
                      >
                        {formatMoney(calculations.totalWithTax)}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#8a94a6] pt-1 leading-relaxed">
                      المبلغ كتابة: {calculations.amountInWords}
                    </p>
                  </div>

                  {/* ZATCA Compliance Notice */}
                  <div className="px-4 py-3 rounded-2xl border border-[#e2e8f0] bg-[#f8fafd] flex items-center justify-center gap-2 text-xs font-bold text-[#18181c]">
                    <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: primaryColor }} />
                    <span>متوافق مع المرحلة الأولى للفوترة الإلكترونية</span>
                  </div>

                  {formError && (
                    <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                      {formError}
                    </div>
                  )}

                  {/* Primary Action Row matching screenshot 3 */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-xs font-extrabold text-white shadow-md transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                      style={{ backgroundColor: primaryColor }}
                    >
                      <Download className="w-4 h-4" />
                      <span>{submitting ? 'جاري الحفظ...' : 'حفظ وتحميل PDF'}</span>
                    </button>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleIssueAndOpen(undefined, false)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-2xl border border-[#e2e8f0] bg-white hover:bg-[#f8fafd] text-xs font-bold text-[#18181c] cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>طباعة</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleResetDocument}
                      className="inline-flex items-center justify-center gap-1.5 px-3 py-3 rounded-2xl text-xs font-bold text-[#627084] hover:text-[#18181c] hover:bg-[#f4f7fb] cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>مستند جديد</span>
                    </button>
                  </div>

                  <div className="text-center">
                    <span className="inline-block px-3 py-1 rounded-full border border-[#e2e8f0] text-[10px] font-semibold text-[#627084] bg-white">
                      متوافق مع المرحلة الأولى للفوترة الإلكترونية
                    </span>
                  </div>
                </div>
              </section>
            </div>
          </form>
        )}

        {/* TAB 2: SAVED TAX INVOICES HISTORY */}
        {activeTab === 'history' && (
          <div className="space-y-4">
            {/* Search & Seller Filter */}
            <div className="bg-white p-4 rounded-3xl border border-[#f1f3f7] shadow-xs flex flex-wrap items-center justify-between gap-3">
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8a94a6]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث برقم المستند، البائع، المشتري، الرقم الضريبي..."
                  className="pr-9 pl-4 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-[#f8fafd] w-72 focus:outline-none focus:ring-1 focus:ring-[#7c3aed]"
                />
              </div>

              <select
                value={historySellerFilter}
                onChange={(e) => setHistorySellerFilter(e.target.value)}
                className="px-3.5 py-2 rounded-xl border border-[#e2e8f0] text-xs font-bold bg-white text-[#18181c]"
              >
                <option value="all">كل أسماء العمل / البائعين</option>
                {uniqueSellerNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="bg-white rounded-3xl border border-[#f1f3f7] p-5 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-[#f1f3f7] text-[#8a94a6] font-bold text-xs">
                      <th className="py-3 px-4">رقم المستند</th>
                      <th className="py-3 px-4">المنشأة البائعة</th>
                      <th className="py-3 px-4">المشتري</th>
                      <th className="py-3 px-4">تاريخ الإصدار</th>
                      <th className="py-3 px-4">المبلغ الفرعي</th>
                      <th className="py-3 px-4">الضريبة</th>
                      <th className="py-3 px-4">الإجمالي شامل الضريبة</th>
                      <th className="py-3 px-4">الحالة</th>
                      <th className="py-3 px-4 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f3f7]">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-12 text-center text-xs text-[#8a94a6]">
                          لا توجد فواتير ضريبية محفوظة مطابقة للبحث
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((inv) => (
                        <tr key={inv.id} className="hover:bg-[#f8fafd] transition-colors">
                          <td className="py-3.5 px-4 font-extrabold text-xs text-[#18181c]">
                            <button
                              onClick={() => setPreviewInvoice(inv)}
                              className="hover:text-[#7c3aed] cursor-pointer"
                              dir="ltr"
                            >
                              {inv.document_number}
                            </button>
                          </td>

                          <td className="py-3.5 px-4 text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className="w-2.5 h-2.5 rounded-full shrink-0"
                                style={{ backgroundColor: inv.primary_color || '#18181c' }}
                              />
                              <span className="font-bold text-[#18181c]">{inv.seller.name}</span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-xs">
                            <p className="font-bold text-[#18181c]">{inv.buyer.name}</p>
                            {inv.buyer.vat_number && (
                              <span className="text-[10px] text-[#8a94a6]" dir="ltr">
                                {inv.buyer.vat_number}
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-xs text-[#627084]">
                            <span className="block" dir="ltr">
                              {formatGregorianSlash(inv.issue_date)}
                            </span>
                            {inv.hijri_date && (
                              <span className="text-[10px] text-[#8a94a6]">{inv.hijri_date}</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-xs font-semibold text-[#627084]" dir="ltr">
                            {formatMoney(inv.subtotal)}
                          </td>

                          <td className="py-3.5 px-4 text-xs font-semibold text-[#627084]" dir="ltr">
                            {formatMoney(inv.tax_amount)} ({inv.tax_rate}%)
                          </td>

                          <td
                            className="py-3.5 px-4 text-xs font-black"
                            style={{ color: inv.primary_color || '#18181c' }}
                            dir="ltr"
                          >
                            {formatMoney(inv.total_with_tax)}
                          </td>

                          <td className="py-3.5 px-4">
                            {inv.status === 'paid' ? (
                              <Badge variant="emerald" size="sm">
                                محصلة
                              </Badge>
                            ) : inv.status === 'cancelled' ? (
                              <Badge variant="rose" size="sm">
                                ملغاة
                              </Badge>
                            ) : (
                              <Badge variant="purple" size="sm">
                                صادرة
                              </Badge>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => setDownloadingInvoice(inv)}
                                disabled={downloadingInvoice?.id === inv.id}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#18181c] text-white hover:opacity-90 text-[11px] font-bold cursor-pointer disabled:opacity-60"
                                title="تحميل ملف الفاتورة بصيغة PDF مباشرة"
                              >
                                {downloadingInvoice?.id === inv.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5" />
                                )}
                                <span>تحميل</span>
                              </button>

                              <button
                                onClick={() => {
                                  setAutoDownloadPreview(false);
                                  setPreviewInvoice(inv);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f5f0ff] text-[#7c3aed] hover:bg-[#ede9fe] text-[11px] font-bold cursor-pointer"
                                title="معاينة الفاتورة الضريبية"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>عرض</span>
                              </button>

                              <button
                                onClick={() => handleDuplicateToEditor(inv)}
                                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#8a94a6] hover:text-[#18181c] cursor-pointer"
                                title="تكرار البيانات في مستند جديد"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>

                              {inv.status === 'issued' && (
                                <button
                                  onClick={() => handleMarkPaid(inv)}
                                  className="p-1.5 rounded-lg hover:bg-emerald-50 text-[#8a94a6] hover:text-emerald-600 cursor-pointer"
                                  title="تأكيد التحصيل"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {isManager && (
                                <button
                                  onClick={() => {
                                    setDeleteTargetId(inv.id);
                                    setDeleteModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg hover:bg-rose-50 text-[#8a94a6] hover:text-rose-600 cursor-pointer"
                                  title="حذف الفاتورة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: ISOLATED TAX INVOICES REPORT */}
        {activeTab === 'reports' && report && (
          <div className="space-y-6">
            {/* Report Filter Bar */}
            <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs flex flex-wrap items-center justify-between gap-4 print:hidden">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={reportYear}
                  onChange={(e) => setReportYear(Number(e.target.value))}
                  className="px-3.5 py-2 rounded-xl border border-[#e2e8f0] text-xs font-bold bg-white text-[#18181c]"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      سنة {yr}
                    </option>
                  ))}
                </select>

                <select
                  value={reportSellerFilter}
                  onChange={(e) => setReportSellerFilter(e.target.value)}
                  className="px-3.5 py-2 rounded-xl border border-[#e2e8f0] text-xs font-bold bg-white text-[#18181c]"
                >
                  <option value="all">جميع أسماء العمل</option>
                  {uniqueSellerNames.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={handleExportReportCsv}
                  variant="secondary"
                  size="md"
                  icon={<Download className="w-4 h-4 text-[#7c3aed]" />}
                >
                  تصدير CSV
                </Button>
                <Button
                  onClick={() => window.print()}
                  variant="primary"
                  size="md"
                  icon={<Printer className="w-4 h-4" />}
                >
                  طباعة التقرير PDF
                </Button>
              </div>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
                <span className="text-xs font-bold text-[#8a94a6] block mb-1">
                  عدد الفواتير الضريبية ({reportYear})
                </span>
                <p className="text-2xl font-black text-[#18181c]">
                  {report.totalInvoices} فواتير
                </p>
              </div>

              <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
                <span className="text-xs font-bold text-[#8a94a6] block mb-1">
                  المبالغ قبل الضريبة
                </span>
                <p className="text-2xl font-black text-[#18181c]" dir="ltr">
                  {formatMoney(report.totalSubtotal)}
                </p>
              </div>

              <div className="bg-amber-50/50 p-5 rounded-3xl border border-amber-200 shadow-xs">
                <span className="text-xs font-bold text-amber-800 block mb-1">
                  إجمالي ضريبة القيمة المضافة
                </span>
                <p className="text-2xl font-black text-amber-900" dir="ltr">
                  {formatMoney(report.totalTaxAmount)}
                </p>
              </div>

              <div className="bg-[#faf5ff] p-5 rounded-3xl border border-[#e9d5ff] shadow-xs">
                <span className="text-xs font-bold text-[#7c3aed] block mb-1">
                  الإجمالي الكلي شامل الضريبة
                </span>
                <p className="text-2xl font-black text-[#581c87]" dir="ltr">
                  {formatMoney(report.totalWithTax)}
                </p>
              </div>
            </div>

            {/* Monthly Stats + Seller Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Monthly Table (8 cols) */}
              <div className="lg:col-span-8 bg-white p-6 rounded-3xl border border-[#f1f3f7] shadow-xs space-y-4">
                <h3 className="text-sm font-extrabold text-[#18181c] flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#7c3aed]" />
                  <span>التقرير الشهري للفواتير الضريبية — عام {reportYear}</span>
                </h3>

                <div className="overflow-x-auto rounded-2xl border border-[#f1f3f7]">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#f8fafd] text-[#627084] font-bold border-b border-[#f1f3f7]">
                      <tr>
                        <th className="py-3 px-4">الشهر</th>
                        <th className="py-3 px-4">عدد الفواتير</th>
                        <th className="py-3 px-4">قبل الضريبة</th>
                        <th className="py-3 px-4">الضريبة</th>
                        <th className="py-3 px-4">الإجمالي شامل الضريبة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f1f3f7]">
                      {report.monthlyStats.map((m) => (
                        <tr
                          key={m.monthKey}
                          className={
                            m.count > 0 ? 'bg-white font-semibold' : 'bg-white text-[#94a3b8]'
                          }
                        >
                          <td className="py-2.5 px-4 font-bold text-[#18181c]">{m.label}</td>
                          <td className="py-2.5 px-4">{m.count}</td>
                          <td className="py-2.5 px-4" dir="ltr">
                            {formatMoney(m.subtotal)}
                          </td>
                          <td className="py-2.5 px-4" dir="ltr">
                            {formatMoney(m.taxAmount)}
                          </td>
                          <td className="py-2.5 px-4 font-extrabold text-[#7c3aed]" dir="ltr">
                            {formatMoney(m.totalWithTax)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Seller Breakdown (4 cols) */}
              <div className="lg:col-span-4 bg-white p-6 rounded-3xl border border-[#f1f3f7] shadow-xs space-y-4">
                <h3 className="text-sm font-extrabold text-[#18181c] flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#7c3aed]" />
                  <span>تفصيل أسماء العمل والمنشآت</span>
                </h3>

                <div className="space-y-3">
                  {report.sellerBreakdown.length === 0 ? (
                    <p className="text-xs text-[#8a94a6]">لا توجد فواتير في هذه السنة.</p>
                  ) : (
                    report.sellerBreakdown.map((sb, idx) => (
                      <div
                        key={idx}
                        className="p-4 rounded-2xl bg-[#f8fafd] border border-[#e2e8f0] space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3 h-3 rounded-full shrink-0"
                              style={{ backgroundColor: sb.primaryColor }}
                            />
                            <span className="font-extrabold text-xs text-[#18181c]">
                              {sb.sellerName}
                            </span>
                          </div>
                          <Badge variant="slate" size="sm">
                            {sb.count} فواتير
                          </Badge>
                        </div>
                        <p className="text-[11px] text-[#8a94a6]" dir="ltr">
                          VAT: {sb.vatNumber}
                        </p>
                        <div className="flex items-center justify-between pt-1 text-xs">
                          <span className="text-[#627084]">الإجمالي شامل الضريبة:</span>
                          <strong style={{ color: sb.primaryColor }} dir="ltr">
                            {formatMoney(sb.totalWithTax)}
                          </strong>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="تأكيد حذف الفاتورة الضريبية"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-rose-50 text-rose-800 border border-rose-200">
              <AlertTriangle className="w-6 h-6 shrink-0 text-rose-600" />
              <p className="text-xs leading-relaxed">
                هل أنت متأكد من حذف هذه الفاتورة الضريبية نهائياً من السجل؟
              </p>
            </div>
            <div className="flex items-center justify-end gap-3 pt-2">
              <Button variant="outline" size="md" onClick={() => setDeleteModalOpen(false)}>
                تراجع
              </Button>
              <Button
                variant="danger"
                size="md"
                isLoading={submitting}
                onClick={handleConfirmDelete}
                icon={<Trash2 className="w-4 h-4" />}
              >
                حذف نهائي
              </Button>
            </div>
          </div>
        </Modal>
      </div>

      {/* ZATCA Printable Tax Invoice Preview */}
      <TaxInvoicePreview
        invoice={previewInvoice}
        onClose={() => {
          setPreviewInvoice(null);
          setAutoDownloadPreview(false);
        }}
        onMarkPaid={handleMarkPaid}
        actionLoading={actionLoading}
        autoDownloadPdf={autoDownloadPreview}
        onAutoDownloadDone={() => setAutoDownloadPreview(false)}
      />

      {/* Off-screen PDF renderer for direct Download button in Actions column */}
      {downloadingInvoice && (
        <div
          aria-hidden="true"
          className="fixed -left-[10000px] top-0 pointer-events-none bg-white print:hidden"
        >
          <TaxInvoiceSheet
            ref={directPdfRef}
            invoice={downloadingInvoice}
            qrDataUrl={directQrUrl}
            forceDesktopLayout
          />
        </div>
      )}
    </>
  );
}
