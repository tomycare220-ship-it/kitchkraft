import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ShoppingBag,
  Package,
  CreditCard,
  Receipt,
  FileMinus,
  BarChart3,
  Plus,
  Download,
  Printer,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Loader2,
  Eye,
  Edit,
  History,
  Archive,
  RotateCcw,
  Ban,
  X,
  Save,
  Building2,
} from 'lucide-react';
import {
  CreditDebitNote,
  ExpenseRecord,
  Invoice,
  PaymentLedgerEntry,
  Product,
  PurchaseOrder,
  StockMovementRecord,
  Supplier,
} from '../../types';
import { api } from '../../utils/api';
import { formatINRCurrency, resolveInvoiceDepositFields } from '../../utils/invoiceDeposit';
import {
  filterSortPaginateRecords,
  type RecordEntityType,
} from '../../utils/recordManagement';
import { RecordFilterBar, RecordPaginationBar } from './records/RecordFilterBar';
import { RecordHistoryDrawer } from './records/RecordHistoryDrawer';
import {
  RecordActionConfirmModal,
  type ConfirmRecordActionType,
} from './records/RecordActionConfirmModal';
import { useUnsavedChanges } from '../../hooks/useUnsavedChanges';
import { UnsavedChangesDialog } from '../common/UnsavedChangesDialog';

interface AccountingErpSuiteProps {
  invoices: Invoice[];
  products: Product[];
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  initialSubTab?:
    | 'sales_register'
    | 'purchases'
    | 'inventory'
    | 'payments'
    | 'expenses'
    | 'notes'
    | 'gst_reports';
  onRefreshParent: () => Promise<void>;
  onOpenInvoiceModal: () => void;
  onViewInvoice?: (inv: Invoice) => void;
  onEditInvoice?: (inv: Invoice) => void;
}

type ConfirmTargetState = {
  entityType: RecordEntityType;
  entityId: string;
  recordLabel: string;
  preferredMode?: 'auto' | ConfirmRecordActionType;
} | null;

type HistoryTargetState = {
  entityType: RecordEntityType;
  entityId: string;
  recordLabel: string;
} | null;

type ViewRecordModalState =
  | { kind: 'supplier'; data: Supplier }
  | { kind: 'purchase_order'; data: PurchaseOrder }
  | { kind: 'stock_movement'; data: StockMovementRecord }
  | { kind: 'payment_entry'; data: PaymentLedgerEntry }
  | { kind: 'expense'; data: ExpenseRecord }
  | { kind: 'credit_debit_note'; data: CreditDebitNote }
  | null;

