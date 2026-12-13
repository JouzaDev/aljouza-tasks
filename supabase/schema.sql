-- ==============================================================================
-- سكيما وتحديث قاعدة بيانات نظام إدارة مهام منصة الجوزاء (taska.aljouza.sa) - الإصدار 2.0
-- صُممت لتحديث الجداول الحالية بأمان وإضافة الجداول والأعمدة الجديدة دون أي أخطاء
-- ==============================================================================

-- 1. تحديث جدول الملفات الشخصية (profiles)
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'employee' CHECK (role IN ('manager', 'employee')),
  job_title TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- فك قيد الارتباط بـ auth.users لتمكين إدخال ملفات الفريق وحساباتهم بمرونة تامة
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_id_fkey;

-- إضافة الأعمدة الجديدة بأمان إن كان الجدول منشأ سابقاً
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS email TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_badge TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS avatar_url TEXT;

-- دالة التحقق من صلاحية المدير بأمان
CREATE OR REPLACE FUNCTION public.is_manager()
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'manager'
  );
$$;

-- 2. جدول المشاريع المستقلة (جديد)
CREATE TABLE IF NOT EXISTS public.projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('planning', 'active', 'completed', 'on_hold')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  manager_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  due_date DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. جدول الأهداف المستقبلية (OKRs)
CREATE TABLE IF NOT EXISTS public.goals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  horizon TEXT NOT NULL DEFAULT 'future' CHECK (horizon IN ('current', 'future')),
  phase_priority TEXT NOT NULL DEFAULT 'high' CHECK (phase_priority IN ('critical', 'high', 'medium', 'low')),
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  target_date DATE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. جدول شركاء النجاح مع مقياس الفاعلية (جديد ومطور)
CREATE TABLE IF NOT EXISTS public.partners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  logo_url TEXT,
  logo_letter TEXT,
  description TEXT,
  mechanism TEXT, -- آلية وكيفية الشراكة
  goal TEXT,      -- هدف الشراكة
  effectiveness_rate INTEGER NOT NULL DEFAULT 80 CHECK (effectiveness_rate BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed', 'paused')),
  actions_done TEXT[], -- المنجزات المسندة للشريك
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. جدول المهام (مربوط بالموظف والهدف والمشروع والشريك)
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  assigned_to UUID NOT NULL REFERENCES public.profiles(id),
  goal_id UUID REFERENCES public.goals(id) ON DELETE SET NULL,
  phase TEXT NOT NULL DEFAULT 'planning' CHECK (phase IN ('planning', 'execution', 'review', 'closed')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('urgent', 'high', 'medium', 'low')),
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'waiting_review', 'done')),
  due_date TIMESTAMPTZ,
  manager_approved BOOLEAN NOT NULL DEFAULT FALSE,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ترقية جدول tasks بإضافة الأعمدة الجديدة بأمان إن كان الجدول منشأ سابقاً
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES public.projects(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS partner_id UUID REFERENCES public.partners(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS symbol TEXT;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS is_starred BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS progress_pct NUMERIC DEFAULT 10.0;

-- 6. جدول سجل النشاط والتعليقات
CREATE TABLE IF NOT EXISTS public.activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.profiles(id),
  action TEXT NOT NULL,
  details TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- تفعيل سياسات الأمان (Row Level Security - RLS)
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_logs ENABLE ROW LEVEL SECURITY;

-- سياسات profiles (القراءة للجميع لظهور أسماء الزملاء والمهام، والتعديل للمدير)
DROP POLICY IF EXISTS "Profiles view policy" ON public.profiles;
CREATE POLICY "Profiles view policy" ON public.profiles FOR SELECT USING (true);

DROP POLICY IF EXISTS "Managers manage profiles" ON public.profiles;
CREATE POLICY "Managers manage profiles" ON public.profiles FOR ALL USING (public.is_manager());

DROP POLICY IF EXISTS "Allow anon reading of profiles" ON public.profiles;
CREATE POLICY "Allow anon reading of profiles" ON public.profiles FOR SELECT USING (true);

-- سياسات projects
DROP POLICY IF EXISTS "View projects" ON public.projects;
CREATE POLICY "View projects" ON public.projects FOR SELECT USING (true);

DROP POLICY IF EXISTS "Managers manage projects" ON public.projects;
CREATE POLICY "Managers manage projects" ON public.projects FOR ALL USING (public.is_manager());

-- سياسات goals
DROP POLICY IF EXISTS "View goals" ON public.goals;
CREATE POLICY "View goals" ON public.goals FOR SELECT USING (true);

DROP POLICY IF EXISTS "Managers manage goals" ON public.goals;
CREATE POLICY "Managers manage goals" ON public.goals FOR ALL USING (public.is_manager());

-- سياسات partners
DROP POLICY IF EXISTS "View partners" ON public.partners;
CREATE POLICY "View partners" ON public.partners FOR SELECT USING (true);

DROP POLICY IF EXISTS "Managers manage partners" ON public.partners;
CREATE POLICY "Managers manage partners" ON public.partners FOR ALL USING (public.is_manager());

-- سياسات tasks
DROP POLICY IF EXISTS "Managers manage all tasks" ON public.tasks;
CREATE POLICY "Managers manage all tasks" ON public.tasks FOR ALL USING (public.is_manager());

DROP POLICY IF EXISTS "Employees view own tasks" ON public.tasks;
CREATE POLICY "Employees view own tasks" ON public.tasks FOR SELECT USING (assigned_to = auth.uid());

DROP POLICY IF EXISTS "Employees update own task status" ON public.tasks;
CREATE POLICY "Employees update own task status" ON public.tasks
  FOR UPDATE USING (assigned_to = auth.uid()) WITH CHECK (assigned_to = auth.uid());

-- سياسات activity_logs
DROP POLICY IF EXISTS "Managers view logs" ON public.activity_logs;
CREATE POLICY "Managers view logs" ON public.activity_logs FOR ALL USING (public.is_manager());

DROP POLICY IF EXISTS "Employees logs policy" ON public.activity_logs;
CREATE POLICY "Employees logs policy" ON public.activity_logs FOR ALL
  USING (EXISTS (SELECT 1 FROM public.tasks WHERE tasks.id = activity_logs.task_id AND tasks.assigned_to = auth.uid()));

-- ==============================================================================
-- البيانات الأولية لفريق منصة الجوزاء (Seed Data)
-- ==============================================================================

-- 1. إدخال أو تحديث الملفات الشخصية لفريق العمل
INSERT INTO public.profiles (id, full_name, email, role, job_title, avatar_badge)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'جوزاء', 'jouza@aljouza.sa', 'manager', 'مدير عام المنصة', '👑'),
  ('22222222-2222-2222-2222-222222222222', 'محمد', 'mohammed@aljouza.sa', 'employee', 'أخصائي تطوير وعلاقات', '💼'),
  ('33333333-3333-3333-3333-333333333333', 'ريهام', 'reham@aljouza.sa', 'employee', 'منسقة برامج وفعاليات', '🎯'),
  ('44444444-4444-4444-4444-444444444444', 'دينا', 'dina@aljouza.sa', 'employee', 'مسؤولة محتوى وإعلام', '🎨')
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  email = EXCLUDED.email,
  role = EXCLUDED.role,
  job_title = EXCLUDED.job_title,
  avatar_badge = EXCLUDED.avatar_badge;

-- 2. إدخال المشاريع المستقلة
INSERT INTO public.projects (id, title, description, status, progress, manager_id, due_date)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'تطوير المنصة الرقمية للجوزاء 2026', 'إعادة هيكلة بنية النظام البرمجية وتحسين تجربة المستفيدين.', 'active', 75, '11111111-1111-1111-1111-111111111111', CURRENT_DATE + INTERVAL '45 days'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'معسكر الجوزاء للريادة والابتكار', 'مشروع تدريبي مكثف يشمل 4 مسارات تخصصية بالتعاون مع الشركاء.', 'active', 50, '11111111-1111-1111-1111-111111111111', CURRENT_DATE + INTERVAL '60 days')
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  progress = EXCLUDED.progress;

