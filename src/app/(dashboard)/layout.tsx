import { redirect } from 'next/navigation';
import { AppShell } from '@/components/AppShell';
import { getCurrentUser } from '@/lib/auth';
import { isDatabaseConfigured } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const databaseConnected = isDatabaseConfigured();
  const user = await getCurrentUser();

  if (databaseConnected && !user) {
    redirect('/login');
  }

  return (
    <AppShell
      userEmail={user?.email ?? null}
      userName={user?.full_name ?? null}
      databaseConnected={databaseConnected}
    >
      {children}
    </AppShell>
  );
}
