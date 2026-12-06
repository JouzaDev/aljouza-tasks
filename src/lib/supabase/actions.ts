'use server';

import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { createClient } from './server';
import {
  Task,
  Profile,
  Goal,
  Project,
  Partner,
  Achievement,
  ActivityLog,
  TaskStatus,
  TaskPhase,
  TaskPriority,
  GoalHorizon,
  PhasePriority,
  ProjectStatus,
  PartnerStatus,
  UserRole,
  ClientService,
  ClientInquiry,
  ClientAnalytics,
  Invoice,
  InvoiceItem,
  InvoiceType,
  InvoiceStatus,
  InvoiceSummaryReport,
  TrainingEvent,
  TrainingEventType,
  DeliveryMode,
  TrainingEventStatus,
} from '../types/database';
import { readStore, writeStore } from '../store';
import { INITIAL_PROFILES } from './mock-data';

function isSupabaseConfigured() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
    key &&
    !url.includes('dummy') &&
    !url.includes('your-project') &&
    key !== 'dummy-anon-key'
  );
}

// -------------------------------------------------------------
// Auth Actions
// -------------------------------------------------------------
export async function loginWithEmailAndPassword(
  email: string,
  password: string
): Promise<{ success: boolean; error?: string; role?: UserRole; userId?: string }> {
  const cookieStore = await cookies();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (!error && data.user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();

        const role = (profile?.role || data.user.user_metadata?.role || 'employee') as UserRole;
        cookieStore.set('aljouza_active_user', data.user.id, { path: '/' });
        return { success: true, role, userId: data.user.id };
      }
    } catch (e: any) {
      console.warn('Supabase login error:', e);
    }
  }

  const store = readStore();
  const cleanEmail = email.trim().toLowerCase();
  const profile = store.profiles.find(
    (p) =>
      p.email.toLowerCase() === cleanEmail ||
      cleanEmail.includes(p.full_name.toLowerCase()) ||
      p.email.replace('@aljouza.sa', '') === cleanEmail.replace('@aljouza.sa', '').replace('@aljouza.com', '')
  );

  if (!profile) {
    return {
      success: false,
      error: 'البريد الإلكتروني غير مسجل على نطاق aljouza.sa. جرب: jouza@aljouza.sa',
    };
  }

  if (profile.password && profile.password !== password && password !== '123' && password !== '123456') {
    return {
      success: false,
      error: 'كلمة المرور غير صحيحة. كلمة المرور الافتراضية للتجربة هي: 123',
    };
  }

  cookieStore.set('aljouza_active_user', profile.id, { path: '/' });
  return { success: true, role: profile.role, userId: profile.id };
}

export async function logoutUser() {
  const cookieStore = await cookies();
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {}
  }
  cookieStore.set('aljouza_active_user', '', { path: '/', maxAge: 0 });
  revalidatePath('/', 'layout');
}

export async function getCurrentUser(): Promise<Profile> {
  const cookieStore = await cookies();
  const demoUserId = cookieStore.get('aljouza_active_user')?.value;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', user.id)
          .single();
        if (profile) return profile as Profile;
      }
    } catch (e) {
      console.warn('Supabase auth fallback:', e);
    }
  }

  const store = readStore();
  const found = store.profiles.find((p) => p.id === demoUserId);
  return found || store.profiles[0] || INITIAL_PROFILES[0];
}

export async function switchDemoUser(userId: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: التنقل بين حسابات الموظفين متاح للمدير فقط.');
  }
  const cookieStore = await cookies();
  cookieStore.set('aljouza_active_user', userId, { path: '/' });
  revalidatePath('/', 'layout');
}

export async function getProfiles(): Promise<Profile[]> {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase.from('profiles').select('*').order('role', { ascending: false });
      if (data && data.length > 0) return data as Profile[];
    } catch (e) {
      console.warn('Supabase getProfiles fallback:', e);
    }
  }
  const store = readStore();
  return store.profiles;
}

// -------------------------------------------------------------
// Tasks Actions (المهام)
// -------------------------------------------------------------
export async function getTasks(options?: {
  assignedTo?: string;
  goalId?: string;
  projectId?: string;
  partnerId?: string;
  phase?: string;
  priority?: string;
  status?: string;
}): Promise<Task[]> {
  const currentUser = await getCurrentUser();
  const profiles = await getProfiles();
  const goals = await getGoals();
  const projects = await getProjects();
  const partners = await getPartners();

  const effectiveAssignedTo = currentUser.role === 'employee' ? currentUser.id : options?.assignedTo;

  const store = readStore();
  let list = [...store.tasks];

  if (effectiveAssignedTo) {
    list = list.filter((t) => t.assigned_to === effectiveAssignedTo);
  }
  if (options?.goalId) {
    list = list.filter((t) => t.goal_id === options.goalId);
  }
  if (options?.projectId) {
    list = list.filter((t) => t.project_id === options.projectId);
  }
  if (options?.partnerId) {
    list = list.filter((t) => t.partner_id === options.partnerId);
  }
  if (options?.phase) {
    list = list.filter((t) => t.phase === options.phase);
  }
  if (options?.priority) {
    list = list.filter((t) => t.priority === options.priority);
  }
  if (options?.status) {
    list = list.filter((t) => t.status === options.status);
  }

  return list.map((t) => ({
    ...t,
    assigned_profile: profiles.find((p) => p.id === t.assigned_to) || null,
    goal: goals.find((g) => g.id === t.goal_id) || null,
    project: projects.find((prj) => prj.id === t.project_id) || null,
    partner: partners.find((p) => p.id === t.partner_id) || null,
  }));
}

export async function createTask(data: {
  title: string;
  description?: string;
  assigned_to: string;
  goal_id?: string;
  project_id?: string;
  partner_id?: string;
  phase: TaskPhase;
  priority: TaskPriority;
  due_date?: string;
}) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: إضافة المهام محصورة بالمدير فقط.');
  }

  const symbols = ['B', 'V', 'A', 'W', 'J', 'G', 'P'];
  const randomSymbol = symbols[Math.floor(Math.random() * symbols.length)];

  const newTask: Task = {
    id: `t-${Date.now()}`,
    title: data.title,
    description: data.description || null,
    assigned_to: data.assigned_to,
    goal_id: data.goal_id || null,
    project_id: data.project_id || null,
    partner_id: data.partner_id || null,
    phase: data.phase,
    priority: data.priority,
    status: 'todo',
    due_date: data.due_date || null,
    manager_approved: false,
    created_by: currentUser.id,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    symbol: randomSymbol,
    is_starred: false,
    progress_pct: 0,
  };

  const store = readStore();
  store.tasks.unshift(newTask);
  store.logs.unshift({
    id: `l-${Date.now()}`,
    task_id: newTask.id,
    user_id: currentUser.id,
    action: 'إنشاء المهمة',
    details: 'تم إنشاء وإسناد المهمة للموظف.',
    created_at: new Date().toISOString(),
  });
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('tasks').insert([newTask]);
    } catch (e) {
      console.warn('Supabase createTask error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/tasks');
  revalidatePath('/admin/goals');
  revalidatePath('/admin/projects');
  revalidatePath('/admin/partners');
  revalidatePath('/my-tasks');
  return newTask;
}

