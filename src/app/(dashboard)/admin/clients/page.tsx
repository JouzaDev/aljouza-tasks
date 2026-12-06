'use client';

import React, { useState, useEffect } from 'react';
import {
  getCurrentUser,
  getProfiles,
  getClientServices,
  createClientService,
  updateClientService,
  deleteClientService,
  getClientInquiries,
  createClientInquiry,
  updateClientInquiry,
  deleteClientInquiry,
  getClientAnalytics,
  getInvoices,
  createInvoiceFromService,
  createInvoice,
  convertProformaToFinal,
  updateInvoice,
} from '@/lib/supabase/actions';
import { Header } from '@/components/layout/header';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { Badge } from '@/components/ui/badge';
import { InvoicePreviewModal } from '@/components/invoices/invoice-preview-modal';
import {
  Users,
  Phone,
  PlusCircle,
  TrendingUp,
  DollarSign,
  Calendar,
  AlertTriangle,
  Gift,
  Edit2,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Award,
  Layers,
  ArrowUpRight,
  MessageCircle,
  HelpCircle,
  BarChart3,
  Sparkles,
  Receipt,
  Eye,
  Clock,
} from 'lucide-react';
import {
  ClientService,
  ClientInquiry,
  ClientAnalytics,
  Profile,
  Invoice,
} from '@/lib/types/database';

