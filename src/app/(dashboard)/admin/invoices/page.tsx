'use client';

import React, { useState, useEffect } from 'react';
import {
  getCurrentUser,
  getInvoices,
  getClientServices,
  createInvoice,
  updateInvoice,
  convertProformaToFinal,
  deleteInvoice,
  getInvoiceSummaryReport,
} from '@/lib/supabase/actions';
import { Header } from '@/components/layout/header';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { InvoicePreviewModal } from '@/components/invoices/invoice-preview-modal';
import {
  Receipt,
  PlusCircle,
  Search,
  Printer,
  Download,
  Edit2,
  Trash2,
  Eye,
  CheckCircle2,
  Clock,
  Sparkles,
  FileText,
  ArrowRightLeft,
  UserCheck,
  UserPlus,
  Calendar,
  BarChart3,
  AlertTriangle,
  Plus,
  X,
} from 'lucide-react';
import {
  Invoice,
  InvoiceType,
  InvoiceStatus,
  InvoiceSummaryReport,
  ClientService,
  Profile,
} from '@/lib/types/database';

interface DraftItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
}

const MONTH_NAMES = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export default function InvoicesPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clientServices, setClientServices] = useState<ClientService[]>([]);
  const [summaryReport, setSummaryReport] = useState<InvoiceSummaryReport | null>(null);
  const [loading, setLoading] = useState(true);

  // Tabs: 'final' | 'proforma' | 'all' | 'summary'
  const [activeTab, setActiveTab] = useState<'final' | 'proforma' | 'all' | 'summary'>('final');

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'linked' | 'external'>('all');

  // Summary Filters
  const currentYear = new Date().getFullYear();
  const currentMonth = new Date().getMonth() + 1;
  const [summaryPeriodType, setSummaryPeriodType] = useState<'monthly' | 'yearly'>('monthly');
  const [summaryYear, setSummaryYear] = useState<number>(currentYear);
  const [summaryMonth, setSummaryMonth] = useState<number>(currentMonth);

  // Preview Modal
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [invoiceType, setInvoiceType] = useState<InvoiceType>('final');
  const [invoiceStatus, setInvoiceStatus] = useState<InvoiceStatus>('pending');
  const [isExternalClient, setIsExternalClient] = useState<boolean>(true);
  const [selectedServiceId, setSelectedServiceId] = useState<string>('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [items, setItems] = useState<DraftItem[]>([
    { id: 'draft-1', description: '', quantity: 1, unit_price: 0 },
  ]);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [taxRate, setTaxRate] = useState<number>(0);
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Delete Confirmation Modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const loadData = async (
    pType = summaryPeriodType,
    yr = summaryYear,
    mo = summaryMonth
  ) => {
    try {
      const [u, invs, srvs, rep] = await Promise.all([
        getCurrentUser(),
        getInvoices(),
        getClientServices(),
        getInvoiceSummaryReport({ periodType: pType, year: yr, month: mo }),
      ]);
      setCurrentUser(u);
      setInvoices(invs);
      setClientServices(srvs);
      setSummaryReport(rep);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    if (!loading) {
      getInvoiceSummaryReport({
        periodType: summaryPeriodType,
        year: summaryYear,
        month: summaryMonth,
      }).then(setSummaryReport);
    }
  }, [summaryPeriodType, summaryYear, summaryMonth]);

  if (loading || !currentUser) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-[#7c3aed] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isManager = currentUser.role === 'manager';

  const formatMoney = (amount: number) =>
    new Intl.NumberFormat('ar-SA', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(
      amount
    ) + ' ر.س';

  // Aggregate KPI totals across all invoices
  const finalInvoicesList = invoices.filter(
    (i) => i.invoice_type === 'final' && i.status !== 'cancelled'
  );
  const proformaInvoicesList = invoices.filter(
    (i) => i.invoice_type === 'proforma' && i.status !== 'cancelled'
  );
  const paidInvoicesList = finalInvoicesList.filter((i) => i.status === 'paid');
  const pendingInvoicesList = finalInvoicesList.filter((i) => i.status === 'pending');

  const totalFinalAmount = finalInvoicesList.reduce((s, i) => s + i.total_amount, 0);
  const totalPaidAmount = paidInvoicesList.reduce((s, i) => s + i.total_amount, 0);
  const totalPendingAmount = pendingInvoicesList.reduce((s, i) => s + i.total_amount, 0);
  const totalProformaAmount = proformaInvoicesList.reduce((s, i) => s + i.total_amount, 0);

  // Open create modal
  const handleOpenCreate = (type: InvoiceType) => {
    setEditingId(null);
    setInvoiceType(type);
    setInvoiceStatus(type === 'proforma' ? 'proforma' : 'pending');
    setIsExternalClient(type === 'proforma');
    setSelectedServiceId('');
    setClientName('');
    setClientPhone('');
    setClientEmail('');
    setItems([{ id: `d-${Date.now()}`, description: '', quantity: 1, unit_price: 0 }]);
    setDiscountAmount(0);
    setTaxRate(0);
    const today = new Date().toISOString().split('T')[0];
    const nextWeek = new Date();
    nextWeek.setDate(nextWeek.getDate() + (type === 'proforma' ? 14 : 7));
    setIssueDate(today);
    setDueDate(nextWeek.toISOString().split('T')[0]);
    setNotes('');
    setModalOpen(true);
  };

  // Open edit modal
  const handleOpenEdit = (inv: Invoice) => {
    setEditingId(inv.id);
    setInvoiceType(inv.invoice_type);
    setInvoiceStatus(inv.status);
    setIsExternalClient(inv.is_external_client);
    setSelectedServiceId(inv.client_service_id || '');
    setClientName(inv.client_name);
    setClientPhone(inv.client_phone || '');
    setClientEmail(inv.client_email || '');
    setItems(
      inv.items.length > 0
        ? inv.items.map((it) => ({
            id: it.id,
            description: it.description,
            quantity: it.quantity,
            unit_price: it.unit_price,
          }))
        : [{ id: `d-${Date.now()}`, description: '', quantity: 1, unit_price: 0 }]
    );
    setDiscountAmount(inv.discount_amount || 0);
    setTaxRate(inv.tax_rate || 0);
    setIssueDate(inv.issue_date);
    setDueDate(inv.due_date || '');
    setNotes(inv.notes || '');
    setModalOpen(true);
  };

  // Auto-fill when selecting a registered service
  const handleSelectRegisteredService = (srvId: string) => {
    setSelectedServiceId(srvId);
    const srv = clientServices.find((s) => s.id === srvId);
    if (srv) {
      setClientName(srv.client_name);
      setClientPhone(srv.phone || '');
      setItems([
        {
          id: `d-${Date.now()}`,
          description: srv.service_name,
          quantity: 1,
          unit_price: srv.price,
        },
      ]);
      if (srv.notes && !notes) {
        setNotes(srv.notes);
      }
    }
  };

  // Line items helpers
  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      { id: `d-${Date.now()}-${prev.length}`, description: '', quantity: 1, unit_price: 0 },
    ]);
  };

  const handleRemoveItem = (id: string) => {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((it) => it.id !== id));
  };

  const handleUpdateItem = (id: string, field: keyof DraftItem, value: string | number) => {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, [field]: value } : it))
    );
  };

  // Live totals calculation in modal
  const modalSubtotal = items.reduce(
    (sum, it) => sum + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0),
    0
  );
  const modalSafeDiscount = Math.min(modalSubtotal, Math.max(0, Number(discountAmount) || 0));
  const modalTaxable = Math.max(0, modalSubtotal - modalSafeDiscount);
  const modalTaxAmount = Math.round(modalTaxable * ((Number(taxRate) || 0) / 100) * 100) / 100;
  const modalTotal = Math.round((modalTaxable + modalTaxAmount) * 100) / 100;

  const handleSubmitInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    const validItems = items.filter((it) => it.description.trim().length > 0);
    if (!clientName.trim() || validItems.length === 0) return;

    setSubmitting(true);
    try {
      const payload = {
        invoice_type: invoiceType,
        status: invoiceType === 'proforma' ? ('proforma' as InvoiceStatus) : invoiceStatus,
        client_service_id: !isExternalClient && selectedServiceId ? selectedServiceId : null,
        is_external_client: isExternalClient,
        client_name: clientName.trim(),
        client_phone: clientPhone.trim() || null,
        client_email: clientEmail.trim() || null,
        items: validItems.map((it) => ({
          id: it.id,
          description: it.description.trim(),
          quantity: Number(it.quantity) || 1,
          unit_price: Number(it.unit_price) || 0,
        })),
        discount_amount: Number(discountAmount) || 0,
        tax_rate: Number(taxRate) || 0,
        issue_date: issueDate,
        due_date: dueDate || null,
        notes: notes.trim() || null,
      };

      if (editingId) {
        await updateInvoice(editingId, payload);
      } else {
        const created = await createInvoice(payload);
        setPreviewInvoice(created);
      }
      setModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleConvertProforma = async (inv: Invoice) => {
    setActionLoading(true);
    try {
      const updated = await convertProformaToFinal(inv.id, false);
      if (updated && previewInvoice?.id === inv.id) {
        setPreviewInvoice(updated);
      }
      await loadData();
    } finally {
      setActionLoading(false);
    }
  };

  const handleMarkPaid = async (inv: Invoice) => {
    setActionLoading(true);
    try {
      await updateInvoice(inv.id, { status: 'paid' });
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
      await deleteInvoice(deleteTargetId);
      setDeleteModalOpen(false);
      setDeleteTargetId(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered invoices for table tabs
  const filteredInvoices = invoices.filter((inv) => {
    if (activeTab === 'final' && inv.invoice_type !== 'final') return false;
    if (activeTab === 'proforma' && inv.invoice_type !== 'proforma') return false;
    if (sourceFilter === 'linked' && inv.is_external_client) return false;
    if (sourceFilter === 'external' && !inv.is_external_client) return false;

    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      inv.invoice_number.toLowerCase().includes(q) ||
      inv.client_name.toLowerCase().includes(q) ||
      (inv.client_phone || '').includes(q) ||
      inv.items.some((it) => it.description.toLowerCase().includes(q))
    );
  });

  // Available years for summary selector
  const yearsSet = new Set<number>([currentYear, 2026, 2025]);
  invoices.forEach((i) => {
    const y = parseInt((i.issue_date || '').slice(0, 4), 10);
    if (!isNaN(y) && y > 2020) yearsSet.add(y);
  });
  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  // CSV Export for Monthly/Yearly Summary
  const handleExportSummaryCsv = () => {
    if (!summaryReport) return;
    const typeLabel = (t: InvoiceType) => (t === 'proforma' ? 'مبدئية' : 'نهائية');
    const statusLabel = (s: InvoiceStatus) =>
      s === 'paid'
        ? 'مدفوعة'
        : s === 'pending'
        ? 'بانتظار السداد'
        : s === 'proforma'
        ? 'مبدئية'
        : 'ملغاة';

    const header =
      'رقم الفاتورة,النوع,الحالة,العميل,الجوال,تصنيف العميل,تاريخ الإصدار,المجموع الفرعي,الخصم,الضريبة,الإجمالي النهائي';
    const rows = summaryReport.invoices.map(
      (inv) =>
        `"${inv.invoice_number}","${typeLabel(inv.invoice_type)}","${statusLabel(inv.status)}","${
          inv.client_name
        }","${inv.client_phone || ''}","${
          inv.is_external_client ? 'خارجي / مبدئي' : 'مرتبط بخدمة مسجلة'
        }","${inv.issue_date}",${inv.subtotal},${inv.discount_amount},${inv.tax_amount},${
          inv.total_amount
        }`
    );

    const csv = 'data:text/csv;charset=utf-8,\uFEFF' + [header, ...rows].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csv);
    const suffix =
      summaryPeriodType === 'monthly'
        ? `${summaryYear}-${String(summaryMonth).padStart(2, '0')}`
        : `${summaryYear}`;
    link.download = `aljouza-invoices-summary-${suffix}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const renderStatusBadge = (inv: Invoice) => {
    if (inv.invoice_type === 'proforma' || inv.status === 'proforma') {
      return (
        <Badge variant="purple" size="sm" className="gap-1">
          <Sparkles className="w-3 h-3" />
          <span>مبدئية</span>
        </Badge>
      );
    }
    if (inv.status === 'paid') {
      return (
        <Badge variant="emerald" size="sm" className="gap-1">
          <CheckCircle2 className="w-3 h-3" />
          <span>مدفوعة</span>
        </Badge>
      );
    }
    if (inv.status === 'cancelled') {
      return (
        <Badge variant="rose" size="sm">
          ملغاة
        </Badge>
      );
    }
    return (
      <Badge variant="amber" size="sm" className="gap-1">
        <Clock className="w-3 h-3" />
        <span>بانتظار السداد</span>
      </Badge>
    );
  };

  return (
    <>
      <div className={previewInvoice ? 'print:hidden space-y-6' : 'space-y-6'}>
        {/* Header */}
        <div className="print:hidden">
          <Header currentUser={currentUser} />
        </div>

        {/* Top Banner & Quick Actions */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs print:hidden">
          <div>
            <h2 className="text-xl font-extrabold text-[#18181c] flex items-center gap-2">
              <Receipt className="w-6 h-6 text-[#7c3aed]" />
              <span>نظام الفواتير وعروض الأسعار</span>
            </h2>
            <p className="text-xs text-[#8a94a6] mt-0.5">
              إصدار فواتير الخدمات المنجزة، الفواتير المبدئية، الفواتير الخارجية، واستخراج الملخصات الشهرية والسنوية
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              onClick={() => handleOpenCreate('final')}
              variant="primary"
              size="md"
              icon={<PlusCircle className="w-4 h-4 text-amber-300" />}
            >
              فاتورة خدمة جديدة
            </Button>

            <Button
              onClick={() => handleOpenCreate('proforma')}
              variant="secondary"
              size="md"
              icon={<Sparkles className="w-4 h-4 text-[#7c3aed]" />}
            >
              فاتورة مبدئية (عرض سعر)
            </Button>
          </div>
        </div>

        {/* KPI Cards Row (hidden on print when viewing summary to keep summary clean, or visible in dashboard) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
          <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
            <div className="flex items-center justify-between text-[#8a94a6] mb-2">
              <span className="text-xs font-bold text-[#627084]">إجمالي الفواتير النهائية</span>
              <div className="w-8 h-8 rounded-xl bg-[#f5f0ff] text-[#7c3aed] flex items-center justify-center">
                <FileText className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#18181c]">{formatMoney(totalFinalAmount)}</p>
            <p className="text-[11px] text-[#8a94a6] mt-1">
              عدد الفواتير المعتمدة: {finalInvoicesList.length}
            </p>
          </div>

          <div className="bg-emerald-50/50 p-5 rounded-3xl border border-emerald-200 shadow-xs">
            <div className="flex items-center justify-between text-emerald-700 mb-2">
              <span className="text-xs font-bold">الفواتير المحصلة (المدفوعة)</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-emerald-900">{formatMoney(totalPaidAmount)}</p>
            <p className="text-[11px] text-emerald-700 mt-1">
              {paidInvoicesList.length} فواتير مدفوعة بالكامل
            </p>
          </div>

          <div className="bg-amber-50/50 p-5 rounded-3xl border border-amber-200 shadow-xs">
            <div className="flex items-center justify-between text-amber-700 mb-2">
              <span className="text-xs font-bold">بانتظار السداد</span>
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-amber-900">
              {formatMoney(totalPendingAmount)}
            </p>
            <p className="text-[11px] text-amber-700 mt-1">
              {pendingInvoicesList.length} فواتير قيد التحصيل
            </p>
          </div>

          <div className="bg-[#faf5ff] p-5 rounded-3xl border border-[#e9d5ff] shadow-xs">
            <div className="flex items-center justify-between text-[#7c3aed] mb-2">
              <span className="text-xs font-bold text-[#581c87]">الفواتير المبدئية (عروض)</span>
              <div className="w-8 h-8 rounded-xl bg-purple-100 text-[#7c3aed] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#18181c]">
              {formatMoney(totalProformaAmount)}
            </p>
            <p className="text-[11px] text-[#7c3aed] font-medium mt-1">
              {proformaInvoicesList.length} فواتير مبدئية قيد المتابعة
            </p>
          </div>
        </div>

        {/* Navigation Tabs & Filters */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f1f3f7] pb-3 print:hidden">
          <div className="flex flex-wrap items-center gap-1.5 bg-[#f4f7fb] p-1.5 rounded-2xl">
            <button
              onClick={() => setActiveTab('final')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'final'
                  ? 'bg-white text-[#18181c] shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              فواتير الخدمات ({finalInvoicesList.length})
            </button>

            <button
              onClick={() => setActiveTab('proforma')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'proforma'
                  ? 'bg-white text-[#7c3aed] shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>الفواتير المبدئية ({proformaInvoicesList.length})</span>
            </button>

            <button
              onClick={() => setActiveTab('all')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                activeTab === 'all'
                  ? 'bg-white text-[#18181c] shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              الكل ({invoices.length})
            </button>

            <button
              onClick={() => setActiveTab('summary')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'summary'
                  ? 'bg-[#18181c] text-white shadow-xs'
                  : 'text-[#627084] hover:text-[#18181c]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>الملخص الشهري والسنوي</span>
            </button>
          </div>

          {activeTab !== 'summary' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8a94a6]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث برقم الفاتورة، العميل، الخدمة..."
                  className="pr-9 pl-4 py-2 rounded-xl border border-[#e2e8f0] focus:outline-none focus:ring-1 focus:ring-[#7c3aed] text-xs bg-white w-60 sm:w-64"
                />
              </div>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'all' | 'linked' | 'external')}
                className="px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-white font-bold text-[#18181c]"
              >
                <option value="all">جميع المصادر</option>
                <option value="linked">مرتبطة بخدمة مسجلة</option>
                <option value="external">فواتير خارجية / عملاء جدد</option>
              </select>
            </div>
          )}
        </div>

        {/* Tab 1, 2, 3: Invoices Table */}
        {activeTab !== 'summary' && (
          <div className="space-y-4">
            {activeTab === 'proforma' && (
              <div className="p-4 rounded-3xl bg-[#f5f0ff]/70 border border-[#e9d5ff] flex items-start gap-3 text-xs text-[#581c87]">
                <Sparkles className="w-5 h-5 text-[#7c3aed] shrink-0 mt-0.5" />
                <div>
                  <strong className="block font-bold mb-0.5">
                    قسم الفواتير المبدئية وعروض الأسعار
                  </strong>
                  <span>
                    هذا القسم مخصص للعملاء الذين يطلبون تسعيرة مبدئية قبل اعتماد الطلب أو الأشخاص الجدد غير المسجلين. يمكنك طباعتها أو إرسالها عبر واتساب، وعند موافقة العميل اضغط على «تحويل لنهائية» بضغطة زر.
                  </span>
                </div>
              </div>
            )}

            <div className="bg-white rounded-3xl border border-[#f1f3f7] p-5 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-right text-sm">
                  <thead>
                    <tr className="border-b border-[#f1f3f7] text-[#8a94a6] font-bold text-xs">
                      <th className="py-3 px-4">رقم الفاتورة</th>
                      <th className="py-3 px-4">العميل وتصنيفه</th>
                      <th className="py-3 px-4">الخدمات / البنود</th>
                      <th className="py-3 px-4">تاريخ الإصدار</th>
                      <th className="py-3 px-4">الإجمالي</th>
                      <th className="py-3 px-4">الحالة</th>
                      <th className="py-3 px-4 text-center">إجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f3f7]">
                    {filteredInvoices.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-12 text-center text-xs text-[#8a94a6]">
                          لا توجد فواتير مطابقة للعرض حالياً
                        </td>
                      </tr>
                    ) : (
                      filteredInvoices.map((inv) => (
                        <tr key={inv.id} className="hover:bg-[#f8fafd] transition-colors">
                          <td className="py-3.5 px-4 font-extrabold text-xs text-[#18181c]">
                            <button
                              onClick={() => setPreviewInvoice(inv)}
                              className="hover:text-[#7c3aed] transition-colors cursor-pointer"
                              dir="ltr"
                            >
                              {inv.invoice_number}
                            </button>
                          </td>

                          <td className="py-3.5 px-4">
                            <p className="font-bold text-xs text-[#18181c]">{inv.client_name}</p>
                            <div className="flex items-center gap-2 mt-1">
                              {inv.client_phone && (
                                <span className="text-[11px] text-[#8a94a6]" dir="ltr">
                                  {inv.client_phone}
                                </span>
                              )}
                              <span
                                className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  inv.is_external_client
                                    ? 'bg-slate-100 text-slate-600'
                                    : 'bg-emerald-50 text-emerald-700'
                                }`}
                              >
                                {inv.is_external_client ? (
                                  <>
                                    <UserPlus className="w-2.5 h-2.5" />
                                    <span>خارجي / مبدئي</span>
                                  </>
                                ) : (
                                  <>
                                    <UserCheck className="w-2.5 h-2.5" />
                                    <span>مرتبطة بخدمة</span>
                                  </>
                                )}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-xs text-[#627084] max-w-xs">
                            <p className="font-semibold text-[#18181c] truncate">
                              {inv.items[0]?.description || '-'}
                            </p>
                            {inv.items.length > 1 && (
                              <span className="text-[10px] text-[#7c3aed] font-bold">
                                + {inv.items.length - 1} بنود إضافية
                              </span>
                            )}
                          </td>

                          <td className="py-3.5 px-4 text-xs text-[#8a94a6]">{inv.issue_date}</td>

                          <td className="py-3.5 px-4 font-extrabold text-xs text-[#7c3aed]">
                            {formatMoney(inv.total_amount)}
                          </td>

                          <td className="py-3.5 px-4">{renderStatusBadge(inv)}</td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => setPreviewInvoice(inv)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f5f0ff] text-[#7c3aed] hover:bg-[#ede9fe] text-[11px] font-bold transition-colors cursor-pointer"
                                title="استخراج ومعاينة وطباعة الفاتورة"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>عرض / طباعة</span>
                              </button>

                              {inv.invoice_type === 'proforma' && (
                                <button
                                  onClick={() => handleConvertProforma(inv)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold transition-colors cursor-pointer"
                                  title="تحويل الفاتورة المبدئية إلى فاتورة نهائية"
                                >
                                  <ArrowRightLeft className="w-3.5 h-3.5" />
                                  <span>اعتماد</span>
                                </button>
                              )}

                              {inv.invoice_type === 'final' && inv.status === 'pending' && (
                                <button
                                  onClick={() => handleMarkPaid(inv)}
                                  className="p-1.5 rounded-lg hover:bg-emerald-50 text-[#8a94a6] hover:text-emerald-600 transition-colors cursor-pointer"
                                  title="تأكيد السداد"
                                >
                                  <CheckCircle2 className="w-4 h-4" />
                                </button>
                              )}

                              <button
                                onClick={() => handleOpenEdit(inv)}
                                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#8a94a6] hover:text-[#7c3aed] transition-colors cursor-pointer"
                                title="تعديل الفاتورة"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>

                              {isManager && (
                                <button
                                  onClick={() => {
                                    setDeleteTargetId(inv.id);
                                    setDeleteModalOpen(true);
                                  }}
                                  className="p-1.5 rounded-lg hover:bg-rose-50 text-[#8a94a6] hover:text-rose-600 transition-colors cursor-pointer"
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

        {/* Tab 4: Monthly & Yearly Invoice Summary */}
        {activeTab === 'summary' && summaryReport && (
          <div className="space-y-6">
            {/* Summary Controls + Export Buttons */}
            <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4 print:hidden">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center bg-[#f4f7fb] p-1 rounded-2xl border border-[#e2e8f0]">
                  <button
                    onClick={() => setSummaryPeriodType('monthly')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      summaryPeriodType === 'monthly'
                        ? 'bg-white text-[#18181c] shadow-xs'
                        : 'text-[#627084]'
                    }`}
                  >
                    ملخص شهري
                  </button>
                  <button
                    onClick={() => setSummaryPeriodType('yearly')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      summaryPeriodType === 'yearly'
                        ? 'bg-white text-[#18181c] shadow-xs'
                        : 'text-[#627084]'
                    }`}
                  >
                    ملخص سنوي
                  </button>
                </div>

                <select
                  value={summaryYear}
                  onChange={(e) => setSummaryYear(Number(e.target.value))}
                  className="px-3.5 py-2 rounded-xl border border-[#e2e8f0] text-xs font-bold bg-white text-[#18181c]"
                >
                  {availableYears.map((yr) => (
                    <option key={yr} value={yr}>
                      سنة {yr}
                    </option>
                  ))}
                </select>

                {summaryPeriodType === 'monthly' && (
                  <select
                    value={summaryMonth}
                    onChange={(e) => setSummaryMonth(Number(e.target.value))}
                    className="px-3.5 py-2 rounded-xl border border-[#e2e8f0] text-xs font-bold bg-white text-[#18181c]"
                  >
                    {MONTH_NAMES.map((mName, idx) => (
                      <option key={idx + 1} value={idx + 1}>
                        {mName}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  onClick={handleExportSummaryCsv}
                  variant="secondary"
                  size="md"
                  icon={<Download className="w-4 h-4 text-[#7c3aed]" />}
                >
                  استخراج ملخص CSV
                </Button>
                <Button
                  onClick={() => window.print()}
                  variant="primary"
                  size="md"
                  icon={<Printer className="w-4 h-4" />}
                >
                  طباعة الملخص (PDF)
                </Button>
              </div>
            </div>

            {/* Print Header for Summary Sheet */}
            <div className="bg-white p-6 rounded-3xl border border-[#f1f3f7] shadow-xs space-y-6 print:border-0 print:shadow-none print:p-0">
              <div className="flex items-center justify-between border-b border-[#f1f3f7] pb-4">
                <div>
                  <h3 className="text-lg font-black text-[#18181c]">
                    {summaryPeriodType === 'monthly'
                      ? `الملخص الشهري للفواتير — ${MONTH_NAMES[summaryMonth - 1]} ${summaryYear}`
                      : `الملخص السنوي الشامل للفواتير — عام ${summaryYear}`}
                  </h3>
                  <p className="text-xs text-[#8a94a6] mt-0.5">
                    منصة الجوزاء • تقرير مالي للفواتير النهائية والمبدئية
                  </p>
                </div>
                <div className="text-left text-xs text-[#627084]">
                  <span>تاريخ الاستخراج: {new Date().toISOString().split('T')[0]}</span>
                </div>
              </div>

              {/* Period Metrics */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-2xl bg-[#f8fafd] border border-[#f1f3f7]">
                  <span className="text-[11px] font-bold text-[#8a94a6] block">
                    قيمة الفواتير النهائية
                  </span>
                  <span className="text-xl font-black text-[#18181c] mt-1 block">
                    {formatMoney(summaryReport.totalFinalAmount)}
                  </span>
                  <span className="text-[11px] text-[#627084]">
                    ({summaryReport.totalFinalCount} فواتير)
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-emerald-50/60 border border-emerald-200">
                  <span className="text-[11px] font-bold text-emerald-700 block">
                    المحصل الفعلي (مدفوعة)
                  </span>
                  <span className="text-xl font-black text-emerald-900 mt-1 block">
                    {formatMoney(summaryReport.paidAmount)}
                  </span>
                  <span className="text-[11px] text-emerald-700">
                    ({summaryReport.paidCount} مدفوعة)
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200">
                  <span className="text-[11px] font-bold text-amber-700 block">
                    قيد التحصيل (معلقة)
                  </span>
                  <span className="text-xl font-black text-amber-900 mt-1 block">
                    {formatMoney(summaryReport.pendingAmount)}
                  </span>
                  <span className="text-[11px] text-amber-700">
                    ({summaryReport.pendingCount} معلقة)
                  </span>
                </div>

                <div className="p-4 rounded-2xl bg-[#faf5ff] border border-[#e9d5ff]">
                  <span className="text-[11px] font-bold text-[#7c3aed] block">
                    فواتير مبدئية (عروض)
                  </span>
                  <span className="text-xl font-black text-[#581c87] mt-1 block">
                    {formatMoney(summaryReport.proformaAmount)}
                  </span>
                  <span className="text-[11px] text-[#7c3aed]">
                    ({summaryReport.proformaCount} مبدئية)
                  </span>
                </div>
              </div>

              {/* Monthly Breakdown when in Yearly mode */}
              {summaryPeriodType === 'yearly' && (
                <div>
                  <h4 className="text-sm font-extrabold text-[#18181c] mb-3 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#7c3aed]" />
                    <span>التفصيل الشهري لعام {summaryYear}</span>
                  </h4>
                  <div className="overflow-x-auto rounded-2xl border border-[#f1f3f7]">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#f8fafd] text-[#627084] font-bold border-b border-[#f1f3f7]">
                        <tr>
                          <th className="py-3 px-4">الشهر</th>
                          <th className="py-3 px-4">عدد الفواتير النهائية</th>
                          <th className="py-3 px-4">إجمالي الفواتير النهائية</th>
                          <th className="py-3 px-4">المبالغ المحصلة</th>
                          <th className="py-3 px-4">الفواتير المبدئية</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#f1f3f7]">
                        {summaryReport.monthlyBreakdown.map((m) => (
                          <tr
                            key={m.month}
                            className={m.finalCount > 0 || m.proformaCount > 0 ? 'bg-white font-semibold' : 'bg-white text-[#94a3b8]'}
                          >
                            <td className="py-2.5 px-4 font-bold text-[#18181c]">{m.monthName}</td>
                            <td className="py-2.5 px-4">{m.finalCount}</td>
                            <td className="py-2.5 px-4 font-extrabold text-[#7c3aed]">
                              {formatMoney(m.finalAmount)}
                            </td>
                            <td className="py-2.5 px-4 font-bold text-emerald-700">
                              {formatMoney(m.paidAmount)}
                            </td>
                            <td className="py-2.5 px-4">
                              {m.proformaCount} ({formatMoney(m.proformaAmount)})
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Period Invoices List */}
              <div>
                <h4 className="text-sm font-extrabold text-[#18181c] mb-3">
                  سجل الفواتير ضمن الفترة المحددة ({summaryReport.invoices.length})
                </h4>
                <div className="overflow-x-auto rounded-2xl border border-[#f1f3f7]">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#f8fafd] text-[#627084] font-bold border-b border-[#f1f3f7]">
                      <tr>
                        <th className="py-3 px-4">رقم الفاتورة</th>
                        <th className="py-3 px-4">العميل</th>
                        <th className="py-3 px-4">النوع</th>
                        <th className="py-3 px-4">التاريخ</th>
                        <th className="py-3 px-4">الإجمالي</th>
                        <th className="py-3 px-4">الحالة</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#f1f3f7]">
                      {summaryReport.invoices.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-8 text-center text-[#8a94a6]">
                            لا توجد فواتير مسجلة في هذه الفترة
                          </td>
                        </tr>
                      ) : (
                        summaryReport.invoices.map((inv) => (
                          <tr key={inv.id}>
                            <td className="py-2.5 px-4 font-bold" dir="ltr">
                              {inv.invoice_number}
                            </td>
                            <td className="py-2.5 px-4 font-bold text-[#18181c]">
                              {inv.client_name}
                            </td>
                            <td className="py-2.5 px-4">
                              {inv.invoice_type === 'proforma' ? 'فاتورة مبدئية' : 'فاتورة خدمة'}
                            </td>
                            <td className="py-2.5 px-4">{inv.issue_date}</td>
                            <td className="py-2.5 px-4 font-extrabold text-[#7c3aed]">
                              {formatMoney(inv.total_amount)}
                            </td>
                            <td className="py-2.5 px-4">{renderStatusBadge(inv)}</td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Modal: Create / Edit Invoice */}
        <Modal
          isOpen={modalOpen}
          onClose={() => setModalOpen(false)}
          title={
            editingId
              ? 'تعديل بيانات الفاتورة'
              : invoiceType === 'proforma'
              ? 'إصدار فاتورة مبدئية (عرض سعر)'
              : 'إصدار فاتورة خدمة جديدة'
          }
          description="يمكنك ربط الفاتورة بخدمة مسجلة أو إصدار فاتورة خارجية لعميل جديد أو شخص مبدئي"
          maxWidth="xl"
        >
          <form onSubmit={handleSubmitInvoice} className="space-y-4">
            {/* Invoice Type & Client Source Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                  نوع الفاتورة
                </label>
                <div className="grid grid-cols-2 gap-2 bg-[#f4f7fb] p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => {
                      setInvoiceType('final');
                      if (invoiceStatus === 'proforma') setInvoiceStatus('pending');
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      invoiceType === 'final'
                        ? 'bg-white text-[#18181c] shadow-xs'
                        : 'text-[#627084]'
                    }`}
                  >
                    فاتورة خدمة نهائية
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setInvoiceType('proforma');
                      setInvoiceStatus('proforma');
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      invoiceType === 'proforma'
                        ? 'bg-[#7c3aed] text-white shadow-xs'
                        : 'text-[#627084]'
                    }`}
                  >
                    فاتورة مبدئية
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                  ارتباط الفاتورة
                </label>
                <div className="grid grid-cols-2 gap-2 bg-[#f4f7fb] p-1 rounded-2xl">
                  <button
                    type="button"
                    onClick={() => setIsExternalClient(false)}
                    className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      !isExternalClient
                        ? 'bg-white text-[#18181c] shadow-xs'
                        : 'text-[#627084]'
                    }`}
                  >
                    خدمة مسجلة
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsExternalClient(true);
                      setSelectedServiceId('');
                    }}
                    className={`py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                      isExternalClient
                        ? 'bg-white text-[#7c3aed] shadow-xs'
                        : 'text-[#627084]'
                    }`}
                  >
                    عميل جديد / خارجي
                  </button>
                </div>
              </div>
            </div>

            {/* Linked Registered Service Picker */}
            {!isExternalClient && (
              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                  اختر الخدمة والعميل المسجل
                </label>
                <select
                  value={selectedServiceId}
                  onChange={(e) => handleSelectRegisteredService(e.target.value)}
                  className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-xs bg-[#f8fafd]"
                >
                  <option value="">-- اختر خدمة من سجل العملاء --</option>
                  {clientServices.map((srv) => (
                    <option key={srv.id} value={srv.id}>
                      {srv.client_name} — {srv.service_name} ({srv.price} ر.س)
                      {srv.status === 'completed' ? ' [منجزة]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Client Details */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-1">
                <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                  اسم العميل / الشخص <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="الاسم أو الجهة"
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-xs bg-[#f8fafd]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                  رقم الجوال (اختياري)
                </label>
                <input
                  type="tel"
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="05XXXXXXXX"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-xs bg-[#f8fafd]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                  البريد الإلكتروني (اختياري)
                </label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="client@example.com"
                  dir="ltr"
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-xs bg-[#f8fafd]"
                />
              </div>
            </div>

            {/* Line Items */}
            <div className="space-y-2.5 bg-[#f8fafd] p-4 rounded-2xl border border-[#e2e8f0]">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-[#18181c]">بنود الخدمات</span>
                <button
                  type="button"
                  onClick={handleAddItem}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#7c3aed] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة بند</span>
                </button>
              </div>

              {items.map((item) => (
                <div
                  key={item.id}
                  className="grid grid-cols-12 gap-2 items-center bg-white p-2.5 rounded-xl border border-[#f1f3f7]"
                >
                  <div className="col-span-12 sm:col-span-6">
                    <input
                      type="text"
                      required
                      value={item.description}
                      onChange={(e) => handleUpdateItem(item.id, 'description', e.target.value)}
                      placeholder="وصف الخدمة..."
                      className="w-full px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs focus:outline-none focus:ring-1 focus:ring-[#7c3aed]"
                    />
                  </div>
                  <div className="col-span-4 sm:col-span-2">
                    <input
                      type="number"
                      min={1}
                      value={item.quantity}
                      onChange={(e) =>
                        handleUpdateItem(item.id, 'quantity', Math.max(1, Number(e.target.value)))
                      }
                      placeholder="الكمية"
                      className="w-full px-2.5 py-2 rounded-xl border border-[#e2e8f0] text-xs text-center focus:outline-none focus:ring-1 focus:ring-[#7c3aed]"
                    />
                  </div>
                  <div className="col-span-6 sm:col-span-3">
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={item.unit_price}
                      onChange={(e) =>
                        handleUpdateItem(item.id, 'unit_price', Math.max(0, Number(e.target.value)))
                      }
                      placeholder="السعر ر.س"
                      className="w-full px-2.5 py-2 rounded-xl border border-[#e2e8f0] text-xs focus:outline-none focus:ring-1 focus:ring-[#7c3aed]"
                    />
                  </div>
                  <div className="col-span-2 sm:col-span-1 flex justify-center">
                    <button
                      type="button"
                      disabled={items.length <= 1}
                      onClick={() => handleRemoveItem(item.id)}
                      className="p-1.5 rounded-lg text-[#8a94a6] hover:text-rose-600 disabled:opacity-30 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Discount, Tax, Dates & Status */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1">الخصم (ر.س)</label>
                <input
                  type="number"
                  min={0}
                  value={discountAmount}
                  onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1">الضريبة (%)</label>
                <select
                  value={taxRate}
                  onChange={(e) => setTaxRate(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
                >
                  <option value={0}>بدون ضريبة (0%)</option>
                  <option value={15}>ضريبة القيمة المضافة (15%)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1">تاريخ الإصدار</label>
                <input
                  type="date"
                  value={issueDate}
                  onChange={(e) => setIssueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1">
                  {invoiceType === 'proforma' ? 'صالح حتى' : 'تاريخ الاستحقاق'}
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
                />
              </div>
            </div>

            {invoiceType === 'final' && (
              <div>
                <label className="block text-xs font-bold text-[#18181c] mb-1">حالة السداد</label>
                <select
                  value={invoiceStatus}
                  onChange={(e) => setInvoiceStatus(e.target.value as InvoiceStatus)}
                  className="w-full px-3.5 py-2.5 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd]"
                >
                  <option value="pending">بانتظار السداد</option>
                  <option value="paid">مدفوعة بالكامل</option>
                  <option value="cancelled">ملغاة</option>
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1">ملاحظات الفاتورة</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="تفاصيل الدفع أو شروط العرض..."
                className="w-full px-3.5 py-2 rounded-2xl border border-[#e2e8f0] text-xs bg-[#f8fafd] resize-none"
              />
            </div>

            {/* Live Totals Box */}
            <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-2xl bg-[#f5f0ff] border border-[#e9d5ff]">
              <div className="text-xs text-[#581c87] space-y-0.5">
                <span>المجموع: {formatMoney(modalSubtotal)}</span>
                {modalSafeDiscount > 0 && (
                  <span className="mr-3">• الخصم: {formatMoney(modalSafeDiscount)}</span>
                )}
                {modalTaxAmount > 0 && (
                  <span className="mr-3">• الضريبة: {formatMoney(modalTaxAmount)}</span>
                )}
              </div>
              <div className="text-sm font-black text-[#7c3aed]">
                الإجمالي النهائي: {formatMoney(modalTotal)}
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#f1f3f7]">
              <Button
                type="button"
                variant="outline"
                size="md"
                onClick={() => setModalOpen(false)}
              >
                إلغاء
              </Button>
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={submitting}
                icon={<Receipt className="w-4 h-4" />}
              >
                {editingId ? 'حفظ التعديلات' : 'إصدار الفاتورة'}
              </Button>
            </div>
          </form>
        </Modal>

        {/* Delete Confirmation Modal */}
        <Modal
          isOpen={deleteModalOpen}
          onClose={() => setDeleteModalOpen(false)}
          title="تأكيد حذف الفاتورة"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-3 p-4 rounded-2xl bg-rose-50 text-rose-800 border border-rose-200">
              <AlertTriangle className="w-6 h-6 shrink-0 text-rose-600" />
              <p className="text-xs leading-relaxed">
                هل أنت متأكد من حذف هذه الفاتورة نهائياً؟ لن يمكن استرجاعها بعد الحذف.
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

      {/* Printable Invoice Preview Modal */}
      <InvoicePreviewModal
        invoice={previewInvoice}
        onClose={() => setPreviewInvoice(null)}
        onConvertToFinal={handleConvertProforma}
        onMarkPaid={handleMarkPaid}
        actionLoading={actionLoading}
      />
    </>
  );
}