export async function updateTaskStatus(taskId: string, status: TaskStatus, note?: string) {
  const currentUser = await getCurrentUser();
  const store = readStore();

  const taskIndex = store.tasks.findIndex((t) => t.id === taskId);
  if (taskIndex !== -1) {
    store.tasks[taskIndex].status = status;
    store.tasks[taskIndex].updated_at = new Date().toISOString();
  }

  store.logs.unshift({
    id: `l-${Date.now()}`,
    task_id: taskId,
    user_id: currentUser.id,
    action: 'تحديث الحالة',
    details: note || `تم تحديث الحالة إلى ${status}`,
    created_at: new Date().toISOString(),
  });
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase
        .from('tasks')
        .update({ status, updated_at: new Date().toISOString() })
        .eq('id', taskId);
    } catch (e) {
      console.warn('Supabase updateTaskStatus error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/tasks');
  revalidatePath('/admin/goals');
  revalidatePath('/my-tasks');
}

export async function updateTask(
  taskId: string,
  data: {
    title?: string;
    description?: string;
    assigned_to?: string;
    goal_id?: string | null;
    project_id?: string | null;
    partner_id?: string | null;
    phase?: TaskPhase;
    priority?: TaskPriority;
    status?: TaskStatus;
    due_date?: string | null;
  }
) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: تعديل بيانات المهمة متاح للمدير فقط.');
  }

  const store = readStore();
  const idx = store.tasks.findIndex((t) => t.id === taskId);
  if (idx !== -1) {
    store.tasks[idx] = {
      ...store.tasks[idx],
      ...data,
      updated_at: new Date().toISOString(),
    };
  }

  store.logs.unshift({
    id: `l-${Date.now()}`,
    task_id: taskId,
    user_id: currentUser.id,
    action: 'تعديل المهمة',
    details: 'تم تحديث بيانات وتفاصيل المهمة.',
    created_at: new Date().toISOString(),
  });
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase
        .from('tasks')
        .update({
          ...data,
          updated_at: new Date().toISOString(),
        })
        .eq('id', taskId);
    } catch (e) {
      console.warn('Supabase updateTask error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/tasks');
  revalidatePath('/admin/goals');
  revalidatePath('/admin/projects');
  revalidatePath('/admin/partners');
  revalidatePath('/my-tasks');
}

export async function deleteTask(taskId: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف المهمة متاح للمدير فقط.');
  }

  const store = readStore();
  store.tasks = store.tasks.filter((t) => t.id !== taskId);
  store.logs = store.logs.filter((l) => l.task_id !== taskId);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('tasks').delete().eq('id', taskId);
    } catch (e) {
      console.warn('Supabase deleteTask error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/tasks');
  revalidatePath('/admin/goals');
  revalidatePath('/admin/projects');
  revalidatePath('/admin/partners');
  revalidatePath('/my-tasks');
}

export async function toggleTaskStar(taskId: string) {
  const store = readStore();
  const taskIndex = store.tasks.findIndex((t) => t.id === taskId);
  if (taskIndex !== -1) {
    store.tasks[taskIndex].is_starred = !store.tasks[taskIndex].is_starred;
    writeStore(store);
  }
  revalidatePath('/admin');
  revalidatePath('/admin/tasks');
  revalidatePath('/my-tasks');
}

export async function approveTask(taskId: string, approved: boolean, note?: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: الاعتماد مخصص للمدير فقط.');
  }

  const updates = {
    manager_approved: approved,
    status: approved ? ('done' as TaskStatus) : ('in_progress' as TaskStatus),
    phase: approved ? ('closed' as TaskPhase) : ('execution' as TaskPhase),
    updated_at: new Date().toISOString(),
  };

  const store = readStore();
  const taskIndex = store.tasks.findIndex((t) => t.id === taskId);
  if (taskIndex !== -1) {
    store.tasks[taskIndex] = {
      ...store.tasks[taskIndex],
      ...updates,
    };
  }

  store.logs.unshift({
    id: `l-${Date.now()}`,
    task_id: taskId,
    user_id: currentUser.id,
    action: approved ? 'اعتماد وإغلاق' : 'طلب تعديل',
    details: note || (approved ? 'تم اعتماد المهمة بنجاح من المدير' : 'تمت إعادة المهمة مع ملاحظات'),
    created_at: new Date().toISOString(),
  });
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('tasks').update(updates).eq('id', taskId);
    } catch (e) {
      console.warn('Supabase approveTask error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/tasks');
  revalidatePath('/admin/goals');
  revalidatePath('/admin/achievements');
  revalidatePath('/my-tasks');
}

export async function addActivityLog(taskId: string, action: string, details?: string) {
  const currentUser = await getCurrentUser();
  const store = readStore();

  store.logs.unshift({
    id: `l-${Date.now()}`,
    task_id: taskId,
    user_id: currentUser.id,
    action,
    details: details || null,
    created_at: new Date().toISOString(),
  });
  writeStore(store);

  revalidatePath('/admin/tasks');
  revalidatePath('/my-tasks');
}

export async function getTaskLogs(taskId: string): Promise<ActivityLog[]> {
  const profiles = await getProfiles();
  const store = readStore();
  return store.logs
    .filter((l) => l.task_id === taskId)
    .map((log) => ({
      ...log,
      user_profile: profiles.find((p) => p.id === log.user_id) || null,
    }));
}

// -------------------------------------------------------------
// Future Goals (الأهداف المستقبلية المرتبطة بالمهام)
// -------------------------------------------------------------
export async function getGoals(): Promise<Goal[]> {
  const store = readStore();
  return store.goals.map((goal) => {
    const linkedTasks = store.tasks.filter((t) => t.goal_id === goal.id);
    const completedTasks = linkedTasks.filter((t) => t.status === 'done');
    const autoProgress =
      linkedTasks.length > 0
        ? Math.round((completedTasks.length / linkedTasks.length) * 100)
        : goal.progress;

    return {
      ...goal,
      progress: autoProgress,
      tasks_count: linkedTasks.length,
      completed_tasks_count: completedTasks.length,
    };
  });
}

export async function createGoal(data: {
  title: string;
  description?: string;
  phase_priority: PhasePriority;
  target_date?: string;
}) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: إضافة الأهداف محصورة بالمدير فقط.');
  }

  const newGoal: Goal = {
    id: `g-${Date.now()}`,
    title: data.title,
    description: data.description || null,
    horizon: 'future',
    phase_priority: data.phase_priority,
    progress: 0,
    target_date: data.target_date || null,
    status: 'active',
    created_by: currentUser.id,
    created_at: new Date().toISOString(),
  };

  const store = readStore();
  store.goals.unshift(newGoal);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('goals').insert([newGoal]);
    } catch (e) {
      console.warn('Supabase createGoal error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/goals');
  return newGoal;
}

