'use server';

import { revalidatePath } from 'next/cache';
import { createClient } from './server';
import { readStore, writeStore } from '../store';
import { isSupabaseConfigured } from '../auth-service';
import {
  TaxSellerProfile,
  TaxInvoice,
  TaxInvoiceItem,
  TaxInvoiceParty,
  TaxInvoiceStatus,
  TaxInvoiceReport,
} from '../types/database';
import {
  formatHijriDate,
  numberToArabicWords,
  buildZatcaPhase1TlvBase64,
} from '../tax-invoice-utils';
import { getCurrentUser } from './actions';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(val?: string | null): val is string {
  return Boolean(val && UUID_REGEX.test(val));
}

function normalizeTaxItems(
  rawItems: {
    id?: string;
    description: string;
    quantity: number;
    unit_price: number;
    discount_percent?: number;
  }[]
): TaxInvoiceItem[] {
  return rawItems
    .filter((it) => it.description.trim().length > 0)
    .map((it, idx) => {
      const qty = Math.max(0, Number(it.quantity) || 0);
      const price = Math.max(0, Number(it.unit_price) || 0);
      const disc = Math.min(100, Math.max(0, Number(it.discount_percent) || 0));
      const rawLine = qty * price;
      const netLine = rawLine * (1 - disc / 100);
      return {
        id: it.id || `titem-${Date.now()}-${idx}`,
        description: it.description.trim(),
        quantity: qty,
        unit_price: price,
        discount_percent: disc,
        total: Math.round(netLine * 100) / 100,
      };
    });
}

function computeTaxTotals(items: TaxInvoiceItem[], taxRate: number) {
  const subtotal = Math.round(items.reduce((sum, it) => sum + it.total, 0) * 100) / 100;
  const taxable_amount = subtotal;
  const safeTaxRate = Math.max(0, Number(taxRate) || 0);
  const tax_amount = Math.round(taxable_amount * (safeTaxRate / 100) * 100) / 100;
  const total_with_tax = Math.round((taxable_amount + tax_amount) * 100) / 100;
  return { subtotal, taxable_amount, tax_rate: safeTaxRate, tax_amount, total_with_tax };
}

// -------------------------------------------------------------
// Seller Profiles (إدارة هويات وأسماء العمل والشعار واللون)
// -------------------------------------------------------------

export async function getTaxSellerProfiles(): Promise<TaxSellerProfile[]> {
  const store = readStore();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from('tax_seller_profiles')
        .select('*')
        .order('is_default', { ascending: false })
        .order('created_at', { ascending: true });
      if (data && data.length > 0) {
        return data;
      }
    } catch (e) {
      console.warn('Supabase getTaxSellerProfiles error:', e);
    }
  }

  return store.tax_seller_profiles || [];
}

export async function saveTaxSellerProfile(data: {
  id?: string;
  business_name: string;
  vat_number: string;
  cr_number?: string | null;
  address?: string | null;
  city?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  email?: string | null;
  logo_url?: string | null;
  primary_color: string;
  is_default?: boolean;
}): Promise<TaxSellerProfile> {
  const store = readStore();
  const list = store.tax_seller_profiles || [];
  const isUpdate = Boolean(data.id);
  const targetId = data.id || crypto.randomUUID();

  const record: TaxSellerProfile = {
    id: targetId,
    business_name: data.business_name.trim(),
    vat_number: data.vat_number.trim(),
    cr_number: data.cr_number?.trim() || null,
    address: data.address?.trim() || null,
    city: data.city?.trim() || null,
    postal_code: data.postal_code?.trim() || null,
    phone: data.phone?.trim() || null,
    email: data.email?.trim() || null,
    logo_url: data.logo_url || null,
    primary_color: data.primary_color || '#18181c',
    is_default: Boolean(data.is_default),
    created_at: new Date().toISOString(),
  };

  if (record.is_default) {
    list.forEach((item) => {
      item.is_default = false;
    });
  }

  const existingIdx = isUpdate ? list.findIndex((item) => item.id === targetId) : -1;
  if (existingIdx !== -1) {
    list[existingIdx] = { ...list[existingIdx], ...record };
  } else {
    list.push(record);
  }
  store.tax_seller_profiles = list;
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      if (isUuid(targetId)) {
        await supabase.from('tax_seller_profiles').upsert([record]);
      } else {
        await supabase
          .from('tax_seller_profiles')
          .update(record)
          .eq('business_name', record.business_name);
      }
    } catch (e) {
      console.warn('Supabase saveTaxSellerProfile error:', e);
    }
  }

  revalidatePath('/admin/tax-invoices');
  return record;
}