-- 3. إدخال الأهداف المستقبلية
INSERT INTO public.goals (id, title, description, horizon, phase_priority, progress, target_date, status, created_by)
VALUES
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'تدريب وتأهيل 500 مستفيد خلال الربع الأول', 'تطوير المحتوى التفاعلي وتقديم ورش العمل التخصصية.', 'future', 'critical', 65, CURRENT_DATE + INTERVAL '25 days', 'active', '11111111-1111-1111-1111-111111111111'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'توسيع شبكة الشركاء وتوقيع 5 مذكرات تفاهم', 'بناء شراكات استراتيجية فاعلة مع جهات تعليمية وحكومية.', 'future', 'high', 40, CURRENT_DATE + INTERVAL '45 days', 'active', '11111111-1111-1111-1111-111111111111')
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  progress = EXCLUDED.progress;

-- 4. إدخال شركاء النجاح مع مقياس الفاعلية
INSERT INTO public.partners (id, name, logo_letter, description, mechanism, goal, effectiveness_rate, status, actions_done)
VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'أكاديمية طويق', 'ط', 'شريك تقني لتقديم المعسكرات والبرامج المتقدمة.', 'تنظيم معسكر تدريبي فصلي، استضافة ورش عمل، ومنح شهادات.', 'تأهيل 200 متدرب في الذكاء الاصطناعي.', 92, 'active', ARRAY['اعتماد الحقائب التدريبية', 'تجهيز قاعات المعسكر']),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'جامعة الملك سعود', 'س', 'شريك أكاديمي للربط المعرفي وإتاحة الفرص التدريبية.', 'مشاركة بجناح تعريفي سنوي، وتنسيق جلسات إرشاد مهني.', 'ربط مخرجات التعليم باحتياجات سوق العمل.', 85, 'active', ARRAY['توقيع مذكرة التفاهم الأولية'])
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  effectiveness_rate = EXCLUDED.effectiveness_rate,
  actions_done = EXCLUDED.actions_done;

