import React, { useEffect, useState } from 'react';
import {
  MapPin,
  ShieldCheck,
  Building2,
  History,
  Plus,
  Edit3,
  Trash2,
  X,
  Save,
  AlertTriangle,
} from 'lucide-react';
import {
  ProjectSiteAssignment,
  StaffLoginHistoryRecord,
  StaffMember,
  StaffWorkLocation,
} from '../../../types';
import { api } from '../../../utils/api';
import { STAFF_WORK_LOCATIONS } from '../../../utils/staffAdmin';

interface SiteLoginWorkLocationPanelProps {
  staffList: StaffMember[];
  onRefreshStaff: () => Promise<void>;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const SiteLoginWorkLocationPanel: React.FC<SiteLoginWorkLocationPanelProps> = ({
  staffList,
  onRefreshStaff,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<'access' | 'sites' | 'history'>('access');
  const [projectSites, setProjectSites] = useState<ProjectSiteAssignment[]>([]);
  const [loginHistory, setLoginHistory] = useState<StaffLoginHistoryRecord[]>([]);
  const [savingStaffId, setSavingStaffId] = useState<string | null>(null);

  const [transferConfirm, setTransferConfirm] = useState<{
    staff: StaffMember;
    nextLocation: StaffWorkLocation;
  } | null>(null);

  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [siteForm, setSiteForm] = useState<Partial<ProjectSiteAssignment>>({
    projectName: '',
    customerName: '',
    siteAddress: '',
    assignedStaffIds: [],
    siteIncharge: '',
    startDate: new Date().toISOString().slice(0, 10),
    expectedEndDate: '',
    status: 'Active',
    workDetails: '',
  });
  const [savingSite, setSavingSite] = useState(false);

  const loadAuxData = async () => {
    try {
      const [sites, hist] = await Promise.all([api.getAdminProjectSites(), api.getStaffLoginHistory()]);
      setProjectSites(sites);
      setLoginHistory(hist);
    } catch (err: any) {
      onNotify(err?.message || 'Failed to load site & login history data.', 'error');
    }
  };

  useEffect(() => {
    loadAuxData();
  }, []);

  const applyLocationUpdate = async (
    staff: StaffMember,
    nextLocation: StaffWorkLocation,
    keepOverride = false
  ) => {
    setSavingStaffId(staff.id);
    try {
      const res = await api.updateAdminStaff(staff.id, {
        workLocation: nextLocation,
        websiteLoginOverride: keepOverride,
        loginAccessEnabled:
          nextLocation === 'Website / Online Work'
            ? staff.loginAccessEnabled
            : keepOverride
            ? staff.loginAccessEnabled
            : false,
      });
      await onRefreshStaff();
      await loadAuxData();
      onNotify(
        res.accessAutoRevoked
          ? `Transferred ${staff.employeeCode} to ${nextLocation}. Website Staff Login access has been automatically revoked.`
          : `Updated ${staff.employeeCode} work location to ${nextLocation}.`
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to update work location.', 'error');
    } finally {
      setSavingStaffId(null);
      setTransferConfirm(null);
    }
  };

  const handleLocationDropdownChange = (staff: StaffMember, nextLocation: StaffWorkLocation) => {
    if (
      staff.workLocation === 'Website / Online Work' &&
      nextLocation !== 'Website / Online Work' &&
      staff.loginAccessEnabled
    ) {
      setTransferConfirm({ staff, nextLocation });
    } else {
      applyLocationUpdate(staff, nextLocation, false);
    }
  };

  const handleToggleWebsiteLogin = async (staff: StaffMember) => {
    setSavingStaffId(staff.id);
    try {
      const nextEnabled = !staff.loginAccessEnabled;
      const needsOverride = nextEnabled && staff.workLocation !== 'Website / Online Work';
      await api.updateAdminStaff(staff.id, {
        loginAccessEnabled: nextEnabled,
        websiteLoginOverride: needsOverride,
      });
      await onRefreshStaff();
      await loadAuxData();
      onNotify(
        `${nextEnabled ? 'Enabled' : 'Disabled'} Website Staff Login for ${staff.employeeCode}.`
      );
    } catch (err: any) {
      onNotify(err?.message || 'Failed to toggle Website Login access.', 'error');
    } finally {
      setSavingStaffId(null);
    }
  };

  const handleSaveSite = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSite(true);
    try {
      await api.saveAdminProjectSite(siteForm);
      await loadAuxData();
      setSiteModalOpen(false);
      onNotify('Customer / Project Site assignment saved.');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to save project site.', 'error');
    } finally {
      setSavingSite(false);
    }
  };

  const handleDeleteSite = async (id: string) => {
    try {
      await api.deleteAdminProjectSite(id);
      await loadAuxData();
      onNotify('Project site assignment removed.');
    } catch (err: any) {
      onNotify(err?.message || 'Failed to delete site.', 'error');
    }
  };

  const toggleStaffInSite = (staffId: string) => {
    setSiteForm((prev) => {
      const set = new Set(prev.assignedStaffIds || []);
      if (set.has(staffId)) set.delete(staffId);
      else set.add(staffId);
      return { ...prev, assignedStaffIds: Array.from(set) };
    });
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setSubTab('access')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
            subTab === 'access'
              ? 'bg-[#0B2D5C] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className="w-4 h-4" />
          <span>Work Location & Website Login Control</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('sites')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
            subTab === 'sites'
              ? 'bg-[#0B2D5C] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Customer / Project Sites ({projectSites.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('history')}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md cursor-pointer ${
            subTab === 'history'
              ? 'bg-[#0B2D5C] text-white'
              : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
          }`}
        >
          <History className="w-4 h-4" />
          <span>Staff Login Activity ({loginHistory.length})</span>
        </button>
      </div>

      {/* TAB 1: Work Location & Website Access Control */}
      {subTab === 'access' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs text-slate-600">
            <strong>Security Policy:</strong> Website Staff Login is permitted only for Active employees assigned to{' '}
            <strong className="text-[#0B2D5C]">Website / Online Work</strong> (or with explicit Super Admin override).
            Transferring staff to Manufacturing Unit or Market automatically revokes Website Login access and ends active staff sessions.
          </div>
          {staffList.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No employees in Staff Register.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Emp ID</th>
                    <th className="py-2.5 px-3">Employee</th>
                    <th className="py-2.5 px-3">Assigned Work Location</th>
                    <th className="py-2.5 px-3">Username</th>
                    <th className="py-2.5 px-3">Website Login</th>
                    <th className="py-2.5 px-3">Last Login</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {staffList.map((staff) => (
                    <tr key={staff.id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0B2D5C]">{staff.employeeCode}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{staff.fullName}</div>
                        <div className="text-[11px] text-slate-500">
                          {staff.department} • {staff.status}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <select
                          disabled={savingStaffId === staff.id}
                          value={staff.workLocation}
                          onChange={(e) =>
                            handleLocationDropdownChange(staff, e.target.value as StaffWorkLocation)
                          }
                          className="px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white font-medium"
                        >
                          {STAFF_WORK_LOCATIONS.map((loc) => (
                            <option key={loc} value={loc}>
                              {loc}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{staff.loginUsername || '-'}</td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          disabled={savingStaffId === staff.id || staff.status !== 'Active'}
                          onClick={() => handleToggleWebsiteLogin(staff)}
                          className={`px-3 py-1 rounded text-[11px] font-semibold cursor-pointer disabled:opacity-40 ${
                            staff.loginAccessEnabled
                              ? 'bg-[#07834B] text-white'
                              : 'bg-slate-100 text-slate-700 border border-slate-300'
                          }`}
                        >
                          {staff.loginAccessEnabled ? 'Enabled (Click to Revoke)' : 'Disabled (Click to Enable)'}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                        {staff.lastLoginAt ? new Date(staff.lastLoginAt).toLocaleString('en-IN') : 'Never'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Customer / Project Site Assignments */}
      {subTab === 'sites' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setSiteForm({
                  projectName: '',
                  customerName: '',
                  siteAddress: '',
                  assignedStaffIds: [],
                  siteIncharge: '',
                  startDate: new Date().toISOString().slice(0, 10),
                  expectedEndDate: '',
                  status: 'Active',
                  workDetails: '',
                });
                setSiteModalOpen(true);
              }}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-[#07834B] text-white rounded-md cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Customer / Project Site</span>
            </button>
          </div>
          {projectSites.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg py-12 text-center text-xs text-slate-500">
              No customer project sites created yet.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {projectSites.map((site) => {
                const assignedNames = site.assignedStaffIds
                  .map((id) => staffList.find((s) => s.id === id))
                  .filter(Boolean) as StaffMember[];
                return (
                  <div key={site.id} className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-[#0B2D5C]">{site.projectName}</h4>
                        <div className="text-xs font-semibold text-slate-700">{site.customerName}</div>
                      </div>
                      <div className="flex items-center gap-1">
                        <span className="px-2 py-0.5 text-[11px] font-semibold bg-slate-100 text-slate-700 rounded">
                          {site.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSiteForm(site);
                            setSiteModalOpen(true);
                          }}
                          className="p-1 text-slate-500 hover:text-[#0B2D5C] cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteSite(site.id)}
                          className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="flex items-start gap-1.5 text-xs text-slate-600">
                      <MapPin className="w-3.5 h-3.5 text-[#07834B] shrink-0 mt-0.5" />
                      <span>{site.siteAddress}</span>
                    </div>
                    {site.workDetails && <p className="text-xs text-slate-500">{site.workDetails}</p>}
                    <div className="pt-2 border-t border-slate-200 text-xs">
                      <div className="text-[11px] font-semibold text-slate-500 mb-1">
                        Assigned Staff ({assignedNames.length}):
                      </div>
                      <div className="text-slate-800">
                        {assignedNames.length > 0
                          ? assignedNames.map((s) => `${s.fullName} (${s.employeeCode})`).join(', ')
                          : 'No staff assigned yet'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Staff Login History */}
      {subTab === 'history' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          {loginHistory.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500">No Staff Site Login activity recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#0B2D5C] text-white text-[11px] uppercase tracking-wider">
                    <th className="py-2.5 px-3">Emp ID / Identifier</th>
                    <th className="py-2.5 px-3">Employee Name</th>
                    <th className="py-2.5 px-3">Work Location</th>
                    <th className="py-2.5 px-3">Login Time</th>
                    <th className="py-2.5 px-3">Logout Time</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {loginHistory.map((h) => (
                    <tr key={h.id}>
                      <td className="py-2 px-3 font-mono font-semibold text-[#0B2D5C]">
                        {h.employeeCode || h.identifier}
                      </td>
                      <td className="py-2 px-3 font-semibold text-slate-800">{h.staffName || '-'}</td>
                      <td className="py-2 px-3">{h.selectedWorkLocation || h.assignedWorkLocation || '-'}</td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        {new Date(h.loginAt).toLocaleString('en-IN')}
                      </td>
                      <td className="py-2 px-3 font-mono text-[11px]">
                        {h.logoutAt ? new Date(h.logoutAt).toLocaleString('en-IN') : '-'}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`text-[11px] font-semibold ${
                            h.activityStatus === 'Active'
                              ? 'text-[#07834B]'
                              : h.activityStatus === 'Blocked' || h.activityStatus === 'Revoked'
                              ? 'text-red-600'
                              : 'text-slate-600'
                          }`}
                        >
                          {h.activityStatus}
                        </span>
                      </td>
                      <td className="py-2 px-3 text-slate-600">{h.details}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Transfer Confirmation Modal */}
      {transferConfirm && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-sm font-bold text-slate-900">Confirm Work Location Transfer</h4>
                <p className="text-xs text-slate-600 mt-1">
                  Transferring <strong>{transferConfirm.staff.fullName}</strong> from{' '}
                  <strong>Website / Online Work</strong> to <strong>{transferConfirm.nextLocation}</strong> will
                  automatically revoke Website Staff Login access and terminate any active staff session.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setTransferConfirm(null)}
                className="px-3 py-2 text-xs font-semibold bg-slate-100 rounded cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => applyLocationUpdate(transferConfirm.staff, transferConfirm.nextLocation, true)}
                className="px-3 py-2 text-xs font-semibold border border-[#0B2D5C] text-[#0B2D5C] rounded cursor-pointer"
              >
                Transfer + Keep Website Access
              </button>
              <button
                type="button"
                onClick={() => applyLocationUpdate(transferConfirm.staff, transferConfirm.nextLocation, false)}
                className="px-3.5 py-2 text-xs font-semibold bg-red-600 text-white rounded cursor-pointer"
              >
                Transfer & Revoke Access
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Project Site Modal */}
      {siteModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg border border-slate-200 w-full max-w-xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#0B2D5C] text-white">
              <h3 className="text-sm font-bold">
                {siteForm.id ? 'Edit Customer / Project Site' : 'Add Customer / Project Site'}
              </h3>
              <button type="button" onClick={() => setSiteModalOpen(false)} className="p-1 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveSite} className="p-5 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Project Name *</label>
                  <input
                    type="text"
                    required
                    value={siteForm.projectName || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, projectName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Customer Name *</label>
                  <input
                    type="text"
                    required
                    value={siteForm.customerName || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, customerName: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Site Address *</label>
                <input
                  type="text"
                  required
                  value={siteForm.siteAddress || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, siteAddress: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Start Date</label>
                  <input
                    type="date"
                    value={siteForm.startDate || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, startDate: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Site Incharge</label>
                  <input
                    type="text"
                    value={siteForm.siteIncharge || ''}
                    onChange={(e) => setSiteForm({ ...siteForm, siteIncharge: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={siteForm.status || 'Active'}
                    onChange={(e) => setSiteForm({ ...siteForm, status: e.target.value as any })}
                    className="w-full px-3 py-2 border border-slate-300 rounded bg-white"
                  >
                    <option value="Active">Active</option>
                    <option value="On Hold">On Hold</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Site Work Details</label>
                <textarea
                  rows={2}
                  value={siteForm.workDetails || ''}
                  onChange={(e) => setSiteForm({ ...siteForm, workDetails: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Assign Staff to Project Site</label>
                <div className="max-h-40 overflow-y-auto border border-slate-200 rounded p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {staffList.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={(siteForm.assignedStaffIds || []).includes(s.id)}
                        onChange={() => toggleStaffInSite(s.id)}
                      />
                      <span>
                        {s.employeeCode} — {s.fullName}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSiteModalOpen(false)}
                  className="px-4 py-2 font-semibold bg-slate-100 rounded cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSite}
                  className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold bg-[#07834B] text-white rounded cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{savingSite ? 'Saving...' : 'Save Site'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