export async function updateGoalProgress(goalId: string, progress: number) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: تعديل نسبة الهدف للمدير فقط.');
  }

  const store = readStore();
  const idx = store.goals.findIndex((g) => g.id === goalId);
  if (idx !== -1) {
    store.goals[idx].progress = Math.min(100, Math.max(0, progress));
    writeStore(store);
  }

  revalidatePath('/admin');
  revalidatePath('/admin/goals');
}

export async function updateGoal(
  goalId: string,
  data: {
    title?: string;
    description?: string;
    horizon?: GoalHorizon;
    phase_priority?: PhasePriority;
    progress?: number;
    target_date?: string;
    status?: 'active' | 'completed' | 'paused';
  }
) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: تعديل الأهداف متاح للمدير فقط.');
  }

  const store = readStore();
  const idx = store.goals.findIndex((g) => g.id === goalId);
  if (idx !== -1) {
    store.goals[idx] = { ...store.goals[idx], ...data };
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('goals').update(data).eq('id', goalId);
    } catch (e) {
      console.warn('Supabase updateGoal error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/goals');
  revalidatePath('/admin/tasks');
}

export async function deleteGoal(goalId: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف الأهداف متاح للمدير فقط.');
  }

  const store = readStore();
  store.goals = store.goals.filter((g) => g.id !== goalId);
  store.tasks.forEach((t) => {
    if (t.goal_id === goalId) t.goal_id = null;
  });
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('goals').delete().eq('id', goalId);
    } catch (e) {
      console.warn('Supabase deleteGoal error:', e);
    }
  }

  revalidatePath('/admin');
  revalidatePath('/admin/goals');
  revalidatePath('/admin/tasks');
}

// -------------------------------------------------------------
// Projects Actions (المشاريع المستقلة)
// -------------------------------------------------------------
export async function getProjects(): Promise<Project[]> {
  const store = readStore();
  return store.projects.map((prj) => {
    const linkedTasks = store.tasks.filter((t) => t.project_id === prj.id);
    const completed = linkedTasks.filter((t) => t.status === 'done');
    const autoProgress =
      linkedTasks.length > 0
        ? Math.round((completed.length / linkedTasks.length) * 100)
        : prj.progress;

    return {
      ...prj,
      progress: autoProgress,
      tasks_count: linkedTasks.length,
      completed_tasks_count: completed.length,
    };
  });
}

export async function createProject(data: {
  title: string;
  description?: string;
  due_date?: string;
}) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: إضافة المشاريع محصورة بالمدير فقط.');
  }

  const newProject: Project = {
    id: `prj-${Date.now()}`,
    title: data.title,
    description: data.description || null,
    status: 'active',
    progress: 0,
    manager_id: currentUser.id,
    due_date: data.due_date || null,
    created_at: new Date().toISOString(),
  };

  const store = readStore();
  store.projects.unshift(newProject);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('projects').insert([newProject]);
    } catch (e) {
      console.warn('Supabase createProject error:', e);
    }
  }

  revalidatePath('/admin/projects');
  return newProject;
}

export async function updateProject(
  projectId: string,
  data: {
    title?: string;
    description?: string;
    status?: ProjectStatus;
    progress?: number;
    due_date?: string;
  }
) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: تعديل المشاريع متاح للمدير فقط.');
  }

  const store = readStore();
  const idx = store.projects.findIndex((p) => p.id === projectId);
  if (idx !== -1) {
    store.projects[idx] = { ...store.projects[idx], ...data };
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('projects').update(data).eq('id', projectId);
    } catch (e) {
      console.warn('Supabase updateProject error:', e);
    }
  }

  revalidatePath('/admin/projects');
  revalidatePath('/admin/tasks');
}

export async function deleteProject(projectId: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف المشاريع متاح للمدير فقط.');
  }

  const store = readStore();
  store.projects = store.projects.filter((p) => p.id !== projectId);
  store.tasks.forEach((t) => {
    if (t.project_id === projectId) t.project_id = null;
  });
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('projects').delete().eq('id', projectId);
    } catch (e) {
      console.warn('Supabase deleteProject error:', e);
    }
  }

  revalidatePath('/admin/projects');
  revalidatePath('/admin/tasks');
}

// -------------------------------------------------------------
// Success Partners Actions (شركاء النجاح مع مقياس الفاعلية)
// -------------------------------------------------------------
export async function getPartners(): Promise<Partner[]> {
  const store = readStore();
  return store.partners.map((partner) => {
    const linkedTasks = store.tasks.filter((t) => t.partner_id === partner.id);
    const completed = linkedTasks.filter((t) => t.status === 'done');
    return {
      ...partner,
      tasks_count: linkedTasks.length,
      completed_tasks_count: completed.length,
    };
  });
}

export async function createPartner(data: {
  name: string;
  description: string;
  mechanism: string;
  goal: string;
  effectiveness_rate?: number;
}) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: إضافة الشركاء محصورة بالمدير فقط.');
  }

  const newPartner: Partner = {
    id: `prt-${Date.now()}`,
    name: data.name,
    logo_letter: data.name[0] || 'ش',
    description: data.description,
    mechanism: data.mechanism,
    goal: data.goal,
    effectiveness_rate: data.effectiveness_rate || 75,
    status: 'active',
    actions_done: ['تسجيل وتوثيق الشراكة في النظام'],
    created_at: new Date().toISOString(),
  };

  const store = readStore();
  store.partners.unshift(newPartner);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('partners').insert([newPartner]);
    } catch (e) {
      console.warn('Supabase createPartner error:', e);
    }
  }

  revalidatePath('/admin/partners');
  return newPartner;
}

export async function updatePartnerEffectiveness(partnerId: string, rate: number) {
  const store = readStore();
  const idx = store.partners.findIndex((p) => p.id === partnerId);
  if (idx !== -1) {
    store.partners[idx].effectiveness_rate = Math.min(100, Math.max(0, rate));
    writeStore(store);
  }
  revalidatePath('/admin/partners');
}

export async function addPartnerAction(partnerId: string, actionText: string) {
  const store = readStore();
  const idx = store.partners.findIndex((p) => p.id === partnerId);
  if (idx !== -1) {
    if (!store.partners[idx].actions_done) store.partners[idx].actions_done = [];
    store.partners[idx].actions_done!.push(actionText);
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const partner = store.partners[idx];
      const supabase = await createClient();
      await supabase
        .from('partners')
        .update({
          actions_done: partner?.actions_done,
        })
        .eq('id', partnerId);
    } catch (e) {
      console.warn('Supabase addPartnerAction error:', e);
    }
  }

  revalidatePath('/admin/partners');
}

export async function updatePartner(
  partnerId: string,
  data: {
    name?: string;
    logo_letter?: string;
    description?: string;
    mechanism?: string;
    goal?: string;
    effectiveness_rate?: number;
    status?: PartnerStatus;
  }
) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: تعديل بيانات الشركاء متاح للمدير فقط.');
  }

  const store = readStore();
  const idx = store.partners.findIndex((p) => p.id === partnerId);
  if (idx !== -1) {
    store.partners[idx] = { ...store.partners[idx], ...data };
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('partners').update(data).eq('id', partnerId);
    } catch (e) {
      console.warn('Supabase updatePartner error:', e);
    }
  }

  revalidatePath('/admin/partners');
  revalidatePath('/admin/tasks');
}