-- 5. إدخال عينة المهام المربوطة
INSERT INTO public.tasks (id, title, description, assigned_to, goal_id, project_id, partner_id, phase, priority, status, due_date, manager_approved, symbol, created_by)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'إعداد جدول الاجتماعات مع ممثلي جامعة الملك سعود', 'التواصل لتحديد المحاور ومواعيد الورش للجناح التعريفي لملتقى مهارات المستقبل 2026.', '22222222-2222-2222-2222-222222222222', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'ffffffff-ffff-ffff-ffff-ffffffffffff', 'planning', 'urgent', 'in_progress', CURRENT_DATE + INTERVAL '3 days', FALSE, 'B', '11111111-1111-1111-1111-111111111111'),
  ('10000000-0000-0000-0000-000000000002', 'اعتماد قائمة المحاضرين لمعسكر ريادة الأعمال مع طويق', 'تم التواصل مع 4 مدربين وجمع السير الذاتية وحقائب التدريب وبانتظار اعتماد الأستاذة جوزاء.', '33333333-3333-3333-3333-333333333333', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'review', 'high', 'waiting_review', CURRENT_DATE + INTERVAL '2 days', FALSE, 'V', '11111111-1111-1111-1111-111111111111'),
  ('10000000-0000-0000-0000-000000000003', 'تصميم ونشر بوسترات الفعالية وهوية الدومين taska.aljouza.sa', 'تجهيز تصاميم الإطلاق لموقع المهام ونشرها عبر الحسابات الرسمية لمنصة الجوزاء.', '44444444-4444-4444-4444-444444444444', 'cccccccc-cccc-cccc-cccc-cccccccccccc', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'execution', 'medium', 'in_progress', CURRENT_DATE + INTERVAL '5 days', FALSE, 'A', '11111111-1111-1111-1111-111111111111'),
  ('10000000-0000-0000-0000-000000000004', 'المراجعة الإدارية الشاملة لمؤشرات الأداء الربيعية', 'مراجعة نسب تقدم الأهداف المستقبلية وتقييم أداء الشركاء من قبل الإدارة العامة.', '11111111-1111-1111-1111-111111111111', 'dddddddd-dddd-dddd-dddd-dddddddddddd', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'closed', 'high', 'done', CURRENT_DATE - INTERVAL '1 days', TRUE, 'J', '11111111-1111-1111-1111-111111111111')
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  status = EXCLUDED.status,
  manager_approved = EXCLUDED.manager_approved;

