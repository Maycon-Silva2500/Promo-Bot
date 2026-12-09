'use client';

import { useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  FolderKanban,
  Plus,
  Save,
  Trash2,
} from 'lucide-react';

export interface CategoryItem {
  id: number;
  slug: string;
  name: string;
  icon: string;
  is_system: boolean;
  user_id: string | null;
}

interface CategoriesManagerProps {
  initialCategories: CategoryItem[];
  initialSelectedIds: number[];
}

export function CategoriesManager({
  initialCategories,
  initialSelectedIds,
}: CategoriesManagerProps) {
  const [categories, setCategories] = useState<CategoryItem[]>(initialCategories);
  const [selectedIds, setSelectedIds] = useState<number[]>(initialSelectedIds);
  const [newName, setNewName] = useState('');
  const [savingSelection, setSavingSelection] = useState(false);
  const [creating, setCreating] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'danger'; text: string } | null>(
    null
  );

  const toggleCategory = (id: number) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSaveSelection = async () => {
    setSavingSelection(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/categories', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ selectedCategoryIds: selectedIds }),
      });
      if (!res.ok) {
        setFeedback({ type: 'danger', text: 'Não foi possível salvar a seleção de categorias.' });
        return;
      }
      setFeedback({
        type: 'success',
        text: `${selectedIds.length} categoria(s) salva(s) para o robô de busca e automação.`,
      });
    } finally {
      setSavingSelection(false);
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/categories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ type: 'danger', text: data.error || 'Erro ao criar categoria.' });
        return;
      }
      const created: CategoryItem = { ...data.category, id: Number(data.category.id) };
      setCategories((prev) => [...prev, created]);
      setSelectedIds((prev) => [...prev, created.id]);
      setNewName('');
      setFeedback({
        type: 'success',
        text: `Categoria personalizada "${created.name}" criada com sucesso.`,
      });
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteCustom = async (cat: CategoryItem) => {
    setFeedback(null);
    const res = await fetch(`/api/categories/${cat.id}`, { method: 'DELETE' });
    if (!res.ok) {
      setFeedback({ type: 'danger', text: 'Não foi possível excluir a categoria.' });
      return;
    }
    setCategories((prev) => prev.filter((c) => c.id !== cat.id));
    setSelectedIds((prev) => prev.filter((id) => id !== cat.id));
    setFeedback({ type: 'success', text: `Categoria "${cat.name}" removida.` });
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Categorias</h1>
          <p className="page-subtitle">
            Selecione várias categorias simultaneamente para orientar o robô de busca de ofertas.
          </p>
        </div>
        <div className="actions-row">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSelectedIds(categories.map((c) => c.id))}
          >
            Selecionar todas
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setSelectedIds([])}
          >
            Limpar seleção
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleSaveSelection}
            disabled={savingSelection}
          >
            <Save size={15} />
            <span>{savingSelection ? 'Salvando...' : `Salvar seleção (${selectedIds.length})`}</span>
          </button>
        </div>
      </div>

      {feedback ? (
        <div
          className={`banner ${feedback.type === 'success' ? 'banner-success' : 'banner-danger'}`}
          role="status"
          style={{ marginBottom: 0 }}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 size={18} style={{ color: 'var(--brand)', flexShrink: 0, marginTop: 2 }} />
          ) : (
            <AlertCircle size={18} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
          )}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <section className="card">
        <form onSubmit={handleCreateCategory} className="row-between" style={{ flexWrap: 'wrap' }}>
          <div style={{ flex: 1, minWidth: 240 }}>
            <label htmlFor="new-cat-name" className="form-label" style={{ display: 'block', marginBottom: 6 }}>
              Criar categoria personalizada
            </label>
            <input
              id="new-cat-name"
              type="text"
              className="form-input"
              placeholder="Ex: Pet Shop, Ferramentas, Livros..."
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              required
            />
          </div>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ alignSelf: 'flex-end' }}
            disabled={creating}
          >
            <Plus size={16} />
            <span>{creating ? 'Criando...' : 'Adicionar categoria'}</span>
          </button>
        </form>
      </section>

      <section className="grid-4">
        {categories.map((cat) => {
          const isSelected = selectedIds.includes(cat.id);
          return (
            <article
              key={cat.id}
              className="card card-interactive"
              onClick={() => toggleCategory(cat.id)}
              style={{
                cursor: 'pointer',
                borderColor: isSelected ? 'var(--brand)' : undefined,
                background: isSelected ? 'var(--brand-soft)' : undefined,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '14px 16px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 8,
                    display: 'grid',
                    placeItems: 'center',
                    background: isSelected ? 'var(--brand)' : 'var(--bg-surface-elevated)',
                    color: isSelected ? 'var(--brand-on)' : 'var(--text-secondary)',
                    flexShrink: 0,
                  }}
                >
                  {isSelected ? <Check size={15} /> : <FolderKanban size={15} />}
                </span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {cat.name}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                    {cat.is_system ? 'Padrão' : 'Personalizada'}
                  </div>
                </div>
              </div>

              {!cat.is_system ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteCustom(cat);
                  }}
                  title="Excluir categoria personalizada"
                >
                  <Trash2 size={14} style={{ color: 'var(--danger)' }} />
                </button>
              ) : null}
            </article>
          );
        })}
      </section>
    </div>
  );
}
