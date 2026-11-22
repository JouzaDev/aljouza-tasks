-- ==============================================================================
-- بيانات أولية لفريق منصة الجوزاء (taska.aljouza.sa)
-- الموقع يبدأ خالياً من المشاريع والمهام والشركاء والأهداف ليقوم الفريق بإضافتها
-- ==============================================================================

DO $$
DECLARE
  jouza_id UUID := '11111111-1111-1111-1111-111111111111';
  mohammed_id UUID := '22222222-2222-2222-2222-222222222222';
  reham_id UUID := '33333333-3333-3333-3333-333333333333';
  dina_id UUID := '44444444-4444-4444-4444-444444444444';
BEGIN

  -- الملفات الشخصية للأعضاء الأربعة (لتسجيل الدخول وإسناد المهام)
  INSERT INTO public.profiles (id, full_name, email, role, job_title, avatar_badge)
  VALUES
    (jouza_id, 'جوزاء', 'jouza@aljouza.sa', 'manager', 'مدير عام المنصة', '👑'),
    (mohammed_id, 'محمد', 'mohammed@aljouza.sa', 'employee', 'أخصائي تطوير وعلاقات', '💼'),
    (reham_id, 'ريهام', 'reham@aljouza.sa', 'employee', 'منسقة برامج وفعاليات', '🎯'),
    (dina_id, 'دينا', 'dina@aljouza.sa', 'employee', 'مسؤولة محتوى وإعلام', '🎨')
  ON CONFLICT (id) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    email = EXCLUDED.email,
    role = EXCLUDED.role,
    job_title = EXCLUDED.job_title;

END $$;