export async function deleteTaxSellerProfile(id: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف المنشآت متاح للمدير فقط.');
  }

  const store = readStore();
  store.tax_seller_profiles = (store.tax_seller_profiles || []).filter((p) => p.id !== id);
  writeStore(store);

  if (isSupabaseConfigured() && isUuid(id)) {
    try {
      const supabase = await createClient();
      await supabase.from('tax_seller_profiles').delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase deleteTaxSellerProfile error:', e);
    }
  }

  revalidatePath('/admin/tax-invoices');
}

// -------------------------------------------------------------
// Tax Invoices CRUD & Reporting
// -------------------------------------------------------------

export async function getTaxInvoices(): Promise<TaxInvoice[]> {
  const store = readStore();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from('tax_invoices')
        .select('*')
        .order('issue_date', { ascending: false })
        .order('created_at', { ascending: false });

      if (data && data.length > 0) {
        return data.map((row) => ({
          ...row,
          items: Array.isArray(row.items) ? row.items : [],
          seller: row.seller_snapshot || { name: '' },
          buyer: row.buyer_snapshot || { name: '' },
          tax_rate: Number(row.tax_rate) || 0,
          subtotal: Number(row.subtotal) || 0,
          taxable_amount: Number(row.taxable_amount) || 0,
          tax_amount: Number(row.tax_amount) || 0,
          total_with_tax: Number(row.total_with_tax) || 0,
        }));
      }
    } catch (e) {
      console.warn('Supabase getTaxInvoices error:', e);
    }
  }

  return [...(store.tax_invoices || [])].sort((a, b) => {
    const dCmp = (b.issue_date || '').localeCompare(a.issue_date || '');
    if (dCmp !== 0) return dCmp;
    return (b.created_at || '').localeCompare(a.created_at || '');
  });
}

export async function createTaxInvoice(data: {
  document_number: string;
  issue_date: string;
  seller_profile_id?: string | null;
  seller: TaxInvoiceParty;
  buyer: TaxInvoiceParty;
  logo_url?: string | null;
  primary_color: string;
  items: {
    id?: string;
    description: string;
    quantity: number;
    unit_price: number;
    discount_percent?: number;
  }[];
  tax_rate: number;
  notes?: string | null;
  terms?: string | null;
  status?: TaxInvoiceStatus;
}): Promise<TaxInvoice> {
  const currentUser = await getCurrentUser();
  const store = readStore();
  const existing = store.tax_invoices || [];

  const items = normalizeTaxItems(data.items);
  if (items.length === 0) {
    throw new Error('يجب إضافة بند واحد على الأقل في الفاتورة الضريبية.');
  }

  const totals = computeTaxTotals(items, data.tax_rate);
  const hijriDate = formatHijriDate(data.issue_date);
  const amountInWords = numberToArabicWords(totals.total_with_tax);
  const timestampIso = `${data.issue_date}T${new Date().toISOString().slice(11, 19)}Z`;
  const qrTlv = buildZatcaPhase1TlvBase64({
    sellerName: data.seller.name,
    vatNumber: data.seller.vat_number || '',
    timestampIso,
    totalWithVat: totals.total_with_tax,
    vatAmount: totals.tax_amount,
  });

  const newInvoice: TaxInvoice = {
    id: crypto.randomUUID(),
    document_number: data.document_number.trim() || `INV-${new Date().getFullYear()}-${String(existing.length + 1).padStart(3, '0')}`,
    issue_date: data.issue_date,
    hijri_date: hijriDate,
    seller_profile_id: data.seller_profile_id || null,
    seller: { ...data.seller, name: data.seller.name.trim() },
    buyer: { ...data.buyer, name: data.buyer.name.trim() },
    logo_url: data.logo_url || null,
    primary_color: data.primary_color || '#18181c',
    items,
    ...totals,
    amount_in_words: amountInWords,
    notes: data.notes?.trim() || null,
    terms: data.terms?.trim() || null,
    qr_code_tlv: qrTlv,
    status: data.status || 'issued',
    created_by: currentUser.id,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  store.tax_invoices = [newInvoice, ...existing];
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const dbPayload = {
        id: newInvoice.id,
        document_number: newInvoice.document_number,
        issue_date: newInvoice.issue_date,
        hijri_date: newInvoice.hijri_date,
        seller_profile_id: isUuid(newInvoice.seller_profile_id)
          ? newInvoice.seller_profile_id
          : null,
        seller_snapshot: newInvoice.seller,
        buyer_snapshot: newInvoice.buyer,
        logo_url: newInvoice.logo_url,
        primary_color: newInvoice.primary_color,
        items: newInvoice.items,
        tax_rate: newInvoice.tax_rate,
        subtotal: newInvoice.subtotal,
        taxable_amount: newInvoice.taxable_amount,
        tax_amount: newInvoice.tax_amount,
        total_with_tax: newInvoice.total_with_tax,
        amount_in_words: newInvoice.amount_in_words,
        notes: newInvoice.notes,
        terms: newInvoice.terms,
        qr_code_tlv: newInvoice.qr_code_tlv,
        status: newInvoice.status,
        created_by: isUuid(newInvoice.created_by) ? newInvoice.created_by : null,
        created_at: newInvoice.created_at,
        updated_at: newInvoice.updated_at,
      };
      await supabase.from('tax_invoices').insert([dbPayload]);
    } catch (e) {
      console.warn('Supabase createTaxInvoice error:', e);
    }
  }

  revalidatePath('/admin/tax-invoices');
  return newInvoice;
}

