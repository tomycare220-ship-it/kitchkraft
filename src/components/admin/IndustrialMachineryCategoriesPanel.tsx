import React, { useState } from 'react';
import {
  Plus,
  Edit2,
  Check,
  X,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Trash2,
  Layers,
  Loader2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { IndustrialMachineryCategoryRecord } from '../../types';
import { api } from '../../utils/api';

interface IndustrialMachineryCategoriesPanelProps {
  categories: IndustrialMachineryCategoryRecord[];
  onCategoriesUpdated: (nextCategories: IndustrialMachineryCategoryRecord[]) => void;
  onRefreshProducts: () => Promise<void>;
}

export const IndustrialMachineryCategoriesPanel: React.FC<
  IndustrialMachineryCategoriesPanelProps
> = ({ categories, onCategoriesUpdated, onRefreshProducts }) => {
  const [newName, setNewName] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [editingDescription, setEditingDescription] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const showToast = (msg: string, isErr = false) => {
    if (isErr) {
      setErrorMsg(msg);
      setSuccessMsg('');
    } else {
      setSuccessMsg(msg);
      setErrorMsg('');
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      showToast('Please enter a category name.', true);
      return;
    }
    setBusyId('create');
    try {
      const res = await api.createAdminIndustrialMachineryCategory({
        name: newName.trim(),
        description: newDescription.trim() || undefined,
        active: true,
      });
      onCategoriesUpdated(res.categories);
      setNewName('');
      setNewDescription('');
      showToast(`Category "${res.category.name}" added to public dropdown and search.`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to add category.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleStartEdit = (cat: IndustrialMachineryCategoryRecord) => {
    setEditingId(cat.id);
    setEditingName(cat.name);
    setEditingDescription(cat.description || '');
    setConfirmDeleteId(null);
  };

  const handleSaveEdit = async (cat: IndustrialMachineryCategoryRecord) => {
    if (!editingName.trim()) {
      showToast('Category name cannot be empty.', true);
      return;
    }
    setBusyId(cat.id);
    try {
      const res = await api.updateAdminIndustrialMachineryCategory(cat.id, {
        name: editingName.trim(),
        description: editingDescription.trim(),
        active: cat.active,
        displayOrder: cat.displayOrder,
      });
      onCategoriesUpdated(res.categories);
      if (res.reassignedProductsCount > 0) {
        await onRefreshProducts();
      }
      setEditingId(null);
      showToast(
        res.reassignedProductsCount > 0
          ? `Renamed to "${res.category.name}" and automatically updated ${res.reassignedProductsCount} assigned product(s).`
          : `Updated category "${res.category.name}".`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to update category.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleActive = async (cat: IndustrialMachineryCategoryRecord) => {
    setBusyId(cat.id);
    try {
      const res = await api.updateAdminIndustrialMachineryCategory(cat.id, {
        name: cat.name,
        description: cat.description,
        active: !cat.active,
        displayOrder: cat.displayOrder,
      });
      onCategoriesUpdated(res.categories);
      showToast(
        `Category "${res.category.name}" is now ${res.category.active ? 'Active' : 'Inactive'} on the public website.`
      );
    } catch (err: any) {
      showToast(err?.message || 'Failed to toggle category status.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleMove = async (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= categories.length) return;
    const reordered = [...categories];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    setBusyId(moved.id);
    try {
      const next = await api.reorderAdminIndustrialMachineryCategories(
        reordered.map((c) => c.id)
      );
      onCategoriesUpdated(next);
      showToast(`Updated display order for "${moved.name}".`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to reorder categories.', true);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (cat: IndustrialMachineryCategoryRecord) => {
    setBusyId(cat.id);
    try {
      const res = await api.deleteAdminIndustrialMachineryCategory(cat.id);
      onCategoriesUpdated(res.categories);
      setConfirmDeleteId(null);
      showToast(`Deleted empty category "${cat.name}".`);
    } catch (err: any) {
      showToast(err?.message || 'Failed to delete category.', true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5 text-xs" data-testid="industrial-categories-admin-panel">
      {/* Add Category Card */}
      <form
        onSubmit={handleAddCategory}
        className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
      >
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#0B2D5C]" />
          <h3 className="text-sm font-extrabold text-slate-900">
            Add Industrial Machinery Category
          </h3>
        </div>
        <p className="text-[11px] text-slate-500">
          Categories added, renamed, reordered, or toggled here update the public Industrial Machinery dropdown and server-side search immediately.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <input
            type="text"
            data-testid="new-machinery-category-name"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Category Name (e.g. Spice & Masala Processing)"
            className="md:col-span-5 px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs font-semibold focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]/20"
          />
          <input
            type="text"
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="Optional short description..."
            className="md:col-span-5 px-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-xs focus:bg-white focus:outline-hidden focus:ring-2 focus:ring-[#0B2D5C]/20"
          />
          <button
            type="submit"
            data-testid="add-machinery-category-btn"
            disabled={busyId === 'create'}
            className="md:col-span-2 px-4 py-2.5 rounded-xl bg-[#07834B] hover:bg-[#066d3e] text-white font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {busyId === 'create' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            <span>Add Category</span>
          </button>
        </div>
      </form>

      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Categories Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <span className="font-extrabold text-slate-900">
            Managed Machinery Categories ({categories.length})
          </span>
          <span className="text-[11px] text-slate-500">
            Active categories appear in public dropdown in this exact order
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead className="bg-slate-50/70 border-b border-slate-200 text-[10px] font-bold uppercase text-slate-500">
              <tr>
                <th className="py-3 px-4 w-20">Order</th>
                <th className="py-3 px-4">Category Name &amp; Description</th>
                <th className="py-3 px-4 text-center">Live Products</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {categories.map((cat, idx) => {
                const isEditing = editingId === cat.id;
                const isBusy = busyId === cat.id;

                return (
                  <tr
                    key={cat.id}
                    className={`hover:bg-slate-50/70 ${!cat.active ? 'opacity-65 bg-slate-50/40' : ''}`}
                  >
                    <td className="py-3 px-4">
                      <div className="inline-flex items-center gap-1">
                        <span className="font-mono font-bold text-slate-600 w-5">
                          #{cat.displayOrder}
                        </span>
                        <button
                          type="button"
                          disabled={idx === 0 || isBusy}
                          onClick={() => void handleMove(idx, -1)}
                          title="Move Up"
                          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === categories.length - 1 || isBusy}
                          onClick={() => void handleMove(idx, 1)}
                          title="Move Down"
                          className="p-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                      </div>
                    </td>

                    <td className="py-3 px-4">
                      {isEditing ? (
                        <div className="space-y-1.5 max-w-md">
                          <input
                            type="text"
                            value={editingName}
                            onChange={(e) => setEditingName(e.target.value)}
                            className="w-full px-2.5 py-1.5 border border-[#0B2D5C] rounded-lg font-bold text-slate-900 bg-white"
                          />
                          <input
                            type="text"
                            value={editingDescription}
                            onChange={(e) => setEditingDescription(e.target.value)}
                            placeholder="Optional description"
                            className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-[11px] bg-white"
                          />
                        </div>
                      ) : (
                        <div>
                          <div className="font-bold text-slate-900">{cat.name}</div>
                          {cat.description && (
                            <div className="text-[11px] text-slate-500 mt-0.5">
                              {cat.description}
                            </div>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-4 text-center">
                      <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-md bg-blue-50 text-[#0B2D5C] font-extrabold">
                        {cat.productCount ?? 0}
                      </span>
                    </td>

                    <td className="py-3 px-4 text-center">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleToggleActive(cat)}
                        className={`px-2.5 py-1 rounded-lg font-bold inline-flex items-center gap-1 cursor-pointer border ${
                          cat.active
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {cat.active ? (
                          <>
                            <Eye className="w-3.5 h-3.5" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <EyeOff className="w-3.5 h-3.5" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </td>

                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleSaveEdit(cat)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#07834B] text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Save</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Cancel</span>
                          </button>
                        </div>
                      ) : confirmDeleteId === cat.id ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handleDelete(cat)}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white font-bold cursor-pointer"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-slate-700 font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(cat)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Rename</span>
                          </button>
                          {(cat.productCount ?? 0) === 0 && (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(cat.id)}
                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600 cursor-pointer"
                              title="Delete empty category"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
