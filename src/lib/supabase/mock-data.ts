import {
  Profile,
  Goal,
  Project,
  Partner,
  Task,
  ActivityLog,
  ClientService,
  ClientInquiry,
} from '../types/database';

export const INITIAL_PROFILES: (Profile & { password?: string })[] = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    full_name: 'جوزاء',
    email: 'jouza@aljouza.sa',
    password: '123',
    role: 'manager',
    job_title: 'مدير عام المنصة',
    avatar_url: null,
    avatar_badge: '👑',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    full_name: 'محمد',
    email: 'mohammed@aljouza.sa',
    password: '123',
    role: 'employee',
    job_title: 'أخصائي تطوير وعلاقات',
    avatar_url: null,
    avatar_badge: '💼',
  },
  {
    id: '33333333-3333-3333-3333-333333333333',
    full_name: 'ريهام',
    email: 'reham@aljouza.sa',
    password: '123',
    role: 'employee',
    job_title: 'منسقة برامج وفعاليات',
    avatar_url: null,
    avatar_badge: '🎯',
  },
  {
    id: '44444444-4444-4444-4444-444444444444',
    full_name: 'دينا',
    email: 'dina@aljouza.sa',
    password: '123',
    role: 'employee',
    job_title: 'مسؤولة محتوى وإعلام',
    avatar_url: null,
    avatar_badge: '🎨',
  },
];

export const INITIAL_PROJECTS: Project[] = [];

export const INITIAL_GOALS: Goal[] = [];

export const INITIAL_PARTNERS: Partner[] = [];

export const INITIAL_TASKS: Task[] = [];

export const INITIAL_LOGS: ActivityLog[] = [];

export const INITIAL_CLIENT_SERVICES: ClientService[] = [
  {
    id: 'cs-1',
    client_name: 'شركة آفاق المستقبل',
    phone: '0551234567',
    service_name: 'تصميم هوية بصرية متكاملة',
    price: 4500,
    employee_id: '44444444-4444-4444-4444-444444444444', // دينا
    service_date: '2026-01-15',
    status: 'completed',
    notes: 'تم تسليم الشعار ودليل الهوية والقوالب بنجاح.',
  },
  {
    id: 'cs-2',
    client_name: 'شركة آفاق المستقبل',
    phone: '0551234567',
    service_name: 'إدارة الحملات الإعلانية الرقمية',
    price: 3200,
    employee_id: '22222222-2222-2222-2222-222222222222', // محمد
    service_date: '2026-02-10',
    status: 'completed',
    notes: 'حملة إطلاق التطبيق عبر منصة X وجوجل.',
  },
  {
    id: 'cs-3',
    client_name: 'متجر ركيزة للتجارة',
    phone: '0509876543',
    service_name: 'تطوير متجر إلكتروني متكامل',
    price: 6800,
    employee_id: '22222222-2222-2222-2222-222222222222', // محمد
    service_date: '2026-01-28',
    status: 'completed',
    notes: 'ربط بوابات الدفع والشحن وتجهيز المنتجات.',
  },
  {
    id: 'cs-4',
    client_name: 'متجر ركيزة للتجارة',
    phone: '0509876543',
    service_name: 'تحسين محركات البحث وتجهيز المقالات SEO',
    price: 2400,
    employee_id: '44444444-4444-4444-4444-444444444444', // دينا
    service_date: '2026-02-20',
    status: 'completed',
    notes: 'تهيئة 25 صفحة منتج لمحركات البحث.',
  },
  {
    id: 'cs-5',
    client_name: 'مؤسسة السنام العقارية',
    phone: '0567788990',
    service_name: 'تنسيق وإدارة فعالية ملتقى عقاري',
    price: 5500,
    employee_id: '33333333-3333-3333-3333-333333333333', // ريهام
    service_date: '2026-01-20',
    status: 'completed',
    notes: 'حضور 120 ضيف وإدارة التنظيم بالكامل.',
  },
  {
    id: 'cs-6',
    client_name: 'مؤسسة السنام العقارية',
    phone: '0567788990',
    service_name: 'تغطية إعلامية وتوثيق فيديو مرئي',
    price: 2800,
    employee_id: '44444444-4444-4444-4444-444444444444', // دينا
    service_date: '2026-02-18',
    status: 'completed',
    notes: 'إنتاج 3 مقاطع ريلز وفيديو تلخيصي.',
  },
  {
    id: 'cs-7',
    client_name: 'مركز أصول للتدريب',
    phone: '0533344556',
    service_name: 'تصميم حقائب تدريبية تفاعلية',
    price: 3600,
    employee_id: '33333333-3333-3333-3333-333333333333', // ريهام
    service_date: '2026-02-12',
    status: 'completed',
    notes: 'تصميم 3 حقائب تدريبية في الذكاء الاصطناعي.',
  },
  {
    id: 'cs-8',
    client_name: 'منصة بصمة الرقمية',
    phone: '0541122334',
    service_name: 'صناعة وكتابة محتوى إبداعي شهري',
    price: 1900,
    employee_id: '44444444-4444-4444-4444-444444444444', // دينا
    service_date: '2026-02-05',
    status: 'completed',
    notes: 'كتابة 20 منشور لمنصات التواصل.',
  },
];

