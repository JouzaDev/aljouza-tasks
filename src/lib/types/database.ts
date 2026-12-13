export type UserRole = 'manager' | 'employee';

export type GoalHorizon = 'current' | 'future';
export type PhasePriority = 'critical' | 'high' | 'medium' | 'low';
export type GoalStatus = 'active' | 'completed' | 'paused';

export type ProjectStatus = 'planning' | 'active' | 'completed' | 'on_hold';
export type PartnerStatus = 'active' | 'completed' | 'paused';

export type TaskPhase = 'planning' | 'execution' | 'review' | 'closed';
export type TaskPriority = 'urgent' | 'high' | 'medium' | 'low';
export type TaskStatus = 'todo' | 'in_progress' | 'waiting_review' | 'done';

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  job_title?: string | null;
  avatar_url?: string | null;
  avatar_badge?: string;
  created_at?: string;
}

export interface Goal {
  id: string;
  title: string;
  description?: string | null;
  horizon: GoalHorizon;
  phase_priority: PhasePriority;
  progress: number;
  target_date?: string | null;
  status: GoalStatus;
  created_by?: string | null;
  created_at?: string;
  
  // Linked tasks metrics
  tasks_count?: number;
  completed_tasks_count?: number;
}

export interface Project {
  id: string;
  title: string;
  description?: string | null;
  status: ProjectStatus;
  progress: number;
  manager_id?: string | null;
  due_date?: string | null;
  created_at?: string;
  
  tasks_count?: number;
  completed_tasks_count?: number;
}

export interface Partner {
  id: string;
  name: string;
  logo_url?: string | null;
  logo_letter?: string;
  description: string;
  mechanism: string; // كيفية الشراكة
  goal: string;      // هدف الشراكة
  effectiveness_rate: number; // مقياس مدى فاعلية الشراكة (0 - 100%)
  status: PartnerStatus;
  created_at?: string;
  
  tasks_count?: number;
  completed_tasks_count?: number;
  actions_done?: string[];
}

export interface Task {
  id: string;
  title: string;
  description?: string | null;
  assigned_to: string;
  assigned_profile?: Profile | null;
  goal_id?: string | null;
  goal?: Goal | null;
  project_id?: string | null;
  project?: Project | null;
  partner_id?: string | null;
  partner?: Partner | null;
  phase: TaskPhase;
  priority: TaskPriority;
  status: TaskStatus;
  due_date?: string | null;
  manager_approved: boolean;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
  
  symbol?: string;
  is_starred?: boolean;
  progress_pct?: number;
}

export interface Achievement {
  user_id: string;
  user_name: string;
  role: UserRole;
  job_title: string;
  avatar_badge: string;
  completed_tasks: number;
  in_progress_tasks: number;
  goals_contributed: number;
  effectiveness_score: number; // 0 - 100
  badge: string;
}

export interface ActivityLog {
  id: string;
  task_id: string;
  user_id: string;
  user_profile?: Profile | null;
  action: string;
  details?: string | null;
  created_at: string;
}

// -------------------------------------------------------------
// إدارة العملاء (CRM & Clients)
// -------------------------------------------------------------

export interface ClientService {
  id: string;
  client_name: string;
  phone: string;
  service_name: string;
  price: number;
  employee_id: string;
  employee?: Profile | null;
  service_date: string;
  status: 'completed' | 'in_progress' | 'cancelled';
  notes?: string | null;
  created_at?: string;
}

export interface ClientInquiry {
  id: string;
  client_name: string;
  phone: string;
  inquired_service: string;
  reason: string;
  notes?: string | null;
  created_at?: string;
}

export interface ClientAnalytics {
  totalClients: number;
  repeatClientsCount: number;
  totalServicesCount: number;
  totalRevenue: number;
  averagePrice: number;
  minPrice: number;
  maxPrice: number;
  priceRange: { min: number; max: number; avg: number };
  
  // Top services & seasons
  topServices: { name: string; count: number; totalRevenue: number }[];
  seasonalTrends: { period: string; count: number; revenue: number }[];
  
  // Top clients (sorted by order count & spend)
  topClients: {
    client_name: string;
    phone: string;
    servicesCount: number;
    totalSpent: number;
    isEligibleForDiscount: boolean;
    servicesList: string[];
    lastServiceDate: string;
  }[];
  