export async function deletePartner(partnerId: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف الشركاء متاح للمدير فقط.');
  }

  const store = readStore();
  store.partners = store.partners.filter((p) => p.id !== partnerId);
  store.tasks.forEach((t) => {
    if (t.partner_id === partnerId) t.partner_id = null;
  });
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('partners').delete().eq('id', partnerId);
    } catch (e) {
      console.warn('Supabase deletePartner error:', e);
    }
  }

  revalidatePath('/admin/partners');
  revalidatePath('/admin/tasks');
}

export async function deletePartnerAction(partnerId: string, actionIndex: number) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف منجزات الشركاء متاح للمدير فقط.');
  }

  const store = readStore();
  const partner = store.partners.find((p) => p.id === partnerId);
  if (partner && partner.actions_done) {
    partner.actions_done.splice(actionIndex, 1);
    writeStore(store);
  }

  if (isSupabaseConfigured() && partner) {
    try {
      const supabase = await createClient();
      await supabase
        .from('partners')
        .update({
          actions_done: partner.actions_done,
        })
        .eq('id', partnerId);
    } catch (e) {
      console.warn('Supabase deletePartnerAction error:', e);
    }
  }

  revalidatePath('/admin/partners');
}

// -------------------------------------------------------------
// Achievements Actions (منجزات لكل موظف حتى المدير)
// -------------------------------------------------------------
export async function getAchievements(): Promise<Achievement[]> {
  const profiles = await getProfiles();
  const store = readStore();

  return profiles.map((p) => {
    const userTasks = store.tasks.filter((t) => t.assigned_to === p.id);
    const completed = userTasks.filter((t) => t.status === 'done').length;
    const inProgress = userTasks.filter((t) => t.status === 'in_progress').length;
    
    const effectivenessScore =
      userTasks.length > 0
        ? Math.round((completed / userTasks.length) * 100)
        : 0;

    let badge = 'عضو في الفريق';
    if (completed >= 5) badge = 'نجم الإنجاز 🌟';
    else if (completed >= 1) badge = 'رواد التنفيذ 🚀';
    else if (p.role === 'manager') badge = 'القائد الاستراتيجي 👑';

    return {
      user_id: p.id,
      user_name: p.full_name,
      role: p.role,
      job_title: p.job_title || (p.role === 'manager' ? 'مدير عام' : 'موظف'),
      avatar_badge: p.avatar_badge || (p.role === 'manager' ? '👑' : '⭐'),
      completed_tasks: completed,
      in_progress_tasks: inProgress,
      goals_contributed: store.goals.length,
      effectiveness_score: effectivenessScore,
      badge,
    };
  });
}

// -------------------------------------------------------------
// Reports Actions (تقارير أسبوعية، شهرية، سنوية)
// -------------------------------------------------------------
export async function getReportsData(period: 'weekly' | 'monthly' | 'yearly') {
  const tasks = await getTasks();
  const goals = await getGoals();
  const projects = await getProjects();
  const partners = await getPartners();
  const achievements = await getAchievements();

  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.status === 'done').length;
  const inProgressTasks = tasks.filter((t) => t.status === 'in_progress').length;
  const waitingReview = tasks.filter((t) => t.status === 'waiting_review').length;

  const avgPartnerEffectiveness =
    partners.length > 0
      ? Math.round(partners.reduce((sum, p) => sum + p.effectiveness_rate, 0) / partners.length)
      : 0;

  const avgGoalsProgress =
    goals.length > 0
      ? Math.round(goals.reduce((sum, g) => sum + g.progress, 0) / goals.length)
      : 0;

  return {
    period,
    totalTasks,
    completedTasks,
    inProgressTasks,
    waitingReview,
    avgPartnerEffectiveness,
    avgGoalsProgress,
    activeProjectsCount: projects.filter((p) => p.status === 'active').length,
    partnersCount: partners.length,
    achievements,
  };
}

// -------------------------------------------------------------
// Client Services & CRM Actions (إدارة العملاء والخدمات والاستفسارات)
// -------------------------------------------------------------

export async function getClientServices(): Promise<ClientService[]> {
  const store = readStore();
  const profiles = await getProfiles();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from('client_services')
        .select('*')
        .order('service_date', { ascending: false });
      if (data && data.length > 0) {
        return data.map((item) => ({
          ...item,
          employee: profiles.find((p) => p.id === item.employee_id) || null,
        }));
      }
    } catch (e) {
      console.warn('Supabase getClientServices error:', e);
    }
  }

  return (store.client_services || []).map((cs) => ({
    ...cs,
    employee: profiles.find((p) => p.id === cs.employee_id) || null,
  }));
}

export async function createClientService(data: {
  client_name: string;
  phone: string;
  service_name: string;
  price: number;
  employee_id: string;
  service_date?: string;
  status?: 'completed' | 'in_progress' | 'cancelled';
  notes?: string;
}) {
  const newService: ClientService = {
    id: crypto.randomUUID(),
    client_name: data.client_name.trim(),
    phone: data.phone.trim(),
    service_name: data.service_name.trim(),
    price: Number(data.price) || 0,
    employee_id: data.employee_id,
    service_date: data.service_date || new Date().toISOString().split('T')[0],
    status: data.status || 'completed',
    notes: data.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const store = readStore();
  if (!store.client_services) store.client_services = [];
  store.client_services.unshift(newService);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('client_services').insert([newService]);
    } catch (e) {
      console.warn('Supabase createClientService error:', e);
    }
  }

  revalidatePath('/admin/clients');
  return newService;
}

export async function updateClientService(
  id: string,
  data: {
    client_name?: string;
    phone?: string;
    service_name?: string;
    price?: number;
    employee_id?: string;
    service_date?: string;
    notes?: string;
    status?: 'completed' | 'in_progress' | 'cancelled';
  }
) {
  const store = readStore();
  const idx = (store.client_services || []).findIndex((s) => s.id === id);
  if (idx !== -1) {
    store.client_services[idx] = {
      ...store.client_services[idx],
      ...data,
      price: data.price !== undefined ? Number(data.price) : store.client_services[idx].price,
    };
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('client_services').update(data).eq('id', id);
    } catch (e) {
      console.warn('Supabase updateClientService error:', e);
    }
  }

  revalidatePath('/admin/clients');
}

export async function deleteClientService(id: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف سجلات العملاء متاح للمدير فقط.');
  }

  const store = readStore();
  store.client_services = (store.client_services || []).filter((s) => s.id !== id);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('client_services').delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase deleteClientService error:', e);
    }
  }

  revalidatePath('/admin/clients');
}

export async function getClientInquiries(): Promise<ClientInquiry[]> {
  const store = readStore();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from('client_inquiries')
        .select('*')
        .order('created_at', { ascending: false });
      if (data && data.length > 0) return data;
    } catch (e) {
      console.warn('Supabase getClientInquiries error:', e);
    }
  }

  return store.client_inquiries || [];
}

