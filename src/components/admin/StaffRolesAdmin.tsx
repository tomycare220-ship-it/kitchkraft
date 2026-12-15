import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  ShieldCheck,
  KeyRound,
  History,
  Download,
  CheckCircle2,
  AlertCircle,
  Lock,
  Unlock,
  Sliders,
  X,
} from 'lucide-react';
import {
  EmployeePermission,
  EmployeeRole,
  LoginHistoryEntry,
  PublicEmployeeAccount,
} from '../../types';
import { api } from '../../utils/api';
import {
  ALL_EMPLOYEE_PERMISSIONS,
  PERMISSION_LABELS,
  ROLE_DEFAULT_PERMISSIONS,
  getRoleDisplayTitle,
} from '../../utils/erpRbac';

const MODULE_OPTIONS = [
  { id: 'web-home', label: 'Website: Home Page' },
  { id: 'web-about', label: 'Website: About Us Page' },
  { id: 'web-products', label: 'Website: Products Page' },
  { id: 'web-ice-cream', label: 'Website: Ice Cream Machine Page' },
  { id: 'web-industrial', label: 'Website: Industrial Machinery Page' },
  { id: 'web-showroom', label: 'Website: 3D Showroom Page' },
  { id: 'web-contact', label: 'Website: Contact Us Page' },
  { id: 'web-global', label: 'Website: Global Settings' },
  { id: 'web-media-library', label: 'Website: Media Library' },
  { id: 'web-welcome-popup', label: 'Website: Welcome Popup & Announcements' },
  { id: 'web-history', label: 'Website: Change History' },
  { id: 'testimonials', label: 'Client Testimonials' },
  { id: 'products-catalog', label: 'Product Catalog Management' },
  { id: 'showroom-3d', label: '3D Showroom Management' },
  { id: 'inventory', label: 'Inventory / Stock Management' },
  { id: 'products-categories', label: 'Product Categories' },
  { id: 'products-media', label: 'Product Images & Docs' },
  { id: 'products-3d-models', label: '3D Model Management' },
  { id: 'products-history', label: 'Product History' },
  { id: 'products-archived', label: 'Archived Products' },
  { id: 'crm', label: 'Sales Leads & CRM' },
  { id: 'quotations', label: 'Quotations' },
  { id: 'orders', label: 'Orders & Dispatch' },
  { id: 'invoices', label: 'GST Invoices' },
  { id: 'erp', label: 'Accounting ERP Suite' },
  { id: 'eway-bill', label: 'E-Way Bill Management' },
  { id: 'adm-staff-register', label: 'Administration: Staff Register' },
  { id: 'adm-daily-attendance', label: 'Administration: Daily Attendance' },
  { id: 'adm-monthly-attendance', label: 'Administration: Monthly Attendance' },
  { id: 'adm-salary-register', label: 'Administration: Monthly Salary Register' },
  { id: 'adm-site-login', label: 'Administration: Staff Site Login & Work Location' },
  { id: 'adm-leave-holiday', label: 'Administration: Leave & Holiday Management' },
  { id: 'adm-staff-reports', label: 'Administration: Staff Reports' },
  { id: 'adm-settings', label: 'Administration: Settings' },
  { id: 'staff', label: 'Staff & Role Access' },
  { id: 'settings', label: 'Company Settings' },
  { id: 'audit', label: 'Audit Logs' },
];