export default function ClientsCRMPage() {
  const [currentUser, setCurrentUser] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [services, setServices] = useState<ClientService[]>([]);
  const [inquiries, setInquiries] = useState<ClientInquiry[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [analytics, setAnalytics] = useState<ClientAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  // Invoice Preview & Quick Proforma Modal
  const [previewInvoice, setPreviewInvoice] = useState<Invoice | null>(null);
  const [generatingServiceId, setGeneratingServiceId] = useState<string | null>(null);
  const [invoiceActionLoading, setInvoiceActionLoading] = useState(false);
  const [proformaModalOpen, setProformaModalOpen] = useState(false);
  const [proformaClientName, setProformaClientName] = useState('');
  const [proformaPhone, setProformaPhone] = useState('');
  const [proformaServiceName, setProformaServiceName] = useState('');
  const [proformaPrice, setProformaPrice] = useState<number | ''>('');
  const [proformaNotes, setProformaNotes] = useState('');

  // Active view tab: 'services' | 'inquiries' | 'analytics'
  const [activeTab, setActiveTab] = useState<'services' | 'inquiries' | 'analytics'>('services');

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [employeeFilter, setEmployeeFilter] = useState('all');

  // Modal: Add/Edit Service
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceClientName, setServiceClientName] = useState('');
  const [servicePhone, setServicePhone] = useState('');
  const [serviceName, setServiceName] = useState('');
  const [servicePrice, setServicePrice] = useState<number | ''>('');
  const [serviceEmployeeId, setServiceEmployeeId] = useState('');
  const [serviceDate, setServiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [serviceStatus, setServiceStatus] = useState<'completed' | 'in_progress' | 'cancelled'>('completed');
  const [serviceNotes, setServiceNotes] = useState('');

  // Modal: Add/Edit Inquiry
  const [inquiryModalOpen, setInquiryModalOpen] = useState(false);
  const [editingInquiryId, setEditingInquiryId] = useState<string | null>(null);
  const [inquiryClientName, setInquiryClientName] = useState('');
  const [inquiryPhone, setInquiryPhone] = useState('');
  const [inquiryService, setInquiryService] = useState('');
  const [inquiryReason, setInquiryReason] = useState('السعر أعلى من الميزانية المرصودة');
  const [inquiryNotes, setInquiryNotes] = useState('');

  // Modal: Delete confirmation
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteType, setDeleteType] = useState<'service' | 'inquiry'>('service');
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    try {
      const [u, pr, cs, inq, an, invs] = await Promise.all([
        getCurrentUser(),
        getProfiles(),
        getClientServices(),
        getClientInquiries(),
        getClientAnalytics(),
        getInvoices(),
      ]);
      setCurrentUser(u);
      setProfiles(pr);
      setServices(cs);
      setInquiries(inq);
      setAnalytics(an);
      setInvoices(invs);

      if (pr.length > 0 && !serviceEmployeeId) {
        setServiceEmployeeId(pr.find((p) => p.role === 'employee')?.id || pr[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  if (loading || !currentUser) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="w-8 h-8 border-4 border-[#7c3aed] border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isManager = currentUser.role === 'manager';

  // Format currency
  const formatMoney = (amount: number) => {
    return new Intl.NumberFormat('ar-SA').format(amount) + ' ر.س';
  };

  // Open modal for creating service
  const handleOpenCreateService = () => {
    setEditingServiceId(null);
    setServiceClientName('');
    setServicePhone('');
    setServiceName('');
    setServicePrice('');
    setServiceDate(new Date().toISOString().split('T')[0]);
    setServiceStatus('completed');
    setServiceNotes('');
    setServiceModalOpen(true);
  };

  // Open modal for editing service
  const handleOpenEditService = (item: ClientService) => {
    setEditingServiceId(item.id);
    setServiceClientName(item.client_name);
    setServicePhone(item.phone);
    setServiceName(item.service_name);
    setServicePrice(item.price);
    setServiceEmployeeId(item.employee_id);
    setServiceDate(item.service_date);
    setServiceStatus(item.status || 'completed');
    setServiceNotes(item.notes || '');
    setServiceModalOpen(true);
  };

  // Submit service (create or update)
  const handleSubmitService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceClientName.trim() || !servicePhone.trim() || !serviceName.trim() || servicePrice === '') return;

    setSubmitting(true);
    try {
      if (editingServiceId) {
        await updateClientService(editingServiceId, {
          client_name: serviceClientName.trim(),
          phone: servicePhone.trim(),
          service_name: serviceName.trim(),
          price: Number(servicePrice),
          employee_id: serviceEmployeeId,
          service_date: serviceDate,
          status: serviceStatus,
          notes: serviceNotes.trim() || undefined,
        });
      } else {
        await createClientService({
          client_name: serviceClientName.trim(),
          phone: servicePhone.trim(),
          service_name: serviceName.trim(),
          price: Number(servicePrice),
          employee_id: serviceEmployeeId,
          service_date: serviceDate,
          status: serviceStatus,
          notes: serviceNotes.trim() || undefined,
        });
      }
      setServiceModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  // Generate or open invoice for a completed service
  const handleGenerateServiceInvoice = async (service: ClientService) => {
    const existingInv = invoices.find(
      (inv) =>
        inv.client_service_id === service.id &&
        inv.invoice_type === 'final' &&
        inv.status !== 'cancelled'
    );
    if (existingInv) {
      setPreviewInvoice(existingInv);
      return;
    }

    setGeneratingServiceId(service.id);
    try {
      const created = await createInvoiceFromService(service.id);
      await loadData();
      setPreviewInvoice(created);
    } finally {
      setGeneratingServiceId(null);
    }
  };

  // Open quick proforma modal from an inquiry
  const handleOpenProformaFromInquiry = (inq: ClientInquiry) => {
    setProformaClientName(inq.client_name);
    setProformaPhone(inq.phone);
    setProformaServiceName(inq.inquired_service);
    setProformaPrice('');
    setProformaNotes(inq.notes || 'فاتورة مبدئية وعرض سعر خاص بناءً على الاستفسار');
    setProformaModalOpen(true);
  };

  const handleSubmitProformaFromInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!proformaClientName.trim() || !proformaServiceName.trim() || proformaPrice === '') return;
    setSubmitting(true);
    try {
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 14);
      const created = await createInvoice({
        invoice_type: 'proforma',
        status: 'proforma',
        is_external_client: true,
        client_name: proformaClientName.trim(),
        client_phone: proformaPhone.trim() || null,
        items: [
          {
            description: proformaServiceName.trim(),
            quantity: 1,
            unit_price: Number(proformaPrice),
          },
        ],
        due_date: nextWeek.toISOString().split('T')[0],
        notes: proformaNotes.trim() || null,
      });
      setProformaModalOpen(false);
      await loadData();
      setPreviewInvoice(created);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePreviewConvertToFinal = async (inv: Invoice) => {
    setInvoiceActionLoading(true);
    try {
      const updated = await convertProformaToFinal(inv.id, false);
      if (updated) setPreviewInvoice(updated);
      await loadData();
    } finally {
      setInvoiceActionLoading(false);
    }
  };

  const handlePreviewMarkPaid = async (inv: Invoice) => {
    setInvoiceActionLoading(true);
    try {
      await updateInvoice(inv.id, { status: 'paid' });
      setPreviewInvoice({ ...inv, status: 'paid' });
      await loadData();
    } finally {
      setInvoiceActionLoading(false);
    }
  };

  // Open modal for creating inquiry
  const handleOpenCreateInquiry = () => {
    setEditingInquiryId(null);
    setInquiryClientName('');
    setInquiryPhone('');
    setInquiryService('');
    setInquiryReason('السعر أعلى من الميزانية المرصودة');
    setInquiryNotes('');
    setInquiryModalOpen(true);
  };

  // Open modal for editing inquiry
  const handleOpenEditInquiry = (item: ClientInquiry) => {
    setEditingInquiryId(item.id);
    setInquiryClientName(item.client_name);
    setInquiryPhone(item.phone);
    setInquiryService(item.inquired_service);
    setInquiryReason(item.reason);
    setInquiryNotes(item.notes || '');
    setInquiryModalOpen(true);
  };

  // Submit inquiry (create or update)
  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inquiryClientName.trim() || !inquiryPhone.trim() || !inquiryService.trim() || !inquiryReason.trim()) return;

    setSubmitting(true);
    try {
      if (editingInquiryId) {
        await updateClientInquiry(editingInquiryId, {
          client_name: inquiryClientName.trim(),
          phone: inquiryPhone.trim(),
          inquired_service: inquiryService.trim(),
          reason: inquiryReason.trim(),
          notes: inquiryNotes.trim() || undefined,
        });
      } else {
        await createClientInquiry({
          client_name: inquiryClientName.trim(),
          phone: inquiryPhone.trim(),
          inquired_service: inquiryService.trim(),
          reason: inquiryReason.trim(),
          notes: inquiryNotes.trim() || undefined,
        });
      }
      setInquiryModalOpen(false);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  // Open delete confirmation
  const handleOpenDelete = (type: 'service' | 'inquiry', id: string) => {
    setDeleteType(type);
    setDeleteTargetId(id);
    setDeleteModalOpen(true);
  };

  // Confirm delete
  const handleConfirmDelete = async () => {
    if (!deleteTargetId) return;
    setSubmitting(true);
    try {
      if (deleteType === 'service') {
        await deleteClientService(deleteTargetId);
      } else {
        await deleteClientInquiry(deleteTargetId);
      }
      setDeleteModalOpen(false);
      setDeleteTargetId(null);
      await loadData();
    } finally {
      setSubmitting(false);
    }
  };

  // Filtered services
  const filteredServices = services.filter((s) => {
    const matchesSearch =
      s.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.phone.includes(searchQuery) ||
      s.service_name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesEmployee = employeeFilter === 'all' || s.employee_id === employeeFilter;
    return matchesSearch && matchesEmployee;
  });

  // Filtered inquiries
  const filteredInquiries = inquiries.filter((inq) => {
    return (
      inq.client_name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inq.phone.includes(searchQuery) ||
      inq.inquired_service.toLowerCase().includes(searchQuery.toLowerCase()) ||
      inq.reason.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  // Calculate client service counts map to display repeat badges
  const clientServiceCountMap: Record<string, number> = {};
  services.forEach((s) => {
    const key = s.phone.trim() || s.client_name.trim();
    clientServiceCountMap[key] = (clientServiceCountMap[key] || 0) + 1;
  });

  return (
    <>
    <div className={previewInvoice ? 'print:hidden space-y-6' : 'space-y-6'}>
      {/* Header */}
      <Header currentUser={currentUser} />

      {/* Top Banner & Quick Actions */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
        <div>
          <h2 className="text-xl font-extrabold text-[#18181c] flex items-center gap-2">
            <Users className="w-6 h-6 text-[#7c3aed]" />
            <span>إدارة العملاء والخدمات (CRM)</span>
          </h2>
          <p className="text-xs text-[#8a94a6] mt-0.5">
            حصر العملاء المستفيدين، رصد العملاء المستحقين لخصومات خاصة، وتحليل أسباب عزوف العملاء واستفساراتهم
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            onClick={handleOpenCreateService}
            variant="primary"
            size="md"
            icon={<PlusCircle className="w-4 h-4 text-amber-300" />}
          >
            تسجيل خدمة عميل
          </Button>

          <Button
            onClick={handleOpenCreateInquiry}
            variant="secondary"
            size="md"
            icon={<HelpCircle className="w-4 h-4 text-[#7c3aed]" />}
          >
            تسجيل استفسار (لم يطلب)
          </Button>
        </div>
      </div>

      {/* Key Metric Overview Cards */}
      {analytics && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Revenue & Services */}
          <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
            <div className="flex items-center justify-between text-[#8a94a6] mb-2">
              <span className="text-xs font-bold text-[#627084]">إجمالي قيمة الخدمات</span>
              <div className="w-8 h-8 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#18181c]">{formatMoney(analytics.totalRevenue)}</p>
            <p className="text-[11px] text-[#8a94a6] mt-1">
              إجمالي {analytics.totalServicesCount} خدمة منفذة لـ {analytics.totalClients} عميل
            </p>
          </div>

          {/* Card 2: Repeat Clients & Loyalty Discount */}
          <div className="bg-[#faf5ff] p-5 rounded-3xl border border-[#e9d5ff] shadow-xs relative overflow-hidden">
            <div className="flex items-center justify-between text-[#7c3aed] mb-2">
              <span className="text-xs font-bold text-[#581c87]">مستحقو الخصم الخاص</span>
              <div className="w-8 h-8 rounded-xl bg-purple-100 text-[#7c3aed] flex items-center justify-center">
                <Gift className="w-4 h-4" />
              </div>
            </div>
            <p className="text-2xl font-extrabold text-[#18181c]">{analytics.repeatClientsCount} عملاء</p>
            <p className="text-[11px] text-[#7c3aed] font-medium mt-1">
              طلبوا أكثر من خدمة (جاهزون لإعادة الاستهداف)
            </p>
          </div>

          {/* Card 3: Price Range (نطاق الأسعار) */}
          <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
            <div className="flex items-center justify-between text-[#8a94a6] mb-2">
              <span className="text-xs font-bold text-[#627084]">نطاق أسعار الخدمات</span>
              <div className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="text-base font-extrabold text-[#18181c]">
              {formatMoney(analytics.minPrice)} - {formatMoney(analytics.maxPrice)}
            </p>
            <p className="text-[11px] text-[#8a94a6] mt-1">
              متوسط السعر: <strong className="text-[#18181c]">{formatMoney(analytics.averagePrice)}</strong>
            </p>
          </div>

          {/* Card 4: Top Drop-off Reason (السبب الأكبر الذي يجعل العميل يهرب) */}
          <div className="bg-rose-50/70 p-5 rounded-3xl border border-rose-200 shadow-xs">
            <div className="flex items-center justify-between text-rose-600 mb-2">
              <span className="text-xs font-bold text-rose-800">أكبر سبب لعدم إكمال الطلب</span>
              <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <p className="text-sm font-extrabold text-rose-900 line-clamp-1 leading-snug">
              {analytics.primaryDropoffReason}
            </p>
            <p className="text-[11px] text-rose-700 mt-1">
              من أصل {analytics.inquiriesCount} استفسار لم يكتمل
            </p>
          </div>
        </div>
      )}

      {/* View Switcher Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#f1f3f7] pb-3">
        <div className="flex items-center gap-2 bg-[#f4f7fb] p-1.5 rounded-2xl">
          <button
            onClick={() => setActiveTab('services')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'services'
                ? 'bg-white text-[#18181c] shadow-xs'
                : 'text-[#627084] hover:text-[#18181c]'
            }`}
          >
            سجل خدمات العملاء ({services.length})
          </button>

          <button
            onClick={() => setActiveTab('inquiries')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              activeTab === 'inquiries'
                ? 'bg-white text-[#18181c] shadow-xs'
                : 'text-[#627084] hover:text-[#18181c]'
            }`}
          >
            استفسارات لم تكتمل ({inquiries.length})
          </button>

          <button
            onClick={() => setActiveTab('analytics')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              activeTab === 'analytics'
                ? 'bg-[#18181c] text-white shadow-xs'
                : 'text-[#627084] hover:text-[#18181c]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>التقارير والمواسم وتحليل العزوف</span>
          </button>
        </div>

        {/* Search Input for Services & Inquiries */}
        {activeTab !== 'analytics' && (
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 absolute right-3.5 top-1/2 -translate-y-1/2 text-[#8a94a6]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم أو رقم الجوال أو الخدمة..."
                className="pr-9 pl-4 py-2 rounded-xl border border-[#e2e8f0] focus:outline-none focus:ring-1 focus:ring-[#7c3aed] text-xs bg-white w-64 sm:w-72"
              />
            </div>

            {activeTab === 'services' && (
              <select
                value={employeeFilter}
                onChange={(e) => setEmployeeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-[#e2e8f0] text-xs bg-white font-bold text-[#18181c]"
              >
                <option value="all">كافة الموظفين</option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.job_title})
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Tab 1: Client Services List */}
      {activeTab === 'services' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-[#f1f3f7] p-5 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-[#f1f3f7] text-[#8a94a6] font-bold text-xs">
                    <th className="py-3 px-4">العميل</th>
                    <th className="py-3 px-4">رقم الجوال</th>
                    <th className="py-3 px-4">الخدمة المقدمة</th>
                    <th className="py-3 px-4">السعر</th>
                    <th className="py-3 px-4">الموظف المنفذ</th>
                    <th className="py-3 px-4">تاريخ التنفيذ</th>
                    <th className="py-3 px-4">الحالة والخصم</th>
                    <th className="py-3 px-4">الفاتورة</th>
                    <th className="py-3 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f3f7]">
                  {filteredServices.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-12 text-center text-xs text-[#8a94a6]">
                        لا توجد خدمات مسجلة مطابقة للبحث
                      </td>
                    </tr>
                  ) : (
                    filteredServices.map((item) => {
                      const clientKey = item.phone.trim() || item.client_name.trim();
                      const ordersCount = clientServiceCountMap[clientKey] || 1;
                      const hasDiscount = ordersCount > 1;
                      const isCompleted = !item.status || item.status === 'completed';
                      const linkedInvoice = invoices.find(
                        (inv) =>
                          inv.client_service_id === item.id &&
                          inv.invoice_type === 'final' &&
                          inv.status !== 'cancelled'
                      );

                      return (
                        <tr key={item.id} className="hover:bg-[#f8fafd] transition-colors group">
                          {/* Client Name */}
                          <td className="py-3.5 px-4 font-bold text-[#18181c]">
                            <div className="flex items-center gap-2">
                              <span>{item.client_name}</span>
                              {hasDiscount && (
                                <span className="text-[10px] bg-purple-100 text-[#7c3aed] px-2 py-0.5 rounded-full font-bold">
                                  طلب {ordersCount} خدمات
                                </span>
                              )}
                            </div>
                            {item.notes && (
                              <p className="text-[11px] text-[#8a94a6] font-normal mt-0.5">{item.notes}</p>
                            )}
                          </td>

                          {/* Phone & WhatsApp Link */}
                          <td className="py-3.5 px-4 text-xs font-semibold text-[#18181c]">
                            <div className="flex items-center gap-2">
                              <span dir="ltr">{item.phone}</span>
                              <a
                                href={`https://wa.me/966${item.phone.replace(/^0/, '')}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="p-1 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
                                title="مراسلة واتساب لإعادة الاستهداف أو الخصم"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            </div>
                          </td>

                          {/* Service Name */}
                          <td className="py-3.5 px-4 text-xs font-bold text-[#18181c]">
                            {item.service_name}
                          </td>

                          {/* Price */}
                          <td className="py-3.5 px-4 font-extrabold text-xs text-[#7c3aed]">
                            {formatMoney(item.price)}
                          </td>

                          {/* Employee */}
                          <td className="py-3.5 px-4 text-xs text-[#627084]">
                            <div className="flex items-center gap-1.5">
                              <span className="w-5 h-5 rounded-md bg-[#fed7aa] text-[10px] flex items-center justify-center font-bold">
                                {item.employee?.avatar_badge || item.employee?.full_name[0] || 'م'}
                              </span>
                              <span>{item.employee?.full_name || 'موظف'}</span>
                            </div>
                          </td>

                          {/* Date */}
                          <td className="py-3.5 px-4 text-xs text-[#8a94a6]">
                            {item.service_date}
                          </td>

                          {/* Status & Discount Eligibility Badges */}
                          <td className="py-3.5 px-4">
                            <div className="flex flex-col items-start gap-1">
                              {item.status === 'in_progress' ? (
                                <Badge variant="amber" size="sm" className="gap-1">
                                  <Clock className="w-3 h-3" />
                                  <span>قيد التنفيذ</span>
                                </Badge>
                              ) : item.status === 'cancelled' ? (
                                <Badge variant="rose" size="sm">
                                  ملغاة
                                </Badge>
                              ) : (
                                <Badge variant="emerald" size="sm" className="gap-1">
                                  <CheckCircle2 className="w-3 h-3" />
                                  <span>منجزة</span>
                                </Badge>
                              )}
                              {hasDiscount && (
                                <Badge variant="purple" size="sm" className="gap-1">
                                  <Gift className="w-3 h-3 text-[#7c3aed]" />
                                  <span>مستحق خصم خاص</span>
                                </Badge>
                              )}
                            </div>
                          </td>

                          {/* Generate / View Invoice Button for Completed Services */}
                          <td className="py-3.5 px-4">
                            {isCompleted ? (
                              linkedInvoice ? (
                                <button
                                  onClick={() => setPreviewInvoice(linkedInvoice)}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-[11px] font-bold transition-colors cursor-pointer"
                                  title="عرض وطباعة الفاتورة الصادرة"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span dir="ltr">{linkedInvoice.invoice_number}</span>
                                </button>
                              ) : (
                                <button
                                  onClick={() => handleGenerateServiceInvoice(item)}
                                  disabled={generatingServiceId === item.id}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#f5f0ff] text-[#7c3aed] hover:bg-[#ede9fe] border border-[#e9d5ff] text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50"
                                  title="توليد فاتورة للخدمة المنجزة"
                                >
                                  <Receipt className="w-3.5 h-3.5" />
                                  <span>
                                    {generatingServiceId === item.id ? 'جاري التوليد...' : 'توليد فاتورة'}
                                  </span>
                                </button>
                              )
                            ) : (
                              <span className="text-[11px] text-[#8a94a6]">تُتاح عند الإنجاز</span>
                            )}
                          </td>

                          {/* Actions */}
                          <td className="py-3.5 px-4 text-center">
                            <div className="flex items-center justify-center gap-1">
                              <button
                                onClick={() => handleOpenEditService(item)}
                                className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#8a94a6] hover:text-[#7c3aed] transition-colors cursor-pointer"
                                title="تعديل الخدمة"
                              >
                                <Edit2 className="w-3.5 h-3.5" />
                              </button>
                              {isManager && (
                                <button
                                  onClick={() => handleOpenDelete('service', item.id)}
                                  className="p-1.5 rounded-lg hover:bg-rose-50 text-[#8a94a6] hover:text-rose-600 transition-colors cursor-pointer"
                                  title="حذف الخدمة"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Inquiries (Lost Leads / Whys) */}
      {activeTab === 'inquiries' && (
        <div className="space-y-4">
          {/* Awareness Alert */}
          <div className="p-4 rounded-3xl bg-amber-50/70 border border-amber-200 flex items-start gap-3 text-xs text-amber-900">
            <Sparkles className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="block font-bold mb-0.5">لماذا نوثق العملاء الذين لم يطلبوا الخدمة؟</strong>
              <span>
                توثيق أسباب عدم الطلب (مثل السعر أو التوقيت) يمنحنا رؤية دقيقة لتطوير استراتيجية التسعير أو إطلاق باقات مخفضة لمعالجة أسباب التردد واستعادة هؤلاء العملاء.
              </span>
            </div>
          </div>

          <div className="bg-white rounded-3xl border border-[#f1f3f7] p-5 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-sm">
                <thead>
                  <tr className="border-b border-[#f1f3f7] text-[#8a94a6] font-bold text-xs">
                    <th className="py-3 px-4">اسم العميل</th>
                    <th className="py-3 px-4">رقم الجوال</th>
                    <th className="py-3 px-4">الخدمة المستفسر عنها</th>
                    <th className="py-3 px-4">سبب عدم طلب الخدمة (الهروب)</th>
                    <th className="py-3 px-4">الملاحظات والتفاصيل</th>
                    <th className="py-3 px-4 text-center">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#f1f3f7]">
                  {filteredInquiries.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs text-[#8a94a6]">
                        لا توجد استفسارات مسجلة
                      </td>
                    </tr>
                  ) : (
                    filteredInquiries.map((inq) => (
                      <tr key={inq.id} className="hover:bg-[#f8fafd] transition-colors">
                        <td className="py-3.5 px-4 font-bold text-[#18181c]">
                          {inq.client_name}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-semibold text-[#18181c]">
                          <div className="flex items-center gap-2">
                            <span dir="ltr">{inq.phone}</span>
                            <a
                              href={`https://wa.me/966${inq.phone.replace(/^0/, '')}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100 transition-colors"
                              title="مراسلة واتساب لتقديم عرض خاص وحل المشكلة"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                            </a>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs font-bold text-[#18181c]">
                          {inq.inquired_service}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold border border-rose-200">
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{inq.reason}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#627084]">
                          {inq.notes || '-'}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <div className="flex items-center justify-center gap-1">
                            <button
                              onClick={() => handleOpenProformaFromInquiry(inq)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#f5f0ff] text-[#7c3aed] hover:bg-[#ede9fe] text-[11px] font-bold transition-colors cursor-pointer"
                              title="إصدار فاتورة مبدئية (عرض سعر) لهذا العميل"
                            >
                              <Receipt className="w-3.5 h-3.5" />
                              <span>فاتورة مبدئية</span>
                            </button>
                            <button
                              onClick={() => handleOpenEditInquiry(inq)}
                              className="p-1.5 rounded-lg hover:bg-[#f4f7fb] text-[#8a94a6] hover:text-[#7c3aed] transition-colors cursor-pointer"
                              title="تعديل الاستفسار"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            {isManager && (
                              <button
                                onClick={() => handleOpenDelete('inquiry', inq.id)}
                                className="p-1.5 rounded-lg hover:bg-rose-50 text-[#8a94a6] hover:text-rose-600 transition-colors cursor-pointer"
                                title="حذف"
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

      {/* Tab 3: Analytics, Seasons & Drop-off Root Cause */}
      {activeTab === 'analytics' && analytics && (
        <div className="space-y-6">
          {/* Row 1: Services Popularity & Seasonality Trends */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. الأكثر طلباً من الخدمات */}
            <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
              <h3 className="text-sm font-extrabold text-[#18181c] flex items-center gap-2 mb-4">
                <Layers className="w-4 h-4 text-[#7c3aed]" />
                <span>أكثر الخدمات طلباً في منصة الجوزاء</span>
              </h3>

              <div className="space-y-3">
                {analytics.topServices.length === 0 ? (
                  <p className="text-xs text-[#8a94a6]">لا توجد بيانات خدمات مسجلة بعد.</p>
                ) : (
                  analytics.topServices.map((srv, idx) => {
                    const pct = Math.round((srv.count / analytics.totalServicesCount) * 100);
                    return (
                      <div key={idx} className="p-3 rounded-2xl bg-[#f8fafd] border border-[#f1f3f7] space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-[#18181c]">{srv.name}</span>
                          <span className="text-[#7c3aed]">{srv.count} طلبات ({pct}%)</span>
                        </div>
                        <div className="w-full h-2 bg-[#e2e8f0] rounded-full overflow-hidden">
                          <div
                            className="h-full bg-linear-to-r from-[#7c3aed] to-[#38bdf8] rounded-full"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-[#8a94a6]">
                          <span>إجمالي العائد:</span>
                          <strong className="text-[#18181c]">{formatMoney(srv.totalRevenue)}</strong>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* 2. المواسم وتوزيع الطلبات عبر الأشهر */}
            <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
              <h3 className="text-sm font-extrabold text-[#18181c] flex items-center gap-2 mb-4">
                <Calendar className="w-4 h-4 text-[#7c3aed]" />
                <span>أوقات ومواسم ذروة الطلب على الخدمات</span>
              </h3>

              <div className="space-y-3">
                {analytics.seasonalTrends.length === 0 ? (
                  <p className="text-xs text-[#8a94a6]">لا توجد بيانات زمنية كافية بعد.</p>
                ) : (
                  analytics.seasonalTrends.map((season, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-2xl border border-[#f1f3f7] bg-[#f8fafd]"
                    >
                      <div>
                        <p className="text-xs font-extrabold text-[#18181c]">{season.period}</p>
                        <p className="text-[11px] text-[#8a94a6]">عدد الخدمات المطلوبة: {season.count}</p>
                      </div>
                      <div className="text-left font-extrabold text-xs text-emerald-600 bg-emerald-50 px-3 py-1.5 rounded-xl border border-emerald-200">
                        {formatMoney(season.revenue)}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Row 2: Top Clients (العضو الأكثر طلباً) & Top Employees (الموظف الأكثر تقديماً) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Top Clients */}
            <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-extrabold text-[#18181c] flex items-center gap-2">
                  <Gift className="w-4 h-4 text-[#7c3aed]" />
                  <span>العملاء الأكثر طلباً للخدمات (استحقاق الخصم)</span>
                </h3>
              </div>

              <div className="space-y-2.5">
                {analytics.topClients.slice(0, 5).map((client, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl border border-[#f1f3f7] bg-[#f8fafd] flex items-center justify-between"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-xs text-[#18181c]">{client.client_name}</span>
                        {client.isEligibleForDiscount && (
                          <Badge variant="purple" size="sm">
                            خصم خاص 🎁
                          </Badge>
                        )}
                      </div>
                      <p className="text-[11px] text-[#8a94a6] mt-0.5" dir="ltr">{client.phone}</p>
                      <p className="text-[10px] text-[#627084] mt-1">
                        الخدمات: {client.servicesList.join('، ')}
                      </p>
                    </div>

                    <div className="text-left shrink-0">
                      <span className="text-xs font-extrabold text-[#7c3aed] block">
                        {client.servicesCount} خدمات
                      </span>
                      <span className="text-[11px] text-[#627084]">{formatMoney(client.totalSpent)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Top Performing Employees */}
            <div className="bg-white p-5 rounded-3xl border border-[#f1f3f7] shadow-xs">
              <h3 className="text-sm font-extrabold text-[#18181c] flex items-center gap-2 mb-4">
                <Award className="w-4 h-4 text-[#7c3aed]" />
                <span>الموظفون الأكثر إنجازاً في تقديم الخدمات</span>
              </h3>

              <div className="space-y-2.5">
                {analytics.topEmployees.map((emp, idx) => (
                  <div
                    key={idx}
                    className="p-3.5 rounded-2xl border border-[#f1f3f7] bg-[#f8fafd] flex items-center justify-between"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-2xl bg-[#fed7aa] text-[#9a3412] flex items-center justify-center font-bold text-sm shadow-xs">
                        {emp.avatar_badge || emp.employee_name[0]}
                      </div>
                      <div>
                        <h4 className="font-extrabold text-xs text-[#18181c]">{emp.employee_name}</h4>
                        <p className="text-[10px] text-[#8a94a6]">{emp.job_title}</p>
                      </div>
                    </div>

                    <div className="text-left">
                      <span className="text-xs font-extrabold text-[#18181c] block">
                        {emp.servicesCount} خدمات منجزة
                      </span>
                      <span className="text-[11px] font-bold text-emerald-600">
                        {formatMoney(emp.totalRevenue)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Row 3: Drop-off Reasons Analysis (تحليل أسباب الهروب والعزوف) */}
          <div className="bg-white p-6 rounded-3xl border border-[#f1f3f7] shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#18181c] flex items-center gap-2">
                  <AlertTriangle className="w-5 h-5 text-rose-600" />
                  <span>تحليل أسباب عزوف العملاء (السبب الأكبر وسبل المعالجة)</span>
                </h3>
                <p className="text-xs text-[#8a94a6] mt-0.5">
                  رصد دقيق لأسباب عدم إتمام الشراء لمساعدة الإدارة في اتخاذ قرارات تسعيرية وتسويقية مناسبة
                </p>
              </div>

              <div className="text-left bg-rose-50 px-4 py-2 rounded-2xl border border-rose-200">
                <span className="text-[10px] text-rose-700 block font-bold">السبب الأكبر والأول:</span>
                <span className="text-xs font-extrabold text-rose-900">{analytics.primaryDropoffReason}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
              {analytics.topDropoffReasons.map((reasonItem, idx) => (
                <div
                  key={idx}
                  className={`p-4 rounded-2xl border ${
                    idx === 0
                      ? 'bg-rose-50/50 border-rose-300 ring-1 ring-rose-200'
                      : 'bg-[#f8fafd] border-[#f1f3f7]'
                  } space-y-2`}
                >
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-[#18181c]">{reasonItem.reason}</span>
                    <span className={idx === 0 ? 'text-rose-600' : 'text-[#627084]'}>
                      {reasonItem.count} حالات ({reasonItem.percentage}%)
                    </span>
                  </div>

                  <div className="w-full h-2 bg-[#e2e8f0] rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        idx === 0 ? 'bg-rose-500' : 'bg-[#7c3aed]'
                      }`}
                      style={{ width: `${reasonItem.percentage}%` }}
                    />
                  </div>

                  <p className="text-[11px] text-[#627084] pt-1 leading-relaxed">
                    {reasonItem.reason.includes('السعر') &&
                      '💡 مقترح الحل: تقديم خطط دفع مجزأة أو إطلاق باقات اقتصادية مصغرة لكسر حاجز السعر.'}
                    {reasonItem.reason.includes('التوقيت') &&
                      '💡 مقترح الحل: جدول حجز مسبق وإعادة تذكير العميل في بداية الموسم المستهدف.'}
                    {reasonItem.reason.includes('غير متوفرة') &&
                      '💡 مقترح الحل: توسيع نطاق العمل أو الاستعانة بموظفين إضافيين لتلبية الطلب السريع.'}
                    {reasonItem.reason.includes('بديلة') &&
                      '💡 مقترح الحل: توضيح القيمة المضافة لخدمات الجوزاء وإبراز الجودة مقارنة بالمنافسين.'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create/Edit Service */}
      <Modal
        isOpen={serviceModalOpen}
        onClose={() => setServiceModalOpen(false)}
        title={editingServiceId ? 'تعديل خدمة العميل' : 'تسجيل خدمة عميل جديدة'}
        description="سجل اسم العميل ورقم جواله والخدمة والسعر لتتبع مبيعاته وإتاحة الخصومات"
      >
        <form onSubmit={handleSubmitService} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-[#18181c] mb-1.5">
              اسم العميل أو الجهة <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={serviceClientName}
              onChange={(e) => setServiceClientName(e.target.value)}
              placeholder="مثال: شركة آفاق المستقبل"
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-[#18181c] mb-1.5">
                رقم الجوال <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={servicePhone}
                onChange={(e) => setServicePhone(e.target.value)}
                placeholder="05XXXXXXXX"
                dir="ltr"
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-[#18181c] mb-1.5">
                سعر الخدمة (ريال) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="0"
                step="50"
                value={servicePrice}
                onChange={(e) => setServicePrice(e.target.value === '' ? '' : Number(e.target.value))}
                placeholder="مثال: 3500"
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#18181c] mb-1.5">
              اسم الخدمة المقدمة <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={serviceName}
              onChange={(e) => setServiceName(e.target.value)}
              placeholder="مثال: تصميم هوية بصرية، إدارة حملة إعلانية، تطوير متجر..."
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-[#18181c] mb-1.5">
                الموظف المنفذ للخدمة
              </label>
              <select
                value={serviceEmployeeId}
                onChange={(e) => setServiceEmployeeId(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              >
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.full_name} ({p.role === 'manager' ? 'المدير' : p.job_title})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-bold text-[#18181c] mb-1.5">
                تاريخ تقديم الخدمة
              </label>
              <input
                type="date"
                value={serviceDate}
                onChange={(e) => setServiceDate(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#18181c] mb-1.5">
              حالة إنجاز الخدمة
            </label>
            <select
              value={serviceStatus}
              onChange={(e) =>
                setServiceStatus(e.target.value as 'completed' | 'in_progress' | 'cancelled')
              }
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
            >
              <option value="completed">منجزة (تتيح توليد الفاتورة فوراً)</option>
              <option value="in_progress">قيد التنفيذ</option>
              <option value="cancelled">ملغاة</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#18181c] mb-1.5">
              ملاحظات وتفاصيل إضافية
            </label>
            <textarea
              rows={2}
              value={serviceNotes}
              onChange={(e) => setServiceNotes(e.target.value)}
              placeholder="ملاحظات حول متطلبات العميل أو طريقة الدفع..."
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#f1f3f7]">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setServiceModalOpen(false)}
            >
              إلغاء
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={submitting}
              icon={<PlusCircle className="w-4 h-4" />}
            >
              {editingServiceId ? 'حفظ التعديلات' : 'تسجيل الخدمة'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create/Edit Inquiry (Lost Lead) */}
      <Modal
        isOpen={inquiryModalOpen}
        onClose={() => setInquiryModalOpen(false)}
        title={editingInquiryId ? 'تعديل استفسار العميل' : 'تسجيل استفسار عميل لم يطلب الخدمة'}
        description="رصد سبب عدم الشراء لتحسين المنتجات وحل أسباب عزوف العملاء"
      >
        <form onSubmit={handleSubmitInquiry} className="space-y-4">
          <div>
            <label className="block text-sm font-bold text-[#18181c] mb-1.5">
              اسم العميل <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={inquiryClientName}
              onChange={(e) => setInquiryClientName(e.target.value)}
              placeholder="مثال: خالد العتيبي"
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-[#18181c] mb-1.5">
                رقم الجوال <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={inquiryPhone}
                onChange={(e) => setInquiryPhone(e.target.value)}
                placeholder="05XXXXXXXX"
                dir="ltr"
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-[#18181c] mb-1.5">
                الخدمة المستفسر عنها <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={inquiryService}
                onChange={(e) => setInquiryService(e.target.value)}
                placeholder="مثال: تطوير متجر إلكتروني"
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#18181c] mb-1.5">
              سبب عدم طلب الخدمة (سبب العزوف) <span className="text-rose-500">*</span>
            </label>
            <select
              value={inquiryReason}
              onChange={(e) => setInquiryReason(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
            >
              <option value="السعر أعلى من الميزانية المرصودة">السعر أعلى من الميزانية المرصودة</option>
              <option value="التوقيت غير مناسب حالياً (تأجيل لموسم لاحق)">التوقيت غير مناسب حالياً (تأجيل لموسم لاحق)</option>
              <option value="الخدمة غير متوفرة في الموعد المطلوب">الخدمة غير متوفرة في الموعد المطلوب</option>
              <option value="اختار جهة بديلة ومنافسة">اختار جهة بديلة ومنافسة</option>
              <option value="نطاق العمل لم يناسب احتياجه">نطاق العمل لم يناسب احتياجه</option>
              <option value="تأخر التواصل المبدئي معه">تأخر التواصل المبدئي معه</option>
              <option value="أسباب أخرى">أسباب أخرى</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-bold text-[#18181c] mb-1.5">
              تفاصيل إضافية حول سبب عدم الطلب
            </label>
            <textarea
              rows={2}
              value={inquiryNotes}
              onChange={(e) => setInquiryNotes(e.target.value)}
              placeholder="اكتب ملاحظات حول ما دار مع العميل لمساعدتنا في معالجتها..."
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#f1f3f7]">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setInquiryModalOpen(false)}
            >
              إلغاء
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={submitting}
              icon={<PlusCircle className="w-4 h-4" />}
            >
              {editingInquiryId ? 'حفظ التعديل' : 'تسجيل الاستفسار'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modal: Delete Confirmation */}
      <Modal
        isOpen={deleteModalOpen}
        onClose={() => setDeleteModalOpen(false)}
        title="تأكيد الحذف"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 p-4 rounded-2xl bg-rose-50 text-rose-800 border border-rose-200">
            <AlertTriangle className="w-6 h-6 shrink-0 text-rose-600" />
            <p className="text-xs leading-relaxed">
              هل أنت متأكد من رغبتك في حذف هذا السجل نهائياً؟ لن يمكن استرجاعه بعد الحذف.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <Button
              variant="outline"
              size="md"
              onClick={() => setDeleteModalOpen(false)}
            >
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

      {/* Modal: Quick Proforma Invoice from Inquiry */}
      <Modal
        isOpen={proformaModalOpen}
        onClose={() => setProformaModalOpen(false)}
        title="إصدار فاتورة مبدئية (عرض سعر)"
        description="توليد فاتورة مبدئية للعميل المستفسر وإرسالها عبر واتساب أو طباعتها"
      >
        <form onSubmit={handleSubmitProformaFromInquiry} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                اسم العميل <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={proformaClientName}
                onChange={(e) => setProformaClientName(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">رقم الجوال</label>
              <input
                type="tel"
                value={proformaPhone}
                onChange={(e) => setProformaPhone(e.target.value)}
                dir="ltr"
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                الخدمة المقترحة <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={proformaServiceName}
                onChange={(e) => setProformaServiceName(e.target.value)}
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#18181c] mb-1.5">
                السعر المبدئي (ر.س) <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                required
                min="0"
                value={proformaPrice}
                onChange={(e) =>
                  setProformaPrice(e.target.value === '' ? '' : Number(e.target.value))
                }
                placeholder="مثال: 2500"
                className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-[#18181c] mb-1.5">
              ملاحظات العرض المبدئي
            </label>
            <textarea
              rows={2}
              value={proformaNotes}
              onChange={(e) => setProformaNotes(e.target.value)}
              className="w-full px-4 py-3 rounded-2xl border border-[#e2e8f0] focus:outline-none focus:ring-2 focus:ring-[#7c3aed] text-sm bg-[#f8fafd] resize-none"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-[#f1f3f7]">
            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={() => setProformaModalOpen(false)}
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
              إصدار الفاتورة المبدئية
            </Button>
          </div>
        </form>
      </Modal>
    </div>

    <InvoicePreviewModal
      invoice={previewInvoice}
      onClose={() => setPreviewInvoice(null)}
      onConvertToFinal={handlePreviewConvertToFinal}
      onMarkPaid={handlePreviewMarkPaid}
      actionLoading={invoiceActionLoading}
    />
    </>
  );
}