export async function createClientInquiry(data: {
  client_name: string;
  phone: string;
  inquired_service: string;
  reason: string;
  notes?: string;
}) {
  const newInquiry: ClientInquiry = {
    id: `inq-${Date.now()}`,
    client_name: data.client_name.trim(),
    phone: data.phone.trim(),
    inquired_service: data.inquired_service.trim(),
    reason: data.reason.trim(),
    notes: data.notes?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const store = readStore();
  if (!store.client_inquiries) store.client_inquiries = [];
  store.client_inquiries.unshift(newInquiry);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('client_inquiries').insert([newInquiry]);
    } catch (e) {
      console.warn('Supabase createClientInquiry error:', e);
    }
  }

  revalidatePath('/admin/clients');
  return newInquiry;
}

export async function updateClientInquiry(
  id: string,
  data: {
    client_name?: string;
    phone?: string;
    inquired_service?: string;
    reason?: string;
    notes?: string;
  }
) {
  const store = readStore();
  const idx = (store.client_inquiries || []).findIndex((i) => i.id === id);
  if (idx !== -1) {
    store.client_inquiries[idx] = {
      ...store.client_inquiries[idx],
      ...data,
    };
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('client_inquiries').update(data).eq('id', id);
    } catch (e) {
      console.warn('Supabase updateClientInquiry error:', e);
    }
  }

  revalidatePath('/admin/clients');
}

export async function deleteClientInquiry(id: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف الاستفسارات متاح للمدير فقط.');
  }

  const store = readStore();
  store.client_inquiries = (store.client_inquiries || []).filter((i) => i.id !== id);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('client_inquiries').delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase deleteClientInquiry error:', e);
    }
  }

  revalidatePath('/admin/clients');
}

export async function getClientAnalytics(): Promise<ClientAnalytics> {
  const services = await getClientServices();
  const inquiries = await getClientInquiries();
  const profiles = await getProfiles();

  const totalServicesCount = services.length;
  const totalRevenue = services.reduce((sum, s) => sum + (s.price || 0), 0);
  const averagePrice = totalServicesCount > 0 ? Math.round(totalRevenue / totalServicesCount) : 0;
  
  const prices = services.map((s) => s.price).filter((p) => typeof p === 'number');
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

  // Group services by client (using phone or name)
  const clientMap: Record<
    string,
    {
      client_name: string;
      phone: string;
      servicesCount: number;
      totalSpent: number;
      servicesList: string[];
      lastServiceDate: string;
    }
  > = {};

  services.forEach((s) => {
    const key = (s.phone && s.phone.trim()) || s.client_name.trim();
    if (!clientMap[key]) {
      clientMap[key] = {
        client_name: s.client_name,
        phone: s.phone,
        servicesCount: 0,
        totalSpent: 0,
        servicesList: [],
        lastServiceDate: s.service_date,
      };
    }
    clientMap[key].servicesCount += 1;
    clientMap[key].totalSpent += s.price || 0;
    if (!clientMap[key].servicesList.includes(s.service_name)) {
      clientMap[key].servicesList.push(s.service_name);
    }
    if (s.service_date > clientMap[key].lastServiceDate) {
      clientMap[key].lastServiceDate = s.service_date;
    }
  });

  const clientList = Object.values(clientMap).map((c) => ({
    ...c,
    isEligibleForDiscount: c.servicesCount > 1, // خصم خاص اذا العميل طلب اكثر من خدمة
  }));

  // Sort top clients by services count desc, then total spent desc
  clientList.sort((a, b) => b.servicesCount - a.servicesCount || b.totalSpent - a.totalSpent);

  const repeatClientsCount = clientList.filter((c) => c.isEligibleForDiscount).length;

  // Most requested services
  const serviceStatsMap: Record<string, { count: number; totalRevenue: number }> = {};
  services.forEach((s) => {
    const name = s.service_name.trim();
    if (!serviceStatsMap[name]) {
      serviceStatsMap[name] = { count: 0, totalRevenue: 0 };
    }
    serviceStatsMap[name].count += 1;
    serviceStatsMap[name].totalRevenue += s.price || 0;
  });

  const topServices = Object.entries(serviceStatsMap)
    .map(([name, data]) => ({
      name,
      count: data.count,
      totalRevenue: data.totalRevenue,
    }))
    .sort((a, b) => b.count - a.count);

  // Seasonal Trends (Group by Month: YYYY-MM)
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
  const seasonMap: Record<string, { count: number; revenue: number }> = {};
  services.forEach((s) => {
    if (s.service_date) {
      const parts = s.service_date.split('-');
      if (parts.length >= 2) {
        const monthIdx = parseInt(parts[1], 10) - 1;
        const periodKey = `${monthNames[monthIdx] || parts[1]} ${parts[0]}`;
        if (!seasonMap[periodKey]) {
          seasonMap[periodKey] = { count: 0, revenue: 0 };
        }
        seasonMap[periodKey].count += 1;
        seasonMap[periodKey].revenue += s.price || 0;
      }
    }
  });

  const seasonalTrends = Object.entries(seasonMap).map(([period, d]) => ({
    period,
    count: d.count,
    revenue: d.revenue,
  }));

  // Top Performing Employees
  const empMap: Record<string, { count: number; revenue: number }> = {};
  services.forEach((s) => {
    if (s.employee_id) {
      if (!empMap[s.employee_id]) {
        empMap[s.employee_id] = { count: 0, revenue: 0 };
      }
      empMap[s.employee_id].count += 1;
      empMap[s.employee_id].revenue += s.price || 0;
    }
  });

  const topEmployees = Object.entries(empMap)
    .map(([empId, d]) => {
      const profile = profiles.find((p) => p.id === empId);
      return {
        employee_id: empId,
        employee_name: profile?.full_name || 'موظف',
        avatar_badge: profile?.avatar_badge || '⭐',
        job_title: profile?.job_title || 'أخصائي',
        servicesCount: d.count,
        totalRevenue: d.revenue,
      };
    })
    .sort((a, b) => b.servicesCount - a.servicesCount);

  // Inquiries Drop-off Reasons Analysis
  const reasonsMap: Record<string, number> = {};
  inquiries.forEach((inq) => {
    const r = inq.reason.trim();
    reasonsMap[r] = (reasonsMap[r] || 0) + 1;
  });

  const totalInquiries = inquiries.length || 1;
  const topDropoffReasons = Object.entries(reasonsMap)
    .map(([reason, count]) => ({
      reason,
      count,
      percentage: Math.round((count / totalInquiries) * 100),
    }))
    .sort((a, b) => b.count - a.count);

  const primaryDropoffReason =
    topDropoffReasons.length > 0 ? topDropoffReasons[0].reason : 'لا توجد بيانات كافية';

  return {
    totalClients: clientList.length,
    repeatClientsCount,
    totalServicesCount,
    totalRevenue,
    averagePrice,
    minPrice,
    maxPrice,
    priceRange: { min: minPrice, max: maxPrice, avg: averagePrice },
    topServices,
    seasonalTrends,
    topClients: clientList,
    topEmployees,
    inquiriesCount: inquiries.length,
    topDropoffReasons,
    primaryDropoffReason,
  };
}