-- ==============================================================================
-- 7. جداول إدارة العملاء (CRM) والتقارير واستفسارات العزوف (جديد)
-- ==============================================================================

-- 1. جدول خدمات العملاء (سجل الخدمات المسندة للعميل والموظف والأسعار وحالة الإنجاز)
CREATE TABLE IF NOT EXISTS public.client_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  service_name TEXT NOT NULL,
  price NUMERIC NOT NULL CHECK (price >= 0),
  employee_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  service_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('completed', 'in_progress', 'cancelled')),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. جدول استفسارات العملاء المترددين وتحليل أسباب عدم طلب الخدمة (العملاء اللي يسألون وما يطلبون)
CREATE TABLE IF NOT EXISTS public.client_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  inquired_service TEXT NOT NULL,
  reason TEXT NOT NULL,
  notes TEXT,
  employee_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- فهارس لتسريع استعلامات البحث وإعادة الاستهداف والتقارير
CREATE INDEX IF NOT EXISTS idx_client_services_phone ON public.client_services(phone);
CREATE INDEX IF NOT EXISTS idx_client_services_employee ON public.client_services(employee_id);
CREATE INDEX IF NOT EXISTS idx_client_services_date ON public.client_services(service_date);
CREATE INDEX IF NOT EXISTS idx_client_inquiries_reason ON public.client_inquiries(reason);

-- تفعيل سياسات الأمان (RLS)
ALTER TABLE public.client_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.client_inquiries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View client services" ON public.client_services;
CREATE POLICY "View client services" ON public.client_services FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage client services" ON public.client_services;
CREATE POLICY "Manage client services" ON public.client_services FOR ALL USING (true);

DROP POLICY IF EXISTS "View client inquiries" ON public.client_inquiries;
CREATE POLICY "View client inquiries" ON public.client_inquiries FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage client inquiries" ON public.client_inquiries;
CREATE POLICY "Manage client inquiries" ON public.client_inquiries FOR ALL USING (true);

-- إدخال بيانات أولية تجريبية للعملاء
INSERT INTO public.client_services (id, client_name, phone, service_name, price, employee_id, service_date, notes)
VALUES
  ('70000000-0000-0000-0000-000000000001', 'عبدالله التميمي', '0501112233', 'استشارة تحول رقمي', 1500, '22222222-2222-2222-2222-222222222222', CURRENT_DATE - INTERVAL '12 days', 'عميل متميز ومهتم بالحلول الرقمية المتكاملة'),
  ('70000000-0000-0000-0000-000000000002', 'سارة العتيبي', '0554443322', 'تصميم هوية بصرية كاملة', 3200, '44444444-4444-4444-4444-444444444444', CURRENT_DATE - INTERVAL '25 days', 'تم تسليم الدليل الإرشادي للشعار'),
  ('70000000-0000-0000-0000-000000000003', 'عبدالله التميمي', '0501112233', 'تطوير موقع تعريفي', 4500, '22222222-2222-2222-2222-222222222222', CURRENT_DATE - INTERVAL '5 days', 'طلب خدمة ثانية - مؤهل للخصم الخاص 15%'),
  ('70000000-0000-0000-0000-000000000004', 'شركة الأفق المبتكر', '0569998877', 'تنظيم معسكر تدريبي', 8000, '33333333-3333-3333-3333-333333333333', CURRENT_DATE - INTERVAL '40 days', 'تم الإنجاز بالتعاون مع أكاديمية طويق')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.client_inquiries (id, client_name, phone, inquired_service, reason, notes, employee_id)
