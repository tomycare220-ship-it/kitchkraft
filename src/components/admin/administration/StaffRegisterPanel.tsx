import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  UserPlus,
  Search,
  Edit3,
  Eye,
  UserX,
  UserCheck,
  History,
  Upload,
  FileText,
  X,
  Save,
  ShieldCheck,
  AlertCircle,
  CheckCircle2,
  Trash2,
  RotateCcw,
  Database,
  Layers,
} from 'lucide-react';
import {
  AuditLog,
  DesignationMasterItem,
  StaffCustomFieldDefinition,
  StaffCustomFieldValue,
  StaffDocument,
  StaffEmployeeType,
  StaffGender,
  StaffMember,
  StaffSelfPermission,
  StaffStatus,
  StaffWorkLocation,
} from '../../../types';
import { api } from '../../../utils/api';
import {
  DEFAULT_ADMINISTRATION_SETTINGS,
  STAFF_CATEGORIES,
  STAFF_DEPARTMENTS,
  STAFF_DOCUMENT_TYPES,
  STAFF_EMPLOYEE_TYPES,
  STAFF_GENDERS,
  STAFF_SALARY_TYPES,
  STAFF_SELF_PERMISSIONS,
  STAFF_STATUSES,
  STAFF_WORK_LOCATIONS,
  WEEKLY_OFF_DAYS,
  formatInrAmount,
} from '../../../utils/staffAdmin';
import { StaffRecycleBinPanel } from './StaffRecycleBinPanel';
import { StaffMastersPanel } from './StaffMastersPanel';

interface StaffRegisterPanelProps {
  staffList: StaffMember[];
  canManage: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

const EMPTY_FORM: Partial<StaffMember> & { password?: string } = {
  fullName: '',
  photoUrl: '',
  fatherName: '',
  mobile: '',
  alternateMobile: '',
  email: '',
  address: '',
  joiningDate: new Date().toISOString().slice(0, 10),
  department: STAFF_DEPARTMENTS[0],
  designation: '',
  staffCategory: 'Website / IT Staff',
  workLocation: 'Website / Online Work',
  monthlySalary: 0,
  dailyWage: 0,
  hourlyRate: 0,
  salaryType: 'Monthly',
  weeklyOff: 'Sunday',
  reportingManager: '',
  loginUsername: '',
  loginAccessEnabled: false,
  websiteLoginOverride: false,
  password: '',
  selfPermissions: [...DEFAULT_ADMINISTRATION_SETTINGS.defaultStaffSelfPermissions],
  assignedWorkNotes: '',
  status: 'Active',
  documents: [],
  remarks: '',
  dateOfBirth: '',
  gender: undefined,
  permanentAddress: '',
  emergencyContactName: '',
  emergencyContactMobile: '',
  idDocumentType: '',
  idDocumentNumber: '',
  employeeType: 'Permanent',
  shift: '',
  workingHours: '',
  allowances: 0,
  deductions: 0,
  overtimeRules: '',
  reportingManagerId: '',
  customFieldValues: [],
};

export const StaffRegisterPanel: React.FC<StaffRegisterPanelProps> = ({
  staffList,
  canManage,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [deptFilter, setDeptFilter] = useState<string>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'code' | 'name' | 'joining' | 'salary'>('code');

  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [formData, setFormData] = useState<Partial<StaffMember> & { password?: string }>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<StaffDocument['docType']>('ID Proof');

  const [viewProfileStaff, setViewProfileStaff] = useState<StaffMember | null>(null);
  const [historyStaff, setHistoryStaff] = useState<StaffMember | null>(null);
  const [historyLogs, setHistoryLogs] = useState<AuditLog[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [statusConfirmTarget, setStatusConfirmTarget] = useState<{
    staff: StaffMember;
    nextStatus: StaffStatus;
  } | null>(null);
  const [statusSubmitting, setStatusSubmitting] = useState(false);

  // Staff Register views: active register / recycle bin / masters (dept, designation, custom fields)
  const [registerTab, setRegisterTab] = useState<'register' | 'trash' | 'masters'>('register');
  const [designationsMaster, setDesignationsMaster] = useState<DesignationMasterItem[]>([]);
  const [customFields, setCustomFields] = useState<StaffCustomFieldDefinition[]>([]);
  const [deleteConfirmStaff, setDeleteConfirmStaff] = useState<StaffMember | null>(null);
  const [deletingStaff, setDeletingStaff] = useState(false);
  const [uploadingCustomFileId, setUploadingCustomFileId] = useState<string | null>(null);

  const refreshMasterData = useCallback(async () => {
    try {
      const [designations, fields] = await Promise.all([
        api.getAdminStaffDesignations().catch(() => [] as DesignationMasterItem[]),
        api.getAdminStaffCustomFields().catch(() => [] as StaffCustomFieldDefinition[]),
      ]);
      setDesignationsMaster(designations);
      setCustomFields(fields);
    } catch {
      // Non-fatal: fall back to legacy free-text designations
    }
  }, []);

  useEffect(() => {
    refreshMasterData();
  }, [refreshMasterData]);

  const activeCustomFields = useMemo(() => customFields.filter((f) => f.active), [customFields]);

  const departments = useMemo(() => {
    const set = new Set<string>(STAFF_DEPARTMENTS);
    staffList.forEach((s) => s.department && set.add(s.department));
    return Array.from(set);
  }, [staffList]);

  const designationOptions = useMemo(() => {
    const set = new Set<string>();
    designationsMaster.filter((d) => d.active).forEach((d) => set.add(d.name));
    if (formData.designation) set.add(formData.designation);
    staffList.forEach((s) => s.designation && set.add(s.designation));
    return Array.from(set);
  }, [designationsMaster, staffList, formData.designation]);

  const filteredStaff = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = staffList.filter((s) => {
      if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
      if (deptFilter !== 'ALL' && s.department !== deptFilter) return false;
      if (locationFilter !== 'ALL' && s.workLocation !== locationFilter) return false;
      if (!q) return true;
      return (
        s.employeeCode.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.mobile.toLowerCase().includes(q) ||
        (s.email || '').toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q) ||
        s.designation.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName);
      if (sortBy === 'joining') return (b.joiningDate || '').localeCompare(a.joiningDate || '');
      if (sortBy === 'salary') return (b.monthlySalary || b.dailyWage) - (a.monthlySalary || a.dailyWage);
      return a.employeeCode.localeCompare(b.employeeCode);
    });
  }, [staffList, search, statusFilter, deptFilter, locationFilter, sortBy]);