export async function updateTaxInvoiceStatus(id: string, status: TaxInvoiceStatus) {
  const store = readStore();
  const idx = (store.tax_invoices || []).findIndex((inv) => inv.id === id);
  if (idx !== -1) {
    store.tax_invoices[idx].status = status;
    store.tax_invoices[idx].updated_at = new Date().toISOString();
    writeStore(store);
  }

  if (isSupabaseConfigured() && isUuid(id)) {
    try {
      const supabase = await createClient();
      await supabase
        .from('tax_invoices')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', id);
    } catch (e) {
      console.warn('Supabase updateTaxInvoiceStatus error:', e);
    }
  }

  revalidatePath('/admin/tax-invoices');
}

export async function deleteTaxInvoice(id: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف الفواتير الضريبية متاح للمدير فقط.');
  }

  const store = readStore();
  store.tax_invoices = (store.tax_invoices || []).filter((inv) => inv.id !== id);
  writeStore(store);

  if (isSupabaseConfigured() && isUuid(id)) {
    try {
      const supabase = await createClient();
      await supabase.from('tax_invoices').delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase deleteTaxInvoice error:', e);
    }
  }

  revalidatePath('/admin/tax-invoices');
}

export async function getTaxInvoiceReport(params: {
  year: number;
  sellerName?: string;
}): Promise<TaxInvoiceReport> {
  const all = await getTaxInvoices();
  const { year, sellerName } = params;

  const activeInvoices = all.filter((inv) => {
    if (inv.status === 'cancelled') return false;
    if (year > 0 && !inv.issue_date.startsWith(`${year}-`)) return false;
    if (sellerName && sellerName !== 'all' && inv.seller.name !== sellerName) return false;
    return true;
  });

  const totalInvoices = activeInvoices.length;
  const totalSubtotal =
    Math.round(activeInvoices.reduce((s, i) => s + i.subtotal, 0) * 100) / 100;
  const totalTaxAmount =
    Math.round(activeInvoices.reduce((s, i) => s + i.tax_amount, 0) * 100) / 100;
  const totalWithTax =
    Math.round(activeInvoices.reduce((s, i) => s + i.total_with_tax, 0) * 100) / 100;

  const monthNames = [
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

  const monthlyStats = monthNames.map((label, idx) => {
    const mStr = String(idx + 1).padStart(2, '0');
    const monthInvs = activeInvoices.filter((inv) => {
      const parts = (inv.issue_date || '').split('-');
      return parts[1] === mStr;
    });
    return {
      monthKey: `${year}-${mStr}`,
      label,
      count: monthInvs.length,
      subtotal: Math.round(monthInvs.reduce((s, i) => s + i.subtotal, 0) * 100) / 100,
      taxAmount: Math.round(monthInvs.reduce((s, i) => s + i.tax_amount, 0) * 100) / 100,
      totalWithTax: Math.round(monthInvs.reduce((s, i) => s + i.total_with_tax, 0) * 100) / 100,
    };
  });

  const sellerMap: Record<
    string,
    {
      sellerName: string;
      vatNumber: string;
      primaryColor: string;
      count: number;
      subtotal: number;
      taxAmount: number;
      totalWithTax: number;
    }
  > = {};

  activeInvoices.forEach((inv) => {
    const key = inv.seller.name;
    if (!sellerMap[key]) {
      sellerMap[key] = {
        sellerName: inv.seller.name,
        vatNumber: inv.seller.vat_number || '-',
        primaryColor: inv.primary_color || '#18181c',
        count: 0,
        subtotal: 0,
        taxAmount: 0,
        totalWithTax: 0,
      };
    }
    sellerMap[key].count += 1;
    sellerMap[key].subtotal = Math.round((sellerMap[key].subtotal + inv.subtotal) * 100) / 100;
    sellerMap[key].taxAmount =
      Math.round((sellerMap[key].taxAmount + inv.tax_amount) * 100) / 100;
    sellerMap[key].totalWithTax =
      Math.round((sellerMap[key].totalWithTax + inv.total_with_tax) * 100) / 100;
  });

  return {
    totalInvoices,
    totalSubtotal,
    totalTaxAmount,
    totalWithTax,
    monthlyStats,
    sellerBreakdown: Object.values(sellerMap).sort((a, b) => b.totalWithTax - a.totalWithTax),
    invoices: activeInvoices,
  };
}
