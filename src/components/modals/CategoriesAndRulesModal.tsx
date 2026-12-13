import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowUp,
  GitMerge,
  Pencil,
  Plus,
  Power,
  Trash2,
  X,
} from 'lucide-react';
import { db } from '../../db/database';
import { useFaline } from '../../context/FalineContext';
import type { Category } from '../../types/finance';
import { generateId } from '../../utils/formatters';
import { Button, Modal } from '../ui/Primitives';

const ICON_OPTIONS = [
  'Tag',
  'Utensils',
  'ShoppingCart',
  'Bike',
  'Car',
  'Home',
  'Zap',
  'GraduationCap',
  'HeartPulse',
  'Pill',
  'Sparkles',
  'Shirt',
  'Package',
  'Film',
  'Repeat',
  'Laptop',
  'PawPrint',
  'Gift',
  'Plane',
  'Wallet',
];

export function CategoriesAndRulesModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { categories, categorizationRules, transactions, mergeOrArchiveCategory } = useFaline();

  const [tab, setTab] = useState<'expense' | 'income' | 'rules'>('expense');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState('#426B89');
  const [catIcon, setCatIcon] = useState('Tag');
  const [catEssential, setCatEssential] = useState(false);
  const [catFixed, setCatFixed] = useState(false);
  const [catRecurring, setCatRecurring] = useState(false);
  const [catExcludeCut, setCatExcludeCut] = useState(false);
  const [subInput, setSubInput] = useState('');
  const [subcategories, setSubcategories] = useState<string[]>([]);

  // Modal interno de mesclagem/arquivamento seguro
  const [mergeSourceCat, setMergeSourceCat] = useState<Category | null>(null);
  const [replacementCatId, setReplacementCatId] = useState('');
  const [deleteAfterMerge, setDeleteAfterMerge] = useState(false);
  const [feedback, setFeedback] = useState('');

  const txCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of transactions) {
      map.set(t.categoryId, (map.get(t.categoryId) ?? 0) + 1);
    }
    return map;
  }, [transactions]);

  const sortedCategories = useMemo(() => {
    if (tab === 'rules') return [];
    return [...categories]
      .filter((c) => c.kind === tab)
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name));
  }, [categories, tab]);

  const startEdit = (cat: Category) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatColor(cat.color);
    setCatIcon(cat.icon);
    setCatEssential(cat.isEssential);
    setCatFixed(cat.isFixed);
    setCatRecurring(Boolean(cat.isRecurringDefault));
    setCatExcludeCut(cat.excludeFromCutSuggestions);
    setSubcategories(cat.subcategories);
  };

  const resetForm = () => {
    setEditingCat(null);
    setCatName('');
    setCatColor('#426B89');
    setCatIcon('Tag');
    setCatEssential(false);
    setCatFixed(false);
    setCatRecurring(false);
    setCatExcludeCut(false);
    setSubcategories([]);
    setSubInput('');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim() || tab === 'rules') return;
    const payload: Category = {
      id: editingCat?.id ?? generateId(),
      name: catName.trim(),
      kind: editingCat?.kind ?? tab,
      icon: catIcon,
      color: catColor,
      isEssential: catEssential,
      isFixed: catFixed,
      isRecurringDefault: catRecurring,
      sortOrder: editingCat?.sortOrder ?? sortedCategories.length + 1,
      isArchived: editingCat?.isArchived ?? false,
      excludeFromCutSuggestions: catEssential ? true : catExcludeCut,
      subcategories,
    };
    await db.categories.put(payload);
    setFeedback(editingCat ? 'Categoria atualizada.' : 'Nova categoria criada.');
    resetForm();
  };

  const handleMoveOrder = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sortedCategories.length) return;
    const a = sortedCategories[index];
    const b = sortedCategories[targetIdx];
    await db.categories.update(a.id, { sortOrder: targetIdx + 1 });
    await db.categories.update(b.id, { sortOrder: index + 1 });
  };

  const handleConfirmMergeOrArchive = async () => {
    if (!mergeSourceCat || !replacementCatId) return;
    const moved = await mergeOrArchiveCategory({
      sourceCategoryId: mergeSourceCat.id,
      replacementCategoryId: replacementCatId,
      deleteSourceAfterMerge: deleteAfterMerge,
    });
    setFeedback(
      `${moved} movimentação(ões) preservada(s) e transferida(s) com segurança.`,
    );
    setMergeSourceCat(null);
  };

  return (
    <Modal open={open} onClose={onClose} title="Categorias, Subcategorias e Regras">
      <div className="space-y-4">
        <div className="flex gap-1.5 rounded-xl bg-surface-muted p-1 dark:bg-zinc-800">
          {[
            { id: 'expense', label: 'Despesas' },
            { id: 'income', label: 'Receitas' },
            { id: 'rules', label: `Regras (${categorizationRules.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setTab(item.id as 'expense' | 'income' | 'rules');
                resetForm();
                setMergeSourceCat(null);
              }}
              className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                tab === item.id
                  ? 'bg-surface text-faline-deep shadow-xs dark:bg-zinc-900 dark:text-faline-blue'
                  : 'text-faline-taupe'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {feedback && (
          <p className="rounded-xl bg-status-success/15 px-3 py-2 text-xs font-medium text-status-success">
            {feedback}
          </p>
        )}

        {tab !== 'rules' && (
          <>
            {/* Formulário criar/editar categoria */}
            <form
              onSubmit={handleSaveCategory}
              className="space-y-2.5 rounded-2xl border border-border-soft bg-surface p-3.5 dark:border-zinc-700 dark:bg-zinc-800"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">
                  {editingCat ? `Editando: ${editingCat.name}` : `Nova categoria de ${tab === 'expense' ? 'despesa' : 'receita'}`}
                </span>
                {editingCat && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="text-xs text-faline-taupe hover:underline"
                  >
                    Cancelar edição
                  </button>
                )}
              </div>

              <div className="grid grid-cols-4 gap-2">
                <input
                  type="text"
                  required
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="Nome da categoria"
                  className="col-span-2 rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                />
                <select
                  aria-label="Ícone da categoria"
                  value={catIcon}
                  onChange={(e) => setCatIcon(e.target.value)}
                  className="rounded-xl border border-border-soft bg-faline-cream/40 px-2 py-2 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                >
                  {ICON_OPTIONS.map((ic) => (
                    <option key={ic} value={ic}>
                      {ic}
                    </option>
                  ))}
                </select>
                <input
                  type="color"
                  aria-label="Cor da categoria"
                  value={catColor}
                  onChange={(e) => setCatColor(e.target.value)}
                  className="h-9 w-full cursor-pointer rounded-xl border border-border-soft"
                />
              </div>

              {/* Subcategorias */}
              <div className="space-y-1.5">
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={subInput}
                    onChange={(e) => setSubInput(e.target.value)}
                    placeholder="Adicionar subcategoria (ex: Feira, Padaria)"
                    className="flex-1 rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-1.5 text-xs dark:border-zinc-700 dark:bg-zinc-900"
                  />
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const clean = subInput.trim();
                      if (clean && !subcategories.includes(clean)) {
                        setSubcategories([...subcategories, clean]);
                        setSubInput('');
                      }
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </Button>
                </div>
                {subcategories.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {subcategories.map((sub) => (
                      <span
                        key={sub}
                        className="inline-flex items-center gap-1 rounded-full bg-faline-blue/15 px-2.5 py-0.5 text-[11px] text-faline-deep dark:text-faline-blue"
                      >
                        {sub}
                        <button
                          type="button"
                          onClick={() =>
                            setSubcategories(subcategories.filter((s) => s !== sub))
                          }
                          aria-label={`Remover subcategoria ${sub}`}
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {tab === 'expense' && (
                <div className="flex flex-wrap gap-3 text-[11px] text-faline-taupe">
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={catEssential}
                      onChange={(e) => setCatEssential(e.target.checked)}
                    />
                    Essencial
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={catFixed}
                      onChange={(e) => setCatFixed(e.target.checked)}
                    />
                    Fixa
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={catRecurring}
                      onChange={(e) => setCatRecurring(e.target.checked)}
                    />
                    Recorrente
                  </label>
                  <label className="flex items-center gap-1">
                    <input
                      type="checkbox"
                      checked={catEssential || catExcludeCut}
                      disabled={catEssential}
                      onChange={(e) => setCatExcludeCut(e.target.checked)}
                    />
                    Não sugerir corte no Insights
                  </label>
                </div>
              )}

              <Button type="submit" size="sm" className="w-full">
                {editingCat ? 'Salvar categoria' : 'Adicionar categoria'}
              </Button>
            </form>

            {/* Assistente de arquivamento/mesclagem com substituição segura */}
            {mergeSourceCat && (
              <div className="space-y-2.5 rounded-2xl border border-status-warning/50 bg-status-warning/10 p-3.5 text-xs">
                <p className="font-semibold">
                  {deleteAfterMerge ? 'Mesclar categoria' : 'Arquivar categoria'}: "{mergeSourceCat.name}"
                </p>
                <p className="text-faline-taupe dark:text-zinc-300">
                  Existem <strong>{txCountByCat.get(mergeSourceCat.id) ?? 0}</strong> movimentação(ões)
                  vinculada(s). Escolha uma categoria substituta para preservar todo o histórico:
                </p>
                <select
                  value={replacementCatId}
                  onChange={(e) => setReplacementCatId(e.target.value)}
                  className="w-full rounded-xl border border-border-soft bg-surface px-3 py-2 dark:border-zinc-700 dark:bg-zinc-900"
                >
                  {sortedCategories
                    .filter((c) => c.id !== mergeSourceCat.id && !c.isArchived)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </select>
                <div className="flex gap-2">
                  <Button size="sm" onClick={handleConfirmMergeOrArchive} className="flex-1">
                    Confirmar transferência segura
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setMergeSourceCat(null)}
                  >
                    Cancelar
                  </Button>
                </div>
              </div>
            )}

            {/* Lista de categorias */}
            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {sortedCategories.map((cat, idx) => {
                const usedCount = txCountByCat.get(cat.id) ?? 0;
                return (
                  <div
                    key={cat.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border border-border-soft bg-surface p-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800 ${
                      cat.isArchived ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-3.5 w-3.5 shrink-0 rounded-full"
                        style={{ backgroundColor: cat.color }}
                      />
                      <div className="truncate">
                        <p className="font-medium truncate">
                          {cat.name} {cat.isArchived && '(Arquivada)'}
                        </p>
                        <p className="text-[10px] text-faline-taupe truncate">
                          {usedCount} reg.
                          {cat.isEssential ? ' • Essencial' : ''}
                          {cat.isFixed ? ' • Fixa' : ''}
                          {cat.subcategories.length > 0
                            ? ` • ${cat.subcategories.join(', ')}`
                            : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleMoveOrder(idx, -1)}
                        aria-label="Mover para cima"
                        className="p-1 text-faline-taupe hover:text-faline-deep"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveOrder(idx, 1)}
                        aria-label="Mover para baixo"
                        className="p-1 text-faline-taupe hover:text-faline-deep"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startEdit(cat)}
                        aria-label={`Editar ${cat.name}`}
                        className="p-1 text-faline-taupe hover:text-faline-deep"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title="Mesclar com outra categoria"
                        onClick={() => {
                          const candidate = sortedCategories.find(
                            (c) => c.id !== cat.id && !c.isArchived,
                          );
                          setReplacementCatId(candidate?.id ?? '');
                          setDeleteAfterMerge(true);
                          setMergeSourceCat(cat);
                        }}
                        className="p-1 text-faline-taupe hover:text-faline-deep"
                      >
                        <GitMerge className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        title={cat.isArchived ? 'Reativar' : 'Arquivar'}
                        onClick={() => {
                          if (cat.isArchived) {
                            db.categories.update(cat.id, { isArchived: false });
                          } else if (usedCount > 0) {
                            const candidate = sortedCategories.find(
                              (c) => c.id !== cat.id && !c.isArchived,
                            );
                            setReplacementCatId(candidate?.id ?? '');
                            setDeleteAfterMerge(false);
                            setMergeSourceCat(cat);
                          } else {
                            db.categories.update(cat.id, { isArchived: true });
                          }
                        }}
                        className="p-1 text-faline-taupe hover:text-status-warning"
                      >
                        <Archive className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {tab === 'rules' && (
          <div className="space-y-2.5">
            <p className="text-xs text-faline-taupe">
              Regras aprendidas a partir das suas correções. Você pode editar a categoria, desativar
              temporariamente ou excluir qualquer regra.
            </p>
            {categorizationRules.length === 0 ? (
              <p className="rounded-xl border border-dashed border-faline-beige p-6 text-center text-xs text-faline-taupe">
                Nenhuma regra aprendida ainda. Ao recategorizar uma movimentação, você poderá criar
                regras automáticas para futuros lançamentos semelhantes.
              </p>
            ) : (
              <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
                {categorizationRules.map((rule) => (
                  <div
                    key={rule.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border border-border-soft bg-surface p-2.5 text-xs dark:border-zinc-700 dark:bg-zinc-800 ${
                      rule.isActive === false ? 'opacity-55' : ''
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium truncate">"{rule.pattern}"</p>
                      <select
                        value={rule.categoryId}
                        onChange={(e) =>
                          db.categorizationRules.update(rule.id, { categoryId: e.target.value })
                        }
                        className="mt-1 rounded-lg border border-border-soft bg-faline-cream/40 px-2 py-0.5 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
                      >
                        {categories
                          .filter((c) => !c.isArchived)
                          .map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        title={rule.isActive === false ? 'Ativar regra' : 'Desativar regra'}
                        onClick={() =>
                          db.categorizationRules.update(rule.id, {
                            isActive: rule.isActive === false,
                          })
                        }
                        className={`p-1.5 rounded-lg ${
                          rule.isActive === false ? 'text-faline-taupe' : 'text-status-success'
                        }`}
                      >
                        <Power className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        title="Excluir regra"
                        onClick={() => db.categorizationRules.delete(rule.id)}
                        className="p-1.5 text-faline-taupe hover:text-status-danger"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}