VALUES
  ('80000000-0000-0000-0000-000000000001', 'فهد الدوسري', '0533334455', 'تطوير تطبيق متجر', 'price_high', 'وجد التكلفة أعلى من ميزانيته الحالية، مقترح تقديم باقة مخفضة', '22222222-2222-2222-2222-222222222222'),
  ('80000000-0000-0000-0000-000000000002', 'نورة الشهري', '0544445566', 'حملة إعلامية متكاملة', 'bad_timing', 'أجلت الحملة إلى الربع الثاني لحين تجهيز منتجها', '44444444-4444-4444-4444-444444444444'),
  ('80000000-0000-0000-0000-000000000003', 'سلطان القحطاني', '0567778899', 'استشارة تقنية فورية', 'price_high', 'طلب تقسيط الدفع أو الحصول على كود خصم ترويجي', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- 8. تحديث جداول العملاء وإضافة نظام الفواتير وعروض الأسعار المبدئية (جديد)
-- ==============================================================================

-- إضافة عمود حالة الإنجاز لجدول خدمات العملاء لربط زر توليد الفاتورة بالخدمات المنجزة
ALTER TABLE public.client_services
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'completed';

ALTER TABLE public.client_services
  DROP CONSTRAINT IF EXISTS client_services_status_check;
ALTER TABLE public.client_services
  ADD CONSTRAINT client_services_status_check
  CHECK (status IN ('completed', 'in_progress', 'cancelled'));

-- السماح بتخزين نصوص أسباب العزوف العربية في جدول استفسارات العملاء
ALTER TABLE public.client_inquiries
  DROP CONSTRAINT IF EXISTS client_inquiries_reason_check;

-- جدول الفواتير (يدعم الفواتير النهائية المرتبطة بخدمة، الفواتير الخارجية لعملاء جدد، والفواتير المبدئية)
CREATE TABLE IF NOT EXISTS public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_number TEXT NOT NULL UNIQUE,
  invoice_type TEXT NOT NULL DEFAULT 'final' CHECK (invoice_type IN ('final', 'proforma')),
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('proforma', 'pending', 'paid', 'cancelled')),
  client_service_id UUID REFERENCES public.client_services(id) ON DELETE SET NULL,
  is_external_client BOOLEAN NOT NULL DEFAULT FALSE,
  client_name TEXT NOT NULL,
  client_phone TEXT,
  client_email TEXT,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  discount_amount NUMERIC NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  tax_rate NUMERIC NOT NULL DEFAULT 0 CHECK (tax_rate >= 0),
  tax_amount NUMERIC NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_amount NUMERIC NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  due_date DATE,
  issued_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- فهارس لتسريع البحث والتقارير الشهرية والسنوية للفواتير
CREATE INDEX IF NOT EXISTS idx_invoices_number ON public.invoices(invoice_number);
CREATE INDEX IF NOT EXISTS idx_invoices_type_status ON public.invoices(invoice_type, status);
CREATE INDEX IF NOT EXISTS idx_invoices_issue_date ON public.invoices(issue_date);
CREATE INDEX IF NOT EXISTS idx_invoices_client_service ON public.invoices(client_service_id);

-- تفعيل سياسات الأمان (RLS) لجدول الفواتير
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View invoices" ON public.invoices;
CREATE POLICY "View invoices" ON public.invoices FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage invoices" ON public.invoices;
CREATE POLICY "Manage invoices" ON public.invoices FOR ALL USING (true);