export const StaffRolesAdmin: React.FC = () => {
  const [employees, setEmployees] = useState<PublicEmployeeAccount[]>([]);
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);
  const [subTab, setSubTab] = useState<'employees' | 'login_history'>('employees');
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Create Employee Modal
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newEmp, setNewEmp] = useState({
    name: '',
    username: '',
    email: '',
    mobile: '',
    role: 'sales_manager' as EmployeeRole,
    designation: '',
    department: 'Sales',
    password: '',
  });

  // Permissions Modal
  const [editingPermEmp, setEditingPermEmp] = useState<PublicEmployeeAccount | null>(null);
  const [customPermissions, setCustomPermissions] = useState<EmployeePermission[]>([]);
  const [revokedPermissions, setRevokedPermissions] = useState<EmployeePermission[]>([]);
  const [restrictedModules, setRestrictedModules] = useState<string[]>([]);
  const [editRole, setEditRole] = useState<EmployeeRole>('sales_manager');

  // Password Reset Modal
  const [resetPwdEmp, setResetPwdEmp] = useState<PublicEmployeeAccount | null>(null);
  const [newResetPassword, setNewResetPassword] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [emps, hist] = await Promise.all([api.getEmployees(), api.getLoginHistory()]);
      setEmployees(emps);
      setLoginHistory(hist);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load staff records.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      await api.createEmployee(newEmp);
      setShowCreateModal(false);
      setNewEmp({
        name: '',
        username: '',
        email: '',
        mobile: '',
        role: 'sales_manager',
        designation: '',
        department: 'Sales',
        password: '',
      });
      setFeedback({ type: 'success', text: 'Employee account created with salted password hash.' });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleToggleActive = async (emp: PublicEmployeeAccount) => {
    setFeedback(null);
    try {
      await api.updateEmployee(emp.id, { isActive: !emp.isActive });
      setFeedback({
        type: 'success',
        text: `${emp.name} is now ${!emp.isActive ? 'Active' : 'Deactivated'}.`,
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const openPermissionsEditor = (emp: PublicEmployeeAccount) => {
    setEditingPermEmp(emp);
    setEditRole(emp.role);
    setCustomPermissions(emp.customPermissions || []);
    setRevokedPermissions(emp.revokedPermissions || []);
    setRestrictedModules(emp.restrictedModules || []);
  };

  const handleSavePermissions = async () => {
    if (!editingPermEmp) return;
    setFeedback(null);
    try {
      await api.updateEmployee(editingPermEmp.id, {
        role: editRole,
        customPermissions,
        revokedPermissions,
        restrictedModules,
      });
      setEditingPermEmp(null);
      setFeedback({ type: 'success', text: 'Employee role & granular permissions updated immediately.' });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwdEmp) return;
    setFeedback(null);
    try {
      await api.resetEmployeePassword(resetPwdEmp.id, newResetPassword);
      setResetPwdEmp(null);
      setNewResetPassword('');
      setFeedback({
        type: 'success',
        text: `Password updated for ${resetPwdEmp.email}. Active sessions were revoked for security.`,
      });
      await loadAll();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  const handleDownloadBackup = async () => {
    setFeedback(null);
    try {
      const backup = await api.downloadDatabaseBackup();
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `kitchkraft-erp-backup-${new Date().toISOString().split('T')[0]}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setFeedback({ type: 'success', text: 'Safe database backup exported (password hashes & session tokens excluded).' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-950 flex items-center gap-2">
            <Users className="w-5 h-5 text-blue-700" />
            Employee, Role &amp; Permission Control
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Create staff accounts, assign roles, configure individual API permissions, restrict modules, and review login security history.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5"
          >
            <Download className="w-4 h-4" />
            Database Backup (JSON)
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="px-4 py-2 bg-slate-950 hover:bg-slate-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 shadow-sm"
          >
            <UserPlus className="w-4 h-4" />
            Create Employee Account
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {feedback.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex gap-2 border-b border-slate-200 pb-2">
        <button
          type="button"
          onClick={() => setSubTab('employees')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
            subTab === 'employees' ? 'bg-slate-950 text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          Employee Accounts ({employees.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('login_history')}
          className={`px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 ${
            subTab === 'login_history' ? 'bg-slate-950 text-white' : 'bg-white border border-slate-200 text-slate-700'
          }`}
        >
          <History className="w-4 h-4" />
          Login Security History ({loginHistory.length})
        </button>
      </div>

      {subTab === 'employees' ? (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Employee</th>
                  <th className="px-4 py-3">Username &amp; Mobile</th>
                  <th className="px-4 py-3">Assigned Role</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Last Login</th>
                  <th className="px-4 py-3 text-right">Security Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                      Loading staff accounts...
                    </td>
                  </tr>
                ) : (
                  employees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900">{emp.name}</div>
                        <div className="text-[11px] text-slate-500">{emp.email}</div>
                        <div className="text-[10px] text-slate-400">
                          {emp.designation} &bull; {emp.department}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                        <div>@{emp.username}</div>
                        <div className="text-slate-500">{emp.mobile || '—'}</div>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-0.5 rounded-md font-bold text-[11px] ${
                            emp.role === 'super_admin'
                              ? 'bg-slate-900 text-white'
                              : emp.role === 'accountant'
                              ? 'bg-blue-100 text-blue-900'
                              : 'bg-emerald-100 text-emerald-900'
                          }`}
                        >
                          {getRoleDisplayTitle(emp.role)}
                        </span>
                        {(emp.customPermissions.length > 0 ||
                          (emp.revokedPermissions?.length || 0) > 0 ||
                          emp.restrictedModules.length > 0) && (
                          <div className="text-[10px] text-slate-500 mt-1">
                            +{emp.customPermissions.length} extra
                            {(emp.revokedPermissions?.length || 0) > 0
                              ? ` · -${emp.revokedPermissions?.length} revoked`
                              : ''}
                            {' · '}
                            {emp.restrictedModules.length} restricted
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md font-bold text-[11px] ${
                            emp.isActive ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {emp.isActive ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-500 font-mono">
                        {emp.lastLoginAt ? new Date(emp.lastLoginAt).toLocaleString('en-IN') : 'Never'}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPermissionsEditor(emp)}
                            className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold rounded-lg inline-flex items-center gap-1"
                          >
                            <Sliders className="w-3.5 h-3.5" />
                            Role &amp; Perms
                          </button>
                          <button
                            type="button"
                            onClick={() => setResetPwdEmp(emp)}
                            className="px-2.5 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold rounded-lg inline-flex items-center gap-1"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            Reset Pwd
                          </button>
                          <button
                            type="button"
                            onClick={() => handleToggleActive(emp)}
                            className={`px-2.5 py-1.5 font-semibold rounded-lg inline-flex items-center gap-1 ${
                              emp.isActive
                                ? 'bg-red-50 hover:bg-red-100 text-red-700'
                                : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {emp.isActive ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                            {emp.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Timestamp</th>
                  <th className="px-4 py-3">Identifier / Employee</th>
                  <th className="px-4 py-3">Requested → Actual Role</th>
                  <th className="px-4 py-3">Outcome</th>
                  <th className="px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loginHistory.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                      No login activity recorded yet.
                    </td>
                  </tr>
                ) : (
                  loginHistory.map((h) => (
                    <tr key={h.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-600">
                        {new Date(h.timestamp).toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{h.employeeName || 'Unknown'}</div>
                        <div className="text-[11px] text-slate-500 font-mono">{h.identifier}</div>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-slate-700">
                        {h.requestedRole} {h.actualRole ? `→ ${h.actualRole}` : ''}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md font-bold text-[11px] ${
                            h.status === 'Success'
                              ? 'bg-emerald-100 text-emerald-800'
                              : h.status === 'Role Mismatch Blocked'
                              ? 'bg-amber-100 text-amber-900'
                              : h.status === 'Logout' || h.status === 'Password Reset'
                              ? 'bg-slate-100 text-slate-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {h.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[11px] text-slate-600">{h.details}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Employee Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Create New Employee Account</h3>
              <button type="button" onClick={() => setShowCreateModal(false)} className="text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreateEmployee} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={newEmp.name}
                    onChange={(e) => setNewEmp({ ...newEmp, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={newEmp.username}
                    onChange={(e) => setNewEmp({ ...newEmp, username: e.target.value })}
                    placeholder="e.g. anita.sales"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Work Email *</label>
                  <input
                    type="email"
                    required
                    value={newEmp.email}
                    onChange={(e) => setNewEmp({ ...newEmp, email: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Mobile Number</label>
                  <input
                    type="text"
                    value={newEmp.mobile}
                    onChange={(e) => setNewEmp({ ...newEmp, mobile: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Role *</label>
                  <select
                    value={newEmp.role}
                    onChange={(e) => setNewEmp({ ...newEmp, role: e.target.value as EmployeeRole })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
                  >
                    <option value="sales_manager">Sales Manager</option>
                    <option value="accountant">Accounts</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Initial Password (min 8 chars) *</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    value={newEmp.password}
                    onChange={(e) => setNewEmp({ ...newEmp, password: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Designation</label>
                  <input
                    type="text"
                    value={newEmp.designation}
                    onChange={(e) => setNewEmp({ ...newEmp, designation: e.target.value })}
                    placeholder="e.g. Regional Sales Manager"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Department</label>
                  <input
                    type="text"
                    value={newEmp.department}
                    onChange={(e) => setNewEmp({ ...newEmp, department: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-slate-950 text-white font-bold rounded-xl"
                >
                  Create Account
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Role & Granular Permissions Editor Modal */}
      {editingPermEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs max-h-[85vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-950">
                  Role, Permissions &amp; Module Restrictions — {editingPermEmp.name}
                </h3>
                <p className="text-slate-500">{editingPermEmp.email}</p>
              </div>
              <button type="button" onClick={() => setEditingPermEmp(null)} className="text-slate-400 hover:text-slate-900">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Primary Role Assignment</label>
              <select
                value={editRole}
                onChange={(e) => setEditRole(e.target.value as EmployeeRole)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-semibold"
              >
                <option value="super_admin">Super Admin (Full System Access)</option>
                <option value="sales_manager">Sales Manager (CRM, Quotations, Orders)</option>
                <option value="accountant">Accounts (GST Billing, Accounting ERP, E-Way Bill)</option>
              </select>
            </div>

            <div>
              <div className="font-bold text-slate-800 mb-2">
                Granular Permissions (Super Admin can enable or disable any permission per employee)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-60 overflow-y-auto p-3 bg-slate-50 border border-slate-200 rounded-xl">
                {ALL_EMPLOYEE_PERMISSIONS.map((perm) => {
                  const isDefault = ROLE_DEFAULT_PERMISSIONS[editRole].includes(perm);
                  const isRevoked = revokedPermissions.includes(perm);
                  const isGrantedExtra = customPermissions.includes(perm);
                  const isChecked = isDefault ? !isRevoked : isGrantedExtra;
                  const isSuperAdminSelf = editRole === 'super_admin' && perm === 'employees.manage';
                  return (
                    <label key={perm} className="flex items-center gap-2 cursor-pointer py-0.5">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isSuperAdminSelf}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          if (isDefault) {
                            if (checked) {
                              setRevokedPermissions((prev) => prev.filter((x) => x !== perm));
                            } else {
                              setRevokedPermissions((prev) => (prev.includes(perm) ? prev : [...prev, perm]));
                            }
                          } else {
                            if (checked) {
                              setCustomPermissions((prev) => (prev.includes(perm) ? prev : [...prev, perm]));
                            } else {
                              setCustomPermissions((prev) => prev.filter((x) => x !== perm));
                            }
                          }
                        }}
                      />
                      <span
                        className={
                          isDefault && isRevoked
                            ? 'text-rose-700 line-through'
                            : isDefault
                            ? 'text-slate-700'
                            : isGrantedExtra
                            ? 'text-blue-800 font-semibold'
                            : 'text-slate-600'
                        }
                      >
                        {PERMISSION_LABELS[perm]}{' '}
                        {isDefault && isRevoked
                          ? '(Revoked)'
                          : isDefault
                          ? '(Role Default)'
                          : isGrantedExtra
                          ? '(Granted)'
                          : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="font-bold text-slate-800 mb-2">Restricted Dashboard Modules (Explicitly Blocked)</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-3 bg-slate-50 border border-slate-200 rounded-xl">
                {MODULE_OPTIONS.map((m) => {
                  const isRestricted = restrictedModules.includes(m.id);
                  return (
                    <label key={m.id} className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isRestricted}
                        onChange={(e) => {
                          if (e.target.checked) setRestrictedModules((prev) => [...prev, m.id]);
                          else setRestrictedModules((prev) => prev.filter((x) => x !== m.id));
                        }}
                      />
                      <span className={isRestricted ? 'text-red-700 font-semibold' : 'text-slate-700'}>
                        {m.label}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setEditingPermEmp(null)} className="px-4 py-2 border border-slate-300 rounded-xl font-semibold">
                Cancel
              </button>
              <button type="button" onClick={handleSavePermissions} className="px-4 py-2 bg-slate-950 text-white font-bold rounded-xl">
                Save Permissions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetPwdEmp && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-4 shadow-2xl border border-slate-200 text-xs">
            <h3 className="text-sm font-bold text-slate-950">Reset Password — {resetPwdEmp.name}</h3>
            <form onSubmit={handleResetPassword} className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">New Password (min 8 characters) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newResetPassword}
                  onChange={(e) => setNewResetPassword(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setResetPwdEmp(null)} className="px-3.5 py-2 border border-slate-300 rounded-xl font-semibold">
                  Cancel
                </button>
                <button type="submit" className="px-4 py-2 bg-blue-700 text-white font-bold rounded-xl">
                  Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