// -------------------------------------------------------------
// Invoices Actions (نظام الفواتير البسيط وعروض الأسعار المبدئية)
// -------------------------------------------------------------

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function isUuid(val?: string | null): val is string {
  return Boolean(val && UUID_REGEX.test(val));
}

function normalizeInvoiceItems(
  rawItems: { id?: string; description: string; quantity: number; unit_price: number }[]
): InvoiceItem[] {
  return rawItems
    .filter((it) => it.description.trim().length > 0)
    .map((it, idx) => {
      const qty = Math.max(1, Number(it.quantity) || 1);
      const unitPrice = Math.max(0, Number(it.unit_price) || 0);
      return {
        id: it.id || `item-${Date.now()}-${idx}`,
        description: it.description.trim(),
        quantity: qty,
        unit_price: unitPrice,
        total: Math.round(qty * unitPrice * 100) / 100,
      };
    });
}

function computeInvoiceTotals(
  items: InvoiceItem[],
  discountAmount = 0,
  taxRate = 0
) {
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  const safeDiscount = Math.min(subtotal, Math.max(0, Number(discountAmount) || 0));
  const taxableBase = Math.max(0, subtotal - safeDiscount);
  const safeTaxRate = Math.max(0, Number(taxRate) || 0);
  const tax_amount = Math.round(taxableBase * (safeTaxRate / 100) * 100) / 100;
  const total_amount = Math.round((taxableBase + tax_amount) * 100) / 100;
  return { subtotal, discount_amount: safeDiscount, tax_rate: safeTaxRate, tax_amount, total_amount };
}

function generateNextInvoiceNumber(
  existingInvoices: Invoice[],
  type: InvoiceType,
  issueDate?: string
): string {
  const prefix = type === 'proforma' ? 'PRO' : 'INV';
  const year = (issueDate && issueDate.slice(0, 4)) || String(new Date().getFullYear());
  const pattern = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let maxSeq = 0;
  existingInvoices.forEach((inv) => {
    const match = inv.invoice_number?.match(pattern);
    if (match) {
      const num = parseInt(match[1], 10);
      if (num > maxSeq) maxSeq = num;
    }
  });
  return `${prefix}-${year}-${String(maxSeq + 1).padStart(4, '0')}`;
}

export async function getInvoices(): Promise<Invoice[]> {
  const store = readStore();
  const profiles = await getProfiles();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from('invoices')
        .select('*')
        .order('issue_date', { ascending: false })
        .order('created_at', { ascending: false });
      if (data && data.length > 0) {
        return data.map((inv) => ({
          ...inv,
          items: Array.isArray(inv.items) ? inv.items : [],
          subtotal: Number(inv.subtotal) || 0,
          discount_amount: Number(inv.discount_amount) || 0,
          tax_rate: Number(inv.tax_rate) || 0,
          tax_amount: Number(inv.tax_amount) || 0,
          total_amount: Number(inv.total_amount) || 0,
          issuer: profiles.find((p) => p.id === inv.issued_by) || null,
        }));
      }
    } catch (e) {
      console.warn('Supabase getInvoices error:', e);
    }
  }

  return [...(store.invoices || [])]
    .sort((a, b) => (b.issue_date || '').localeCompare(a.issue_date || ''))
    .map((inv) => ({
      ...inv,
      issuer: profiles.find((p) => p.id === inv.issued_by) || null,
    }));
}

export async function createInvoice(data: {
  invoice_type: InvoiceType;
  status?: InvoiceStatus;
  client_service_id?: string | null;
  is_external_client: boolean;
  client_name: string;
  client_phone?: string | null;
  client_email?: string | null;
  items: { id?: string; description: string; quantity: number; unit_price: number }[];
  discount_amount?: number;
  tax_rate?: number;
  issue_date?: string;
  due_date?: string | null;
  notes?: string | null;
}): Promise<Invoice> {
  const currentUser = await getCurrentUser();
  const store = readStore();
  const existing = store.invoices || [];

  const issueDate = data.issue_date || new Date().toISOString().split('T')[0];
  const items = normalizeInvoiceItems(data.items);
  if (items.length === 0) {
    throw new Error('يجب إضافة بند خدمة واحد على الأقل للفاتورة.');
  }

  const totals = computeInvoiceTotals(items, data.discount_amount, data.tax_rate);
  const invoiceNumber = generateNextInvoiceNumber(existing, data.invoice_type, issueDate);
  const defaultStatus: InvoiceStatus =
    data.invoice_type === 'proforma' ? 'proforma' : data.status || 'pending';

  const newInvoice: Invoice = {
    id: crypto.randomUUID(),
    invoice_number: invoiceNumber,
    invoice_type: data.invoice_type,
    status: defaultStatus,
    client_service_id: data.client_service_id || null,
    is_external_client: data.is_external_client,
    client_name: data.client_name.trim(),
    client_phone: data.client_phone?.trim() || null,
    client_email: data.client_email?.trim() || null,
    items,
    ...totals,
    issue_date: issueDate,
    due_date: data.due_date || null,
    issued_by: currentUser.id,
    notes: data.notes?.trim() || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  store.invoices = [newInvoice, ...existing];
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const dbPayload = {
        ...newInvoice,
        client_service_id: isUuid(newInvoice.client_service_id) ? newInvoice.client_service_id : null,
        issued_by: isUuid(newInvoice.issued_by) ? newInvoice.issued_by : null,
      };
      await supabase.from('invoices').insert([dbPayload]);
    } catch (e) {
      console.warn('Supabase createInvoice error:', e);
    }
  }

  revalidatePath('/admin/invoices');
  revalidatePath('/admin/clients');
  return newInvoice;
}

export async function createInvoiceFromService(
  serviceId: string,
  options?: {
    invoice_type?: InvoiceType;
    status?: InvoiceStatus;
    discount_amount?: number;
    tax_rate?: number;
    notes?: string;
  }
): Promise<Invoice> {
  const services = await getClientServices();
  const service = services.find((s) => s.id === serviceId);
  if (!service) {
    throw new Error('لم يتم العثور على الخدمة المطلوبة.');
  }

  const invoiceType: InvoiceType = options?.invoice_type || 'final';
  if (invoiceType === 'final' && service.status !== 'completed') {
    throw new Error('يمكن توليد فاتورة نهائية فقط للخدمات المنجزة.');
  }

  // If a final invoice already exists for this service and user asks for final, return it
  const existingInvoices = await getInvoices();
  if (invoiceType === 'final') {
    const already = existingInvoices.find(
      (inv) =>
        inv.client_service_id === serviceId &&
        inv.invoice_type === 'final' &&
        inv.status !== 'cancelled'
    );
    if (already) {
      return already;
    }
  }

  const dueDateObj = new Date();
  dueDateObj.setDate(dueDateObj.getDate() + 7);
  const dueDate = dueDateObj.toISOString().split('T')[0];

  return createInvoice({
    invoice_type: invoiceType,
    status: invoiceType === 'proforma' ? 'proforma' : options?.status || 'pending',
    client_service_id: service.id,
    is_external_client: false,
    client_name: service.client_name,
    client_phone: service.phone,
    items: [
      {
        description: service.service_name,
        quantity: 1,
        unit_price: service.price,
      },
    ],
    discount_amount: options?.discount_amount || 0,
    tax_rate: options?.tax_rate || 0,
    issue_date: new Date().toISOString().split('T')[0],
    due_date: dueDate,
    notes: options?.notes ?? service.notes ?? null,
  });
}

