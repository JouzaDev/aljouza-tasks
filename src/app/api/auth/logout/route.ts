import { NextResponse } from 'next/server';
import { signOutCurrentUser } from '@/lib/auth-service';

export async function POST() {
  try {
    await signOutCurrentUser();
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('Logout API error:', err);
    return NextResponse.json({ success: false }, { status: 500 });
  }
}
