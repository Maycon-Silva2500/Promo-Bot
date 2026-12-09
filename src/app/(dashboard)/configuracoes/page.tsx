import { redirect } from 'next/navigation';
import { SettingsManager } from '@/components/SettingsManager';
import { getCurrentUser } from '@/lib/auth';
import { isDatabaseConfigured } from '@/lib/db';

export default async function ConfiguracoesPage() {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login');
  }

  return (
    <SettingsManager
      initialProfile={{
        full_name: user.full_name,
        email: user.email,
        timezone: user.timezone,
        theme: user.theme,
      }}
      envStatus={{
        database: isDatabaseConfigured(),
        encryptionKey: Boolean(
          process.env.ENCRYPTION_KEY && /^[0-9a-fA-F]{64}$/.test(process.env.ENCRYPTION_KEY)
        ),
        geminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
        openaiKey: Boolean(process.env.OPENAI_API_KEY?.trim()),
        cronSecret: Boolean(process.env.CRON_SECRET?.trim()),
      }}
    />
  );
}