export const INITIAL_CLIENT_INQUIRIES: ClientInquiry[] = [
  {
    id: 'inq-1',
    client_name: 'خالد العتيبي',
    phone: '0501112233',
    inquired_service: 'تطوير متجر إلكتروني متكامل',
    reason: 'السعر أعلى من الميزانية المرصودة',
    notes: 'ميزانيته كانت حوالي 3000 ريال وسعرنا 6500 ريال.',
    created_at: '2026-01-18T10:00:00Z',
  },
  {
    id: 'inq-2',
    client_name: 'سارة القحطاني',
    phone: '0554445566',
    inquired_service: 'إدارة الحملات الإعلانية الرقمية',
    reason: 'السعر أعلى من الميزانية المرصودة',
    notes: 'طلبت تجربة مجانية أو تخفيض 50% ولم يتم التوافق.',
    created_at: '2026-01-25T14:30:00Z',
  },
  {
    id: 'inq-3',
    client_name: 'فهد الشمري',
    phone: '0567778899',
    inquired_service: 'تصميم هوية بصرية متكاملة',
    reason: 'التوقيت غير مناسب حالياً (تأجيل لموسم لاحق)',
    notes: 'ذكر أن مشروعه سينطلق بعد شهر رمضان المبارك.',
    created_at: '2026-02-02T09:15:00Z',
  },
  {
    id: 'inq-4',
    client_name: 'نورة الدوسري',
    phone: '0548889900',
    inquired_service: 'صناعة وكتابة محتوى إبداعي شهري',
    reason: 'السعر أعلى من الميزانية المرصودة',
    notes: 'ترغب في باقة أقل من 1000 ريال شهرياً.',
    created_at: '2026-02-10T16:00:00Z',
  },
  {
    id: 'inq-5',
    client_name: 'ماجد الحربي',
    phone: '0532223344',
    inquired_service: 'تنسيق وإدارة فعالية ملتقى عقاري',
    reason: 'الخدمة غير متوفرة في الموعد المطلوب',
    notes: 'طلب تنظيم فعالية خلال يومين فقط وكان الفريق منشغلاً.',
    created_at: '2026-02-15T11:45:00Z',
  },
  {
    id: 'inq-6',
    client_name: 'ريم الغامدي',
    phone: '0503334455',
    inquired_service: 'تطوير متجر إلكتروني متكامل',
    reason: 'اختار جهة بديلة ومنافسة',
    notes: 'وجدت عرضاً يشمل استضافة ونطاق مجاني.',
    created_at: '2026-02-22T13:20:00Z',
  },
];
