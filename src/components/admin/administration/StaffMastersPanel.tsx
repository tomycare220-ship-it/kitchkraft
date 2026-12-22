import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Briefcase,
  Plus,
  Edit3,
  Power,
  ArrowUp,
  ArrowDown,
  X,
  Save,
  AlertCircle,
  CheckCircle2,
  ListPlus,
} from 'lucide-react';
import {
  DepartmentMasterItem,
  DesignationMasterItem,
  StaffCustomFieldDefinition,
  StaffCustomFieldType,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  STAFF_CUSTOM_FIELD_TYPES,
  STAFF_CUSTOM_FIELD_TYPE_LABELS,
} from '../../../utils/staffAdmin';

interface StaffMastersPanelProps {
  canManage: boolean;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
  /** Called when department/designation names change so the staff register refreshes. */
  onChanged: () => Promise<void>;
}

type MasterTab = 'departments' | 'designations' | 'custom-fields';

/**
 * Staff Master Data manager: Departments, Designations and Custom Staff Fields.
 * Departments/Designations are never hard-deleted — they are deactivated so
 * historical staff/attendance/payroll records remain intact.
 */
export const StaffMastersPanel: React.FC<StaffMastersPanelProps> = ({ canManage, onNotify, onChanged }) => {
  const [tab, setTab] = useState<MasterTab>('departments');
  const [loading, setLoading] = useState(true);
  const [departments, setDepartments] = useState<DepartmentMasterItem[]>([]);
  const [designations, setDesignations] = useState<DesignationMasterItem[]>([]);
  const [customFields, setCustomFields] = useState<StaffCustomFieldDefinition[]>([]);
  const [busy, setBusy] = useState(false);

  // Department editor state
  const [deptModalOpen, setDeptModalOpen] = useState(false);
  const [editingDept, setEditingDept] = useState<DepartmentMasterItem | null>(null);
  const [deptForm, setDeptForm] = useState({ name: '', description: '', active: true });
  const [deptError, setDeptError] = useState('');

  // Designation editor state
  const [desModalOpen, setDesModalOpen] = useState(false);
  const [editingDes, setEditingDes] = useState<DesignationMasterItem | null>(null);
  const [desForm, setDesForm] = useState({ name: '', department: '', level: '', active: true });
  const [desError, setDesError] = useState('');

  // Custom field editor state
  const [fieldModalOpen, setFieldModalOpen] = useState(false);
  const [editingField, setEditingField] = useState<StaffCustomFieldDefinition | null>(null);
  const [fieldForm, setFieldForm] = useState<{
    label: string;
    type: StaffCustomFieldType;
    optionsText: string;
    required: boolean;
    active: boolean;
  }>({ label: '', type: 'text', optionsText: '', required: false, active: true });
  const [fieldError, setFieldError] = useState('');

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, g, f] = await Promise.all([
        api.getAdminStaffDepartments(),
        api.getAdminStaffDesignations(),
        api.getAdminStaffCustomFields(),
      ]);
      setDepartments(d);
      setDesignations(g);
      setCustomFields(f);
    } catch (err: any) {
      onNotify(err?.message || 'Could not load staff master data.', 'error');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const activeDeptCount = useMemo(() => departments.filter((d) => d.active).length, [departments]);
  const activeDesCount = useMemo(() => designations.filter((d) => d.active).length, [designations]);
  const activeFieldCount = useMemo(() => customFields.filter((f) => f.active).length, [customFields]);

  // ---------- Departments ----------
  const openAddDept = () => {
    setEditingDept(null);
    setDeptForm({ name: '', description: '', active: true });
    setDeptError('');
    setDeptModalOpen(true);
  };
  const openEditDept = (d: DepartmentMasterItem) => {
    setEditingDept(d);
    setDeptForm({ name: d.name, description: d.description || '', active: d.active });
    setDeptError('');
    setDeptModalOpen(true);
  };
  const saveDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptForm.name.trim()) {
      setDeptError('Department name is required.');
      return;
    }
    setBusy(true);
    setDeptError('');
    try {
      const saved = await api.saveAdminStaffDepartment({
        id: editingDept?.id,
        name: deptForm.name,
        description: deptForm.description,
        active: deptForm.active,
      });
      onNotify(editingDept ? `Updated department "${saved.name}".` : `Added department "${saved.name}".`);
      setDeptModalOpen(false);
      await Promise.all([refreshAll(), onChanged()]);
    } catch (err: any) {
      setDeptError(err?.message || 'Could not save department.');
    } finally {
      setBusy(false);
    }
  };
  const deactivateDept = async (d: DepartmentMasterItem) => {
    setBusy(true);
    try {
      await api.deactivateAdminStaffDepartment(d.id);
      onNotify(`Deactivated department "${d.name}". Existing staff records keep this department.`);
      await refreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not deactivate department.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // ---------- Designations ----------
  const openAddDes = () => {
    setEditingDes(null);
    setDesForm({ name: '', department: '', level: '', active: true });
    setDesError('');
    setDesModalOpen(true);
  };
  const openEditDes = (d: DesignationMasterItem) => {
    setEditingDes(d);
    setDesForm({ name: d.name, department: d.department || '', level: d.level || '', active: d.active });
    setDesError('');
    setDesModalOpen(true);
  };
  const saveDes = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!desForm.name.trim()) {
      setDesError('Designation name is required.');
      return;
    }
    setBusy(true);
    setDesError('');
    try {
      const saved = await api.saveAdminStaffDesignation({
        id: editingDes?.id,
        name: desForm.name,
        department: desForm.department,
        level: desForm.level,
        active: desForm.active,
      });
      onNotify(editingDes ? `Updated designation "${saved.name}".` : `Added designation "${saved.name}".`);
      setDesModalOpen(false);
      await Promise.all([refreshAll(), onChanged()]);
    } catch (err: any) {
      setDesError(err?.message || 'Could not save designation.');
    } finally {
      setBusy(false);
    }
  };
  const deactivateDes = async (d: DesignationMasterItem) => {
    setBusy(true);
    try {
      await api.deactivateAdminStaffDesignation(d.id);
      onNotify(`Deactivated designation "${d.name}". Existing staff records keep this designation.`);
      await refreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not deactivate designation.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // ---------- Custom Fields ----------
  const openAddField = () => {
    setEditingField(null);
    setFieldForm({ label: '', type: 'text', optionsText: '', required: false, active: true });
    setFieldError('');
    setFieldModalOpen(true);
  };
  const openEditField = (f: StaffCustomFieldDefinition) => {
    setEditingField(f);
    setFieldForm({
      label: f.label,
      type: f.type,
      optionsText: (f.options || []).join(', '),
      required: Boolean(f.required),
      active: f.active,
    });
    setFieldError('');
    setFieldModalOpen(true);
  };
  const saveField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldForm.label.trim()) {
      setFieldError('Custom field label is required.');
      return;
    }
    const options = fieldForm.optionsText
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    if (fieldForm.type === 'dropdown' && options.length === 0) {
      setFieldError('Add at least one dropdown option (comma separated).');
      return;
    }
    setBusy(true);
    setFieldError('');
    try {
      const saved = await api.saveAdminStaffCustomField({
        id: editingField?.id,
        label: fieldForm.label,
        type: fieldForm.type,
        options: fieldForm.type === 'dropdown' ? options : undefined,
        required: fieldForm.required,
        active: fieldForm.active,
      });
      onNotify(editingField ? `Updated custom field "${saved.label}".` : `Created custom field "${saved.label}".`);
      setFieldModalOpen(false);
      await refreshAll();
    } catch (err: any) {
      setFieldError(err?.message || 'Could not save custom field.');
    } finally {
      setBusy(false);
    }
  };
  const toggleFieldActive = async (f: StaffCustomFieldDefinition) => {
    setBusy(true);
    try {
      await api.saveAdminStaffCustomField({ id: f.id, label: f.label, type: f.type, options: f.options, required: f.required, active: !f.active });
      onNotify(`${f.active ? 'Deactivated' : 'Activated'} custom field "${f.label}". Existing staff values are preserved.`);
      await refreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not update custom field.', 'error');
    } finally {
      setBusy(false);
    }
  };
  const deleteField = async (f: StaffCustomFieldDefinition) => {
    setBusy(true);
    try {
      const res = await api.deleteAdminStaffCustomField(f.id, true);
      onNotify(
        res.deleted
          ? `Deleted custom field "${f.label}".`
          : `Deactivated custom field "${f.label}" (values in use were preserved).`
      );
      await refreshAll();
    } catch (err: any) {
      onNotify(err?.message || 'Could not remove custom field.', 'error');
    } finally {
      setBusy(false);
    }
  };
  const moveField = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= customFields.length) return;
    const ordered = [...customFields];
    const [moved] = ordered.splice(index, 1);
    ordered.splice(target, 0, moved);
    setCustomFields(ordered);
    setBusy(true);
    try {
      const next = await api.reorderAdminStaffCustomFields(ordered.map((f) => f.id));
      setCustomFields(next);
      onNotify('Updated custom field order.');
    } catch (err: any) {
      onNotify(err?.message || 'Could not reorder custom fields.', 'error');
      await refreshAll();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { key: 'departments' as MasterTab, label: 'Departments', count: activeDeptCount, icon: Building2 },
            { key: 'designations' as MasterTab, label: 'Designations', count: activeDesCount, icon: Briefcase },
            { key: 'custom-fields' as MasterTab, label: 'Custom Staff Fields', count: activeFieldCount, icon: ListPlus },
          ]
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border cursor-pointer ${
                active
                  ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.5 rounded tabular-nums ${
                  active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                }`}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-lg py-10 text-center text-xs text-slate-500">
          Loading staff master data...
        </div>
      ) : tab === 'departments' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <div>
              <div className="text-sm font-bold text-[#0B2D5C]">Department Master</div>
              <div className="text-[11px] text-slate-500">
                Departments are deactivated instead of deleted so attendance & payroll history stays intact.
              </div>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={openAddDept}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#07834B] hover:bg-[#066c3e] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Department</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 font-semibold">Department Name</th>
                  <th className="py-2.5 px-3 font-semibold">Description</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold">Last Updated</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {departments.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{d.name}</td>
                    <td className="py-2.5 px-3 text-slate-600">{d.description || '-'}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          d.active
                            ? 'bg-emerald-50 text-[#07834B] border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {d.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-500">
                      {d.updatedAt ? new Date(d.updatedAt).toLocaleDateString('en-IN') : '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {canManage && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDept(d)}
                            title="Edit Department"
                            className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {d.active ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => deactivateDept(d)}
                              title="Deactivate Department"
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Power className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReactivateDept(d, onNotify, refreshAll)}
                              title="Reactivate Department"
                              className="p-1.5 text-[#07834B] hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : tab === 'designations' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <div>
              <div className="text-sm font-bold text-[#0B2D5C]">Designation Master</div>
              <div className="text-[11px] text-slate-500">
                Designations are deactivated instead of deleted so staff history stays intact.
              </div>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={openAddDes}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#07834B] hover:bg-[#066c3e] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Designation</span>
              </button>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-3 font-semibold">Designation Name</th>
                  <th className="py-2.5 px-3 font-semibold">Department</th>
                  <th className="py-2.5 px-3 font-semibold">Level</th>
                  <th className="py-2.5 px-3 font-semibold">Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {designations.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-semibold text-slate-900">{d.name}</td>
                    <td className="py-2.5 px-3 text-slate-600">{d.department || '-'}</td>
                    <td className="py-2.5 px-3 text-slate-600">{d.level || '-'}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                          d.active
                            ? 'bg-emerald-50 text-[#07834B] border-emerald-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                        }`}
                      >
                        {d.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {canManage && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditDes(d)}
                            title="Edit Designation"
                            className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {d.active ? (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => deactivateDes(d)}
                              title="Deactivate Designation"
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Power className="w-4 h-4" />
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleReactivateDes(d, onNotify, refreshAll)}
                              title="Reactivate Designation"
                              className="p-1.5 text-[#07834B] hover:bg-emerald-50 rounded cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
            <div>
              <div className="text-sm font-bold text-[#0B2D5C]">Custom Staff Fields</div>
              <div className="text-[11px] text-slate-500">
                Add, rename, reorder and deactivate extra fields on every Staff form. Existing staff data is never
                lost when fields are added or removed.
              </div>
            </div>
            {canManage && (
              <button
                type="button"
                onClick={openAddField}
                className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#07834B] hover:bg-[#066c3e] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add Custom Field</span>
              </button>
            )}
          </div>
          {customFields.length === 0 ? (
            <div className="py-12 px-6 text-center space-y-1.5">
              <p className="text-sm font-semibold text-slate-700">No custom staff fields defined yet.</p>
              <p className="text-xs text-slate-500">
                Create fields like &quot;Driving Licence Number&quot;, &quot;T-Shirt Size&quot; or &quot;Blood Group&quot; and
                they will appear on every Staff Add / Edit form.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-100 text-slate-700 text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3 font-semibold">Order</th>
                    <th className="py-2.5 px-3 font-semibold">Field Label</th>
                    <th className="py-2.5 px-3 font-semibold">Type</th>
                    <th className="py-2.5 px-3 font-semibold">Options</th>
                    <th className="py-2.5 px-3 font-semibold">Required</th>
                    <th className="py-2.5 px-3 font-semibold">Status</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-xs">
                  {customFields.map((f, index) => (
                    <tr key={f.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {canManage && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busy || index === 0}
                              onClick={() => moveField(index, -1)}
                              title="Move Up"
                              className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 rounded cursor-pointer"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy || index === customFields.length - 1}
                              onClick={() => moveField(index, 1)}
                              title="Move Down"
                              className="p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 rounded cursor-pointer"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{f.label}</td>
                      <td className="py-2.5 px-3 text-slate-700">{STAFF_CUSTOM_FIELD_TYPE_LABELS[f.type]}</td>
                      <td className="py-2.5 px-3 text-slate-600">{(f.options || []).join(', ') || '-'}</td>
                      <td className="py-2.5 px-3 text-slate-700">{f.required ? 'Yes' : 'No'}</td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold border ${
                            f.active
                              ? 'bg-emerald-50 text-[#07834B] border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          {f.active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        {canManage && (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditField(f)}
                              title="Edit Field"
                              className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => toggleFieldActive(f)}
                              title={f.active ? 'Deactivate Field' : 'Activate Field'}
                              className={`p-1.5 rounded cursor-pointer ${
                                f.active ? 'text-red-600 hover:bg-red-50' : 'text-[#07834B] hover:bg-emerald-50'
                              }`}
                            >
                              <Power className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => deleteField(f)}
                              title="Delete Field (if unused)"
                              className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Department Modal */}
      {deptModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={saveDept}
            className="bg-white rounded-lg border border-slate-200 w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <h3 className="text-sm font-bold">{editingDept ? 'Edit Department' : 'Add Department'}</h3>
              <button type="button" onClick={() => setDeptModalOpen(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {deptError && (
                <div className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{deptError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department Name *</label>
                <input
                  type="text"
                  value={deptForm.name}
                  onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={deptForm.description}
                  onChange={(e) => setDeptForm({ ...deptForm, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deptForm.active}
                  onChange={(e) => setDeptForm({ ...deptForm, active: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>Active (available for new staff)</span>
              </label>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeptModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#07834B] hover:bg-[#066c3e] disabled:opacity-50 rounded-md cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{busy ? 'Saving...' : editingDept ? 'Update Department' : 'Save Department'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Designation Modal */}
      {desModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={saveDes}
            className="bg-white rounded-lg border border-slate-200 w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <h3 className="text-sm font-bold">{editingDes ? 'Edit Designation' : 'Add Designation'}</h3>
              <button type="button" onClick={() => setDesModalOpen(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {desError && (
                <div className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{desError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Designation Name *</label>
                <input
                  type="text"
                  value={desForm.name}
                  onChange={(e) => setDesForm({ ...desForm, name: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Department (Optional)</label>
                <select
                  value={desForm.department}
                  onChange={(e) => setDesForm({ ...desForm, department: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  <option value="">— Not mapped —</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Level (Optional)</label>
                <input
                  type="text"
                  value={desForm.level}
                  onChange={(e) => setDesForm({ ...desForm, level: e.target.value })}
                  placeholder="e.g. Senior / Mid / Junior"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={desForm.active}
                  onChange={(e) => setDesForm({ ...desForm, active: e.target.checked })}
                  className="rounded border-slate-300"
                />
                <span>Active (available for new staff)</span>
              </label>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDesModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#07834B] hover:bg-[#066c3e] disabled:opacity-50 rounded-md cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{busy ? 'Saving...' : editingDes ? 'Update Designation' : 'Save Designation'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Custom Field Modal */}
      {fieldModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form
            onSubmit={saveField}
            className="bg-white rounded-lg border border-slate-200 w-full max-w-md shadow-xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <h3 className="text-sm font-bold">{editingField ? 'Edit Custom Field' : 'Add Custom Staff Field'}</h3>
              <button type="button" onClick={() => setFieldModalOpen(false)} className="p-1 hover:bg-white/10 rounded cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {fieldError && (
                <div className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{fieldError}</span>
                </div>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Field Label *</label>
                <input
                  type="text"
                  value={fieldForm.label}
                  onChange={(e) => setFieldForm({ ...fieldForm, label: e.target.value })}
                  placeholder="e.g. Blood Group"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Field Type *</label>
                <select
                  value={fieldForm.type}
                  onChange={(e) => setFieldForm({ ...fieldForm, type: e.target.value as StaffCustomFieldType })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                >
                  {STAFF_CUSTOM_FIELD_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {STAFF_CUSTOM_FIELD_TYPE_LABELS[t]}
                    </option>
                  ))}
                </select>
              </div>
              {fieldForm.type === 'dropdown' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Dropdown Options (comma separated) *
                  </label>
                  <input
                    type="text"
                    value={fieldForm.optionsText}
                    onChange={(e) => setFieldForm({ ...fieldForm, optionsText: e.target.value })}
                    placeholder="Option A, Option B, Option C"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              )}
              <div className="flex flex-wrap items-center gap-4">
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fieldForm.required}
                    onChange={(e) => setFieldForm({ ...fieldForm, required: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  <span>Required field</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={fieldForm.active}
                    onChange={(e) => setFieldForm({ ...fieldForm, active: e.target.checked })}
                    className="rounded border-slate-300"
                  />
                  <span>Active (visible on Staff forms)</span>
                </label>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFieldModalOpen(false)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#07834B] hover:bg-[#066c3e] disabled:opacity-50 rounded-md cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{busy ? 'Saving...' : editingField ? 'Update Field' : 'Save Field'}</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

async function handleReactivateDept(
  d: DepartmentMasterItem,
  onNotify: (msg: string, type?: 'success' | 'error') => void,
  refreshAll: () => Promise<void>
) {
  try {
    await api.saveAdminStaffDepartment({ id: d.id, name: d.name, description: d.description, active: true });
    onNotify(`Reactivated department "${d.name}".`);
    await refreshAll();
  } catch (err: any) {
    onNotify(err?.message || 'Could not reactivate department.', 'error');
  }
}

async function handleReactivateDes(
  d: DesignationMasterItem,
  onNotify: (msg: string, type?: 'success' | 'error') => void,
  refreshAll: () => Promise<void>
) {
  try {
    await api.saveAdminStaffDesignation({ id: d.id, name: d.name, department: d.department, level: d.level, active: true });
    onNotify(`Reactivated designation "${d.name}".`);
    await refreshAll();
  } catch (err: any) {
    onNotify(err?.message || 'Could not reactivate designation.', 'error');
  }
}