  const stats = useMemo(() => {
    const active = staffList.filter((s) => s.status === 'Active').length;
    const inactive = staffList.filter((s) => s.status !== 'Active').length;
    const webLoginEnabled = staffList.filter((s) => s.status === 'Active' && s.loginAccessEnabled).length;
    return { total: staffList.length, active, inactive, webLoginEnabled };
  }, [staffList]);

  const openAddModal = () => {
    setEditingStaff(null);
    setFormData({ ...EMPTY_FORM, joiningDate: new Date().toISOString().slice(0, 10), documents: [] });
    setFormError('');
    setIsFormOpen(true);
  };

  const openEditModal = (staff: StaffMember) => {
    setEditingStaff(staff);
    setFormData({
      ...EMPTY_FORM,
      ...staff,
      password: '',
      documents: [...(staff.documents || [])],
      selfPermissions: [...(staff.selfPermissions || [])],
      customFieldValues: [...(staff.customFieldValues || [])],
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const setCustomFieldValue = (fieldId: string, value: StaffCustomFieldValue['value'], extra?: { fileName?: string; url?: string }) => {
    setFormData((prev) => {
      const current = [...(prev.customFieldValues || [])];
      const idx = current.findIndex((v) => v.fieldId === fieldId);
      if (idx >= 0) {
        current[idx] = { ...current[idx], value, ...(extra ? extra : {}) };
      } else {
        current.push({ fieldId, value, ...(extra ? extra : {}) });
      }
      return { ...prev, customFieldValues: current };
    });
  };

  const getCustomFieldValue = (fieldId: string): StaffCustomFieldValue | undefined =>
    (formData.customFieldValues || []).find((v) => v.fieldId === fieldId);

  const handleCustomFileUpload = async (field: StaffCustomFieldDefinition, file: File) => {
    setUploadingCustomFileId(field.id);
    setFormError('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      const uploaded = await api.uploadStaffMedia({
        fileName: file.name,
        dataBase64: base64,
        kind: 'document',
      });
      setCustomFieldValue(field.id, uploaded.url, { fileName: uploaded.fileName, url: uploaded.url });
    } catch (err: any) {
      setFormError(err?.message || 'File upload failed.');
    } finally {
      setUploadingCustomFileId(null);
    }
  };

  const handleDeleteStaff = async () => {
    if (!deleteConfirmStaff) return;
    setDeletingStaff(true);
    try {
      await api.deleteAdminStaff(deleteConfirmStaff.id);
      onNotify(
        `Moved ${deleteConfirmStaff.employeeCode} (${deleteConfirmStaff.fullName}) to Recycle Bin. History preserved — restore any time.`
      );
      setDeleteConfirmStaff(null);
      await onRefresh();
    } catch (err: any) {
      onNotify(err?.message || 'Could not move staff to recycle bin.', 'error');
    } finally {
      setDeletingStaff(false);
    }
  };

  const openHistoryModal = async (staff: StaffMember) => {
    setHistoryStaff(staff);
    setLoadingHistory(true);
    try {
      const logs = await api.getAdministrationAuditLogs(staff.id);
      setHistoryLogs(logs);
    } catch {
      setHistoryLogs([]);
    } finally {
      setLoadingHistory(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setFormError('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read file'));
        reader.readAsDataURL(file);
      });
      const uploaded = await api.uploadStaffMedia({
        fileName: file.name,
        dataBase64: base64,
        kind: 'photo',
      });
      setFormData((prev) => ({ ...prev, photoUrl: uploaded.url }));
    } catch (err: any) {
      setFormError(err?.message || 'Photo upload failed.');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleDocumentUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingDoc(true);
    setFormError('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Could not read document'));
        reader.readAsDataURL(file);
      });
      const uploaded = await api.uploadStaffMedia({
        fileName: file.name,
        dataBase64: base64,
        kind: 'document',
      });
      const newDoc: StaffDocument = {
        id: `sdoc-${Date.now()}`,
        title: docTitle.trim() || file.name,
        docType,
        fileName: uploaded.fileName,
        url: uploaded.url,
        mimeType: uploaded.mimeType,
        sizeBytes: uploaded.sizeBytes,
        uploadedAt: new Date().toISOString(),
        uploadedBy: 'Super Admin',
      };
      setFormData((prev) => ({
        ...prev,
        documents: [...(prev.documents || []), newDoc],
      }));
      setDocTitle('');
    } catch (err: any) {
      setFormError(err?.message || 'Document upload failed.');
    } finally {
      setUploadingDoc(false);
      e.target.value = '';
    }
  };

  const toggleSelfPermission = (perm: StaffSelfPermission) => {
    setFormData((prev) => {
      const current = new Set(prev.selfPermissions || []);
      if (current.has(perm)) current.delete(perm);
      else current.add(perm);
      return { ...prev, selfPermissions: Array.from(current) };
    });
  };

  const handleWorkLocationSelect = (loc: StaffWorkLocation) => {
    setFormData((prev) => {
      const movedAway = loc !== 'Website / Online Work';
      return {
        ...prev,
        workLocation: loc,
        loginAccessEnabled: movedAway && !prev.websiteLoginOverride ? false : prev.loginAccessEnabled,
      };
    });
  };

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!String(formData.fullName || '').trim()) {
      setFormError('Employee Full Name is required.');
      return;
    }
    if (String(formData.mobile || '').replace(/\D/g, '').length < 10) {
      setFormError('Valid 10-digit Mobile Number is required.');
      return;
    }
    if (!String(formData.designation || '').trim()) {
      setFormError('Designation is required.');
      return;
    }
    // Validate required custom fields
    for (const field of activeCustomFields) {
      if (!field.required) continue;
      const val = getCustomFieldValue(field.id)?.value;
      const empty =
        val === undefined ||
        val === null ||
        val === '' ||
        (field.type === 'checkbox' && val === false) ||
        (field.type === 'number' && Number.isNaN(Number(val)));
      if (empty) {
        setFormError(`Custom field "${field.label}" is required.`);
        return;
      }
    }

    setSaving(true);
    try {
      if (editingStaff) {
        const res = await api.updateAdminStaff(editingStaff.id, formData);
        await onRefresh();
        setIsFormOpen(false);
        onNotify(
          res.accessAutoRevoked
            ? `Saved changes for ${res.staff.employeeCode}. Website Login access was automatically revoked due to work location transfer.`
            : `Saved changes for ${res.staff.employeeCode} (${res.staff.fullName}).`
        );
      } else {
        const created = await api.createAdminStaff(formData);
        await onRefresh();
        setIsFormOpen(false);
        onNotify(`Added staff ${created.employeeCode} — ${created.fullName} to Staff Register.`);
      }
    } catch (err: any) {
      setFormError(err?.message || 'Failed to save staff record.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmStatusChange = async () => {
    if (!statusConfirmTarget) return;
    setStatusSubmitting(true);
    try {
      const updated = await api.setAdminStaffStatus(
        statusConfirmTarget.staff.id,
        statusConfirmTarget.nextStatus
      );
      await onRefresh();
      onNotify(`Staff ${updated.employeeCode} marked as ${updated.status}.`);
      setStatusConfirmTarget(null);
    } catch (err: any) {
      onNotify(err?.message || 'Could not update staff status.', 'error');
    } finally {
      setStatusSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Staff Register Sub-Navigation: Register / Recycle Bin / Masters */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setRegisterTab('register')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border cursor-pointer ${
            registerTab === 'register'
              ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Staff Register</span>
        </button>
        <button
          type="button"
          onClick={() => setRegisterTab('trash')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border cursor-pointer ${
            registerTab === 'trash'
              ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          <RotateCcw className="w-4 h-4" />
          <span>Recycle Bin</span>
        </button>
        <button
          type="button"
          onClick={() => setRegisterTab('masters')}
          className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold border cursor-pointer ${
            registerTab === 'masters'
              ? 'bg-[#0B2D5C] text-white border-[#0B2D5C]'
              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Database className="w-4 h-4" />
          <span>Departments, Designations & Custom Fields</span>
        </button>
      </div>

      {registerTab === 'trash' ? (
        <StaffRecycleBinPanel canManage={canManage} onNotify={onNotify} onChanged={onRefresh} />
      ) : registerTab === 'masters' ? (
        <StaffMastersPanel
          canManage={canManage}
          onNotify={onNotify}
          onChanged={async () => {
            await refreshMasterData();
            await onRefresh();
          }}
        />
      ) : (
        <>
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Total Staff</div>
          <div className="text-2xl font-bold text-[#0B2D5C] tabular-nums mt-1">{stats.total}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Active Staff</div>
          <div className="text-2xl font-bold text-[#07834B] tabular-nums mt-1">{stats.active}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Inactive / On Leave</div>
          <div className="text-2xl font-bold text-slate-700 tabular-nums mt-1">{stats.inactive}</div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Website Login Enabled</div>
          <div className="text-2xl font-bold text-[#0B2D5C] tabular-nums mt-1">{stats.webLoginEnabled}</div>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Employee ID, Name, Mobile, Department..."
              className="w-full pl-9 pr-3 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-[#0B2D5C]"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="ALL">All Statuses</option>
            {STAFF_STATUSES.map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="ALL">All Departments</option>
            {departments.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <select
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="ALL">All Work Locations</option>
            {STAFF_WORK_LOCATIONS.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-700"
          >
            <option value="code">Sort: Employee ID</option>
            <option value="name">Sort: Full Name</option>
            <option value="joining">Sort: Joining Date</option>
            <option value="salary">Sort: Salary</option>
          </select>
        </div>

        {canManage && (
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#07834B] hover:bg-[#066c3e] text-white text-sm font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Add New Staff</span>
          </button>
        )}
      </div>

      {/* Staff Master Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredStaff.length === 0 ? (
          <div className="py-14 px-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-700">
              {staffList.length === 0
                ? 'No employees registered in the Staff Register yet.'
                : 'No staff records match your current search or filter criteria.'}
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Add employees with their department, work location, salary structure, and Website Login permissions to begin tracking attendance and payroll.
            </p>
            {canManage && staffList.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-2 px-4 py-2 bg-[#0B2D5C] text-white text-xs font-semibold rounded-md cursor-pointer"
              >
                <UserPlus className="w-4 h-4" />
                Add First Employee
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                  <th className="py-3 px-3 font-semibold">Employee ID</th>
                  <th className="py-3 px-3 font-semibold">Employee</th>
                  <th className="py-3 px-3 font-semibold">Department / Role</th>
                  <th className="py-3 px-3 font-semibold">Work Location</th>
                  <th className="py-3 px-3 font-semibold text-right">Salary / Wage</th>
                  <th className="py-3 px-3 font-semibold">Website Login</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filteredStaff.map((staff) => (
                  <tr key={staff.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0B2D5C] whitespace-nowrap">
                      {staff.employeeCode}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2.5">
                        {staff.photoUrl ? (
                          <img
                            src={staff.photoUrl}
                            alt={staff.fullName}
                            className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-bold text-[#0B2D5C] shrink-0">
                            {staff.fullName.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">{staff.fullName}</div>
                          <div className="text-[11px] text-slate-500 font-mono tabular-nums">{staff.mobile}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800">{staff.department}</div>
                      <div className="text-[11px] text-slate-500">{staff.designation}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-medium text-slate-800">{staff.workLocation}</div>
                      <div className="text-[11px] text-slate-500">{staff.staffCategory}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                      {staff.salaryType === 'Monthly' ? (
                        <>
                          <div className="font-semibold text-slate-900">₹{formatInrAmount(staff.monthlySalary)}</div>
                          <div className="text-[10px] text-slate-500">Monthly</div>
                        </>
                      ) : staff.salaryType === 'Daily' ? (
                        <>
                          <div className="font-semibold text-slate-900">₹{formatInrAmount(staff.dailyWage)}/day</div>
                          <div className="text-[10px] text-slate-500">Daily Wage</div>
                        </>
                      ) : (
                        <>
                          <div className="font-semibold text-slate-900">₹{formatInrAmount(staff.hourlyRate || 0)}/hr</div>
                          <div className="text-[10px] text-slate-500">Hourly</div>
                        </>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`text-[11px] font-semibold ${
                          staff.loginAccessEnabled ? 'text-[#07834B]' : 'text-slate-500'
                        }`}
                      >
                        {staff.loginAccessEnabled ? 'Enabled' : 'Disabled'}
                      </span>
                      {staff.loginUsername && (
                        <div className="text-[10px] font-mono text-slate-400">{staff.loginUsername}</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[11px] font-semibold ${
                          staff.status === 'Active'
                            ? 'bg-emerald-50 text-[#07834B] border border-emerald-200'
                            : staff.status === 'On Leave'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : 'bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        {staff.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setViewProfileStaff(staff)}
                          title="View Profile"
                          className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <button
                            type="button"
                            onClick={() => openEditModal(staff)}
                            title="Edit Staff"
                            className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openHistoryModal(staff)}
                          title="Staff Audit History"
                          className="p-1.5 text-slate-600 hover:text-[#0B2D5C] hover:bg-slate-100 rounded cursor-pointer"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        {canManage && (
                          <>
                            <button
                              type="button"
                              onClick={() =>
                                setStatusConfirmTarget({
                                  staff,
                                  nextStatus: staff.status === 'Active' ? 'Inactive' : 'Active',
                                })
                              }
                              title={staff.status === 'Active' ? 'Deactivate Staff' : 'Activate Staff'}
                              className={`p-1.5 rounded cursor-pointer ${
                                staff.status === 'Active'
                                  ? 'text-red-600 hover:bg-red-50'
                                  : 'text-[#07834B] hover:bg-emerald-50'
                              }`}
                            >
                              {staff.status === 'Active' ? (
                                <UserX className="w-4 h-4" />
                              ) : (
                                <UserCheck className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmStaff(staff)}
                              title="Move to Recycle Bin"
                              className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add / Edit Staff Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-4xl max-h-[92vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white rounded-t-lg">
              <div>
                <h3 className="text-base font-bold">
                  {editingStaff
                    ? `Edit Staff — ${editingStaff.employeeCode}`
                    : 'Register New Employee (Staff Master)'}
                </h3>
                <p className="text-xs text-slate-300">
                  {editingStaff
                    ? 'Update existing employee record. Employee ID remains immutable.'
                    : 'A unique Employee ID (KK-EMP-XXXX) will be automatically assigned upon save.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveStaff} className="overflow-y-auto p-5 space-y-5 flex-1">
              {formError && (
                <div className="flex items-start gap-2 p-3 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              {/* Section 1: Personal & Contact */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
                  1. Personal & Contact Details
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Employee Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={formData.fullName || ''}
                      onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Father&apos;s Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={formData.fatherName || ''}
                      onChange={(e) => setFormData({ ...formData, fatherName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Employee Photo (Optional)
                    </label>
                    <div className="flex items-center gap-2">
                      {formData.photoUrl && (
                        <img
                          src={formData.photoUrl}
                          alt="Preview"
                          className="w-9 h-9 rounded-full object-cover border border-slate-200"
                        />
                      )}
                      <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingPhoto ? 'Uploading...' : 'Upload Photo'}</span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handlePhotoUpload}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Mobile Number *</label>
                    <input
                      type="text"
                      required
                      value={formData.mobile || ''}
                      onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                      placeholder="10-digit mobile"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Alternate Mobile
                    </label>
                    <input
                      type="text"
                      value={formData.alternateMobile || ''}
                      onChange={(e) => setFormData({ ...formData, alternateMobile: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                    <input
                      type="email"
                      value={formData.email || ''}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Present Address</label>
                    <input
                      type="text"
                      value={formData.address || ''}
                      onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Permanent Address</label>
                    <input
                      type="text"
                      value={formData.permanentAddress || ''}
                      onChange={(e) => setFormData({ ...formData, permanentAddress: e.target.value })}
                      placeholder="Leave blank if same as Present Address"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      value={formData.dateOfBirth || ''}
                      onChange={(e) => setFormData({ ...formData, dateOfBirth: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Gender</label>
                    <select
                      value={formData.gender || ''}
                      onChange={(e) => setFormData({ ...formData, gender: (e.target.value || undefined) as StaffGender | undefined })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select Gender</option>
                      {STAFF_GENDERS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact Name</label>
                    <input
                      type="text"
                      value={formData.emergencyContactName || ''}
                      onChange={(e) => setFormData({ ...formData, emergencyContactName: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Emergency Contact Mobile</label>
                    <input
                      type="text"
                      value={formData.emergencyContactMobile || ''}
                      onChange={(e) => setFormData({ ...formData, emergencyContactMobile: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Identity Document Type</label>
                    <select
                      value={formData.idDocumentType || ''}
                      onChange={(e) => setFormData({ ...formData, idDocumentType: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select ID Type</option>
                      <option value="Aadhaar Card">Aadhaar Card</option>
                      <option value="PAN Card">PAN Card</option>
                      <option value="Voter ID">Voter ID</option>
                      <option value="Driving Licence">Driving Licence</option>
                      <option value="Passport">Passport</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Identity Document Number</label>
                    <input
                      type="text"
                      value={formData.idDocumentNumber || ''}
                      onChange={(e) => setFormData({ ...formData, idDocumentNumber: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Section 2: Employment & Work Location */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
                  2. Employment, Department & Work Location
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Joining Date *</label>
                    <input
                      type="date"
                      required
                      value={formData.joiningDate || ''}
                      onChange={(e) => setFormData({ ...formData, joiningDate: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Department *</label>
                    <select
                      value={formData.department || STAFF_DEPARTMENTS[0]}
                      onChange={(e) => setFormData({ ...formData, department: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {departments.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Designation *</label>
                    <select
                      required
                      value={formData.designation || ''}
                      onChange={(e) => setFormData({ ...formData, designation: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select Designation</option>
                      {designationOptions.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Employee Type</label>
                    <select
                      value={formData.employeeType || 'Permanent'}
                      onChange={(e) => setFormData({ ...formData, employeeType: e.target.value as StaffEmployeeType })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {STAFF_EMPLOYEE_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Shift</label>
                    <input
                      type="text"
                      value={formData.shift || ''}
                      onChange={(e) => setFormData({ ...formData, shift: e.target.value })}
                      placeholder="e.g. Day Shift (9:00 AM - 6:00 PM)"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Working Hours</label>
                    <input
                      type="text"
                      value={formData.workingHours || ''}
                      onChange={(e) => setFormData({ ...formData, workingHours: e.target.value })}
                      placeholder="e.g. 9:00 AM - 6:00 PM"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Staff Category *</label>
                    <select
                      value={formData.staffCategory || 'Website / IT Staff'}
                      onChange={(e) => setFormData({ ...formData, staffCategory: e.target.value as any })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {STAFF_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Work Location *</label>
                    <select
                      value={formData.workLocation || 'Website / Online Work'}
                      onChange={(e) => handleWorkLocationSelect(e.target.value as StaffWorkLocation)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {STAFF_WORK_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Reporting Manager</label>
                    <input
                      type="text"
                      list="staff-reporting-manager-options"
                      value={formData.reportingManager || ''}
                      onChange={(e) => setFormData({ ...formData, reportingManager: e.target.value })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                    <datalist id="staff-reporting-manager-options">
                      {staffList
                        .filter((s) => s.id !== editingStaff?.id)
                        .map((s) => (
                          <option key={s.id} value={s.fullName}>
                            {s.employeeCode} — {s.designation}
                          </option>
                        ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Weekly Off</label>
                    <select
                      value={formData.weeklyOff || 'Sunday'}
                      onChange={(e) => setFormData({ ...formData, weeklyOff: e.target.value as any })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {WEEKLY_OFF_DAYS.map((day) => (
                        <option key={day} value={day}>
                          {day}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Staff Status</label>
                    <select
                      value={formData.status || 'Active'}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value as StaffStatus })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {STAFF_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* Section 3: Salary & Payroll */}
              <div className="space-y-3">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
                  3. Compensation & Salary Structure
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Salary Type *</label>
                    <select
                      value={formData.salaryType || 'Monthly'}
                      onChange={(e) => setFormData({ ...formData, salaryType: e.target.value as any })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    >
                      {STAFF_SALARY_TYPES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Salary (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={formData.monthlySalary ?? 0}
                      onChange={(e) => setFormData({ ...formData, monthlySalary: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Daily Wage (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={formData.dailyWage ?? 0}
                      onChange={(e) => setFormData({ ...formData, dailyWage: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Hourly Rate (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={formData.hourlyRate ?? 0}
                      onChange={(e) => setFormData({ ...formData, hourlyRate: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Allowances (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={formData.allowances ?? 0}
                      onChange={(e) => setFormData({ ...formData, allowances: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Deductions (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      value={formData.deductions ?? 0}
                      onChange={(e) => setFormData({ ...formData, deductions: Number(e.target.value) })}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono tabular-nums"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Overtime Rules</label>
                    <input
                      type="text"
                      value={formData.overtimeRules || ''}
                      onChange={(e) => setFormData({ ...formData, overtimeRules: e.target.value })}
                      placeholder="e.g. Approved OT after 6:00 PM; 9 OT hours = 1 OT Day"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              </div>

              {/* Section 3B: Custom Staff Fields (Super Admin defined) */}
              {activeCustomFields.length > 0 && (
                <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
                    3B. Additional Custom Fields
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {activeCustomFields.map((field) => {
                      const current = getCustomFieldValue(field.id);
                      return (
                        <div key={field.id} className={field.type === 'longtext' ? 'md:col-span-3' : ''}>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {field.label}
                            {field.required ? ' *' : ''}
                          </label>
                          {field.type === 'text' && (
                            <input
                              type="text"
                              value={String(current?.value ?? '')}
                              onChange={(e) => setCustomFieldValue(field.id, e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                            />
                          )}
                          {field.type === 'number' && (
                            <input
                              type="number"
                              value={current?.value === undefined || current?.value === null ? '' : String(current.value)}
                              onChange={(e) => setCustomFieldValue(field.id, e.target.value === '' ? '' : Number(e.target.value))}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white font-mono tabular-nums"
                            />
                          )}
                          {field.type === 'date' && (
                            <input
                              type="date"
                              value={String(current?.value ?? '')}
                              onChange={(e) => setCustomFieldValue(field.id, e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                            />
                          )}
                          {field.type === 'dropdown' && (
                            <select
                              value={String(current?.value ?? '')}
                              onChange={(e) => setCustomFieldValue(field.id, e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                            >
                              <option value="">Select</option>
                              {(field.options || []).map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          )}
                          {field.type === 'checkbox' && (
                            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 pt-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(current?.value)}
                                onChange={(e) => setCustomFieldValue(field.id, e.target.checked)}
                                className="rounded border-slate-300"
                              />
                              <span>{field.label}</span>
                            </label>
                          )}
                          {field.type === 'longtext' && (
                            <textarea
                              rows={2}
                              value={String(current?.value ?? '')}
                              onChange={(e) => setCustomFieldValue(field.id, e.target.value)}
                              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                            />
                          )}
                          {field.type === 'file' && (
                            <div className="flex items-center gap-2">
                              {current?.url && (
                                <a
                                  href={current.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[11px] font-semibold text-[#0B2D5C] underline truncate max-w-[120px]"
                                >
                                  {current.fileName || 'View File'}
                                </a>
                              )}
                              <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer">
                                <Upload className="w-3.5 h-3.5" />
                                <span>{uploadingCustomFileId === field.id ? 'Uploading...' : current?.url ? 'Replace File' : 'Upload File'}</span>
                                <input
                                  type="file"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if (f) handleCustomFileUpload(field, f);
                                    e.target.value = '';
                                  }}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Section 4: Staff Site Login & Self-Portal Permissions */}
              <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#0B2D5C]" />
                    <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C]">
                      4. Staff Website Login & Portal Permissions
                    </h4>
                  </div>
                  <span className="text-[11px] text-slate-500">
                    Website Login is restricted to Website / Online Work unless override is authorized
                  </span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Login Username</label>
                    <input
                      type="text"
                      value={formData.loginUsername || ''}
                      onChange={(e) => setFormData({ ...formData, loginUsername: e.target.value })}
                      placeholder="Auto-uses Employee ID if blank"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md font-mono bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {editingStaff?.hasPasswordSet ? 'Reset Login Password (Optional)' : 'Initial Login Password'}
                    </label>
                    <input
                      type="password"
                      value={formData.password || ''}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder={editingStaff?.hasPasswordSet ? 'Leave blank to keep existing' : 'Min 6 characters'}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                  <div className="flex flex-col justify-end gap-2">
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={Boolean(formData.loginAccessEnabled)}
                        disabled={
                          formData.workLocation !== 'Website / Online Work' && !formData.websiteLoginOverride
                        }
                        onChange={(e) => setFormData({ ...formData, loginAccessEnabled: e.target.checked })}
                        className="rounded border-slate-300"
                      />
                      <span>Enable Website Staff Login</span>
                    </label>
                    {formData.workLocation !== 'Website / Online Work' && (
                      <label className="inline-flex items-center gap-2 text-[11px] font-medium text-amber-800 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(formData.websiteLoginOverride)}
                          onChange={(e) =>
                            setFormData({
                              ...formData,
                              websiteLoginOverride: e.target.checked,
                              loginAccessEnabled: e.target.checked ? formData.loginAccessEnabled : false,
                            })
                          }
                          className="rounded border-amber-400"
                        />
                        <span>Super Admin Override: Allow Website Login at {formData.workLocation}</span>
                      </label>
                    )}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-700 mb-2">
                    Staff Self-Portal Visible Modules (Only checked items appear after Staff Login):
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {STAFF_SELF_PERMISSIONS.map((perm) => (
                      <label
                        key={perm.key}
                        className="flex items-start gap-2 p-2 rounded border border-slate-200 bg-white text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={(formData.selfPermissions || []).includes(perm.key)}
                          onChange={() => toggleSelfPermission(perm.key)}
                          className="mt-0.5 rounded border-slate-300"
                        />
                        <div>
                          <div className="font-semibold text-slate-800">{perm.label}</div>
                          <div className="text-[10px] text-slate-500">{perm.description}</div>
                        </div>
                      </label>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Assigned Work / Duty Instructions
                    </label>
                    <textarea
                      rows={2}
                      value={formData.assignedWorkNotes || ''}
                      onChange={(e) => setFormData({ ...formData, assignedWorkNotes: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                      placeholder="Visible to staff under My Assigned Work if enabled"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Internal Administration Remarks
                    </label>
                    <textarea
                      rows={2}
                      value={formData.remarks || ''}
                      onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Section 5: Documents */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#0B2D5C] border-b border-slate-200 pb-1.5">
                  5. Employee Documents (Optional — PDF / Images)
                </h4>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Document Title (e.g. Aadhaar Card)"
                    className="px-3 py-1.5 text-xs border border-slate-300 rounded-md flex-1 min-w-[180px]"
                  />
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as StaffDocument['docType'])}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                  >
                    {STAFF_DOCUMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md text-xs font-semibold text-slate-800 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingDoc ? 'Uploading...' : 'Attach File'}</span>
                    <input
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      onChange={handleDocumentUpload}
                      className="hidden"
                    />
                  </label>
                </div>
                {(formData.documents || []).length > 0 && (
                  <div className="divide-y divide-slate-200 border border-slate-200 rounded-md">
                    {(formData.documents || []).map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#0B2D5C]" />
                          <a
                            href={doc.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#0B2D5C] hover:underline"
                          >
                            {doc.title}
                          </a>
                          <span className="text-slate-400">({doc.docType})</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFormData((prev) => ({
                              ...prev,
                              documents: (prev.documents || []).filter((d) => d.id !== doc.id),
                            }))
                          }
                          className="text-red-600 hover:bg-red-50 p-1 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#07834B] hover:bg-[#066c3e] disabled:opacity-50 rounded-md cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  <span>{saving ? 'Saving...' : editingStaff ? 'Save Changes' : 'Save Staff'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Staff Profile Modal */}
      {viewProfileStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <div>
                <h3 className="text-base font-bold">{viewProfileStaff.fullName}</h3>
                <p className="text-xs text-slate-300 font-mono">
                  {viewProfileStaff.employeeCode} • {viewProfileStaff.designation}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewProfileStaff(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">Department</span>
                <span className="font-semibold text-slate-900">{viewProfileStaff.department}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Staff Category</span>
                <span className="font-semibold text-slate-900">{viewProfileStaff.staffCategory}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Work Location</span>
                <span className="font-semibold text-[#0B2D5C]">{viewProfileStaff.workLocation}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Joining Date / Weekly Off</span>
                <span className="font-semibold text-slate-900">
                  {viewProfileStaff.joiningDate} ({viewProfileStaff.weeklyOff})
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Mobile / Alternate</span>
                <span className="font-mono font-semibold text-slate-900">
                  {viewProfileStaff.mobile}
                  {viewProfileStaff.alternateMobile ? ` / ${viewProfileStaff.alternateMobile}` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Email</span>
                <span className="font-semibold text-slate-900">{viewProfileStaff.email || '-'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Father&apos;s Name</span>
                <span className="font-semibold text-slate-900">{viewProfileStaff.fatherName || '-'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Reporting Manager</span>
                <span className="font-semibold text-slate-900">{viewProfileStaff.reportingManager || '-'}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-slate-500 block">Present Address</span>
                <span className="font-semibold text-slate-900">{viewProfileStaff.address || '-'}</span>
              </div>
              {viewProfileStaff.permanentAddress && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Permanent Address</span>
                  <span className="font-semibold text-slate-900">{viewProfileStaff.permanentAddress}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500 block">Date of Birth / Gender</span>
                <span className="font-semibold text-slate-900">
                  {viewProfileStaff.dateOfBirth || '-'}
                  {viewProfileStaff.gender ? ` (${viewProfileStaff.gender})` : ''}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Employee Type / Shift</span>
                <span className="font-semibold text-slate-900">
                  {viewProfileStaff.employeeType || '-'}
                  {viewProfileStaff.shift ? ` • ${viewProfileStaff.shift}` : ''}
                </span>
              </div>
              {viewProfileStaff.workingHours && (
                <div>
                  <span className="text-slate-500 block">Working Hours</span>
                  <span className="font-semibold text-slate-900">{viewProfileStaff.workingHours}</span>
                </div>
              )}
              {(viewProfileStaff.emergencyContactName || viewProfileStaff.emergencyContactMobile) && (
                <div>
                  <span className="text-slate-500 block">Emergency Contact</span>
                  <span className="font-semibold text-slate-900">
                    {viewProfileStaff.emergencyContactName || '-'}
                    {viewProfileStaff.emergencyContactMobile ? ` • ${viewProfileStaff.emergencyContactMobile}` : ''}
                  </span>
                </div>
              )}
              {(viewProfileStaff.idDocumentType || viewProfileStaff.idDocumentNumber) && (
                <div>
                  <span className="text-slate-500 block">Identity Document</span>
                  <span className="font-semibold text-slate-900 font-mono">
                    {viewProfileStaff.idDocumentType || '-'}
                    {viewProfileStaff.idDocumentNumber ? ` • ${viewProfileStaff.idDocumentNumber}` : ''}
                  </span>
                </div>
              )}
              {viewProfileStaff.overtimeRules && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Overtime Rules</span>
                  <span className="font-semibold text-slate-900">{viewProfileStaff.overtimeRules}</span>
                </div>
              )}
              {((viewProfileStaff.allowances || 0) > 0 || (viewProfileStaff.deductions || 0) > 0) && (
                <div className="sm:col-span-2">
                  <span className="text-slate-500 block">Allowances / Deductions</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    +₹{formatInrAmount(viewProfileStaff.allowances || 0)} / -₹{formatInrAmount(viewProfileStaff.deductions || 0)}
                  </span>
                </div>
              )}
              {(viewProfileStaff.customFieldValues || []).length > 0 && (viewProfileStaff.customFieldValues || []).some((v) => v.value !== '' && v.value !== null && v.value !== undefined) && (
                <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                  <span className="text-slate-500 block mb-1.5 font-semibold">Additional Fields</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(viewProfileStaff.customFieldValues || [])
                      .filter((v) => v.value !== '' && v.value !== null && v.value !== undefined)
                      .map((v) => {
                        const def = customFields.find((f) => f.id === v.fieldId);
                        const label = def?.label || v.fieldId;
                        const display =
                          typeof v.value === 'boolean' ? (v.value ? 'Yes' : 'No') : v.url ? v.fileName || 'View File' : String(v.value);
                        return (
                          <div key={v.fieldId}>
                            <span className="text-slate-500 block">{label}</span>
                            {v.url ? (
                              <a
                                href={v.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-semibold text-[#0B2D5C] underline"
                              >
                                {display}
                              </a>
                            ) : (
                              <span className="font-semibold text-slate-900">{display}</span>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}
              <div>
                <span className="text-slate-500 block">Salary Structure</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {viewProfileStaff.salaryType}: ₹
                  {formatInrAmount(
                    viewProfileStaff.salaryType === 'Monthly'
                      ? viewProfileStaff.monthlySalary
                      : viewProfileStaff.salaryType === 'Daily'
                      ? viewProfileStaff.dailyWage
                      : viewProfileStaff.hourlyRate || 0
                  )}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Website Login Access</span>
                <span className="font-semibold text-slate-900">
                  {viewProfileStaff.loginAccessEnabled ? 'Enabled' : 'Disabled'} (
                  {viewProfileStaff.loginUsername || viewProfileStaff.employeeCode})
                </span>
              </div>
              {viewProfileStaff.documents?.length > 0 && (
                <div className="sm:col-span-2 pt-2 border-t border-slate-200">
                  <span className="text-slate-500 block mb-1.5 font-semibold">Uploaded Documents</span>
                  <div className="flex flex-wrap gap-2">
                    {viewProfileStaff.documents.map((d) => (
                      <a
                        key={d.id}
                        href={d.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 border border-slate-200 rounded bg-slate-50 text-[#0B2D5C] hover:underline"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{d.title}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Staff Audit History Modal */}
      {historyStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-2xl max-h-[85vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <h3 className="text-sm font-bold">
                Audit History — {historyStaff.employeeCode} ({historyStaff.fullName})
              </h3>
              <button
                type="button"
                onClick={() => setHistoryStaff(null)}
                className="p-1 hover:bg-white/10 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1">
              {loadingHistory ? (
                <div className="text-xs text-slate-500 py-8 text-center">Loading audit trail...</div>
              ) : historyLogs.length === 0 ? (
                <div className="text-xs text-slate-500 py-8 text-center">No audit entries recorded yet.</div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {historyLogs.map((log) => (
                    <div key={log.id} className="py-2.5 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#0B2D5C]">{log.action}</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {new Date(log.timestamp).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-slate-700 mt-0.5">{log.details}</p>
                      <div className="text-[11px] text-slate-400 mt-0.5">By: {log.actorName}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Inline Deactivate / Activate Confirmation Dialog */}
      {statusConfirmTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              {statusConfirmTarget.nextStatus === 'Active' ? (
                <CheckCircle2 className="w-5 h-5 text-[#07834B] shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              )}
              <div>
                <h4 className="text-sm font-bold text-slate-900">
                  {statusConfirmTarget.nextStatus === 'Active' ? 'Activate Employee?' : 'Deactivate Employee?'}
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  {statusConfirmTarget.nextStatus === 'Active'
                    ? `Restore ${statusConfirmTarget.staff.fullName} (${statusConfirmTarget.staff.employeeCode}) to Active status?`
                    : `Deactivating ${statusConfirmTarget.staff.fullName} (${statusConfirmTarget.staff.employeeCode}) immediately disables Website Staff Login and terminates active staff sessions. Historical attendance and salary records remain preserved.`}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setStatusConfirmTarget(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusSubmitting}
                onClick={handleConfirmStatusChange}
                className={`px-4 py-2 text-xs font-semibold text-white rounded-md cursor-pointer ${
                  statusConfirmTarget.nextStatus === 'Active'
                    ? 'bg-[#07834B] hover:bg-[#066c3e]'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {statusSubmitting
                  ? 'Updating...'
                  : statusConfirmTarget.nextStatus === 'Active'
                  ? 'Confirm Activate'
                  : 'Confirm Deactivate'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move to Recycle Bin Confirmation Dialog */}
      {deleteConfirmStaff && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">Move Employee to Recycle Bin?</h4>
                <p className="text-xs text-slate-600 mt-1">
                  {deleteConfirmStaff.fullName} ({deleteConfirmStaff.employeeCode}) will be removed from the Staff
                  Register and moved to the Recycle Bin. Website Staff Login is revoked immediately. Attendance,
                  salary and leave history are fully preserved and the record can be restored at any time.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmStaff(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-md cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deletingStaff}
                onClick={handleDeleteStaff}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-50 rounded-md cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>{deletingStaff ? 'Moving...' : 'Move to Recycle Bin'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
        </>
      )}
    </div>
  );
};
