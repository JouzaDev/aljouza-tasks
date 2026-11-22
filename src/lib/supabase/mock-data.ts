import { Profile, Goal, Project, Partner, Task, ActivityLog } from '../types/database';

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
