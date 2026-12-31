import React, { useState, useEffect, useCallback } from 'react';
import {
  LayoutDashboard,
  Landmark,
  ShieldCheck,
  Receipt,
  RotateCcw,
  Lock,
} from 'lucide-react';
import {
  CentralPaymentAdminBundle,
  CentralPaymentTransaction,
  PaymentDashboardMetrics,
  PaymentRefundRecord,
  UserSession,
  WebsiteSettings,
} from '../../../types';
import { api } from '../../../utils/api';
import { hasEmployeePermission } from '../../../utils/erpRbac';
import { PaymentDashboardPanel } from './PaymentDashboardPanel';
import { CompanyBankQrSettingsPanel } from './CompanyBankQrSettingsPanel';
import { RazorpayGatewayPanel } from './RazorpayGatewayPanel';
import { PaymentTransactionsPanel } from './PaymentTransactionsPanel';
import { PaymentRefundsPanel } from './PaymentRefundsPanel';
import { RefundTasksPanel } from './RefundTasksPanel';

export type PaymentSectionKey =
  | 'pay-dashboard'
  | 'pay-bank-settings'
  | 'pay-razorpay-settings'
  | 'pay-transactions'
  | 'pay-refunds'
  | 'pay-refund-tasks';

interface PaymentManagementSuiteProps {
  section: PaymentSectionKey;
  onSelectSection: (section: PaymentSectionKey) => void;
  currentUser: UserSession;
  settings: WebsiteSettings;
  onGlobalRefresh?: () => Promise<void>;
  onBanner: (text: string, type?: 'success' | 'error' | 'info') => void;
  /** Incremented by the parent when a realtime payment event arrives. */
  syncTick?: number;
}

export const PaymentManagementSuite: React.FC<PaymentManagementSuiteProps> = ({
  section,
  onSelectSection,
  currentUser,
  settings,
  onGlobalRefresh,
  onBanner,
  syncTick = 0,
}) => {
  const canConfig = hasEmployeePermission(currentUser, 'payments.config');
  const canVerify = hasEmployeePermission(currentUser, 'payments.verify');
  const canRefund = hasEmployeePermission(currentUser, 'payments.refund');

  const [bundle, setBundle] = useState<CentralPaymentAdminBundle | null>(null);
  const [metrics, setMetrics] = useState<PaymentDashboardMetrics | null>(null);
  const [transactions, setTransactions] = useState<CentralPaymentTransaction[]>([]);
  const [refunds, setRefunds] = useState<PaymentRefundRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [settingsRes, metricsRes, txRes, refRes] = await Promise.all([
        api.getAdminPaymentSettings().catch(() => null),
        api.getAdminPaymentDashboard().catch(() => null),
        api.getAdminPaymentTransactions().catch(() => []),
        api.getAdminPaymentRefunds().catch(() => []),
      ]);
      if (settingsRes) setBundle(settingsRes);
      if (metricsRes) setMetrics(metricsRes);
      setTransactions(txRes);
      setRefunds(refRes);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll, section, syncTick]);

  const handleRefreshAll = async () => {
    await loadAll();
    if (onGlobalRefresh) await onGlobalRefresh();
  };

  const tabs: Array<{
    key: PaymentSectionKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
  }> = [
    { key: 'pay-dashboard', label: 'Payment Dashboard', icon: LayoutDashboard, visible: true },
    {
      key: 'pay-bank-settings',
      label: 'Company Bank & Payment Settings',
      icon: Landmark,
      visible: canConfig,
    },
    {
      key: 'pay-razorpay-settings',
      label: 'Razorpay Gateway Settings',
      icon: ShieldCheck,
      visible: canConfig,
    },
    {
      key: 'pay-transactions',
      label: 'Transactions & Reconciliation',
      icon: Receipt,
      visible: true,
    },
    {
      key: 'pay-refunds',
      label: 'Refunds & Reversals',
      icon: RotateCcw,
      visible: canRefund,
    },
    {
      key: 'pay-refund-tasks',
      label: 'Refund Payment (Approved Complaints)',
      icon: Receipt,
      visible: canRefund || hasEmployeePermission(currentUser, 'refunds.execute'),
    },
  ];

  const visibleTabs = tabs.filter((t) => t.visible);

  return (
    <div className="space-y-5">
      {/* Sub-navigation bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-2 flex flex-wrap items-center gap-1.5">
        {visibleTabs.map((t) => {
          const Icon = t.icon;
          const active = section === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => onSelectSection(t.key)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0B2D5C] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Content */}
      {section === 'pay-dashboard' && (
        <PaymentDashboardPanel
          metrics={metrics}
          loading={loading}
          onRefresh={handleRefreshAll}
          onNavigateTab={(tab) => onSelectSection(tab)}
          canConfig={canConfig}
          canRefund={canRefund}
        />
      )}

      {section === 'pay-bank-settings' &&
        (canConfig && bundle ? (
          <CompanyBankQrSettingsPanel
            bundle={bundle}
            onRefresh={handleRefreshAll}
            onBanner={onBanner}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-600 flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-600" />
            <span>
              {loading
                ? 'Loading payment configuration...'
                : 'Access restricted: Company Bank & Payment QR configuration is managed by Super Admin.'}
            </span>
          </div>
        ))}

      {section === 'pay-razorpay-settings' &&
        (canConfig && bundle ? (
          <RazorpayGatewayPanel
            config={bundle.razorpay}
            onRefresh={handleRefreshAll}
            onBanner={onBanner}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-600 flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-600" />
            <span>
              {loading
                ? 'Loading Razorpay gateway settings...'
                : 'Access restricted: Razorpay API secrets and mode controls are restricted to Super Admin.'}
            </span>
          </div>
        ))}

      {section === 'pay-transactions' && (
        <PaymentTransactionsPanel
          transactions={transactions}
          settings={settings}
          canVerify={canVerify}
          loading={loading}
          onRefresh={handleRefreshAll}
          onBanner={onBanner}
        />
      )}

      {section === 'pay-refunds' &&
        (canRefund ? (
          <PaymentRefundsPanel
            refunds={refunds}
            transactions={transactions}
            canRefund={canRefund}
            onRefresh={handleRefreshAll}
            onBanner={onBanner}
          />
        ) : (
          <div className="bg-white rounded-xl border border-slate-200 p-6 text-xs text-slate-600 flex items-center gap-2">
            <Lock className="w-4 h-4 text-rose-600" />
            <span>Access restricted: Refund operations require Accounts or Super Admin permission.</span>
          </div>
        ))}

      {section === 'pay-refund-tasks' && (
        <RefundTasksPanel currentUser={currentUser} onBanner={onBanner} syncTick={syncTick} />
      )}
    </div>
  );
};