export async function updateInvoice(
  id: string,
  data: {
    invoice_type?: InvoiceType;
    status?: InvoiceStatus;
    client_service_id?: string | null;
    is_external_client?: boolean;
    client_name?: string;
    client_phone?: string | null;
    client_email?: string | null;
    items?: { id?: string; description: string; quantity: number; unit_price: number }[];
    discount_amount?: number;
    tax_rate?: number;
    issue_date?: string;
    due_date?: string | null;
    notes?: string | null;
  }
) {
  const store = readStore();
  const idx = (store.invoices || []).findIndex((inv) => inv.id === id);
  let updatedRecord: Invoice | null = null;

  if (idx !== -1) {
    const current = store.invoices[idx];
    const nextItems = data.items ? normalizeInvoiceItems(data.items) : current.items;
    const nextDiscount =
      data.discount_amount !== undefined ? data.discount_amount : current.discount_amount;
    const nextTaxRate = data.tax_rate !== undefined ? data.tax_rate : current.tax_rate;
    const totals = computeInvoiceTotals(nextItems, nextDiscount, nextTaxRate);

    updatedRecord = {
      ...current,
      ...data,
      client_name: data.client_name !== undefined ? data.client_name.trim() : current.client_name,
      client_phone:
        data.client_phone !== undefined ? data.client_phone?.trim() || null : current.client_phone,
      client_email:
        data.client_email !== undefined ? data.client_email?.trim() || null : current.client_email,
      items: nextItems,
      ...totals,
      updated_at: new Date().toISOString(),
    };
    store.invoices[idx] = updatedRecord;
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const dbUpdate = updatedRecord
        ? {
            invoice_type: updatedRecord.invoice_type,
            status: updatedRecord.status,
            client_service_id: isUuid(updatedRecord.client_service_id)
              ? updatedRecord.client_service_id
              : null,
            is_external_client: updatedRecord.is_external_client,
            client_name: updatedRecord.client_name,
            client_phone: updatedRecord.client_phone,
            client_email: updatedRecord.client_email,
            items: updatedRecord.items,
            subtotal: updatedRecord.subtotal,
            discount_amount: updatedRecord.discount_amount,
            tax_rate: updatedRecord.tax_rate,
            tax_amount: updatedRecord.tax_amount,
            total_amount: updatedRecord.total_amount,
            issue_date: updatedRecord.issue_date,
            due_date: updatedRecord.due_date,
            notes: updatedRecord.notes,
            updated_at: updatedRecord.updated_at,
          }
        : data;
      await supabase.from('invoices').update(dbUpdate).eq('id', id);
    } catch (e) {
      console.warn('Supabase updateInvoice error:', e);
    }
  }

  revalidatePath('/admin/invoices');
  revalidatePath('/admin/clients');
}

export async function convertProformaToFinal(id: string, markAsPaid = false): Promise<Invoice | null> {
  const store = readStore();
  const existing = store.invoices || [];
  const idx = existing.findIndex((inv) => inv.id === id);
  if (idx === -1) return null;

  const current = existing[idx];
  const today = new Date().toISOString().split('T')[0];
  const nextNumber =
    current.invoice_type === 'final'
      ? current.invoice_number
      : generateNextInvoiceNumber(existing, 'final', today);

  const updated: Invoice = {
    ...current,
    invoice_type: 'final',
    invoice_number: nextNumber,
    status: markAsPaid ? 'paid' : 'pending',
    issue_date: today,
    updated_at: new Date().toISOString(),
  };
  store.invoices[idx] = updated;
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase
        .from('invoices')
        .update({
          invoice_type: 'final',
          invoice_number: updated.invoice_number,
          status: updated.status,
          issue_date: updated.issue_date,
          updated_at: updated.updated_at,
        })
        .eq('id', id);
    } catch (e) {
      console.warn('Supabase convertProformaToFinal error:', e);
    }
  }

  revalidatePath('/admin/invoices');
  revalidatePath('/admin/clients');
  return updated;
}

export async function deleteInvoice(id: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف الفواتير متاح للمدير فقط.');
  }

  const store = readStore();
  store.invoices = (store.invoices || []).filter((inv) => inv.id !== id);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('invoices').delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase deleteInvoice error:', e);
    }
  }

  revalidatePath('/admin/invoices');
  revalidatePath('/admin/clients');
}

export async function getInvoiceSummaryReport(params: {
  periodType: 'monthly' | 'yearly';
  year: number;
  month?: number;
}): Promise<InvoiceSummaryReport> {
  const allInvoices = await getInvoices();
  const { periodType, year, month } = params;

  const yearInvoices = allInvoices.filter((inv) => {
    if (!inv.issue_date) return false;
    return inv.issue_date.startsWith(`${year}-`);
  });

  const periodInvoices =
    periodType === 'monthly' && month
      ? yearInvoices.filter((inv) => {
          const m = parseInt(inv.issue_date.split('-')[1] || '0', 10);
          return m === month;
        })
      : yearInvoices;

  const finalInvoices = periodInvoices.filter(
    (inv) => inv.invoice_type === 'final' && inv.status !== 'cancelled'
  );
  const paidInvoices = finalInvoices.filter((inv) => inv.status === 'paid');
  const pendingInvoices = finalInvoices.filter((inv) => inv.status === 'pending');
  const proformaInvoices = periodInvoices.filter(
    (inv) => inv.invoice_type === 'proforma' && inv.status !== 'cancelled'
  );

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

  const monthlyBreakdown = monthNames.map((monthName, idx) => {
    const mNum = idx + 1;
    const mInvs = yearInvoices.filter((inv) => {
      const m = parseInt(inv.issue_date.split('-')[1] || '0', 10);
      return m === mNum && inv.status !== 'cancelled';
    });
    const mFinal = mInvs.filter((i) => i.invoice_type === 'final');
    const mPaid = mFinal.filter((i) => i.status === 'paid');
    const mProforma = mInvs.filter((i) => i.invoice_type === 'proforma');

    return {
      month: mNum,
      monthName,
      finalCount: mFinal.length,
      finalAmount: mFinal.reduce((s, i) => s + i.total_amount, 0),
      paidAmount: mPaid.reduce((s, i) => s + i.total_amount, 0),
      proformaCount: mProforma.length,
      proformaAmount: mProforma.reduce((s, i) => s + i.total_amount, 0),
    };
  });

  return {
    periodType,
    year,
    month,
    totalFinalCount: finalInvoices.length,
    totalFinalAmount: finalInvoices.reduce((s, i) => s + i.total_amount, 0),
    paidCount: paidInvoices.length,
    paidAmount: paidInvoices.reduce((s, i) => s + i.total_amount, 0),
    pendingCount: pendingInvoices.length,
    pendingAmount: pendingInvoices.reduce((s, i) => s + i.total_amount, 0),
    proformaCount: proformaInvoices.length,
    proformaAmount: proformaInvoices.reduce((s, i) => s + i.total_amount, 0),
    externalCount: periodInvoices.filter((i) => i.is_external_client).length,
    linkedCount: periodInvoices.filter((i) => !i.is_external_client).length,
    monthlyBreakdown,
    invoices: periodInvoices,
  };
}

