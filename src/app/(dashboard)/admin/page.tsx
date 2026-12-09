import { redirect } from 'next/navigation';
import { AdminManager, type AuditLogItem } from '@/components/AdminManager';
import { getCurrentUser } from '@/lib/auth';
import { query } from '@/lib/db';

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  const [sessionsRes, logsRes] = await Promise.all([
    query<{ count: string }>(
      'select count(*)::text as count from public.sessions where user_id = $1 and expires_at > now()',
      [user.id]
    ),
    query<AuditLogItem>(
      `select id::int as id, action, entity_type, details, created_at
       from public.activity_logs
       where user_id = $1
       order by created_at desc
       limit 100`,
      [user.id]
    ),
  ]);

  return (
    <AdminManager
      activeSessionsCount={Number(sessionsRes.rows[0]?.count ?? 1)}
      logs={logsRes.rows}
      userRole={user.role}
    />
  );
}
