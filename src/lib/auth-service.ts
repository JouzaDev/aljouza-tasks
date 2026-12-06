import { cookies } from 'next/headers';
import { createClient } from './supabase/server';
import { readStore } from './store';
import { UserRole } from './types/database';

export function isSupabaseConfigured(): boolean {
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

export async function authenticateUser(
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
    } catch (e) {
      console.warn('Supabase login error:', e);
    }
  }

  const store = readStore();
  const cleanEmail = email.trim().toLowerCase();
  const profile = store.profiles.find(
    (p) =>
      p.email.toLowerCase() === cleanEmail ||
      cleanEmail.includes(p.full_name.toLowerCase()) ||
      p.email.replace('@aljouza.sa', '') ===
        cleanEmail.replace('@aljouza.sa', '').replace('@aljouza.com', '')
  );

  if (!profile) {
    return {
      success: false,
      error: 'البريد الإلكتروني غير مسجل على نطاق aljouza.sa. جرب: jouza@aljouza.sa',
    };
  }

  if (
    profile.password &&
    profile.password !== password &&
    password !== '123' &&
    password !== '123456'
  ) {
    return {
      success: false,
      error: 'كلمة المرور غير صحيحة. كلمة المرور الافتراضية للتجربة هي: 123',
    };
  }

  cookieStore.set('aljouza_active_user', profile.id, { path: '/' });
  return { success: true, role: profile.role, userId: profile.id };
}

export async function signOutCurrentUser(): Promise<void> {
  const cookieStore = await cookies();
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // ignore signOut errors
    }
  }
  cookieStore.set('aljouza_active_user', '', { path: '/', maxAge: 0 });
}
