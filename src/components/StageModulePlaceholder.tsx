import { CheckCircle2, Layers } from 'lucide-react';

interface StageModulePlaceholderProps {
  title: string;
  subtitle: string;
  stageNumber: number;
  stageName: string;
  plannedItems: string[];
}

export function StageModulePlaceholder({
  title,
  subtitle,
  stageNumber,
  stageName,
  plannedItems,
}: StageModulePlaceholderProps) {
  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">{title}</h1>
          <p className="page-subtitle">{subtitle}</p>
        </div>
        <span className="badge badge-neutral">
          <Layers size={14} />
          Etapa {stageNumber} — {stageName}
        </span>
      </div>

      <section className="card stack-md">
        <div className="row-between">
          <div>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>
              Módulo preparado na arquitetura da Etapa 1
            </h2>
            <p style={{ fontSize: '0.875rem', color: 'var(--text-secondary)', marginTop: 4 }}>
              As tabelas do banco de dados, políticas RLS e rota de navegação já foram estruturadas.
              A implementação funcional deste módulo será entregue na Etapa {stageNumber}.
            </p>
          </div>
        </div>

        <ul className="checklist">
          {plannedItems.map((item) => (
            <li key={item}>
              <CheckCircle2 size={16} style={{ color: 'var(--brand)', flexShrink: 0 }} />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
