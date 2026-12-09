import { NextResponse } from 'next/server';
import { getCurrentUser } from '@/lib/auth';
import { runRobotForUser } from '@/lib/robot/runner';

export async function POST() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Não autenticado.' }, { status: 401 });
  }

  const summary = await runRobotForUser(user.id, { forceRun: true });
  return NextResponse.json(summary, { status: summary.ok ? 200 : 422 });
}