-- بيانات تجريبية أولية للفواتير (مرتبطة بخدمة + خارجية + مبدئية)
INSERT INTO public.invoices (
  id, invoice_number, invoice_type, status, client_service_id, is_external_client,
  client_name, client_phone, items, subtotal, discount_amount, tax_rate, tax_amount, total_amount,
  issue_date, due_date, issued_by, notes
)
VALUES
  (
    '90000000-0000-0000-0000-000000000001',
    'INV-2026-0001',
    'final',
    'paid',
    '70000000-0000-0000-0000-000000000001',
    FALSE,
    'عبدالله التميمي',
    '0501112233',
    '[{"id":"item-1","description":"استشارة تحول رقمي","quantity":1,"unit_price":1500,"total":1500}]'::jsonb,
    1500, 0, 0, 0, 1500,
    CURRENT_DATE - INTERVAL '12 days',
    CURRENT_DATE - INTERVAL '5 days',
    '11111111-1111-1111-1111-111111111111',
    'فاتورة خدمة منجزة ومسجلة - مدفوعة بالكامل'
  ),
  (
    '90000000-0000-0000-0000-000000000002',
    'INV-2026-0002',
    'final',
    'pending',
    NULL,
    TRUE,
    'شركة مسار الابتكار (عميل خارجي)',
    '0558899001',
    '[{"id":"item-2","description":"استشارة تطوير الأعمال وبناء الهوية الرقمية","quantity":1,"unit_price":2500,"total":2500}]'::jsonb,
    2500, 0, 0, 0, 2500,
    CURRENT_DATE - INTERVAL '2 days',
    CURRENT_DATE + INTERVAL '5 days',
    '11111111-1111-1111-1111-111111111111',
    'فاتورة خارجية لعميل جديد - بانتظار السداد'
  ),
  (
    '90000000-0000-0000-0000-000000000003',
    'PRO-2026-0001',
    'proforma',
    'proforma',
    NULL,
    TRUE,
    'أحمد السبيعي (طلب مبدئي)',
    '0547766554',
    '[{"id":"item-3","description":"تصميم موقع تعريفي + استضافة لمدة سنة","quantity":1,"unit_price":4200,"total":4200}]'::jsonb,
    4200, 0, 0, 0, 4200,
    CURRENT_DATE,
    CURRENT_DATE + INTERVAL '14 days',
    '22222222-2222-2222-2222-222222222222',
    'فاتورة مبدئية (عرض سعر) صالحة لمدة 14 يوماً'
  )
ON CONFLICT DO NOTHING;

-- ==============================================================================
-- 9. جدول تقويم الدورات التدريبية وورش العمل (Training Courses & Workshops)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.training_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  event_type TEXT NOT NULL DEFAULT 'course' CHECK (event_type IN ('course', 'workshop')),
  delivery_mode TEXT NOT NULL DEFAULT 'online' CHECK (delivery_mode IN ('online', 'in_person')),
  location_or_link TEXT,
  price NUMERIC NOT NULL DEFAULT 0 CHECK (price >= 0),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  instructor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  instructor_name TEXT,
  partner_id UUID REFERENCES public.partners(id) ON DELETE SET NULL,
  capacity INTEGER,
  status TEXT NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'ongoing', 'completed', 'cancelled')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_training_events_dates ON public.training_events(start_date, end_date);
CREATE INDEX IF NOT EXISTS idx_training_events_type ON public.training_events(event_type, delivery_mode);

ALTER TABLE public.training_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "View training events" ON public.training_events;
CREATE POLICY "View training events" ON public.training_events FOR SELECT USING (true);

DROP POLICY IF EXISTS "Manage training events" ON public.training_events;
CREATE POLICY "Manage training events" ON public.training_events FOR ALL USING (true);

INSERT INTO public.training_events (
  id, title, description, event_type, delivery_mode, location_or_link, price,
  start_date, end_date, start_time, end_time, instructor_id, instructor_name, capacity, status
)
VALUES
  (
    'a1000000-0000-0000-0000-000000000001',
    'ورشة عمل: بناء الهوية الرقمية وتجربة العميل',
    'ورشة تطبيقية مركزة لبناء الهوية البصرية وتحسين نقاط التماس مع العملاء.',
    'workshop', 'online', 'بث مباشر عبر Zoom — رابط القاعة التفاعلية', 250,
    '2026-12-08', '2026-12-08', '16:00', '18:30',
    '44444444-4444-4444-4444-444444444444', 'دينا', 40, 'scheduled'
  ),
  (
    'a1000000-0000-0000-0000-000000000002',
    'دورة تدريبية: أساسيات الذكاء الاصطناعي في إدارة الأعمال',
    'دورة مكثفة لمدة 3 أيام لتطبيق أدوات الذكاء الاصطناعي في التسويق والإنتاجية.',
    'course', 'in_person', 'مقر منصة الجوزاء — قاعة الإبداع الرئيسية', 1200,
    '2026-12-14', '2026-12-16', '17:00', '20:30',
    '22222222-2222-2222-2222-222222222222', 'محمد', 25, 'scheduled'
  ),
  (
    'a1000000-0000-0000-0000-000000000003',
    'ورشة تعريفية مفتوحة: التخطيط الاستراتيجي لمشاريع 2027',
    'ورشة مجانية مفتوحة لرواد الأعمال لترتيب أولويات العام الجديد.',
    'workshop', 'online', 'منصة الجوزاء — البث التفاعلي', 0,
    '2026-12-21', '2026-12-21', '19:00', '21:00',
    '11111111-1111-1111-1111-111111111111', 'جوزاء', 100, 'scheduled'
  )