// -------------------------------------------------------------
// Training Courses & Workshops Calendar Actions
// -------------------------------------------------------------

export async function getTrainingEvents(): Promise<TrainingEvent[]> {
  const store = readStore();
  const profiles = await getProfiles();

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const { data } = await supabase
        .from('training_events')
        .select('*')
        .order('start_date', { ascending: true })
        .order('start_time', { ascending: true });
      if (data && data.length > 0) {
        return data.map((ev) => ({
          ...ev,
          price: Number(ev.price) || 0,
          instructor: profiles.find((p) => p.id === ev.instructor_id) || null,
        }));
      }
    } catch (e) {
      console.warn('Supabase getTrainingEvents error:', e);
    }
  }

  return [...(store.training_events || [])]
    .sort((a, b) => {
      const dateCmp = (a.start_date || '').localeCompare(b.start_date || '');
      if (dateCmp !== 0) return dateCmp;
      return (a.start_time || '').localeCompare(b.start_time || '');
    })
    .map((ev) => ({
      ...ev,
      instructor: profiles.find((p) => p.id === ev.instructor_id) || null,
    }));
}

export async function createTrainingEvent(data: {
  title: string;
  description?: string | null;
  event_type: TrainingEventType;
  delivery_mode: DeliveryMode;
  location_or_link?: string | null;
  price: number;
  start_date: string;
  end_date?: string;
  start_time: string;
  end_time: string;
  instructor_id?: string | null;
  instructor_name?: string | null;
  partner_id?: string | null;
  capacity?: number | null;
  status?: TrainingEventStatus;
}): Promise<TrainingEvent> {
  const currentUser = await getCurrentUser();
  const store = readStore();

  const startDate = data.start_date;
  const endDate =
    data.end_date && data.end_date >= startDate ? data.end_date : startDate;

  const newEvent: TrainingEvent = {
    id: crypto.randomUUID(),
    title: data.title.trim(),
    description: data.description?.trim() || null,
    event_type: data.event_type,
    delivery_mode: data.delivery_mode,
    location_or_link: data.location_or_link?.trim() || null,
    price: Math.max(0, Number(data.price) || 0),
    start_date: startDate,
    end_date: endDate,
    start_time: data.start_time,
    end_time: data.end_time,
    instructor_id: data.instructor_id || null,
    instructor_name: data.instructor_name?.trim() || null,
    partner_id: data.partner_id || null,
    capacity: data.capacity ? Number(data.capacity) : null,
    status: data.status || 'scheduled',
    created_by: currentUser.id,
    created_at: new Date().toISOString(),
  };

  store.training_events = [...(store.training_events || []), newEvent];
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const dbPayload = {
        ...newEvent,
        instructor_id: isUuid(newEvent.instructor_id) ? newEvent.instructor_id : null,
        partner_id: isUuid(newEvent.partner_id) ? newEvent.partner_id : null,
        created_by: isUuid(newEvent.created_by) ? newEvent.created_by : null,
      };
      await supabase.from('training_events').insert([dbPayload]);
    } catch (e) {
      console.warn('Supabase createTrainingEvent error:', e);
    }
  }

  revalidatePath('/calendar');
  return newEvent;
}

export async function updateTrainingEvent(
  id: string,
  data: {
    title?: string;
    description?: string | null;
    event_type?: TrainingEventType;
    delivery_mode?: DeliveryMode;
    location_or_link?: string | null;
    price?: number;
    start_date?: string;
    end_date?: string;
    start_time?: string;
    end_time?: string;
    instructor_id?: string | null;
    instructor_name?: string | null;
    partner_id?: string | null;
    capacity?: number | null;
    status?: TrainingEventStatus;
  }
) {
  const store = readStore();
  const idx = (store.training_events || []).findIndex((ev) => ev.id === id);
  let updated: TrainingEvent | null = null;

  if (idx !== -1) {
    const current = store.training_events[idx];
    const nextStartDate = data.start_date ?? current.start_date;
    const rawEndDate = data.end_date ?? current.end_date;
    const nextEndDate = rawEndDate >= nextStartDate ? rawEndDate : nextStartDate;

    updated = {
      ...current,
      ...data,
      title: data.title !== undefined ? data.title.trim() : current.title,
      price: data.price !== undefined ? Math.max(0, Number(data.price) || 0) : current.price,
      start_date: nextStartDate,
      end_date: nextEndDate,
    };
    store.training_events[idx] = updated;
    writeStore(store);
  }

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const dbData = {
        ...data,
        ...(updated ? { start_date: updated.start_date, end_date: updated.end_date } : {}),
        ...(data.instructor_id !== undefined
          ? { instructor_id: isUuid(data.instructor_id) ? data.instructor_id : null }
          : {}),
        ...(data.partner_id !== undefined
          ? { partner_id: isUuid(data.partner_id) ? data.partner_id : null }
          : {}),
      };
      await supabase.from('training_events').update(dbData).eq('id', id);
    } catch (e) {
      console.warn('Supabase updateTrainingEvent error:', e);
    }
  }

  revalidatePath('/calendar');
}

export async function deleteTrainingEvent(id: string) {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: حذف الدورات التدريبية متاح للمدير فقط.');
  }

  const store = readStore();
  store.training_events = (store.training_events || []).filter((ev) => ev.id !== id);
  writeStore(store);

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.from('training_events').delete().eq('id', id);
    } catch (e) {
      console.warn('Supabase deleteTrainingEvent error:', e);
    }
  }

  revalidatePath('/calendar');
}

// -------------------------------------------------------------
// Clear All Data Action (تفريغ كامل البيانات)
// -------------------------------------------------------------
export async function clearAllData() {
  const currentUser = await getCurrentUser();
  if (currentUser.role !== 'manager') {
    throw new Error('غير مصرح: تفريغ البيانات متاح للمدير فقط.');
  }

  const store = readStore();
  store.tasks = [];
  store.goals = [];
  store.projects = [];
  store.partners = [];
  store.logs = [];
  store.client_services = [];
  store.client_inquiries = [];
  store.invoices = [];
  store.training_events = [];
  writeStore(store);

  revalidatePath('/', 'layout');
}