  // Top performing employees
  topEmployees: {
    employee_id: string;
    employee_name: string;
    avatar_badge?: string;
    job_title?: string;
    servicesCount: number;
    totalRevenue: number;
  }[];
  
  // Drop-off / Lost inquiry reasons analysis
  inquiriesCount: number;
  topDropoffReasons: {
    reason: string;
    count: number;
    percentage: number;
  }[];
  primaryDropoffReason: string;
}

// -------------------------------------------------------------
// نظام الفواتير البسيط (Invoices & Proforma Quotes)
// -------------------------------------------------------------

export type InvoiceType = 'final' | 'proforma';
export type InvoiceStatus = 'proforma' | 'pending' | 'paid' | 'cancelled';

export interface InvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  total: number;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  invoice_type: InvoiceType;
  status: InvoiceStatus;
  client_service_id?: string | null;
  is_external_client: boolean;
  client_name: string;
  client_phone?: string | null;
  client_email?: string | null;
  items: InvoiceItem[];
  subtotal: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
  issue_date: string;
  due_date?: string | null;
  issued_by?: string | null;
  issuer?: Profile | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface InvoiceSummaryReport {
  periodType: 'monthly' | 'yearly';
  year: number;
  month?: number;
  totalFinalCount: number;
  totalFinalAmount: number;
  paidCount: number;
  paidAmount: number;
  pendingCount: number;
  pendingAmount: number;
  proformaCount: number;
  proformaAmount: number;
  externalCount: number;
  linkedCount: number;
  monthlyBreakdown: {
    month: number;
    monthName: string;
    finalCount: number;
    finalAmount: number;
    paidAmount: number;
    proformaCount: number;
    proformaAmount: number;
  }[];
  invoices: Invoice[];
}

// -------------------------------------------------------------
// تقويم الدورات التدريبية وورش العمل (Training Calendar)
// -------------------------------------------------------------

export type TrainingEventType = 'course' | 'workshop';
export type DeliveryMode = 'online' | 'in_person';
export type TrainingEventStatus = 'scheduled' | 'ongoing' | 'completed' | 'cancelled';

export interface TrainingEvent {
  id: string;
  title: string;
  description?: string | null;
  event_type: TrainingEventType;
  delivery_mode: DeliveryMode;
  location_or_link?: string | null;
  price: number;
  start_date: string; // YYYY-MM-DD
  end_date: string;   // YYYY-MM-DD
  start_time: string; // HH:MM
  end_time: string;   // HH:MM
  instructor_id?: string | null;
  instructor_name?: string | null;
  instructor?: Profile | null;
  partner_id?: string | null;
  capacity?: number | null;
  status: TrainingEventStatus;
  created_by?: string | null;
  created_at?: string;
}

// -------------------------------------------------------------
// قسم الفواتير الضريبية المعزول (ZATCA Tax Invoices Module)
// -------------------------------------------------------------

export interface TaxSellerProfile {
  id: string;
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
  created_at?: string;
}

export interface TaxInvoiceParty {
  name: string;
  vat_number?: string | null;
  cr_number?: string | null;
  address?: string | null;
  city?: string | null;
  postal_code?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface TaxInvoiceItem {
  id: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  total: number;
}

export type TaxInvoiceStatus = 'issued' | 'paid' | 'cancelled';

export interface TaxInvoice {
  id: string;
  document_number: string;
  issue_date: string;
  hijri_date?: string | null;
  seller_profile_id?: string | null;
  seller: TaxInvoiceParty;
  buyer: TaxInvoiceParty;
  logo_url?: string | null;
  primary_color: string;
  items: TaxInvoiceItem[];
  tax_rate: number;
  subtotal: number;
  taxable_amount: number;
  tax_amount: number;
  total_with_tax: number;
  amount_in_words: string;
  notes?: string | null;
  terms?: string | null;
  qr_code_tlv?: string | null;
  status: TaxInvoiceStatus;
  created_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface TaxInvoiceReport {
  totalInvoices: number;
  totalSubtotal: number;
  totalTaxAmount: number;
  totalWithTax: number;
  monthlyStats: {
    monthKey: string;
    label: string;
    count: number;
    subtotal: number;
    taxAmount: number;
    totalWithTax: number;
  }[];
  sellerBreakdown: {
    sellerName: string;
    vatNumber: string;
    primaryColor: string;
    count: number;
    subtotal: number;
    taxAmount: number;
    totalWithTax: number;
  }[];
  invoices: TaxInvoice[];
}