export const AccountingErpSuite: React.FC<AccountingErpSuiteProps> = ({
  invoices,
  products,
  suppliers,
  purchaseOrders,
  initialSubTab = 'sales_register',
  onRefreshParent,
  onOpenInvoiceModal,
  onViewInvoice,
  onEditInvoice,
}) => {
  const [subTab, setSubTab] = useState(initialSubTab);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [payments, setPayments] = useState<PaymentLedgerEntry[]>([]);
  const [notes, setNotes] = useState<CreditDebitNote[]>([]);
  const [movements, setMovements] = useState<StockMovementRecord[]>([]);
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [submittingForm, setSubmittingForm] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Shared Modals / Drawers
  const [historyTarget, setHistoryTarget] = useState<HistoryTargetState>(null);
  const [confirmTarget, setConfirmTarget] = useState<ConfirmTargetState>(null);
  const [viewRecord, setViewRecord] = useState<ViewRecordModalState>(null);

  // Edit Modals State + Initial Snapshot for Unsaved-Changes Guard
  const [editSupplier, setEditSupplier] = useState<Supplier | null>(null);
  const [editSupplierInitial, setEditSupplierInitial] = useState('');

  const [editPurchase, setEditPurchase] = useState<{
    id: string;
    poNumber: string;
    supplierId: string;
    supplierName: string;
    supplierGstin?: string;
    supplierInvoiceNumber: string;
    date: string;
    status: PurchaseOrder['status'];
    notes: string;
    description: string;
    hsnCode: string;
    quantity: number;
    unit: string;
    unitPrice: number;
    gstRate: number;
    productId?: string;
    isReturn?: boolean;
  } | null>(null);
  const [editPurchaseInitial, setEditPurchaseInitial] = useState('');

  const [editPayment, setEditPayment] = useState<{
    id: string;
    date: string;
    partyName: string;
    paymentMode: PaymentLedgerEntry['paymentMode'];
    utrOrRef: string;
    notes: string;
  } | null>(null);
  const [editPaymentInitial, setEditPaymentInitial] = useState('');

  const [editExpense, setEditExpense] = useState<{
    id: string;
    date: string;
    category: ExpenseRecord['category'];
    paidTo: string;
    description: string;
    amount: number;
    paymentMode: ExpenseRecord['paymentMode'];
    receiptReference: string;
  } | null>(null);
  const [editExpenseInitial, setEditExpenseInitial] = useState('');

  const [editNote, setEditNote] = useState<{
    id: string;
    noteNumber: string;
    noteType: 'Credit Note' | 'Debit Note';
    partyName: string;
    partyGstin: string;
    referenceInvoiceNumber: string;
    reason: string;
    taxableAmount: number;
    gstRate: number;
  } | null>(null);
  const [editNoteInitial, setEditNoteInitial] = useState('');

  // Per-tab filter states
  const [salesFilter, setSalesFilter] = useState({
    search: '',
    status: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'date',
    sortDir: 'desc' as 'asc' | 'desc',
    page: 1,
  });

  const [supplierFilter, setSupplierFilter] = useState({
    search: '',
    archivedMode: 'active' as 'active' | 'archived' | 'all',
    sortBy: 'name',
    sortDir: 'asc' as 'asc' | 'desc',
    page: 1,
  });

  const [poFilter, setPoFilter] = useState({
    search: '',
    status: 'all',
    archivedMode: 'active' as 'active' | 'archived' | 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'date',
    sortDir: 'desc' as 'asc' | 'desc',
    page: 1,
  });

  const [stockFilter, setStockFilter] = useState({
    search: '',
    status: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'timestamp',
    sortDir: 'desc' as 'asc' | 'desc',
    page: 1,
  });

  const [paymentFilter, setPaymentFilter] = useState({
    search: '',
    status: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'date',
    sortDir: 'desc' as 'asc' | 'desc',
    page: 1,
  });

  const [expenseFilter, setExpenseFilter] = useState({
    search: '',
    status: 'all',
    archivedMode: 'active' as 'active' | 'archived' | 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'date',
    sortDir: 'desc' as 'asc' | 'desc',
    page: 1,
  });

  const [noteFilter, setNoteFilter] = useState({
    search: '',
    status: 'all',
    dateFrom: '',
    dateTo: '',
    sortBy: 'date',
    sortDir: 'desc' as 'asc' | 'desc',
    page: 1,
  });

  // Create Forms
  const [newSupplier, setNewSupplier] = useState({
    name: '',
    contactPerson: '',
    phone: '',
    email: '',
    gstin: '',
    city: '',
    supplies: '',
  });
  const [newPurchase, setNewPurchase] = useState({
    supplierId: '',
    supplierInvoiceNumber: '',
    productId: '',
    description: '',
    hsnCode: '7219',
    quantity: 1,
    unit: 'Nos',
    unitPrice: 0,
    gstRate: 18,
    isReturn: false,
    applyStockUpdate: true,
    notes: '',
  });
  const [stockAdj, setStockAdj] = useState({
    productId: '',
    movementType: 'Stock In' as StockMovementRecord['movementType'],
    quantity: 1,
    reason: '',
    referenceNumber: '',
  });
  const [newPayment, setNewPayment] = useState({
    type: 'Received' as 'Received' | 'Made',
    partyType: 'Customer' as 'Customer' | 'Supplier' | 'Expense',
    partyName: '',
    referenceType: 'Invoice' as PaymentLedgerEntry['referenceType'],
    referenceNumber: '',
    amount: 0,
    paymentMode: 'NEFT' as PaymentLedgerEntry['paymentMode'],
    utrOrRef: '',
    notes: '',
  });
  const [newExpense, setNewExpense] = useState({
    category: 'Raw Materials' as ExpenseRecord['category'],
    description: '',
    amount: 0,
    paidTo: '',
    paymentMode: 'Bank Transfer' as ExpenseRecord['paymentMode'],
    receiptReference: '',
  });
  const [newNote, setNewNote] = useState({
    noteType: 'Credit Note' as 'Credit Note' | 'Debit Note',
    partyName: '',
    partyGstin: '',
    referenceInvoiceNumber: '',
    reason: '',
    taxableAmount: 0,
    gstRate: 18,
  });

  const isAnyEditModalDirty = useMemo(() => {
    if (editSupplier && JSON.stringify(editSupplier) !== editSupplierInitial) return true;
    if (editPurchase && JSON.stringify(editPurchase) !== editPurchaseInitial) return true;
    if (editPayment && JSON.stringify(editPayment) !== editPaymentInitial) return true;
    if (editExpense && JSON.stringify(editExpense) !== editExpenseInitial) return true;
    if (editNote && JSON.stringify(editNote) !== editNoteInitial) return true;
    return false;
  }, [
    editSupplier,
    editSupplierInitial,
    editPurchase,
    editPurchaseInitial,
    editPayment,
    editPaymentInitial,
    editExpense,
    editExpenseInitial,
    editNote,
    editNoteInitial,
  ]);

  const unsavedGuard = useUnsavedChanges(isAnyEditModalDirty);

  const loadErp = async () => {
    setLoading(true);
    try {
      const [exp, pay, cdn, mov, fin] = await Promise.all([
        api.getExpenses(),
        api.getPaymentEntries(),
        api.getCreditDebitNotes(),
        api.getStockMovements(),
        api.getFinancialSummary(),
      ]);
      setExpenses(exp);
      setPayments(pay);
      setNotes(cdn);
      setMovements(mov);
      setSummary(fin);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load ERP accounting ledger.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadErp();
  }, []);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  const activeInvoices = useMemo(
    () => invoices.filter((i) => !i.isDraft && i.status !== 'Draft' && i.status !== 'Cancelled'),
    [invoices]
  );

  const activeSuppliersForDropdown = useMemo(
    () => suppliers.filter((s) => !s.archived),
    [suppliers]
  );

  const lowStockProducts = useMemo(
    () => products.filter((p) => !p.archived && p.stockQuantity <= (p.lowStockThreshold ?? 2)),
    [products]
  );

  // Filtered & Paginated Datasets
  const salesPage = useMemo(
    () =>
      filterSortPaginateRecords(activeInvoices, {
        search: salesFilter.search,
        searchExtractor: (i) => [
          i.invoiceNumber,
          i.customerName,
          i.companyName || '',
          i.gstin || '',
          i.placeOfSupply || '',
        ],
        status: salesFilter.status === 'all' ? 'ALL' : salesFilter.status,
        statusExtractor: (i) => resolveInvoiceDepositFields(i).paymentStatus,
        dateFrom: salesFilter.dateFrom,
        dateTo: salesFilter.dateTo,
        dateExtractor: (i) => i.invoiceDate,
        sortBy: salesFilter.sortBy,
        sortDir: salesFilter.sortDir,
        sortExtractors: {
          date: (i) => i.invoiceDate || '',
          amount: (i) => Number(i.grandTotal || 0),
          number: (i) => i.invoiceNumber || '',
        },
        page: salesFilter.page,
        pageSize: 12,
      }),
    [activeInvoices, salesFilter]
  );

  const suppliersPage = useMemo(
    () =>
      filterSortPaginateRecords(suppliers, {
        search: supplierFilter.search,
        searchExtractor: (s) => [
          s.name,
          s.contactPerson || '',
          s.gstin || '',
          s.phone || '',
          s.email || '',
          s.city || '',
          s.supplies || '',
        ],
        archivedExtractor: (s) => Boolean(s.archived),
        archivedMode: supplierFilter.archivedMode,
        sortBy: supplierFilter.sortBy,
        sortDir: supplierFilter.sortDir,
        sortExtractors: {
          name: (s) => s.name || '',
          city: (s) => s.city || '',
          id: (s) => s.id || '',
        },
        page: supplierFilter.page,
        pageSize: 10,
      }),
    [suppliers, supplierFilter]
  );

  const purchasesPage = useMemo(
    () =>
      filterSortPaginateRecords(purchaseOrders, {
        search: poFilter.search,
        searchExtractor: (po) => [
          po.poNumber,
          po.supplierName,
          po.supplierInvoiceNumber || '',
          po.supplierGstin || '',
          po.notes || '',
        ],
        status: poFilter.status === 'all' ? 'ALL' : poFilter.status,
        statusExtractor: (po) => (po.isReturn ? 'Returned' : po.status),
        archivedExtractor: (po) => Boolean(po.archived),
        archivedMode: poFilter.archivedMode,
        dateFrom: poFilter.dateFrom,
        dateTo: poFilter.dateTo,
        dateExtractor: (po) => po.date,
        sortBy: poFilter.sortBy,
        sortDir: poFilter.sortDir,
        sortExtractors: {
          date: (po) => po.date || '',
          amount: (po) => Number(po.totalAmount || 0),
          poNumber: (po) => po.poNumber || '',
        },
        page: poFilter.page,
        pageSize: 10,
      }),
    [purchaseOrders, poFilter]
  );

  const stockPage = useMemo(
    () =>
      filterSortPaginateRecords(movements, {
        search: stockFilter.search,
        searchExtractor: (m) => [
          m.productName,
          m.sku,
          m.reason,
          m.actorName,
          m.referenceNumber || '',
          m.movementType,
        ],
        status: stockFilter.status === 'all' ? 'ALL' : stockFilter.status,
        statusExtractor: (m) => m.movementType,
        dateFrom: stockFilter.dateFrom,
        dateTo: stockFilter.dateTo,
        dateExtractor: (m) => m.timestamp,
        sortBy: stockFilter.sortBy,
        sortDir: stockFilter.sortDir,
        sortExtractors: {
          timestamp: (m) => m.timestamp || '',
          change: (m) => Number(m.quantityChange || 0),
          product: (m) => m.productName || '',
        },
        page: stockFilter.page,
        pageSize: 12,
      }),
    [movements, stockFilter]
  );

  const paymentsPage = useMemo(
    () =>
      filterSortPaginateRecords(payments, {
        search: paymentFilter.search,
        searchExtractor: (p) => [
          p.partyName,
          p.utrOrRef,
          p.referenceNumber || '',
          p.paymentMode,
          p.notes || '',
        ],
        status: paymentFilter.status === 'all' ? 'ALL' : paymentFilter.status,
        statusExtractor: (p) => (p.isReversed ? 'Reversed' : p.type),
        dateFrom: paymentFilter.dateFrom,
        dateTo: paymentFilter.dateTo,
        dateExtractor: (p) => p.date,
        sortBy: paymentFilter.sortBy,
        sortDir: paymentFilter.sortDir,
        sortExtractors: {
          date: (p) => p.date || '',
          amount: (p) => Number(p.amount || 0),
          party: (p) => p.partyName || '',
        },
        page: paymentFilter.page,
        pageSize: 12,
      }),
    [payments, paymentFilter]
  );

  const expensesPage = useMemo(
    () =>
      filterSortPaginateRecords(expenses, {
        search: expenseFilter.search,
        searchExtractor: (ex) => [
          ex.paidTo,
          ex.description,
          ex.category,
          ex.receiptReference || '',
          ex.paymentMode,
        ],
        status: expenseFilter.status === 'all' ? 'ALL' : expenseFilter.status,
        statusExtractor: (ex) => ex.category,
        archivedExtractor: (ex) => Boolean(ex.voided || ex.archived),
        archivedMode: expenseFilter.archivedMode,
        dateFrom: expenseFilter.dateFrom,
        dateTo: expenseFilter.dateTo,
        dateExtractor: (ex) => ex.date,
        sortBy: expenseFilter.sortBy,
        sortDir: expenseFilter.sortDir,
        sortExtractors: {
          date: (ex) => ex.date || '',
          amount: (ex) => Number(ex.amount || 0),
          paidTo: (ex) => ex.paidTo || '',
        },
        page: expenseFilter.page,
        pageSize: 12,
      }),
    [expenses, expenseFilter]
  );

  const notesPage = useMemo(
    () =>
      filterSortPaginateRecords(notes, {
        search: noteFilter.search,
        searchExtractor: (n) => [
          n.noteNumber,
          n.partyName,
          n.partyGstin || '',
          n.referenceInvoiceNumber || '',
          n.reason,
        ],
        status: noteFilter.status === 'all' ? 'ALL' : noteFilter.status,
        statusExtractor: (n) => (n.status === 'Cancelled' ? 'Cancelled' : n.noteType),
        dateFrom: noteFilter.dateFrom,
        dateTo: noteFilter.dateTo,
        dateExtractor: (n) => n.date,
        sortBy: noteFilter.sortBy,
        sortDir: noteFilter.sortDir,
        sortExtractors: {
          date: (n) => n.date || '',
          amount: (n) => Number(n.totalAmount || 0),
          noteNumber: (n) => n.noteNumber || '',
        },
        page: noteFilter.page,
        pageSize: 12,
      }),
    [notes, noteFilter]
  );

  const exportCsv = (filename: string, headers: string[], rows: Array<Array<string | number>>) => {
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}-${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // --- CREATE HANDLERS ---
  const handleSaveSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm('supplier');
    setFeedback(null);
    try {
      await api.saveSupplier(newSupplier);
      setNewSupplier({ name: '', contactPerson: '', phone: '', email: '', gstin: '', city: '', supplies: '' });
      setFeedback({ type: 'success', text: 'Saved Successfully — Supplier master updated.' });
      await onRefreshParent();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save supplier.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleCreatePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm('purchase');
    setFeedback(null);
    try {
      const sup = suppliers.find((s) => s.id === newPurchase.supplierId) || suppliers[0];
      await api.createPurchaseOrder({
        supplierId: sup?.id || 'sup-1',
        supplierName: sup?.name || 'Supplier',
        supplierGstin: sup?.gstin,
        supplierInvoiceNumber: newPurchase.supplierInvoiceNumber,
        isReturn: newPurchase.isReturn,
        applyStockUpdate: newPurchase.applyStockUpdate && Boolean(newPurchase.productId),
        status: newPurchase.isReturn ? 'Returned' : 'Completed',
        notes: newPurchase.notes,
        items: [
          {
            productId: newPurchase.productId || undefined,
            description: newPurchase.description || 'Industrial Material / Component',
            hsnCode: newPurchase.hsnCode,
            quantity: Number(newPurchase.quantity) || 1,
            unit: newPurchase.unit || 'Nos',
            unitPrice: Number(newPurchase.unitPrice) || 0,
            gstRate: Number(newPurchase.gstRate) || 18,
            total: 0,
          },
        ],
      });
      setNewPurchase({
        supplierId: '',
        supplierInvoiceNumber: '',
        productId: '',
        description: '',
        hsnCode: '7219',
        quantity: 1,
        unit: 'Nos',
        unitPrice: 0,
        gstRate: 18,
        isReturn: false,
        applyStockUpdate: true,
        notes: '',
      });
      setFeedback({
        type: 'success',
        text: newPurchase.isReturn
          ? 'Saved Successfully — Purchase Return recorded & audited.'
          : 'Saved Successfully — Purchase entry saved & stock updated.',
      });
      await Promise.all([onRefreshParent(), loadErp()]);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save purchase record.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleStockAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm('stock');
    setFeedback(null);
    try {
      await api.recordStockAdjustment({
        productId: stockAdj.productId,
        movementType: stockAdj.movementType,
        quantity: Number(stockAdj.quantity),
        reason: stockAdj.reason,
        referenceNumber: stockAdj.referenceNumber,
      });
      setStockAdj({ productId: '', movementType: 'Stock In', quantity: 1, reason: '', referenceNumber: '' });
      setFeedback({ type: 'success', text: 'Saved Successfully — Stock movement logged and product inventory updated.' });
      await Promise.all([onRefreshParent(), loadErp()]);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to commit stock movement.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm('payment');
    setFeedback(null);
    try {
      await api.recordPaymentEntry({
        date: new Date().toISOString().split('T')[0],
        ...newPayment,
        amount: Number(newPayment.amount),
      });
      setNewPayment({
        type: 'Received',
        partyType: 'Customer',
        partyName: '',
        referenceType: 'Invoice',
        referenceNumber: '',
        amount: 0,
        paymentMode: 'NEFT',
        utrOrRef: '',
        notes: '',
      });
      setFeedback({ type: 'success', text: 'Saved Successfully — Payment ledger entry recorded.' });
      await Promise.all([onRefreshParent(), loadErp()]);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to record payment entry.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm('expense');
    setFeedback(null);
    try {
      await api.addExpense({ ...newExpense, amount: Number(newExpense.amount) });
      setNewExpense({
        category: 'Raw Materials',
        description: '',
        amount: 0,
        paidTo: '',
        paymentMode: 'Bank Transfer',
        receiptReference: '',
      });
      setFeedback({ type: 'success', text: 'Saved Successfully — Expense voucher saved & posted to payment ledger.' });
      await loadErp();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to save expense voucher.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingForm) return;
    setSubmittingForm('note');
    setFeedback(null);
    try {
      await api.createCreditDebitNote({
        ...newNote,
        taxableAmount: Number(newNote.taxableAmount),
        gstRate: Number(newNote.gstRate),
      });
      setNewNote({
        noteType: 'Credit Note',
        partyName: '',
        partyGstin: '',
        referenceInvoiceNumber: '',
        reason: '',
        taxableAmount: 0,
        gstRate: 18,
      });
      setFeedback({ type: 'success', text: 'Saved Successfully — GST Credit/Debit Note issued.' });
      await loadErp();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to issue credit/debit note.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  // --- EDIT MODAL SAVE HANDLERS ---
  const handleSaveEditSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSupplier || submittingForm) return;
    setSubmittingForm('edit-supplier');
    setFeedback(null);
    try {
      await api.saveSupplier(editSupplier);
      setEditSupplier(null);
      setEditSupplierInitial('');
      setFeedback({ type: 'success', text: `Saved Successfully — Supplier "${editSupplier.name}" updated.` });
      await onRefreshParent();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update supplier.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleSaveEditPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPurchase || submittingForm) return;
    setSubmittingForm('edit-purchase');
    setFeedback(null);
    try {
      const sup = suppliers.find((s) => s.id === editPurchase.supplierId);
      await api.createPurchaseOrder({
        id: editPurchase.id,
        poNumber: editPurchase.poNumber,
        supplierId: editPurchase.supplierId,
        supplierName: sup?.name || editPurchase.supplierName,
        supplierGstin: sup?.gstin || editPurchase.supplierGstin,
        supplierInvoiceNumber: editPurchase.supplierInvoiceNumber,
        date: editPurchase.date,
        status: editPurchase.status,
        isReturn: editPurchase.isReturn,
        notes: editPurchase.notes,
        applyStockUpdate: false,
        items: [
          {
            productId: editPurchase.productId || undefined,
            description: editPurchase.description,
            hsnCode: editPurchase.hsnCode,
            quantity: Number(editPurchase.quantity) || 1,
            unit: editPurchase.unit || 'Nos',
            unitPrice: Number(editPurchase.unitPrice) || 0,
            gstRate: Number(editPurchase.gstRate) || 18,
            total: 0,
          },
        ],
      });
      setEditPurchase(null);
      setEditPurchaseInitial('');
      setFeedback({
        type: 'success',
        text: `Saved Successfully — Purchase Order ${editPurchase.poNumber} updated & audit logged.`,
      });
      await Promise.all([onRefreshParent(), loadErp()]);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update purchase order.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleSaveEditPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editPayment || submittingForm) return;
    setSubmittingForm('edit-payment');
    setFeedback(null);
    try {
      await api.updatePaymentEntry(editPayment.id, {
        date: editPayment.date,
        partyName: editPayment.partyName,
        paymentMode: editPayment.paymentMode,
        utrOrRef: editPayment.utrOrRef,
        notes: editPayment.notes,
      });
      setEditPayment(null);
      setEditPaymentInitial('');
      setFeedback({ type: 'success', text: 'Saved Successfully — Payment ledger reference updated.' });
      await loadErp();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update payment entry.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleSaveEditExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editExpense || submittingForm) return;
    setSubmittingForm('edit-expense');
    setFeedback(null);
    try {
      await api.updateExpense(editExpense.id, {
        date: editExpense.date,
        category: editExpense.category,
        paidTo: editExpense.paidTo,
        description: editExpense.description,
        amount: Number(editExpense.amount),
        paymentMode: editExpense.paymentMode,
        receiptReference: editExpense.receiptReference,
      });
      setEditExpense(null);
      setEditExpenseInitial('');
      setFeedback({ type: 'success', text: 'Saved Successfully — Expense voucher updated & financial totals refreshed.' });
      await loadErp();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update expense voucher.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  const handleSaveEditNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editNote || submittingForm) return;
    setSubmittingForm('edit-note');
    setFeedback(null);
    try {
      await api.updateCreditDebitNote(editNote.id, {
        noteType: editNote.noteType,
        partyName: editNote.partyName,
        partyGstin: editNote.partyGstin,
        referenceInvoiceNumber: editNote.referenceInvoiceNumber,
        reason: editNote.reason,
        taxableAmount: Number(editNote.taxableAmount),
        gstRate: Number(editNote.gstRate),
      });
      setEditNote(null);
      setEditNoteInitial('');
      setFeedback({ type: 'success', text: `Saved Successfully — ${editNote.noteNumber} updated & GST recalculated.` });
      await loadErp();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Failed to update Credit/Debit Note.' });
    } finally {
      setSubmittingForm(null);
    }
  };

  // --- ARCHIVE / DELETE / CANCEL / VOID / REVERSE / RESTORE DISPATCHER ---
  const handleConfirmRecordAction = async (action: ConfirmRecordActionType, reason: string) => {
    if (!confirmTarget) return;
    const { entityType, entityId, recordLabel } = confirmTarget;
    setFeedback(null);

    if (entityType === 'supplier') {
      if (action === 'delete') {
        await api.deleteSupplier(entityId, reason);
        setFeedback({ type: 'success', text: `Supplier "${recordLabel}" permanently deleted.` });
      } else {
        await api.archiveSupplier(entityId, reason);
        setFeedback({ type: 'success', text: `Supplier "${recordLabel}" archived. You can restore anytime from Archived view.` });
      }
      await onRefreshParent();
      return;
    }

    if (entityType === 'purchase_order') {
      if (action === 'cancel') {
        await api.cancelPurchaseOrder(entityId, reason);
        setFeedback({ type: 'success', text: `Purchase Order ${recordLabel} cancelled with audit log.` });
      } else {
        await api.archivePurchaseOrder(entityId, reason);
        setFeedback({ type: 'success', text: `Purchase Order ${recordLabel} archived.` });
      }
      await Promise.all([onRefreshParent(), loadErp()]);
      return;
    }

    if (entityType === 'stock_movement') {
      await api.reverseStockMovement(entityId, reason);
      setFeedback({ type: 'success', text: `Compensating reversal adjustment posted for ${recordLabel} and stock recalculated.` });
      await Promise.all([onRefreshParent(), loadErp()]);
      return;
    }

    if (entityType === 'payment_entry') {
      await api.reversePaymentEntry(entityId, reason);
      setFeedback({ type: 'success', text: `Controlled reversal posted for ${recordLabel} and linked invoice/PO balance recalculated.` });
      await Promise.all([onRefreshParent(), loadErp()]);
      return;
    }

    if (entityType === 'expense') {
      await api.voidExpense(entityId, reason);
      setFeedback({ type: 'success', text: `Expense voucher "${recordLabel}" voided & excluded from active P&L totals.` });
      await loadErp();
      return;
    }

    if (entityType === 'credit_debit_note') {
      await api.cancelCreditDebitNote(entityId, reason);
      setFeedback({ type: 'success', text: `Note ${recordLabel} cancelled with audit trail.` });
      await loadErp();
    }
  };

  const handleRestoreSupplier = async (s: Supplier) => {
    setFeedback(null);
    try {
      await api.restoreSupplier(s.id);
      setFeedback({ type: 'success', text: `Supplier "${s.name}" restored to Active list.` });
      await onRefreshParent();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not restore supplier.' });
    }
  };

  const handleRestorePurchase = async (po: PurchaseOrder) => {
    setFeedback(null);
    try {
      await api.restorePurchaseOrder(po.id);
      setFeedback({ type: 'success', text: `Purchase Order ${po.poNumber} restored to Active register.` });
      await Promise.all([onRefreshParent(), loadErp()]);
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not restore purchase order.' });
    }
  };

  const handleRestoreExpense = async (ex: ExpenseRecord) => {
    setFeedback(null);
    try {
      await api.restoreExpense(ex.id);
      setFeedback({ type: 'success', text: `Expense voucher "${ex.paidTo}" restored & included in active totals.` });
      await loadErp();
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Could not restore expense.' });
    }
  };

  const TABS = [
    { id: 'sales_register', label: 'Sales Register', icon: BookOpen },
    { id: 'purchases', label: 'Purchases & Suppliers', icon: ShoppingBag },
    { id: 'inventory', label: 'Inventory & Stock Log', icon: Package },
    { id: 'payments', label: 'Payments & Dues', icon: CreditCard },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'notes', label: 'Credit / Debit Notes', icon: FileMinus },
    { id: 'gst_reports', label: 'GST & Financial Reports', icon: BarChart3 },
  ] as const;

  return (
    <div className="space-y-5">
      {/* Sub-navigation Strip */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  active ? 'bg-[#0B2D5C] text-white' : 'bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>
        <button
          type="button"
          onClick={loadErp}
          className="px-3 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 border border-slate-200 rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Ledger
        </button>
      </div>

      {feedback && (
        <div
          className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 ${
            feedback.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{feedback.text}</span>
          </div>
          <button type="button" onClick={() => setFeedback(null)} className="text-current opacity-70 hover:opacity-100 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 1. SALES REGISTER */}
      {subTab === 'sales_register' && (
        <div className="space-y-4">
          <RecordFilterBar
            search={salesFilter.search}
            onSearchChange={(val) => setSalesFilter((p) => ({ ...p, search: val, page: 1 }))}
            searchPlaceholder="Search invoice #, customer, GSTIN, place of supply..."
            status={salesFilter.status}
            onStatusChange={(val) => setSalesFilter((p) => ({ ...p, status: val, page: 1 }))}
            statusOptions={[
              { value: 'all', label: 'All Payment Statuses' },
              { value: 'Payment Pending', label: 'Payment Pending' },
              { value: 'Partially Paid', label: 'Partially Paid' },
              { value: 'Fully Paid', label: 'Fully Paid' },
            ]}
            dateFrom={salesFilter.dateFrom}
            onDateFromChange={(val) => setSalesFilter((p) => ({ ...p, dateFrom: val, page: 1 }))}
            dateTo={salesFilter.dateTo}
            onDateToChange={(val) => setSalesFilter((p) => ({ ...p, dateTo: val, page: 1 }))}
            sortBy={salesFilter.sortBy}
            sortDir={salesFilter.sortDir}
            sortOptions={[
              { value: 'date', label: 'Sort: Date' },
              { value: 'amount', label: 'Sort: Total' },
              { value: 'number', label: 'Sort: Invoice #' },
            ]}
            onSortChange={(sortBy, sortDir) => setSalesFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
            onClearFilters={() =>
              setSalesFilter({ search: '', status: 'all', dateFrom: '', dateTo: '', sortBy: 'date', sortDir: 'desc', page: 1 })
            }
          />

          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-950">GST Sales Register (B2B &amp; B2C Finalized Invoices)</h3>
                <p className="text-xs text-slate-500">
                  Invoice-wise taxable value, CGST, SGST, IGST, and payment collection status.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'kitchkraft-sales-register',
                      [
                        'Invoice No',
                        'Date',
                        'Customer',
                        'GSTIN',
                        'Place of Supply',
                        'Taxable',
                        'CGST',
                        'SGST',
                        'IGST',
                        'Total With Tax',
                        'Deposit Amount',
                        'Rest / Balance Amount',
                        'Payment Status',
                        'Confirmed Ledger Received',
                      ],
                      activeInvoices.map((i) => {
                        const dep = resolveInvoiceDepositFields(i);
                        return [
                          i.invoiceNumber,
                          i.invoiceDate,
                          i.companyName || i.customerName,
                          i.gstin || 'URP',
                          i.placeOfSupply,
                          i.taxableTotal,
                          i.cgstTotal,
                          i.sgstTotal,
                          i.igstTotal,
                          i.grandTotal,
                          dep.depositAmount,
                          dep.remainingBalance,
                          dep.paymentStatus,
                          i.paidAmount || 0,
                        ];
                      })
                    )
                  }
                  className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV / Excel
                </button>
                <button
                  type="button"
                  onClick={onOpenInvoiceModal}
                  className="px-4 py-2 bg-[#0B2D5C] hover:bg-[#082246] text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create Invoice
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Invoice #</th>
                    <th className="px-4 py-3">Date</th>
                    <th className="px-4 py-3">Customer / GSTIN</th>
                    <th className="px-4 py-3 text-right">Taxable</th>
                    <th className="px-4 py-3 text-right">Total GST</th>
                    <th className="px-4 py-3 text-right">Total With Tax</th>
                    <th className="px-4 py-3 text-right">Deposit / Balance</th>
                    <th className="px-4 py-3">Payment Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {salesPage.items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                        No finalized invoices match the current filter.
                      </td>
                    </tr>
                  ) : (
                    salesPage.items.map((inv) => {
                      const dep = resolveInvoiceDepositFields(inv);
                      return (
                        <tr key={inv.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3 font-mono font-bold text-slate-900">{inv.invoiceNumber}</td>
                          <td className="px-4 py-3 font-mono text-slate-600">{inv.invoiceDate}</td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-slate-900">{inv.companyName || inv.customerName}</div>
                            <div className="text-[10px] font-mono text-slate-500">{inv.gstin || 'Unregistered (B2C)'}</div>
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">₹{formatINRCurrency(inv.taxableTotal)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">₹{formatINRCurrency(inv.totalGst)}</td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums font-bold text-slate-950">
                            ₹{formatINRCurrency(inv.grandTotal)}
                          </td>
                          <td className="px-4 py-3 text-right font-mono tabular-nums">
                            <div className="text-[11px] text-slate-700">Dep: ₹{formatINRCurrency(dep.depositAmount)}</div>
                            <div className="text-[11px] font-bold text-[#0B2D5C]">Bal: ₹{formatINRCurrency(dep.remainingBalance)}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div
                              className={`text-[11px] font-bold ${
                                dep.paymentStatus === 'Fully Paid'
                                  ? 'text-emerald-700'
                                  : dep.paymentStatus === 'Partially Paid'
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {dep.paymentStatus}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                              Ledger: ₹{formatINRCurrency(inv.paidAmount || 0, false)}
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                            {onViewInvoice && (
                              <button
                                type="button"
                                onClick={() => onViewInvoice(inv)}
                                className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                View
                              </button>
                            )}
                            {onEditInvoice && (
                              <button
                                type="button"
                                onClick={() => onEditInvoice(inv)}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Edit className="w-3 h-3" />
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryTarget({
                                  entityType: 'invoice',
                                  entityId: inv.id,
                                  recordLabel: inv.invoiceNumber,
                                })
                              }
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="View Audit History"
                            >
                              <History className="w-3 h-3" />
                              History
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <RecordPaginationBar
              page={salesPage.page}
              totalPages={salesPage.totalPages}
              totalCount={salesPage.totalCount}
              startIndex={salesPage.startIndex}
              endIndex={salesPage.endIndex}
              onPageChange={(page) => setSalesFilter((p) => ({ ...p, page }))}
              itemLabel="invoices"
            />
          </div>
        </div>
      )}

      {/* 2. PURCHASES & SUPPLIERS */}
      {subTab === 'purchases' && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={handleCreatePurchase} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="font-bold text-sm text-slate-950">Record Purchase Bill / Purchase Return</div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Supplier *</label>
                  <select
                    required
                    value={newPurchase.supplierId}
                    onChange={(e) => setNewPurchase({ ...newPurchase, supplierId: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="">Select Supplier</option>
                    {activeSuppliersForDropdown.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.city})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Supplier Bill / Invoice No.</label>
                  <input
                    type="text"
                    value={newPurchase.supplierInvoiceNumber}
                    onChange={(e) => setNewPurchase({ ...newPurchase, supplierInvoiceNumber: e.target.value })}
                    placeholder="e.g. SUP/25-26/412"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Link Inventory Product (Optional for Auto Stock-In)</label>
                  <select
                    value={newPurchase.productId}
                    onChange={(e) => {
                      const prod = products.find((p) => p.id === e.target.value);
                      setNewPurchase({
                        ...newPurchase,
                        productId: e.target.value,
                        description: prod ? prod.name : newPurchase.description,
                        hsnCode: prod?.hsnCode || newPurchase.hsnCode,
                      });
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="">-- Raw Material / General Purchase (No SKU Link) --</option>
                    {products.slice(0, 60).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.sku} — {p.name} (Stock: {p.stockQuantity})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Material / Item Description *</label>
                  <input
                    type="text"
                    required
                    value={newPurchase.description}
                    onChange={(e) => setNewPurchase({ ...newPurchase, description: e.target.value })}
                    placeholder="e.g. SS 304 16G Matt Sheets / Compressor Unit"
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Quantity *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newPurchase.quantity}
                    onChange={(e) => setNewPurchase({ ...newPurchase, quantity: Number(e.target.value) || 1 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Unit Rate (₹) *</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={newPurchase.unitPrice}
                    onChange={(e) => setNewPurchase({ ...newPurchase, unitPrice: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPurchase.isReturn}
                    onChange={(e) => setNewPurchase({ ...newPurchase, isReturn: e.target.checked })}
                  />
                  <span className="font-semibold text-amber-800">Mark as Purchase Return</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newPurchase.applyStockUpdate}
                    onChange={(e) => setNewPurchase({ ...newPurchase, applyStockUpdate: e.target.checked })}
                  />
                  <span className="font-semibold text-slate-700">Auto-update Inventory Stock</span>
                </label>
              </div>
              <button
                type="submit"
                disabled={Boolean(submittingForm)}
                className="w-full py-2.5 bg-[#0B2D5C] hover:bg-[#082246] text-white font-bold rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submittingForm === 'purchase' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {submittingForm === 'purchase' ? 'Saving Purchase...' : 'Save Purchase Record'}
              </button>
            </form>

            {/* Add Supplier Master */}
            <form onSubmit={handleSaveSupplier} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="font-bold text-sm text-slate-950">Add Vendor / Supplier Master</div>
              <div className="grid grid-cols-2 gap-3">
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Supplier Company Name *</label>
                  <input
                    type="text"
                    required
                    value={newSupplier.name}
                    onChange={(e) => setNewSupplier({ ...newSupplier, name: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Contact Person</label>
                  <input
                    type="text"
                    value={newSupplier.contactPerson}
                    onChange={(e) => setNewSupplier({ ...newSupplier, contactPerson: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">GSTIN</label>
                  <input
                    type="text"
                    value={newSupplier.gstin}
                    onChange={(e) => setNewSupplier({ ...newSupplier, gstin: e.target.value.toUpperCase() })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Phone</label>
                  <input
                    type="text"
                    value={newSupplier.phone}
                    onChange={(e) => setNewSupplier({ ...newSupplier, phone: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">City</label>
                  <input
                    type="text"
                    value={newSupplier.city}
                    onChange={(e) => setNewSupplier({ ...newSupplier, city: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-semibold text-slate-600 mb-1">Primary Materials Supplied</label>
                  <input
                    type="text"
                    value={newSupplier.supplies}
                    onChange={(e) => setNewSupplier({ ...newSupplier, supplies: e.target.value })}
                    placeholder="SS 304 Coils, Compressors, Brass Burners..."
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={Boolean(submittingForm)}
                className="w-full py-2.5 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submittingForm === 'supplier' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {submittingForm === 'supplier' ? 'Saving Supplier...' : 'Save Supplier'}
              </button>
            </form>
          </div>

          {/* SUPPLIERS MASTER DIRECTORY TABLE */}
          <div className="space-y-3">
            <RecordFilterBar
              search={supplierFilter.search}
              onSearchChange={(val) => setSupplierFilter((p) => ({ ...p, search: val, page: 1 }))}
              searchPlaceholder="Search suppliers by company, contact, GSTIN, city, materials..."
              archivedMode={supplierFilter.archivedMode}
              onArchivedModeChange={(mode) => setSupplierFilter((p) => ({ ...p, archivedMode: mode, page: 1 }))}
              activeCount={suppliersPage.activeCount}
              archivedCount={suppliersPage.archivedCount}
              sortBy={supplierFilter.sortBy}
              sortDir={supplierFilter.sortDir}
              sortOptions={[
                { value: 'name', label: 'Sort: Supplier Name' },
                { value: 'city', label: 'Sort: City' },
              ]}
              onSortChange={(sortBy, sortDir) => setSupplierFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
              onClearFilters={() =>
                setSupplierFilter({ search: '', archivedMode: 'active', sortBy: 'name', sortDir: 'asc', page: 1 })
              }
            />

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-900 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[#0B2D5C]" />
                  Vendor / Supplier Master Directory ({suppliersPage.totalCount})
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Supplier Name &amp; Contact</th>
                      <th className="px-4 py-3">GSTIN</th>
                      <th className="px-4 py-3">City &amp; Phone</th>
                      <th className="px-4 py-3">Materials Supplied</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {suppliersPage.items.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No suppliers match the current filter.
                        </td>
                      </tr>
                    ) : (
                      suppliersPage.items.map((sup) => (
                        <tr key={sup.id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            <div className="font-bold text-slate-900">{sup.name}</div>
                            <div className="text-[11px] text-slate-500">
                              {sup.contactPerson || '—'} {sup.email ? `• ${sup.email}` : ''}
                            </div>
                          </td>
                          <td className="px-4 py-3 font-mono text-slate-700">{sup.gstin || '—'}</td>
                          <td className="px-4 py-3">
                            <div className="text-slate-800">{sup.city || '—'}</div>
                            <div className="text-[11px] font-mono text-slate-500">{sup.phone || '—'}</div>
                          </td>
                          <td className="px-4 py-3 text-slate-600 max-w-xs truncate">{sup.supplies || '—'}</td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[11px] ${
                                sup.archived
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-emerald-100 text-emerald-800'
                              }`}
                            >
                              {sup.archived ? 'Archived' : 'Active'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => setViewRecord({ kind: 'supplier', data: sup })}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              View
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                const copy = { ...sup };
                                setEditSupplier(copy);
                                setEditSupplierInitial(JSON.stringify(copy));
                              }}
                              className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Edit className="w-3 h-3" />
                              Edit
                            </button>
                            {sup.archived ? (
                              <button
                                type="button"
                                onClick={() => handleRestoreSupplier(sup)}
                                className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                Restore
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  setConfirmTarget({
                                    entityType: 'supplier',
                                    entityId: sup.id,
                                    recordLabel: sup.name,
                                    preferredMode: 'auto',
                                  })
                                }
                                className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Archive className="w-3 h-3" />
                                Archive
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryTarget({
                                  entityType: 'supplier',
                                  entityId: sup.id,
                                  recordLabel: sup.name,
                                })
                              }
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              History
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <RecordPaginationBar
                page={suppliersPage.page}
                totalPages={suppliersPage.totalPages}
                totalCount={suppliersPage.totalCount}
                startIndex={suppliersPage.startIndex}
                endIndex={suppliersPage.endIndex}
                onPageChange={(page) => setSupplierFilter((p) => ({ ...p, page }))}
                itemLabel="suppliers"
              />
            </div>
          </div>

          {/* PURCHASE REGISTER TABLE */}
          <div className="space-y-3">
            <RecordFilterBar
              search={poFilter.search}
              onSearchChange={(val) => setPoFilter((p) => ({ ...p, search: val, page: 1 }))}
              searchPlaceholder="Search PO #, supplier, supplier invoice #, notes..."
              status={poFilter.status}
              onStatusChange={(val) => setPoFilter((p) => ({ ...p, status: val, page: 1 }))}
              statusOptions={[
                { value: 'all', label: 'All PO Statuses' },
                { value: 'Draft', label: 'Draft' },
                { value: 'Sent', label: 'Sent' },
                { value: 'Received', label: 'Received' },
                { value: 'Completed', label: 'Completed' },
                { value: 'Returned', label: 'Purchase Return' },
                { value: 'Cancelled', label: 'Cancelled' },
              ]}
              archivedMode={poFilter.archivedMode}
              onArchivedModeChange={(mode) => setPoFilter((p) => ({ ...p, archivedMode: mode, page: 1 }))}
              activeCount={purchasesPage.activeCount}
              archivedCount={purchasesPage.archivedCount}
              dateFrom={poFilter.dateFrom}
              onDateFromChange={(val) => setPoFilter((p) => ({ ...p, dateFrom: val, page: 1 }))}
              dateTo={poFilter.dateTo}
              onDateToChange={(val) => setPoFilter((p) => ({ ...p, dateTo: val, page: 1 }))}
              sortBy={poFilter.sortBy}
              sortDir={poFilter.sortDir}
              sortOptions={[
                { value: 'date', label: 'Sort: Date' },
                { value: 'amount', label: 'Sort: Total' },
                { value: 'poNumber', label: 'Sort: PO #' },
              ]}
              onSortChange={(sortBy, sortDir) => setPoFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
              onClearFilters={() =>
                setPoFilter({
                  search: '',
                  status: 'all',
                  archivedMode: 'active',
                  dateFrom: '',
                  dateTo: '',
                  sortBy: 'date',
                  sortDir: 'desc',
                  page: 1,
                })
              }
            />

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-900">Purchase Register &amp; Returns ({purchasesPage.totalCount})</span>
                <button
                  type="button"
                  onClick={() =>
                    exportCsv(
                      'kitchkraft-purchase-register',
                      ['PO No', 'Date', 'Supplier', 'Supplier Bill', 'Taxable', 'GST', 'Total', 'Type', 'Status'],
                      purchaseOrders.map((po) => [
                        po.poNumber,
                        po.date,
                        po.supplierName,
                        po.supplierInvoiceNumber || '',
                        po.taxableAmount || po.totalAmount,
                        po.gstAmount || 0,
                        po.totalAmount,
                        po.isReturn ? 'Purchase Return' : 'Purchase',
                        po.status,
                      ])
                    )
                  }
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">PO / Voucher #</th>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Supplier</th>
                      <th className="px-4 py-3 text-right">Total (incl. GST)</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {purchasesPage.items.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No purchase orders match the current filter.
                        </td>
                      </tr>
                    ) : (
                      purchasesPage.items.map((po) => {
                        const firstItem = po.items?.[0];
                        return (
                          <tr key={po.id} className="hover:bg-slate-50/70">
                            <td className="px-4 py-3 font-mono font-bold text-slate-900">
                              {po.poNumber}
                              {po.supplierInvoiceNumber && (
                                <div className="text-[10px] text-slate-500">Bill: {po.supplierInvoiceNumber}</div>
                              )}
                            </td>
                            <td className="px-4 py-3 font-mono text-slate-600">{po.date}</td>
                            <td className="px-4 py-3 font-semibold text-slate-800">{po.supplierName}</td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 tabular-nums">
                              ₹{po.totalAmount.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-3">
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                                  po.status === 'Cancelled'
                                    ? 'bg-rose-100 text-rose-800'
                                    : po.archived
                                    ? 'bg-amber-100 text-amber-800'
                                    : po.isReturn
                                    ? 'bg-amber-100 text-amber-900'
                                    : po.status === 'Completed'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {po.archived ? 'Archived' : po.isReturn ? 'Purchase Return' : po.status}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap space-x-1">
                              <button
                                type="button"
                                onClick={() => setViewRecord({ kind: 'purchase_order', data: po })}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                View
                              </button>
                              {po.status !== 'Cancelled' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const draft = {
                                      id: po.id,
                                      poNumber: po.poNumber,
                                      supplierId: po.supplierId,
                                      supplierName: po.supplierName,
                                      supplierGstin: po.supplierGstin,
                                      supplierInvoiceNumber: po.supplierInvoiceNumber || '',
                                      date: po.date,
                                      status: po.status,
                                      notes: po.notes || '',
                                      description: firstItem?.description || 'Material Purchase',
                                      hsnCode: firstItem?.hsnCode || '7219',
                                      quantity: Number(firstItem?.quantity || 1),
                                      unit: firstItem?.unit || 'Nos',
                                      unitPrice: Number(firstItem?.unitPrice || 0),
                                      gstRate: Number(firstItem?.gstRate ?? 18),
                                      productId: firstItem?.productId,
                                      isReturn: po.isReturn,
                                    };
                                    setEditPurchase(draft);
                                    setEditPurchaseInitial(JSON.stringify(draft));
                                  }}
                                  className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit className="w-3 h-3" />
                                  Edit
                                </button>
                              )}
                              {po.archived ? (
                                <button
                                  type="button"
                                  onClick={() => handleRestorePurchase(po)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Restore
                                </button>
                              ) : (
                                <>
                                  {po.status !== 'Cancelled' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmTarget({
                                          entityType: 'purchase_order',
                                          entityId: po.id,
                                          recordLabel: po.poNumber,
                                          preferredMode: 'cancel',
                                        })
                                      }
                                      className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Ban className="w-3 h-3" />
                                      Cancel
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setConfirmTarget({
                                        entityType: 'purchase_order',
                                        entityId: po.id,
                                        recordLabel: po.poNumber,
                                        preferredMode: 'archive',
                                      })
                                    }
                                    className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <Archive className="w-3 h-3" />
                                    Archive
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryTarget({
                                    entityType: 'purchase_order',
                                    entityId: po.id,
                                    recordLabel: po.poNumber,
                                  })
                                }
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <History className="w-3 h-3" />
                                History
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <RecordPaginationBar
                page={purchasesPage.page}
                totalPages={purchasesPage.totalPages}
                totalCount={purchasesPage.totalCount}
                startIndex={purchasesPage.startIndex}
                endIndex={purchasesPage.endIndex}
                onPageChange={(page) => setPoFilter((p) => ({ ...p, page }))}
                itemLabel="purchase orders"
              />
            </div>
          </div>
        </div>
      )}

      {/* 3. INVENTORY & STOCK MOVEMENTS */}
      {subTab === 'inventory' && (
        <div className="space-y-6 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleStockAdjustment} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="font-bold text-sm text-slate-950">Audited Stock In / Out / Adjustment</div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Product *</label>
                <select
                  required
                  value={stockAdj.productId}
                  onChange={(e) => setStockAdj({ ...stockAdj, productId: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="">Select Equipment</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} — {p.name} (Current: {p.stockQuantity})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Movement Type *</label>
                  <select
                    value={stockAdj.movementType}
                    onChange={(e) =>
                      setStockAdj({ ...stockAdj, movementType: e.target.value as StockMovementRecord['movementType'] })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="Stock In">Stock In (+)</option>
                    <option value="Stock Out">Stock Out (-)</option>
                    <option value="Manual Adjustment">Manual Adjustment (+/-)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Quantity *</label>
                  <input
                    type="number"
                    required
                    value={stockAdj.quantity}
                    onChange={(e) => setStockAdj({ ...stockAdj, quantity: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Reference Doc (Optional)</label>
                <input
                  type="text"
                  value={stockAdj.referenceNumber}
                  onChange={(e) => setStockAdj({ ...stockAdj, referenceNumber: e.target.value })}
                  placeholder="GRN / Dispatch Challan #"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Mandatory Audit Reason *</label>
                <input
                  type="text"
                  required
                  minLength={3}
                  value={stockAdj.reason}
                  onChange={(e) => setStockAdj({ ...stockAdj, reason: e.target.value })}
                  placeholder="e.g. Finished fabrication batch #14 received"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={Boolean(submittingForm)}
                className="w-full py-2.5 bg-[#0B2D5C] hover:bg-[#082246] text-white font-bold rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submittingForm === 'stock' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {submittingForm === 'stock' ? 'Saving Stock Movement...' : 'Commit Stock Movement'}
              </button>
            </form>

            {/* Low Stock Alerts */}
            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="font-bold text-sm text-slate-950 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                  Low-Stock &amp; Reorder Alerts ({lowStockProducts.length})
                </div>
              </div>
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                {lowStockProducts.length === 0 ? (
                  <p className="py-6 text-center text-slate-400">All products are above minimum stock levels.</p>
                ) : (
                  lowStockProducts.slice(0, 20).map((p) => (
                    <div key={p.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold text-slate-900">{p.name}</div>
                        <div className="text-[11px] font-mono text-slate-500">
                          {p.sku} &bull; {p.categoryName}
                        </div>
                      </div>
                      <div className="text-right font-mono">
                        <span className="px-2 py-0.5 bg-red-100 text-red-700 font-bold rounded-md">
                          Stock: {p.stockQuantity}
                        </span>
                        <div className="text-[10px] text-slate-400 mt-0.5">Min Alert: {p.lowStockThreshold ?? 2}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          <RecordFilterBar
            search={stockFilter.search}
            onSearchChange={(val) => setStockFilter((p) => ({ ...p, search: val, page: 1 }))}
            searchPlaceholder="Search product, SKU, reason, actor, reference..."
            status={stockFilter.status}
            onStatusChange={(val) => setStockFilter((p) => ({ ...p, status: val, page: 1 }))}
            statusOptions={[
              { value: 'all', label: 'All Movement Types' },
              { value: 'Stock In', label: 'Stock In' },
              { value: 'Stock Out', label: 'Stock Out' },
              { value: 'Purchase', label: 'Purchase' },
              { value: 'Sales Dispatch', label: 'Sales Dispatch' },
              { value: 'Manual Adjustment', label: 'Manual Adjustment' },
            ]}
            dateFrom={stockFilter.dateFrom}
            onDateFromChange={(val) => setStockFilter((p) => ({ ...p, dateFrom: val, page: 1 }))}
            dateTo={stockFilter.dateTo}
            onDateToChange={(val) => setStockFilter((p) => ({ ...p, dateTo: val, page: 1 }))}
            sortBy={stockFilter.sortBy}
            sortDir={stockFilter.sortDir}
            sortOptions={[
              { value: 'timestamp', label: 'Sort: Time' },
              { value: 'product', label: 'Sort: Product' },
              { value: 'change', label: 'Sort: Qty Change' },
            ]}
            onSortChange={(sortBy, sortDir) => setStockFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
            onClearFilters={() =>
              setStockFilter({ search: '', status: 'all', dateFrom: '', dateTo: '', sortBy: 'timestamp', sortDir: 'desc', page: 1 })
            }
          />

          {/* Movement Ledger */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900">
              Stock Movement History ({stockPage.totalCount})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3 text-right">Change</th>
                    <th className="px-4 py-3 text-right">Closing</th>
                    <th className="px-4 py-3">Reason &amp; By</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {stockPage.items.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        No audited stock movements match the current filter.
                      </td>
                    </tr>
                  ) : (
                    stockPage.items.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-mono text-[11px] text-slate-500">
                          {new Date(m.timestamp).toLocaleString('en-IN')}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-slate-900">{m.productName}</div>
                          <div className="text-[10px] font-mono text-slate-400">{m.sku}</div>
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-700">
                          {m.movementType}
                          {m.isReversed && (
                            <span className="ml-1.5 px-1.5 py-0.5 bg-purple-100 text-purple-800 rounded text-[10px]">
                              Reversed
                            </span>
                          )}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono font-bold tabular-nums ${
                            m.quantityChange >= 0 ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {m.quantityChange >= 0 ? `+${m.quantityChange}` : m.quantityChange}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">{m.newStock}</td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {m.reason} <span className="text-slate-400">({m.actorName})</span>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                          <button
                            type="button"
                            onClick={() => setViewRecord({ kind: 'stock_movement', data: m })}
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            View
                          </button>
                          {!m.isReversed && !m.reversalOfMovementId && (
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmTarget({
                                  entityType: 'stock_movement',
                                  entityId: m.id,
                                  recordLabel: `${m.productName} (${m.quantityChange >= 0 ? '+' : ''}${m.quantityChange})`,
                                  preferredMode: 'reverse',
                                })
                              }
                              className="px-2 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Reverse
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setHistoryTarget({
                                entityType: 'stock_movement',
                                entityId: m.id,
                                recordLabel: `${m.sku} Stock Log`,
                              })
                            }
                            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <History className="w-3 h-3" />
                            History
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <RecordPaginationBar
              page={stockPage.page}
              totalPages={stockPage.totalPages}
              totalCount={stockPage.totalCount}
              startIndex={stockPage.startIndex}
              endIndex={stockPage.endIndex}
              onPageChange={(page) => setStockFilter((p) => ({ ...p, page }))}
              itemLabel="movements"
            />
          </div>
        </div>
      )}

      {/* 4. PAYMENTS RECEIVED & MADE */}
      {subTab === 'payments' && (
        <div className="space-y-4 text-xs">
          <RecordFilterBar
            search={paymentFilter.search}
            onSearchChange={(val) => setPaymentFilter((p) => ({ ...p, search: val, page: 1 }))}
            searchPlaceholder="Search party, UTR/cheque ref, invoice/PO ref, mode..."
            status={paymentFilter.status}
            onStatusChange={(val) => setPaymentFilter((p) => ({ ...p, status: val, page: 1 }))}
            statusOptions={[
              { value: 'all', label: 'All Payment Entries' },
              { value: 'Received', label: 'Received' },
              { value: 'Made', label: 'Made' },
              { value: 'Reversed', label: 'Reversed' },
            ]}
            dateFrom={paymentFilter.dateFrom}
            onDateFromChange={(val) => setPaymentFilter((p) => ({ ...p, dateFrom: val, page: 1 }))}
            dateTo={paymentFilter.dateTo}
            onDateToChange={(val) => setPaymentFilter((p) => ({ ...p, dateTo: val, page: 1 }))}
            sortBy={paymentFilter.sortBy}
            sortDir={paymentFilter.sortDir}
            sortOptions={[
              { value: 'date', label: 'Sort: Date' },
              { value: 'amount', label: 'Sort: Amount' },
              { value: 'party', label: 'Sort: Party Name' },
            ]}
            onSortChange={(sortBy, sortDir) => setPaymentFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
            onClearFilters={() =>
              setPaymentFilter({ search: '', status: 'all', dateFrom: '', dateTo: '', sortBy: 'date', sortDir: 'desc', page: 1 })
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleRecordPayment} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 self-start">
              <div className="font-bold text-sm text-slate-950">Record Payment Received / Made</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Entry Type</label>
                  <select
                    value={newPayment.type}
                    onChange={(e) =>
                      setNewPayment({
                        ...newPayment,
                        type: e.target.value as 'Received' | 'Made',
                        partyType: e.target.value === 'Received' ? 'Customer' : 'Supplier',
                        referenceType: e.target.value === 'Received' ? 'Invoice' : 'PurchaseOrder',
                      })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="Received">Payment Received</option>
                    <option value="Made">Payment Made</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Mode</label>
                  <select
                    value={newPayment.paymentMode}
                    onChange={(e) =>
                      setNewPayment({ ...newPayment, paymentMode: e.target.value as PaymentLedgerEntry['paymentMode'] })
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Customer / Supplier Name *</label>
                <input
                  type="text"
                  required
                  value={newPayment.partyName}
                  onChange={(e) => setNewPayment({ ...newPayment, partyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newPayment.amount}
                    onChange={(e) => setNewPayment({ ...newPayment, amount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">UTR / Cheque Ref *</label>
                  <input
                    type="text"
                    required
                    value={newPayment.utrOrRef}
                    onChange={(e) => setNewPayment({ ...newPayment, utrOrRef: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Reference Invoice / PO #</label>
                <input
                  type="text"
                  value={newPayment.referenceNumber}
                  onChange={(e) => setNewPayment({ ...newPayment, referenceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={Boolean(submittingForm)}
                className="w-full py-2.5 bg-[#0B2D5C] hover:bg-[#082246] text-white font-bold rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submittingForm === 'payment' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {submittingForm === 'payment' ? 'Posting Payment...' : 'Post to Payment Ledger'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-slate-900">Payment Ledger ({paymentsPage.totalCount} entries)</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  Receivables: ₹{(summary?.totalReceivables || 0).toLocaleString('en-IN')} | Payables: ₹
                  {(summary?.totalPayables || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Type</th>
                      <th className="px-4 py-3">Party &amp; Ref</th>
                      <th className="px-4 py-3">Mode &amp; UTR</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {paymentsPage.items.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-400">
                          No payment ledger entries match the current filter.
                        </td>
                      </tr>
                    ) : (
                      paymentsPage.items.map((p) => (
                        <tr key={p.id} className={p.isReversed ? 'bg-slate-50/80 opacity-75' : 'hover:bg-slate-50/70'}>
                          <td className="px-4 py-2.5 font-mono text-slate-600">{p.date}</td>
                          <td className="px-4 py-2.5">
                            <span
                              className={`px-2 py-0.5 rounded-md font-bold text-[11px] ${
                                p.isReversed
                                  ? 'bg-purple-100 text-purple-800'
                                  : p.reversalOfEntryId
                                  ? 'bg-amber-100 text-amber-800'
                                  : p.type === 'Received'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-red-100 text-red-700'
                              }`}
                            >
                              {p.isReversed ? 'Reversed' : p.reversalOfEntryId ? 'Contra Reversal' : p.type}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-slate-900">{p.partyName}</div>
                            {p.referenceNumber && (
                              <div className="text-[10px] font-mono text-slate-500">Ref: {p.referenceNumber}</div>
                            )}
                          </td>
                          <td className="px-4 py-2.5 font-mono text-[11px] text-slate-600">
                            {p.paymentMode} &bull; {p.utrOrRef}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-950 tabular-nums">
                            ₹{p.amount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => setViewRecord({ kind: 'payment_entry', data: p })}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              View
                            </button>
                            {!p.isReversed && !p.reversalOfEntryId && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const draft = {
                                      id: p.id,
                                      date: p.date,
                                      partyName: p.partyName,
                                      paymentMode: p.paymentMode,
                                      utrOrRef: p.utrOrRef,
                                      notes: p.notes || '',
                                    };
                                    setEditPayment(draft);
                                    setEditPaymentInitial(JSON.stringify(draft));
                                  }}
                                  className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit className="w-3 h-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmTarget({
                                      entityType: 'payment_entry',
                                      entityId: p.id,
                                      recordLabel: `${p.partyName} (₹${p.amount.toLocaleString('en-IN')} · ${p.utrOrRef})`,
                                      preferredMode: 'reverse',
                                    })
                                  }
                                  className="px-2 py-1 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Reverse
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryTarget({
                                  entityType: 'payment_entry',
                                  entityId: p.id,
                                  recordLabel: `${p.partyName} (${p.utrOrRef})`,
                                })
                              }
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              History
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <RecordPaginationBar
                page={paymentsPage.page}
                totalPages={paymentsPage.totalPages}
                totalCount={paymentsPage.totalCount}
                startIndex={paymentsPage.startIndex}
                endIndex={paymentsPage.endIndex}
                onPageChange={(page) => setPaymentFilter((p) => ({ ...p, page }))}
                itemLabel="payments"
              />
            </div>
          </div>
        </div>
      )}

      {/* 5. EXPENSES */}
      {subTab === 'expenses' && (
        <div className="space-y-4 text-xs">
          <RecordFilterBar
            search={expenseFilter.search}
            onSearchChange={(val) => setExpenseFilter((p) => ({ ...p, search: val, page: 1 }))}
            searchPlaceholder="Search paid to, description, category, voucher ref..."
            status={expenseFilter.status}
            onStatusChange={(val) => setExpenseFilter((p) => ({ ...p, status: val, page: 1 }))}
            statusOptions={[
              { value: 'all', label: 'All Categories' },
              { value: 'Raw Materials', label: 'Raw Materials' },
              { value: 'Staff Wages', label: 'Staff Wages' },
              { value: 'Freight & Logistics', label: 'Freight & Logistics' },
              { value: 'Factory Electricity & Power', label: 'Factory Electricity & Power' },
              { value: 'Foundry Consumables', label: 'Foundry Consumables' },
              { value: 'Maintenance', label: 'Maintenance' },
              { value: 'Miscellaneous', label: 'Miscellaneous' },
            ]}
            archivedMode={expenseFilter.archivedMode}
            onArchivedModeChange={(mode) => setExpenseFilter((p) => ({ ...p, archivedMode: mode, page: 1 }))}
            archivedLabel="Voided"
            activeCount={expensesPage.activeCount}
            archivedCount={expensesPage.archivedCount}
            dateFrom={expenseFilter.dateFrom}
            onDateFromChange={(val) => setExpenseFilter((p) => ({ ...p, dateFrom: val, page: 1 }))}
            dateTo={expenseFilter.dateTo}
            onDateToChange={(val) => setExpenseFilter((p) => ({ ...p, dateTo: val, page: 1 }))}
            sortBy={expenseFilter.sortBy}
            sortDir={expenseFilter.sortDir}
            sortOptions={[
              { value: 'date', label: 'Sort: Date' },
              { value: 'amount', label: 'Sort: Amount' },
              { value: 'paidTo', label: 'Sort: Paid To' },
            ]}
            onSortChange={(sortBy, sortDir) => setExpenseFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
            onClearFilters={() =>
              setExpenseFilter({
                search: '',
                status: 'all',
                archivedMode: 'active',
                dateFrom: '',
                dateTo: '',
                sortBy: 'date',
                sortDir: 'desc',
                page: 1,
              })
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleAddExpense} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 self-start">
              <div className="font-bold text-sm text-slate-950">Record Operational Expense</div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Category</label>
                <select
                  value={newExpense.category}
                  onChange={(e) => setNewExpense({ ...newExpense, category: e.target.value as ExpenseRecord['category'] })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg"
                >
                  <option value="Raw Materials">Raw Materials</option>
                  <option value="Staff Wages">Staff Wages &amp; Fabrication</option>
                  <option value="Freight & Logistics">Freight &amp; Logistics</option>
                  <option value="Factory Electricity & Power">Factory Electricity &amp; Power</option>
                  <option value="Foundry Consumables">Foundry Consumables</option>
                  <option value="Maintenance">Maintenance</option>
                  <option value="Miscellaneous">Miscellaneous</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Paid To *</label>
                <input
                  type="text"
                  required
                  value={newExpense.paidTo}
                  onChange={(e) => setNewExpense({ ...newExpense, paidTo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Description *</label>
                <input
                  type="text"
                  required
                  value={newExpense.description}
                  onChange={(e) => setNewExpense({ ...newExpense, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newExpense.amount}
                    onChange={(e) => setNewExpense({ ...newExpense, amount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Voucher / Ref</label>
                  <input
                    type="text"
                    value={newExpense.receiptReference}
                    onChange={(e) => setNewExpense({ ...newExpense, receiptReference: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={Boolean(submittingForm)}
                className="w-full py-2.5 bg-[#0B2D5C] hover:bg-[#082246] text-white font-bold rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submittingForm === 'expense' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {submittingForm === 'expense' ? 'Saving Expense...' : 'Save Expense Voucher'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
                <span className="font-bold text-slate-900">Expense Register ({expensesPage.totalCount})</span>
                <span className="font-mono text-slate-600 tabular-nums">
                  Active Total: ₹{(summary?.totalExpenses || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Date</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3">Paid To &amp; Description</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {expensesPage.items.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          No expense vouchers match the current filter.
                        </td>
                      </tr>
                    ) : (
                      expensesPage.items.map((ex) => {
                        const isVoid = Boolean(ex.voided || ex.archived);
                        return (
                          <tr key={ex.id} className={isVoid ? 'bg-orange-50/40 opacity-75' : 'hover:bg-slate-50/70'}>
                            <td className="px-4 py-2.5 font-mono text-slate-600">{ex.date}</td>
                            <td className="px-4 py-2.5 font-semibold text-slate-700">
                              {ex.category}
                              {isVoid && (
                                <span className="ml-1.5 px-1.5 py-0.5 bg-orange-100 text-orange-800 rounded text-[10px]">
                                  Voided
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-2.5">
                              <div className="font-semibold text-slate-900">{ex.paidTo}</div>
                              <div className="text-[11px] text-slate-500">{ex.description}</div>
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 tabular-nums">
                              ₹{ex.amount.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                              <button
                                type="button"
                                onClick={() => setViewRecord({ kind: 'expense', data: ex })}
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3 h-3" />
                                View
                              </button>
                              {!isVoid && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const draft = {
                                      id: ex.id,
                                      date: ex.date,
                                      category: ex.category,
                                      paidTo: ex.paidTo,
                                      description: ex.description,
                                      amount: Number(ex.amount || 0),
                                      paymentMode: ex.paymentMode,
                                      receiptReference: ex.receiptReference || '',
                                    };
                                    setEditExpense(draft);
                                    setEditExpenseInitial(JSON.stringify(draft));
                                  }}
                                  className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit className="w-3 h-3" />
                                  Edit
                                </button>
                              )}
                              {isVoid ? (
                                <button
                                  type="button"
                                  onClick={() => handleRestoreExpense(ex)}
                                  className="px-2 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  Restore
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmTarget({
                                      entityType: 'expense',
                                      entityId: ex.id,
                                      recordLabel: `${ex.paidTo} — ₹${ex.amount.toLocaleString('en-IN')}`,
                                      preferredMode: 'void',
                                    })
                                  }
                                  className="px-2 py-1 bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Ban className="w-3 h-3" />
                                  Void
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setHistoryTarget({
                                    entityType: 'expense',
                                    entityId: ex.id,
                                    recordLabel: `${ex.paidTo} (${ex.date})`,
                                  })
                                }
                                className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <History className="w-3 h-3" />
                                History
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
              <RecordPaginationBar
                page={expensesPage.page}
                totalPages={expensesPage.totalPages}
                totalCount={expensesPage.totalCount}
                startIndex={expensesPage.startIndex}
                endIndex={expensesPage.endIndex}
                onPageChange={(page) => setExpenseFilter((p) => ({ ...p, page }))}
                itemLabel="expenses"
              />
            </div>
          </div>
        </div>
      )}

      {/* 6. CREDIT & DEBIT NOTES */}
      {subTab === 'notes' && (
        <div className="space-y-4 text-xs">
          <RecordFilterBar
            search={noteFilter.search}
            onSearchChange={(val) => setNoteFilter((p) => ({ ...p, search: val, page: 1 }))}
            searchPlaceholder="Search note #, party, GSTIN, reference invoice, reason..."
            status={noteFilter.status}
            onStatusChange={(val) => setNoteFilter((p) => ({ ...p, status: val, page: 1 }))}
            statusOptions={[
              { value: 'all', label: 'All Notes' },
              { value: 'Credit Note', label: 'Credit Note' },
              { value: 'Debit Note', label: 'Debit Note' },
              { value: 'Cancelled', label: 'Cancelled' },
            ]}
            dateFrom={noteFilter.dateFrom}
            onDateFromChange={(val) => setNoteFilter((p) => ({ ...p, dateFrom: val, page: 1 }))}
            dateTo={noteFilter.dateTo}
            onDateToChange={(val) => setNoteFilter((p) => ({ ...p, dateTo: val, page: 1 }))}
            sortBy={noteFilter.sortBy}
            sortDir={noteFilter.sortDir}
            sortOptions={[
              { value: 'date', label: 'Sort: Date' },
              { value: 'amount', label: 'Sort: Total' },
              { value: 'noteNumber', label: 'Sort: Note #' },
            ]}
            onSortChange={(sortBy, sortDir) => setNoteFilter((p) => ({ ...p, sortBy, sortDir, page: 1 }))}
            onClearFilters={() =>
              setNoteFilter({ search: '', status: 'all', dateFrom: '', dateTo: '', sortBy: 'date', sortDir: 'desc', page: 1 })
            }
          />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form onSubmit={handleCreateNote} className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 self-start">
              <div className="font-bold text-sm text-slate-950">Issue GST Credit / Debit Note</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Note Type</label>
                  <select
                    value={newNote.noteType}
                    onChange={(e) => setNewNote({ ...newNote, noteType: e.target.value as 'Credit Note' | 'Debit Note' })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-semibold"
                  >
                    <option value="Credit Note">Credit Note</option>
                    <option value="Debit Note">Debit Note</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">GST Rate %</label>
                  <select
                    value={newNote.gstRate}
                    onChange={(e) => setNewNote({ ...newNote, gstRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg font-mono"
                  >
                    <option value={0}>0%</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                    <option value={28}>28%</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Party Name *</label>
                <input
                  type="text"
                  required
                  value={newNote.partyName}
                  onChange={(e) => setNewNote({ ...newNote, partyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Ref Invoice #</label>
                  <input
                    type="text"
                    value={newNote.referenceInvoiceNumber}
                    onChange={(e) => setNewNote({ ...newNote, referenceInvoiceNumber: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Taxable Value (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newNote.taxableAmount}
                    onChange={(e) => setNewNote({ ...newNote, taxableAmount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Reason *</label>
                <input
                  type="text"
                  required
                  value={newNote.reason}
                  onChange={(e) => setNewNote({ ...newNote, reason: e.target.value })}
                  placeholder="Rate difference / Sales return / Short supply"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={Boolean(submittingForm)}
                className="w-full py-2.5 bg-[#0B2D5C] hover:bg-[#082246] text-white font-bold rounded-xl disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {submittingForm === 'note' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {submittingForm === 'note' ? 'Issuing Note...' : 'Issue Note'}
              </button>
            </form>

            <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 font-bold text-slate-900">
                Credit &amp; Debit Notes ({notesPage.totalCount})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left">
                  <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="px-4 py-3">Note #</th>
                      <th className="px-4 py-3">Type / Status</th>
                      <th className="px-4 py-3">Party &amp; Ref</th>
                      <th className="px-4 py-3 text-right">Total (incl. GST)</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {notesPage.items.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-400">
                          No credit or debit notes match the current filter.
                        </td>
                      </tr>
                    ) : (
                      notesPage.items.map((n) => (
                        <tr key={n.id} className={n.status === 'Cancelled' ? 'bg-rose-50/40 opacity-75' : 'hover:bg-slate-50/70'}>
                          <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                            {n.noteNumber}
                            <div className="text-[10px] text-slate-500">{n.date}</div>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-slate-800">{n.noteType}</div>
                            <span
                              className={`inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                n.status === 'Cancelled'
                                  ? 'bg-rose-100 text-rose-700'
                                  : 'bg-emerald-100 text-emerald-700'
                              }`}
                            >
                              {n.status || 'Issued'}
                            </span>
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-semibold text-slate-900">{n.partyName}</div>
                            <div className="text-[11px] text-slate-500">
                              Ref: {n.referenceInvoiceNumber || 'N/A'} &bull; {n.reason}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-950 tabular-nums">
                            ₹{n.totalAmount.toLocaleString('en-IN')}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            <button
                              type="button"
                              onClick={() => setViewRecord({ kind: 'credit_debit_note', data: n })}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              View
                            </button>
                            {n.status !== 'Cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const draft = {
                                      id: n.id,
                                      noteNumber: n.noteNumber,
                                      noteType: n.noteType,
                                      partyName: n.partyName,
                                      partyGstin: n.partyGstin || '',
                                      referenceInvoiceNumber: n.referenceInvoiceNumber || '',
                                      reason: n.reason,
                                      taxableAmount: Number(n.taxableAmount || 0),
                                      gstRate: Number(n.gstRate ?? 18),
                                    };
                                    setEditNote(draft);
                                    setEditNoteInitial(JSON.stringify(draft));
                                  }}
                                  className="px-2 py-1 bg-[#0B2D5C] hover:bg-[#082246] text-white rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit className="w-3 h-3" />
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setConfirmTarget({
                                      entityType: 'credit_debit_note',
                                      entityId: n.id,
                                      recordLabel: n.noteNumber,
                                      preferredMode: 'cancel',
                                    })
                                  }
                                  className="px-2 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Ban className="w-3 h-3" />
                                  Cancel
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setHistoryTarget({
                                  entityType: 'credit_debit_note',
                                  entityId: n.id,
                                  recordLabel: n.noteNumber,
                                })
                              }
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <History className="w-3 h-3" />
                              History
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <RecordPaginationBar
                page={notesPage.page}
                totalPages={notesPage.totalPages}
                totalCount={notesPage.totalCount}
                startIndex={notesPage.startIndex}
                endIndex={notesPage.endIndex}
                onPageChange={(page) => setNoteFilter((p) => ({ ...p, page }))}
                itemLabel="notes"
              />
            </div>
          </div>
        </div>
      )}

      {/* 7. GST & FINANCIAL SUMMARY REPORTS */}
      {subTab === 'gst_reports' && summary && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-base font-bold text-slate-950">GST &amp; Financial Ledger Summary (GSTR-1 / 3B Ready)</h3>
              <p className="text-slate-500">Live aggregated totals computed directly from active invoices, purchases, expenses, and payments.</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 rounded-xl font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print Report
              </button>
              <button
                type="button"
                onClick={() =>
                  exportCsv(
                    'kitchkraft-gst-financial-summary',
                    ['Metric', 'Amount (INR)'],
                    [
                      ['Today Sales', summary.todaySales ?? 0],
                      ['Monthly Sales', summary.monthlySales ?? 0],
                      ['Total Purchases', summary.totalPurchases ?? 0],
                      ['Total Expenses', summary.totalExpenses ?? 0],
                      ['Total Receivables', summary.totalReceivables ?? 0],
                      ['Total Payables', summary.totalPayables ?? 0],
                      ['Output CGST', summary.gstSummary?.outputCgst ?? summary.outputCgst ?? 0],
                      ['Output SGST', summary.gstSummary?.outputSgst ?? summary.outputSgst ?? 0],
                      ['Output IGST', summary.gstSummary?.outputIgst ?? summary.outputIgst ?? 0],
                      ['Total Output GST', summary.gstSummary?.totalOutputGst ?? summary.totalOutputGst ?? 0],
                      ['Total Input GST (ITC)', summary.gstSummary?.inputGst ?? summary.inputGstCredit ?? 0],
                      ['Net GST Liability', summary.gstSummary?.netGstLiability ?? summary.netGstPayable ?? 0],
                    ]
                  )
                }
                className="px-4 py-2 bg-[#0B2D5C] text-white rounded-xl font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV Summary
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-slate-500">Output CGST + SGST</div>
              <div className="text-lg font-bold font-mono text-slate-950 mt-1 tabular-nums">
                ₹{(
                  (summary.gstSummary?.outputCgst ?? summary.outputCgst ?? 0) +
                  (summary.gstSummary?.outputSgst ?? summary.outputSgst ?? 0)
                ).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-slate-500">Output IGST</div>
              <div className="text-lg font-bold font-mono text-slate-950 mt-1 tabular-nums">
                ₹{(summary.gstSummary?.outputIgst ?? summary.outputIgst ?? 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-slate-500">Input GST Credit (ITC)</div>
              <div className="text-lg font-bold font-mono text-emerald-700 mt-1 tabular-nums">
                ₹{(summary.gstSummary?.inputGst ?? summary.inputGstCredit ?? 0).toLocaleString('en-IN')}
              </div>
            </div>
            <div className="p-4 bg-[#0B2D5C] text-white rounded-xl">
              <div className="text-slate-300">Net GST Payable</div>
              <div className="text-lg font-bold font-mono mt-1 tabular-nums">
                ₹{(summary.gstSummary?.netGstLiability ?? summary.netGstPayable ?? 0).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          VIEW RECORD DETAIL MODAL
         ===================================================================== */}
      {viewRecord && (
        <div
          className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setViewRecord(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#0B2D5C] text-white flex items-center justify-between">
              <h3 className="text-sm font-bold">
                {viewRecord.kind === 'supplier' && `Supplier Master — ${viewRecord.data.name}`}
                {viewRecord.kind === 'purchase_order' && `Purchase Order — ${viewRecord.data.poNumber}`}
                {viewRecord.kind === 'stock_movement' && `Stock Movement — ${viewRecord.data.sku}`}
                {viewRecord.kind === 'payment_entry' && `Payment Voucher — ${viewRecord.data.utrOrRef}`}
                {viewRecord.kind === 'expense' && `Expense Voucher — ${viewRecord.data.paidTo}`}
                {viewRecord.kind === 'credit_debit_note' && `${viewRecord.data.noteType} — ${viewRecord.data.noteNumber}`}
              </h3>
              <button type="button" onClick={() => setViewRecord(null)} className="text-slate-200 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-3">
              {viewRecord.kind === 'supplier' && (
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-slate-500 block">Company</span><strong>{viewRecord.data.name}</strong></div>
                  <div><span className="text-slate-500 block">Contact Person</span><strong>{viewRecord.data.contactPerson || '—'}</strong></div>
                  <div><span className="text-slate-500 block">GSTIN</span><strong className="font-mono">{viewRecord.data.gstin || '—'}</strong></div>
                  <div><span className="text-slate-500 block">Phone</span><strong className="font-mono">{viewRecord.data.phone || '—'}</strong></div>
                  <div><span className="text-slate-500 block">Email</span><strong>{viewRecord.data.email || '—'}</strong></div>
                  <div><span className="text-slate-500 block">City</span><strong>{viewRecord.data.city || '—'}</strong></div>
                  <div className="col-span-2"><span className="text-slate-500 block">Materials Supplied</span><strong>{viewRecord.data.supplies || '—'}</strong></div>
                </div>
              )}

              {viewRecord.kind === 'purchase_order' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div><span className="text-slate-500 block">PO Number</span><strong className="font-mono">{viewRecord.data.poNumber}</strong></div>
                    <div><span className="text-slate-500 block">Date</span><strong className="font-mono">{viewRecord.data.date}</strong></div>
                    <div><span className="text-slate-500 block">Supplier</span><strong>{viewRecord.data.supplierName}</strong></div>
                    <div><span className="text-slate-500 block">Supplier Bill #</span><strong className="font-mono">{viewRecord.data.supplierInvoiceNumber || '—'}</strong></div>
                    <div><span className="text-slate-500 block">Status</span><strong>{viewRecord.data.status}</strong></div>
                    <div><span className="text-slate-500 block">Total Amount</span><strong className="font-mono">₹{viewRecord.data.totalAmount.toLocaleString('en-IN')}</strong></div>
                  </div>
                  <div className="border-t border-slate-100 pt-2">
                    <div className="font-bold text-slate-700 mb-1">Items ({viewRecord.data.items?.length || 0})</div>
                    {(viewRecord.data.items || []).map((it, idx) => (
                      <div key={idx} className="flex justify-between py-1 border-b border-slate-100">
                        <span>{it.description} ({it.quantity} {it.unit})</span>
                        <span className="font-mono font-bold">₹{Number(it.total || it.quantity * it.unitPrice).toLocaleString('en-IN')}</span>
                      </div>
                    ))}
                  </div>
                  {viewRecord.data.notes && (
                    <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">{viewRecord.data.notes}</div>
                  )}
                </div>
              )}

              {viewRecord.kind === 'stock_movement' && (
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-slate-500 block">Product</span><strong>{viewRecord.data.productName}</strong></div>
                  <div><span className="text-slate-500 block">SKU</span><strong className="font-mono">{viewRecord.data.sku}</strong></div>
                  <div><span className="text-slate-500 block">Movement</span><strong>{viewRecord.data.movementType}</strong></div>
                  <div><span className="text-slate-500 block">Change / Closing</span><strong className="font-mono">{viewRecord.data.quantityChange >= 0 ? `+${viewRecord.data.quantityChange}` : viewRecord.data.quantityChange} → {viewRecord.data.newStock}</strong></div>
                  <div><span className="text-slate-500 block">Recorded By</span><strong>{viewRecord.data.actorName}</strong></div>
                  <div><span className="text-slate-500 block">Reference</span><strong className="font-mono">{viewRecord.data.referenceNumber || '—'}</strong></div>
                  <div className="col-span-2"><span className="text-slate-500 block">Audit Reason</span><strong>{viewRecord.data.reason}</strong></div>
                </div>
              )}

              {viewRecord.kind === 'payment_entry' && (
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-slate-500 block">Date</span><strong className="font-mono">{viewRecord.data.date}</strong></div>
                  <div><span className="text-slate-500 block">Type</span><strong>{viewRecord.data.type}</strong></div>
                  <div><span className="text-slate-500 block">Party</span><strong>{viewRecord.data.partyName}</strong></div>
                  <div><span className="text-slate-500 block">Amount</span><strong className="font-mono">₹{viewRecord.data.amount.toLocaleString('en-IN')}</strong></div>
                  <div><span className="text-slate-500 block">Mode</span><strong>{viewRecord.data.paymentMode}</strong></div>
                  <div><span className="text-slate-500 block">UTR / Reference</span><strong className="font-mono">{viewRecord.data.utrOrRef}</strong></div>
                  <div><span className="text-slate-500 block">Doc Reference</span><strong className="font-mono">{viewRecord.data.referenceNumber || '—'}</strong></div>
                  <div><span className="text-slate-500 block">Status</span><strong>{viewRecord.data.isReversed ? 'Reversed' : 'Posted'}</strong></div>
                  {viewRecord.data.notes && <div className="col-span-2"><span className="text-slate-500 block">Notes</span><strong>{viewRecord.data.notes}</strong></div>}
                </div>
              )}

              {viewRecord.kind === 'expense' && (
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-slate-500 block">Date</span><strong className="font-mono">{viewRecord.data.date}</strong></div>
                  <div><span className="text-slate-500 block">Category</span><strong>{viewRecord.data.category}</strong></div>
                  <div><span className="text-slate-500 block">Paid To</span><strong>{viewRecord.data.paidTo}</strong></div>
                  <div><span className="text-slate-500 block">Amount</span><strong className="font-mono">₹{viewRecord.data.amount.toLocaleString('en-IN')}</strong></div>
                  <div><span className="text-slate-500 block">Payment Mode</span><strong>{viewRecord.data.paymentMode}</strong></div>
                  <div><span className="text-slate-500 block">Voucher Ref</span><strong className="font-mono">{viewRecord.data.receiptReference || '—'}</strong></div>
                  <div className="col-span-2"><span className="text-slate-500 block">Description</span><strong>{viewRecord.data.description}</strong></div>
                  {viewRecord.data.voidReason && (
                    <div className="col-span-2 p-2.5 bg-orange-50 border border-orange-200 rounded-lg text-orange-900">
                      <strong>Void Reason:</strong> {viewRecord.data.voidReason}
                    </div>
                  )}
                </div>
              )}

              {viewRecord.kind === 'credit_debit_note' && (
                <div className="grid grid-cols-2 gap-3">
                  <div><span className="text-slate-500 block">Note Number</span><strong className="font-mono">{viewRecord.data.noteNumber}</strong></div>
                  <div><span className="text-slate-500 block">Date</span><strong className="font-mono">{viewRecord.data.date}</strong></div>
                  <div><span className="text-slate-500 block">Party Name</span><strong>{viewRecord.data.partyName}</strong></div>
                  <div><span className="text-slate-500 block">Ref Invoice #</span><strong className="font-mono">{viewRecord.data.referenceInvoiceNumber || '—'}</strong></div>
                  <div><span className="text-slate-500 block">Taxable Value</span><strong className="font-mono">₹{viewRecord.data.taxableAmount.toLocaleString('en-IN')}</strong></div>
                  <div><span className="text-slate-500 block">GST ({viewRecord.data.gstRate}%)</span><strong className="font-mono">₹{viewRecord.data.gstAmount.toLocaleString('en-IN')}</strong></div>
                  <div><span className="text-slate-500 block">Total Amount</span><strong className="font-mono text-[#0B2D5C]">₹{viewRecord.data.totalAmount.toLocaleString('en-IN')}</strong></div>
                  <div><span className="text-slate-500 block">Status</span><strong>{viewRecord.data.status || 'Issued'}</strong></div>
                  <div className="col-span-2"><span className="text-slate-500 block">Reason</span><strong>{viewRecord.data.reason}</strong></div>
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
              {(viewRecord.kind === 'purchase_order' || viewRecord.kind === 'credit_debit_note') && (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  Print
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewRecord(null)}
                className="px-4 py-2 bg-[#0B2D5C] text-white font-bold rounded-lg cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          EDIT MODALS (ALL PROTECTED BY useUnsavedChanges)
         ===================================================================== */}

      {/* Edit Supplier Modal */}
      {editSupplier && (
        <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveEditSupplier}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Edit Supplier — {editSupplier.name}</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditSupplier(null))}
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Company Name *</label>
                <input
                  type="text"
                  required
                  value={editSupplier.name}
                  onChange={(e) => setEditSupplier({ ...editSupplier, name: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Contact Person</label>
                <input
                  type="text"
                  value={editSupplier.contactPerson || ''}
                  onChange={(e) => setEditSupplier({ ...editSupplier, contactPerson: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">GSTIN</label>
                <input
                  type="text"
                  value={editSupplier.gstin || ''}
                  onChange={(e) => setEditSupplier({ ...editSupplier, gstin: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono uppercase"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={editSupplier.phone || ''}
                  onChange={(e) => setEditSupplier({ ...editSupplier, phone: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={editSupplier.email || ''}
                  onChange={(e) => setEditSupplier({ ...editSupplier, email: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">City</label>
                <input
                  type="text"
                  value={editSupplier.city || ''}
                  onChange={(e) => setEditSupplier({ ...editSupplier, city: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Materials Supplied</label>
                <input
                  type="text"
                  value={editSupplier.supplies || ''}
                  onChange={(e) => setEditSupplier({ ...editSupplier, supplies: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditSupplier(null))}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingForm === 'edit-supplier'}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submittingForm === 'edit-supplier' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Purchase Order Modal */}
      {editPurchase && (
        <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveEditPurchase}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Edit Purchase Order — {editPurchase.poNumber}</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditPurchase(null))}
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supplier *</label>
                <select
                  required
                  value={editPurchase.supplierId}
                  onChange={(e) => setEditPurchase({ ...editPurchase, supplierId: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Supplier Bill / Invoice #</label>
                <input
                  type="text"
                  value={editPurchase.supplierInvoiceNumber}
                  onChange={(e) => setEditPurchase({ ...editPurchase, supplierInvoiceNumber: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={editPurchase.date}
                  onChange={(e) => setEditPurchase({ ...editPurchase, date: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Status</label>
                <select
                  value={editPurchase.status}
                  onChange={(e) => setEditPurchase({ ...editPurchase, status: e.target.value as PurchaseOrder['status'] })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Draft">Draft</option>
                  <option value="Sent">Sent</option>
                  <option value="Received">Received</option>
                  <option value="Completed">Completed</option>
                  <option value="Returned">Returned</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Material / Item Description *</label>
                <input
                  type="text"
                  required
                  value={editPurchase.description}
                  onChange={(e) => setEditPurchase({ ...editPurchase, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Quantity *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={editPurchase.quantity}
                  onChange={(e) => setEditPurchase({ ...editPurchase, quantity: Number(e.target.value) || 1 })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Unit Rate (₹) *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={editPurchase.unitPrice}
                  onChange={(e) => setEditPurchase({ ...editPurchase, unitPrice: Number(e.target.value) || 0 })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div className="col-span-2">
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editPurchase.notes}
                  onChange={(e) => setEditPurchase({ ...editPurchase, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditPurchase(null))}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingForm === 'edit-purchase'}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submittingForm === 'edit-purchase' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Payment Entry Modal */}
      {editPayment && (
        <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveEditPayment}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Edit Payment Reference &amp; Notes</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditPayment(null))}
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              Amount and ledger direction are locked for accounting integrity. To correct an amount, use Controlled Reversal.
            </p>
            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Party Name *</label>
                <input
                  type="text"
                  required
                  value={editPayment.partyName}
                  onChange={(e) => setEditPayment({ ...editPayment, partyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={editPayment.date}
                    onChange={(e) => setEditPayment({ ...editPayment, date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Payment Mode</label>
                  <select
                    value={editPayment.paymentMode}
                    onChange={(e) =>
                      setEditPayment({ ...editPayment, paymentMode: e.target.value as PaymentLedgerEntry['paymentMode'] })
                    }
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="NEFT">NEFT</option>
                    <option value="RTGS">RTGS</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">UTR / Cheque Reference *</label>
                <input
                  type="text"
                  required
                  value={editPayment.utrOrRef}
                  onChange={(e) => setEditPayment({ ...editPayment, utrOrRef: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editPayment.notes}
                  onChange={(e) => setEditPayment({ ...editPayment, notes: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditPayment(null))}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingForm === 'edit-payment'}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submittingForm === 'edit-payment' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Expense Modal */}
      {editExpense && (
        <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveEditExpense}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Edit Expense Voucher</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditExpense(null))}
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={editExpense.date}
                    onChange={(e) => setEditExpense({ ...editExpense, date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Category</label>
                  <select
                    value={editExpense.category}
                    onChange={(e) => setEditExpense({ ...editExpense, category: e.target.value as ExpenseRecord['category'] })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Raw Materials">Raw Materials</option>
                    <option value="Staff Wages">Staff Wages</option>
                    <option value="Freight & Logistics">Freight &amp; Logistics</option>
                    <option value="Factory Electricity & Power">Factory Electricity &amp; Power</option>
                    <option value="Foundry Consumables">Foundry Consumables</option>
                    <option value="Maintenance">Maintenance</option>
                    <option value="Miscellaneous">Miscellaneous</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Paid To *</label>
                <input
                  type="text"
                  required
                  value={editExpense.paidTo}
                  onChange={(e) => setEditExpense({ ...editExpense, paidTo: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description *</label>
                <input
                  type="text"
                  required
                  value={editExpense.description}
                  onChange={(e) => setEditExpense({ ...editExpense, description: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Amount (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editExpense.amount}
                    onChange={(e) => setEditExpense({ ...editExpense, amount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Voucher / Ref</label>
                  <input
                    type="text"
                    value={editExpense.receiptReference}
                    onChange={(e) => setEditExpense({ ...editExpense, receiptReference: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditExpense(null))}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingForm === 'edit-expense'}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submittingForm === 'edit-expense' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit Credit / Debit Note Modal */}
      {editNote && (
        <div className="fixed inset-0 z-[65] bg-slate-950/60 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <form
            onSubmit={handleSaveEditNote}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-sm font-bold text-slate-950">Edit Note — {editNote.noteNumber}</h3>
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditNote(null))}
                className="text-slate-400 hover:text-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Note Type</label>
                  <select
                    value={editNote.noteType}
                    onChange={(e) => setEditNote({ ...editNote, noteType: e.target.value as 'Credit Note' | 'Debit Note' })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Credit Note">Credit Note</option>
                    <option value="Debit Note">Debit Note</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">GST Rate %</label>
                  <select
                    value={editNote.gstRate}
                    onChange={(e) => setEditNote({ ...editNote, gstRate: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono"
                  >
                    <option value={0}>0%</option>
                    <option value={5}>5%</option>
                    <option value={12}>12%</option>
                    <option value={18}>18%</option>
                    <option value={28}>28%</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Party Name *</label>
                <input
                  type="text"
                  required
                  value={editNote.partyName}
                  onChange={(e) => setEditNote({ ...editNote, partyName: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Ref Invoice #</label>
                  <input
                    type="text"
                    value={editNote.referenceInvoiceNumber}
                    onChange={(e) => setEditNote({ ...editNote, referenceInvoiceNumber: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Taxable Value (₹) *</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={editNote.taxableAmount}
                    onChange={(e) => setEditNote({ ...editNote, taxableAmount: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Reason *</label>
                <input
                  type="text"
                  required
                  value={editNote.reason}
                  onChange={(e) => setEditNote({ ...editNote, reason: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={() => unsavedGuard.requestLeave(() => setEditNote(null))}
                className="px-4 py-2 border border-slate-300 rounded-lg font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingForm === 'edit-note'}
                className="px-4 py-2 bg-[#07834B] hover:bg-emerald-800 text-white font-bold rounded-lg inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {submittingForm === 'edit-note' ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Changes
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shared Confirm Modal, History Drawer & Unsaved Changes Dialog */}
      <RecordActionConfirmModal
        isOpen={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        entityType={confirmTarget?.entityType || 'expense'}
        entityId={confirmTarget?.entityId || ''}
        recordLabel={confirmTarget?.recordLabel || ''}
        preferredMode={confirmTarget?.preferredMode || 'auto'}
        onConfirm={handleConfirmRecordAction}
      />

      <RecordHistoryDrawer
        isOpen={Boolean(historyTarget)}
        onClose={() => setHistoryTarget(null)}
        entityType={historyTarget?.entityType || 'expense'}
        entityId={historyTarget?.entityId || ''}
        recordLabel={historyTarget?.recordLabel || ''}
      />

      <UnsavedChangesDialog
        isOpen={unsavedGuard.promptOpen}
        saving={unsavedGuard.savingBeforeLeave}
        onDiscard={unsavedGuard.confirmDiscard}
        onContinueEditing={unsavedGuard.cancelLeave}
      />
    </div>
  );
};
