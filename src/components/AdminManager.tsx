'use client';

import { useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  LogOut,
  Shield,
} from 'lucide-react';

export interface AuditLogItem {
  id: number;
  action: string;
  entity_type: string;
  details: Record<string, unknown>;
  created_at: string;
}

interface AdminManagerProps {
  activeSessionsCount: number;
  logs: AuditLogItem[];
  userRole: string;
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function AdminManager({
  activeSessionsCount,
  logs,
  userRole,
}: AdminManagerProps) {
  const [sessionsCount, setSessionsCount] = useState(activeSessionsCount);
  const [revoking, setRevoking] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleRevokeOthers = async () => {
    setRevoking(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/sessions', { method: 'DELETE' });
      const data = await res.json();
      if (res.ok) {
        setSessionsCount(1);
        setMessage(`${data.revokedCount} outra(s) sessão(ões) encerrada(s) com segurança.`);
      }
    } finally {
      setRevoking(false);
    }
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Administração e Auditoria</h1>
          <p className="page-subtitle">
            Backup e exportação de dados, controle de sessões ativas e logs detalhados de segurança.
          </p>
        </div>
        <span className="badge badge-success">
          <Shield size={14} />
          Perfil: {userRole}
        </span>
      </div>

      {message ? (
        <div className="banner banner-success" role="status" style={{ marginBottom: 0 }}>
          <CheckCircle2 size={18} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }} />
          <span>{message}</span>
        </div>
      ) : null}

      <section className="grid-2">
        <article className="card stack-md">
          <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>Backup e Exportação de Dados</h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Exporte seus dados de contas, categorias, produtos, links e histórico de promoções. Por
            segurança, senhas e chaves privadas nunca são incluídas nos arquivos de backup.
          </p>
          <div className="actions-row">
            <a href="/api/admin/export?format=json" className="btn btn-primary btn-sm">
              <Download size={15} />
              <span>Backup Completo (JSON)</span>
            </a>
            <a href="/api/admin/export?format=csv" className="btn btn-secondary btn-sm">
              <FileSpreadsheet size={15} />
              <span>Exportar Promoções (CSV)</span>
            </a>
          </div>
        </article>

        <article className="card stack-md">
          <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>Sessões Ativas</h2>
          <p style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
            Você possui <strong>{sessionsCount}</strong> sessão(ões) ativa(s) registrada(s) no
            PostgreSQL. Caso suspeite de acesso indevido, encerre todas as outras sessões agora.
          </p>
          <div>
            <button
              type="button"
              className="btn btn-danger btn-sm"
              onClick={handleRevokeOthers}
              disabled={revoking || sessionsCount <= 1}
            >
              <LogOut size={15} />
              <span>
                {revoking ? 'Encerrando...' : 'Encerrar todas as outras sessões'}
              </span>
            </button>
          </div>
        </article>
      </section>

      <section className="card stack-md">
        <h2 style={{ fontSize: '1.02rem', fontWeight: 700 }}>
          Logs de Atividades ({logs.length})
        </h2>

        {logs.length === 0 ? (
          <p className="form-help">Nenhum evento registrado ainda.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Data / Hora</th>
                  <th>Ação</th>
                  <th>Entidade</th>
                  <th>Detalhes</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((log) => (
                  <tr key={log.id}>
                    <td style={{ whiteSpace: 'nowrap' }}>{formatDate(log.created_at)}</td>
                    <td style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{log.action}</td>
                    <td>{log.entity_type}</td>
                    <td style={{ fontSize: '0.78rem', fontFamily: 'monospace' }}>
                      {Object.keys(log.details || {}).length > 0
                        ? JSON.stringify(log.details)
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