ON CONFLICT DO NOTHING;

-- ==============================================================================
-- 10. قسم الفواتير الضريبية المعزول (ZATCA Phase 1 Tax Invoices & Business Identities)
-- ==============================================================================

-- 1. جدول هويات وأسماء العمل البائعة (لدعم اسمَي عمل أو أكثر + الشعار + اللون الأساسي)
CREATE TABLE IF NOT EXISTS public.tax_seller_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_name TEXT NOT NULL,
  vat_number TEXT NOT NULL,
  cr_number TEXT,
  address TEXT,
  city TEXT,
  postal_code TEXT,
  phone TEXT,
  email TEXT,
  logo_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#18181c',
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. جدول الفواتير الضريبية الصادرة (يحفظ نسخة كاملة من البائع والمشتري والشعار واللون والبنود والضريبة)
CREATE TABLE IF NOT EXISTS public.tax_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_number TEXT NOT NULL UNIQUE,
  issue_date DATE NOT NULL DEFAULT CURRENT_DATE,
  hijri_date TEXT,
  seller_profile_id UUID REFERENCES public.tax_seller_profiles(id) ON DELETE SET NULL,
  seller_snapshot JSONB NOT NULL,
  buyer_snapshot JSONB NOT NULL,
  logo_url TEXT,
  primary_color TEXT NOT NULL DEFAULT '#18181c',
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  tax_rate NUMERIC NOT NULL DEFAULT 15 CHECK (tax_rate >= 0),
  subtotal NUMERIC NOT NULL DEFAULT 0 CHECK (subtotal >= 0),
  taxable_amount NUMERIC NOT NULL DEFAULT 0 CHECK (taxable_amount >= 0),
  tax_amount NUMERIC NOT NULL DEFAULT 0 CHECK (tax_amount >= 0),
  total_with_tax NUMERIC NOT NULL DEFAULT 0 CHECK (total_with_tax >= 0),
  amount_in_words TEXT NOT NULL,
  notes TEXT,
  terms TEXT,
  qr_code_tlv TEXT,
  status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('issued', 'paid', 'cancelled')),
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tax_invoices_doc ON public.tax_invoices(document_number);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_date ON public.tax_invoices(issue_date);
CREATE INDEX IF NOT EXISTS idx_tax_invoices_seller ON public.tax_invoices(seller_profile_id);

ALTER TABLE public.tax_seller_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.tax_invoices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Manage tax seller profiles" ON public.tax_seller_profiles;
CREATE POLICY "Manage tax seller profiles" ON public.tax_seller_profiles FOR ALL USING (true);

DROP POLICY IF EXISTS "Manage tax invoices" ON public.tax_invoices;
CREATE POLICY "Manage tax invoices" ON public.tax_invoices FOR ALL USING (true);

INSERT INTO public.tax_seller_profiles (
  id, business_name, vat_number, cr_number, address, city, postal_code, phone, email, primary_color, is_default
)
VALUES
  (
    'b1000000-0000-0000-0000-000000000001',
    'مؤسسة المسار الذكي التجارية',
    '314222756600003',
    '7042671706',
    'القصيم - بريدة',
    'بريدة',
    '51411',
    '',
    'info@smartpath.com.sa',
    '#18181c',
    TRUE
  ),
  (
    'b1000000-0000-0000-0000-000000000002',
    'منصة الجوزاء للتدريب والتطوير',
    '310987654300003',
    '1010654321',
    'الرياض - طريق الملك فهد',
    'الرياض',
    '12211',
    '0500000000',
    'billing@aljouza.sa',
    '#7c3aed',
    FALSE
  )
ON CONFLICT DO NOTHING;


