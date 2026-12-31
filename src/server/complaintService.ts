import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AuditLog,
  CentralPaymentTransaction,
  ComplaintAdminRecord,
  ComplaintAssignmentRecord,
  ComplaintAttachmentRecord,
  ComplaintCategoryKey,
  ComplaintCustomerNotificationRecord,
  ComplaintInternalNoteRecord,
  ComplaintMessageRecord,
  ComplaintPublicAttachment,
  ComplaintRecord,
  ComplaintResolutionStatusKey,
  ComplaintResolutionType,
  ComplaintSettings,
  ComplaintSettingsChangeEntry,
  ComplaintStatusKey,
  ComplaintVerificationRecord,
  EmployeeAccount,
  ExchangeRecord,
  Order,
  OrderComplaintSnapshot,
  PaymentRefundRecord,
  RecordDeletionLogEntry,
  RefundReceiptRecord,
  RefundRequestRecord,
  ServiceRecord,
  WebsiteSettings,
} from '../types';
import {
  COMPLAINT_CATEGORY_LABELS,
  DEFAULT_COMPLAINT_SETTINGS,
  computeComplaintWindow,
  getComplaintStatusBucket,
  isComplaintFinalStatus,
  normalizeComplaintSettings,
  validateComplaintInput,
} from '../utils/complaintRules';

export interface ComplaintServiceDataSlice {
  complaintSettings?: ComplaintSettings;
  complaintSettingsHistory?: ComplaintSettingsChangeEntry[];
  complaints?: ComplaintRecord[];
  complaintAttachments?: ComplaintAttachmentRecord[];
  complaintMessages?: ComplaintMessageRecord[];
  complaintInternalNotes?: ComplaintInternalNoteRecord[];
  complaintAssignments?: ComplaintAssignmentRecord[];
  complaintVerifications?: ComplaintVerificationRecord[];
  complaintNotifications?: ComplaintCustomerNotificationRecord[];
  exchangeRecords?: ExchangeRecord[];
  serviceRecords?: ServiceRecord[];
  refundRequests?: RefundRequestRecord[];
  refundReceipts?: RefundReceiptRecord[];
  recordDeletionLogs?: RecordDeletionLogEntry[];
  complaintSequence?: number;
  orders?: Order[];
  invoices?: any[];
  crmLeads?: any[];
  centralPaymentTransactions?: CentralPaymentTransaction[];
  centralPaymentRefunds?: PaymentRefundRecord[];
  employees?: EmployeeAccount[];
  auditLogs?: AuditLog[];
  settings?: WebsiteSettings;
  recordHistory?: any[];
  centralRefundSeq?: number;
}

export interface ComplaintServiceBridge {
  getData: () => ComplaintServiceDataSlice;
  persist: () => Promise<void>;
  addAuditLog: (
    actorName: string,
    actorRole: string,
    action: string,
    entityType: string,
    entityId: string,
    details: string
  ) => Promise<any>;
  /** Optional: execute an existing central payment refund request (Razorpay or manual). */
  processCentralRefund?: (
    refundId: string,
    payload: {
      action: 'approve_and_execute' | 'reject';
      bankRefundReference?: string;
      remarks?: string;
    },
    actorName: string,
    actorRole: string
  ) => Promise<PaymentRefundRecord>;
  /** Optional: find central transaction for an order. */
  findOrderTransaction?: (order: Order) => CentralPaymentTransaction | undefined;
  /** Optional: publish realtime events. */
  onComplaintEvent?: (
    type: 'complaint:updated' | 'refund:updated' | 'complaint:notification',
    payload: { complaintId?: string; orderId?: string; customerEmail?: string; actorName?: string }
  ) => void;
  /** Optional: SMTP email send. */
  sendEmail?: (params: { to: string; subject: string; text: string; html: string }) => Promise<{
    sent: boolean;
    messageId?: string;
    error?: string;
  }>;
  /** Directory for private complaint uploads. */
  attachmentsDir?: string;
}

export interface StaffActor {
  id: string;
  name: string;
  role: string;
}

const MAX_TEXT = 3000;

function nowIso(): string {
  return new Date().toISOString();
}

function safeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
}

function escapeHtml(v: unknown): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export class ComplaintService {
  private data: ComplaintServiceDataSlice;
  private bridge: ComplaintServiceBridge;
  private attachmentsDir: string;

  constructor(bridge: ComplaintServiceBridge) {
    this.bridge = bridge;
    this.data = bridge.getData();
    this.attachmentsDir = bridge.attachmentsDir || path.resolve(process.cwd(), 'data', 'uploads', 'complaints');
    this.ensureHydrated();
  }

  private getData(): ComplaintServiceDataSlice {
    this.data = this.bridge.getData();
    return this.data;
  }

  public ensureHydrated(): void {
    const d = this.getData();
    if (!d.complaintSettings) d.complaintSettings = normalizeComplaintSettings(DEFAULT_COMPLAINT_SETTINGS);
    if (!Array.isArray(d.complaintSettingsHistory)) d.complaintSettingsHistory = [];
    if (!Array.isArray(d.complaints)) d.complaints = [];
    if (!Array.isArray(d.complaintAttachments)) d.complaintAttachments = [];
    if (!Array.isArray(d.complaintMessages)) d.complaintMessages = [];
    if (!Array.isArray(d.complaintInternalNotes)) d.complaintInternalNotes = [];
    if (!Array.isArray(d.complaintAssignments)) d.complaintAssignments = [];
    if (!Array.isArray(d.complaintVerifications)) d.complaintVerifications = [];
    if (!Array.isArray(d.complaintNotifications)) d.complaintNotifications = [];
    if (!Array.isArray(d.exchangeRecords)) d.exchangeRecords = [];
    if (!Array.isArray(d.serviceRecords)) d.serviceRecords = [];
    if (!Array.isArray(d.refundRequests)) d.refundRequests = [];
    if (!Array.isArray(d.refundReceipts)) d.refundReceipts = [];
    if (!Array.isArray(d.recordDeletionLogs)) d.recordDeletionLogs = [];
    if (typeof d.complaintSequence !== 'number') d.complaintSequence = d.complaints.length;
  }

  // ---------------------------------------------------------------- settings

  public getSettings(): ComplaintSettings {
    this.ensureHydrated();
    return normalizeComplaintSettings(this.getData().complaintSettings);
  }

  public async updateSettings(updates: Partial<ComplaintSettings>, actor: StaffActor): Promise<ComplaintSettings> {
    this.ensureHydrated();
    const d = this.getData();
    const before = normalizeComplaintSettings(d.complaintSettings);
    const merged = normalizeComplaintSettings({ ...before, ...updates, updatedAt: nowIso(), updatedBy: actor.name });
    const changes: Array<{ field: string; before: string; after: string }> = [];
    const fields: Array<keyof ComplaintSettings> = [
      'complaintWindowMinutes',
      'complaintCategories',
      'allowedImageFormats',
      'maxImagesPerComplaint',
      'maxImageSizeMb',
      'autoAssignSalesManager',
      'notifySuperAdmin',
      'notifySalesManager',
      'exchangeEnabled',
      'serviceEnabled',
      'refundEnabled',
      'accountsRefundButtonEnabled',
      'deletionPermissions',
      'customerDeletionPermissions',
      'escalationReminderHours',
      'grievanceOfficerName',
      'grievanceOfficerEmail',
      'grievanceOfficerPhone',
    ];
    for (const f of fields) {
      const b = JSON.stringify((before as any)[f]);
      const a = JSON.stringify((merged as any)[f]);
      if (b !== a) changes.push({ field: String(f), before: b, after: a });
    }
    d.complaintSettings = merged;
    d.complaintSettingsHistory!.unshift({
      id: safeId('csh'),
      at: merged.updatedAt,
      actorName: actor.name,
      actorRole: actor.role,
      changes,
    });
    if (d.complaintSettingsHistory!.length > 500) d.complaintSettingsHistory!.length = 500;
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_SETTINGS_UPDATED',
      'ComplaintSettings',
      'settings',
      changes.length
        ? `Updated ${changes.map((c) => c.field).join(', ')}`
        : 'Saved settings (no effective changes)'
    );
    await this.bridge.persist();
    return merged;
  }

  // ---------------------------------------------------------------- helpers

  private nextTicketNumber(): string {
    const d = this.getData();
    d.complaintSequence = (d.complaintSequence || 0) + 1;
    const seq = String(d.complaintSequence).padStart(4, '0');
    const year = new Date().getFullYear();
    return `KK-CMP-${year}-${seq}`;
  }

  private findOrder(orderIdOrNumber: string): Order | undefined {
    const orders = this.getData().orders || [];
    return orders.find((o) => o.id === orderIdOrNumber || o.orderNumber === orderIdOrNumber);
  }

  private findComplaint(id: string): ComplaintRecord | undefined {
    const list = this.getData().complaints || [];
    return list.find((c) => c.id === id || c.ticketNumber === id);
  }

  private getAttachmentsFor(complaintId: string): ComplaintAttachmentRecord[] {
    return (this.getData().complaintAttachments || []).filter((a) => a.complaintId === complaintId);
  }

  private toPublicAttachment(a: ComplaintAttachmentRecord): ComplaintPublicAttachment {
    return {
      id: a.id,
      originalFileName: a.originalFileName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      url: `/api/complaints/attachments/${encodeURIComponent(a.id)}`,
      uploadedAt: a.uploadedAt,
    };
  }

  private resolveSalesManager(): EmployeeAccount | undefined {
    return (this.getData().employees || []).find(
      (e) => e.role === 'sales_manager' && e.isActive !== false
    );
  }

  private resolveSuperAdmins(): EmployeeAccount[] {
    return (this.getData().employees || []).filter(
      (e) => (e.role === 'super_admin' || String(e.role) === 'admin') && e.isActive !== false
    );
  }

  public canSubmitForOrder(order: Order, _customer: { id: string; email: string }): {
    allowed: boolean;
    reason?: string;
    window: ReturnType<typeof computeComplaintWindow>;
    existingActive?: ComplaintRecord;
    additionalAllowed: boolean;
  } {
    const settings = this.getSettings();
    const now = new Date();
    const window = computeComplaintWindow(order, settings.complaintWindowMinutes, now);
    const complaints = (this.getData().complaints || []).filter(
      (c) => c.orderId === order.id && !c.archived
    );
    const activeExisting = complaints.find((c) => !isComplaintFinalStatus(c.status));
    const additionalAllowed = complaints.some(
      (c) => isComplaintFinalStatus(c.status) && (c as any).additionalComplaintAllowed === true
    );
    if (!window.isDelivered) {
      return { allowed: false, reason: 'Order is not marked Delivered yet.', window, additionalAllowed: false };
    }
    if (activeExisting) {
      return {
        allowed: false,
        reason: `A complaint (${activeExisting.ticketNumber}) is already active for this order.`,
        window,
        existingActive: activeExisting,
        additionalAllowed: false,
      };
    }
    if (!window.canComplain && !additionalAllowed) {
      return {
        allowed: false,
        reason: `The ${settings.complaintWindowMinutes}-minute complaint window closed.`,
        window,
        additionalAllowed: false,
      };
    }
    return { allowed: true, window, additionalAllowed };
  }

  public async createComplaint(input: {
    customer: { id: string; name: string; email: string; phone?: string };
    orderId: string;
    orderItemId?: string;
    category: string;
    message: string;
    attachments: Array<{
      originalFileName: string;
      storedFileName: string;
      mimeType: string;
      sizeBytes: number;
    }>;
    idempotencyKey?: string;
  }): Promise<{ complaint: ComplaintRecord; snapshot: OrderComplaintSnapshot; idempotentReplay?: boolean }> {
    this.ensureHydrated();
    const d = this.getData();
    const settings = this.getSettings();
    const order = this.findOrder(input.orderId);
    if (!order) throw new Error('Order not found.');
    if (String(order.customer?.email || '').toLowerCase() !== String(input.customer.email || '').toLowerCase()) {
      throw new Error('Access denied for this order.');
    }
    if (order.hiddenForCustomerAt) {
      throw new Error('This order is archived from your Order History. Restore it before registering a complaint.');
    }

    // Idempotency: if the same idempotency key already produced a complaint, return it.
    // Must be checked BEFORE the duplicate-active guard so a retried request (same key)
    // returns the original confirmed complaint rather than a misleading duplicate error.
    const idemKey = (input.idempotencyKey || '').trim();
    if (idemKey) {
      const existing = (d.complaints || []).find((c) => (c as any).idempotencyKey === idemKey);
      if (existing) {
        return {
          complaint: existing,
          snapshot: this.buildOrderSnapshot(existing.orderId, input.customer.email),
          idempotentReplay: true,
        };
      }
    }

    const validation = validateComplaintInput({
      category: input.category,
      message: input.message,
      enabledCategories: settings.complaintCategories.filter((c) => c.enabled).map((c) => c.key),
    });
    if (!validation.valid) throw new Error(validation.error || 'Invalid complaint input.');

    const eligibility = this.canSubmitForOrder(order, input.customer);
    if (!eligibility.allowed) {
      const err: any = new Error(eligibility.reason || 'Complaint not allowed for this order.');
      err.code = eligibility.window.isDelivered && eligibility.window.deadlinePassed ? 'COMPLAINT_WINDOW_CLOSED' : 'COMPLAINT_NOT_ALLOWED';
      throw err;
    }
    if (!Array.isArray(input.attachments) || input.attachments.length === 0) {
      throw new Error('At least one complaint image is required.');
    }
    if (input.attachments.length > settings.maxImagesPerComplaint) {
      throw new Error(`You can upload up to ${settings.maxImagesPerComplaint} images per complaint.`);
    }

    const now = nowIso();
    const ticketNumber = this.nextTicketNumber();
    const item = input.orderItemId
      ? order.items.find((i) => `${i.productId}:${i.sku}` === input.orderItemId || i.sku === input.orderItemId)
      : undefined;
    const primaryItem = item || order.items[0];
    const orderItemRef = item
      ? `${item.productId}:${item.sku}`
      : primaryItem
        ? `${primaryItem.productId}:${primaryItem.sku}`
        : undefined;
    const window = eligibility.window;
    const salesManager =
      settings.autoAssignSalesManager && settings.notifySalesManager ? this.resolveSalesManager() : undefined;

    const complaint: ComplaintRecord = {
      id: safeId('cmp'),
      ticketNumber,
      customerId: input.customer.id || '',
      customerName: input.customer.name || order.customer?.fullName || 'Customer',
      customerEmail: input.customer.email,
      customerPhone: input.customer.phone || order.customer?.phone || '',
      orderId: order.id,
      orderNumber: order.orderNumber,
      orderItemId: orderItemRef,
      productId: primaryItem?.productId,
      productName: primaryItem?.name || 'Commercial Kitchen Equipment',
      quantity: primaryItem?.quantity,
      deliveryDate: window.deliveredAt,
      complaintDeadlineAt: window.deadlineAt,
      category: input.category as ComplaintCategoryKey,
      message: input.message.trim().slice(0, MAX_TEXT),
      status: 'processing',
      resolutionStatus: 'Submitted',
      assignedSalesManagerId: salesManager?.id,
      assignedSalesManagerName: salesManager?.name,
      version: 1,
      createdAt: now,
      updatedAt: now,
    };
    if (idemKey) (complaint as any).idempotencyKey = idemKey;
    (d.complaints || []).unshift(complaint);

    for (const att of input.attachments) {
      (d.complaintAttachments || []).push({
        id: safeId('cmcatt'),
        complaintId: complaint.id,
        storedFileName: att.storedFileName,
        originalFileName: att.originalFileName.slice(0, 160),
        mimeType: att.mimeType,
        sizeBytes: att.sizeBytes,
        uploadedAt: now,
        uploadedByRole: 'customer',
      });
    }

    // Customer message history
    (d.complaintMessages || []).push({
      id: safeId('cmmsg'),
      complaintId: complaint.id,
      authorId: input.customer.id || '',
      authorName: complaint.customerName,
      authorRole: 'customer',
      message: complaint.message,
      createdAt: now,
    });

    // Auto assignment record + verification timeline entry
    if (salesManager && settings.autoAssignSalesManager) {
      (d.complaintAssignments || []).push({
        id: safeId('cmasg'),
        complaintId: complaint.id,
        assigneeId: salesManager.id,
        assigneeName: salesManager.name,
        assigneeRole: salesManager.role,
        team: 'sales',
        note: 'Auto-assigned on complaint registration',
        assignedBy: 'System',
        assignedAt: now,
      });
    }
    (d.complaintVerifications || []).push({
      id: safeId('cmver'),
      complaintId: complaint.id,
      actorId: 'system',
      actorName: 'System',
      actorRole: 'system',
      action: 'recommended',
      note: `Complaint ${ticketNumber} registered within the ${settings.complaintWindowMinutes}-minute window.`,
      createdAt: now,
    });

    // Set resolutionType placeholder? No — leave pending until verified.
    complaint.resolutionType = undefined;

    // CRM lead & ERP audit entry for complaint tracking (no duplicate records).
    const crm = d.crmLeads || [];
    const alreadyLinked = crm.some((l: any) => l.complaintId === complaint.id);
    if (!alreadyLinked) {
      crm.unshift({
        id: safeId('crm'),
        name: complaint.customerName,
        company: order.customer?.companyName || complaint.customerName,
        email: complaint.customerEmail,
        phone: complaint.customerPhone,
        source: 'Complaint',
        status: 'New',
        priority: 'High',
        estimatedValue: Number(order.netPayable || 0),
        createdAt: now,
        notes: `Complaint ${ticketNumber} • Order ${order.orderNumber} • ${COMPLAINT_CATEGORY_LABELS[complaint.category] || complaint.category}`,
        complaintId: complaint.id,
        complaintTicket: ticketNumber,
        orderId: order.id,
        orderNumber: order.orderNumber,
      });
    }

    await this.bridge.addAuditLog(
      complaint.customerName,
      'customer',
      'COMPLAINT_REGISTERED',
      'Complaint',
      complaint.id,
      `Complaint ${ticketNumber} registered for order ${order.orderNumber} (${COMPLAINT_CATEGORY_LABELS[complaint.category] || complaint.category}). Order was delivered at ${window.deliveredAt}, deadline ${window.deadlineAt}.`
    );

    // Notify Super Admin + Sales Manager (in-account notification + email if configured)
    const notifyTargets: Array<{ email: string; name: string; role: string }> = [];
    if (settings.notifySuperAdmin) {
      for (const sa of this.resolveSuperAdmins()) {
        if (sa.email) notifyTargets.push({ email: sa.email, name: sa.name, role: sa.role });
      }
    }
    if (settings.notifySalesManager && salesManager?.email) {
      notifyTargets.push({ email: salesManager.email, name: salesManager.name, role: salesManager.role });
    }
    for (const target of notifyTargets) {
      await this.pushNotification({
        complaintId: complaint.id,
        orderId: order.id,
        customerId: target.email,
        customerEmail: target.email,
        channel: 'in_app',
        event: 'complaint_registered',
        subject: `New complaint ${ticketNumber} — ${order.orderNumber}`,
        body: `${complaint.customerName} registered a ${COMPLAINT_CATEGORY_LABELS[complaint.category] || complaint.category} complaint against order ${order.orderNumber}.`,
      });
    }

    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: order.id,
      customerEmail: complaint.customerEmail,
      actorName: complaint.customerName,
    });
    return { complaint, snapshot: this.buildOrderSnapshot(order.id, input.customer.email) };
  }

  // ---------------------------------------------------------------- notifications

  private async pushNotification(payload: {
    complaintId: string;
    orderId?: string;
    customerId: string;
    customerEmail: string;
    channel: 'email' | 'in_app';
    event: string;
    subject: string;
    body: string;
    attemptEmail?: boolean;
  }): Promise<ComplaintCustomerNotificationRecord> {
    const d = this.getData();
    const now = nowIso();
    let status: ComplaintCustomerNotificationRecord['status'] = 'Logged';
    let errorMessage: string | undefined;
    if (payload.channel === 'email' && payload.attemptEmail) {
      try {
        const result = await this.bridge.sendEmail?.({
          to: payload.customerEmail,
          subject: payload.subject,
          text: payload.body,
          html: `<div style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:#0f172a;">${payload.body
            .split('\n')
            .map((l) => `<p style="margin:0 0 8px;">${escapeHtml(l)}</p>`)
            .join('')}</div>`,
        });
        if (result?.sent) {
          status = 'Sent';
        } else {
          status = 'Failed';
          errorMessage = result?.error || 'Email transport failed.';
        }
      } catch (err: any) {
        status = 'Failed';
        errorMessage = err?.message || 'Email send threw an error.';
      }
    }
    const record: ComplaintCustomerNotificationRecord = {
      id: safeId('cmnot'),
      complaintId: payload.complaintId,
      orderId: payload.orderId,
      customerId: payload.customerId,
      customerEmail: payload.customerEmail,
      channel: payload.channel,
      event: payload.event,
      subject: payload.subject,
      body: payload.body,
      status,
      errorMessage,
      attempts: payload.channel === 'email' && payload.attemptEmail ? 1 : 0,
      lastAttemptAt: now,
      createdAt: now,
    };
    d.complaintNotifications!.unshift(record);
    return record;
  }

  public async retryNotification(notificationId: string, actor: StaffActor): Promise<ComplaintCustomerNotificationRecord> {
    const d = this.getData();
    const n = (d.complaintNotifications || []).find((x) => x.id === notificationId);
    if (!n) throw new Error('Notification not found.');
    if (n.channel !== 'email') throw new Error('In-account notifications cannot be retried.');
    let status: ComplaintCustomerNotificationRecord['status'] = 'Logged';
    let errorMessage: string | undefined;
    try {
      const result = await this.bridge.sendEmail?.({
        to: n.customerEmail,
        subject: n.subject,
        text: n.body,
        html: `<div style="font-family:Arial,sans-serif;font-size:13px;line-height:1.6;color:#0f172a;">${n.body
          .split('\n')
          .map((l) => `<p style="margin:0 0 8px;">${escapeHtml(l)}</p>`)
          .join('')}</div>`,
      });
      if (result?.sent) status = 'Sent';
      else {
        status = 'Failed';
        errorMessage = result?.error || 'Email transport failed.';
      }
    } catch (err: any) {
      status = 'Failed';
      errorMessage = err?.message || 'Email send threw an error.';
    }
    n.status = status;
    n.errorMessage = errorMessage;
    n.attempts += 1;
    n.lastAttemptAt = nowIso();
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_NOTIFICATION_RETRY',
      'ComplaintNotification',
      n.id,
      `Retried notification to ${n.customerEmail}: ${status}${errorMessage ? ` (${errorMessage})` : ''}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:notification', {
      complaintId: n.complaintId,
      orderId: n.orderId,
      customerEmail: n.customerEmail,
      actorName: actor.name,
    });
    return n;
  }

  // ---------------------------------------------------------------- snapshots / reads

  public buildOrderSnapshot(orderId: string, customerEmail: string): OrderComplaintSnapshot {
    const settings = this.getSettings();
    const d = this.getData();
    const order = this.findOrder(orderId);
    const now = new Date();
    const complaintsForOrder = (d.complaints || []).filter(
      (c) =>
        c.orderId === order?.id &&
        String(c.customerEmail || '').toLowerCase() === String(customerEmail || '').toLowerCase() &&
        !c.archived
    );
    if (!order) {
      return {
        orderId,
        orderNumber: '',
        windowMinutes: settings.complaintWindowMinutes,
        canComplain: false,
        deadlinePassed: true,
        complaints: [],
        alreadyComplained: false,
      };
    }
    const window = computeComplaintWindow(order, settings.complaintWindowMinutes, now);
    const activeExisting = complaintsForOrder.find((c) => !isComplaintFinalStatus(c.status));
    const additionalAllowed = complaintsForOrder.some(
      (c) => isComplaintFinalStatus(c.status) && (c as any).additionalComplaintAllowed === true
    );
    const canComplain = window.isDelivered && window.canComplain && !activeExisting;
    const alreadyComplained = complaintsForOrder.length > 0;
    const mapped = complaintsForOrder.map((c) => {
      const refundReq = (d.refundRequests || []).find((r) => r.complaintId === c.id);
      return {
        id: c.id,
        ticketNumber: c.ticketNumber,
        category: c.category,
        status: c.status,
        createdAt: c.createdAt,
        resolutionType: c.resolutionType,
        resolutionStatus: c.resolutionStatus,
        latestCustomerResponse: c.latestCustomerResponse,
        responseSummary: c.responseSummary,
        refundStatus: refundReq?.status,
        attachments: this.getAttachmentsFor(c.id).map((a) => this.toPublicAttachment(a)),
      };
    });
    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      deliveredAt: window.deliveredAt,
      deliveredAtIso: window.deliveredAt,
      complaintDeadlineAt: window.deadlineAt,
      windowMinutes: window.windowMinutes,
      canComplain,
      minutesRemaining: window.minutesRemaining,
      secondsRemaining: window.secondsRemaining,
      deadlinePassed: window.deadlinePassed,
      complaints: mapped,
      alreadyComplained,
      additionalComplaintAllowed: additionalAllowed,
    };
  }

  /**
   * Looks up an existing complaint by idempotency key (scoped to the customer email).
   * Used to return the original confirmed complaint on a retried request.
   */
  public findComplaintByIdempotencyKey(
    idempotencyKey: string,
    customerEmail: string
  ): ComplaintRecord | undefined {
    const cleanKey = String(idempotencyKey || '').trim();
    if (!cleanKey) return undefined;
    const email = String(customerEmail || '').toLowerCase();
    return (this.getData().complaints || []).find(
      (c) =>
        (c as any).idempotencyKey === cleanKey &&
        String(c.customerEmail || '').toLowerCase() === email
    );
  }

  public getComplaintForCustomer(complaintId: string, customerEmail: string) {
    const c = this.findComplaint(complaintId);
    if (!c) return null;
    if (String(c.customerEmail || '').toLowerCase() !== String(customerEmail || '').toLowerCase()) return null;
    return this.toCustomerView(c);
  }

  public listComplaintsForCustomer(customerEmail: string) {
    const email = String(customerEmail || '').toLowerCase();
    return (this.getData().complaints || [])
      .filter((c) => String(c.customerEmail || '').toLowerCase() === email && !c.archived)
      .map((c) => this.toCustomerView(c));
  }

  /**
   * Customer-visible complaint view (never includes internal notes, verification
   * records or other customers' data).
   */
  public toCustomerView(c: ComplaintRecord) {
    const d = this.getData();
    const attachments = this.getAttachmentsFor(c.id).map((a) => this.toPublicAttachment(a));
    const messages = (d.complaintMessages || [])
      .filter((m) => m.complaintId === c.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    const refundReq = (d.refundRequests || []).find((r) => r.complaintId === c.id);
    const refundTx = refundReq
      ? (d.centralPaymentRefunds || []).filter(
        (r) => r.refundReference === (refundReq as any).centralRefundReference || r.id === (refundReq as any).centralRefundId
      )
      : [];
    const exchange = (d.exchangeRecords || []).find((r) => r.complaintId === c.id);
    const service = (d.serviceRecords || []).find((r) => r.complaintId === c.id);
    const history = (d.complaintVerifications || [])
      .filter((v) => v.complaintId === c.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((v) => ({
        at: v.createdAt,
        action: v.action,
        actorName: v.actorRole === 'customer' ? c.customerName : 'KitchKraft Support',
        actorRole: v.actorRole,
        message: v.note || '',
      }));
    return {
      id: c.id,
      ticketNumber: c.ticketNumber,
      orderId: c.orderId,
      orderNumber: c.orderNumber,
      productName: c.productName,
      category: c.category,
      categoryLabel: COMPLAINT_CATEGORY_LABELS[c.category] || c.category,
      message: c.message,
      status: c.status,
      createdAt: c.createdAt,
      deliveredAt: c.deliveryDate,
      complaintDeadlineAt: c.complaintDeadlineAt,
      attachments,
      customerMessages: messages,
      latestCustomerResponse: c.latestCustomerResponse || null,
      responseSummary: c.responseSummary,
      resolutionType: c.resolutionType,
      resolutionStatus: c.resolutionStatus,
      responseHistory: (c as any).customerResponseHistory || [],
      resolutionHistory: (c as any).resolutionHistory || [],
      refund: refundReq
        ? {
          id: refundReq.id,
          status: refundReq.status,
          requestedAmount: refundReq.requestedAmount,
          approvedAmount: refundReq.approvedAmount,
          reference: refundReq.gatewayRefundId || refundReq.bankRefundReference || '',
          updatedAt: refundReq.updatedAt,
        }
        : null,
      refundTransactions: refundTx.map((r) => ({
        refundReference: r.refundReference,
        refundStatus: r.refundStatus,
        approvalStatus: r.approvalStatus,
        refundAmount: r.refundAmount,
        approvedAt: r.approvedAt,
        refundDate: r.refundDate,
        razorpayRefundId: r.razorpayRefundId,
        bankRefundReference: r.bankRefundReference,
      })),
      exchange: exchange
        ? {
          status: exchange.status,
          replacementProductName: exchange.replacementProductName,
          replacementDispatch: exchange.replacementDispatch,
          pickupRequirement: exchange.pickupRequirement,
        }
        : null,
      service: service
        ? {
          status: service.status,
          serviceType: service.serviceType,
          technicianTeam: service.technicianTeam,
          scheduledVisit: service.scheduledVisit,
          completionDate: service.completionDate,
          customerVisibleUpdates: service.customerVisibleUpdates,
        }
        : null,
      supportTimeline: history,
    };
  }

  public listAdminComplaints(filters?: {
    status?: string;
    bucket?: string;
    search?: string;
    from?: string;
    to?: string;
    assignedOnlyTo?: string;
    includeArchived?: boolean;
  }): ComplaintAdminRecord[] {
    const d = this.getData();
    let list = [...(d.complaints || [])];
    if (!filters?.includeArchived) list = list.filter((c) => !c.archived);
    if (filters?.assignedOnlyTo) {
      list = list.filter((c) => c.assignedSalesManagerId === filters.assignedOnlyTo);
    }
    if (filters?.status && filters.status !== 'ALL') {
      list = list.filter((c) => c.status === filters.status);
    }
    if (filters?.bucket && filters.bucket !== 'all') {
      list = list.filter((c) => getComplaintStatusBucket(c.status) === filters.bucket);
    }
    if (filters?.from || filters?.to) {
      const from = filters.from ? String(filters.from).slice(0, 10) : '';
      const to = filters.to ? String(filters.to).slice(0, 10) : '';
      list = list.filter((c) => {
        const day = c.createdAt.slice(0, 10);
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      });
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      list = list.filter((c) =>
        [c.ticketNumber, c.orderNumber, c.customerName, c.customerEmail, c.customerPhone, c.productName, c.message]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    return list.map((c) => this.toAdminView(c));
  }

  public getAdminComplaint(id: string): ComplaintAdminRecord | null {
    const c = this.findComplaint(id);
    if (!c) return null;
    return this.toAdminView(c);
  }

  private toAdminView(c: ComplaintRecord): ComplaintAdminRecord {
    const d = this.getData();
    const order = this.findOrder(c.orderId);
    const orderSnap = order ? this.buildOrderSnapshotForStaff(order) : null;
    const refundReq = (d.refundRequests || []).find((r) => r.complaintId === c.id) || null;
    return {
      ...c,
      attachments: this.getAttachmentsFor(c.id).map((a) => this.toPublicAttachment(a)),
      customerMessages: (d.complaintMessages || []).filter((m) => m.complaintId === c.id),
      internalNotes: (d.complaintInternalNotes || []).filter((n) => n.complaintId === c.id),
      verifications: (d.complaintVerifications || []).filter((v) => v.complaintId === c.id),
      assignments: (d.complaintAssignments || []).filter((a) => a.complaintId === c.id),
      notifications: (d.complaintNotifications || []).filter((n) => n.complaintId === c.id),
      exchangeRecord: (d.exchangeRecords || []).find((r) => r.complaintId === c.id) || null,
      serviceRecord: (d.serviceRecords || []).find((r) => r.complaintId === c.id) || null,
      refundRequest: refundReq,
      // extra staff-only context for the detail view
      ...(orderSnap ? { orderSnapshot: orderSnap } : {}),
    } as any;
  }

  private buildOrderSnapshotForStaff(order: Order) {
    return {
      orderNumber: order.orderNumber,
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      invoiceNumber: order.invoiceNumber,
      deliveredAt: order.deliveredAt,
      netPayable: order.netPayable,
      items: order.items.map((i) => ({ id: `${i.productId}:${i.sku}`, name: i.name, quantity: i.quantity, sku: i.sku })),
      customer: order.customer,
    };
  }

  // ---------------------------------------------------------------- workflow

  private appendVerification(
    complaint: ComplaintRecord,
    actor: StaffActor,
    action: ComplaintVerificationRecord['action'],
    note: string | undefined,
    resolutionType?: ComplaintResolutionType
  ): void {
    const d = this.getData();
    const rec: ComplaintVerificationRecord = {
      id: safeId('cmver'),
      complaintId: complaint.id,
      actorId: actor.id,
      actorName: actor.name,
      actorRole: actor.role,
      action,
      resolutionType,
      note: note?.trim() || undefined,
      createdAt: nowIso(),
    };
    d.complaintVerifications!.push(rec);
    if (action === 'recommended') {
      complaint.verificationUserId = actor.id;
      complaint.verificationUserName = actor.name;
      complaint.verifiedAt = rec.createdAt;
    }
    if (action === 'approved') {
      complaint.approvedBy = actor.name;
      complaint.approvedAt = rec.createdAt;
    }
  }

  private bumpVersion(complaint: ComplaintRecord): void {
    complaint.version = (complaint.version || 1) + 1;
    complaint.updatedAt = nowIso();
  }

  private assertVersion(complaint: ComplaintRecord, expectedVersion?: number): void {
    if (typeof expectedVersion === 'number' && expectedVersion > 0 && complaint.version && expectedVersion !== complaint.version) {
      const err: any = new Error(
        `This complaint was updated by someone else (version ${complaint.version}). Refresh to view the latest state and retry.`
      );
      err.code = 'VERSION_CONFLICT';
      throw err;
    }
  }

  public async saveInternalNote(
    complaintId: string,
    note: string,
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    const clean = String(note || '').trim();
    if (clean.length < 3) throw new Error('Internal note is too short.');
    const d = this.getData();
    d.complaintInternalNotes!.push({
      id: safeId('cmnote'),
      complaintId: complaint.id,
      authorId: actor.id,
      authorName: actor.name,
      authorRole: actor.role,
      note: clean.slice(0, 2000),
      createdAt: nowIso(),
    });
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(actor.name, actor.role, 'COMPLAINT_INTERNAL_NOTE', 'Complaint', complaint.id, `Internal note added on ${complaint.ticketNumber}.`);
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async setStatus(
    complaintId: string,
    input: {
      status?: ComplaintStatusKey;
      expectedVersion?: number;
      note?: string;
      assignedToId?: string;
      assignedTeam?: 'sales' | 'service' | 'accounts' | 'admin';
      requiresCustomerInfo?: string;
    },
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    this.assertVersion(complaint, input.expectedVersion);
    if (isComplaintFinalStatus(complaint.status)) {
      throw new Error(`Complaint ${complaint.ticketNumber} is already ${complaint.status} and cannot be reopened.`);
    }
    const d = this.getData();
    if (input.status) {
      complaint.status = input.status;
    }
    if (input.requiresCustomerInfo !== undefined) {
      complaint.requiresCustomerInfo = input.requiresCustomerInfo.trim() || undefined;
    }
    if (input.assignedToId) {
      const emp = (d.employees || []).find((e) => e.id === input.assignedToId);
      if (!emp) throw new Error('Assignee not found.');
      d.complaintAssignments!.push({
        id: safeId('cmasg'),
        complaintId: complaint.id,
        assigneeId: emp.id,
        assigneeName: emp.name,
        assigneeRole: emp.role,
        team: input.assignedTeam || (emp.role === 'accountant' ? 'accounts' : emp.role === 'sales_manager' ? 'sales' : 'admin'),
        note: input.note?.trim() || undefined,
        assignedBy: actor.name,
        assignedAt: nowIso(),
      });
      if (emp.role === 'sales_manager') {
        complaint.assignedSalesManagerId = emp.id;
        complaint.assignedSalesManagerName = emp.name;
      }
    }
    this.appendVerification(complaint, actor, 'info_requested', input.note || `Status updated to ${complaint.status}`);
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_STATUS_UPDATED',
      'Complaint',
      complaint.id,
      `Complaint ${complaint.ticketNumber} status set to ${complaint.status}${input.note ? ` — ${input.note}` : ''}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  /**
   * Sales Manager (or Super Admin) recommends a resolution. Does NOT execute anything.
   */
  public async recommendResolution(
    complaintId: string,
    input: {
      resolutionType: ComplaintResolutionType;
      note?: string;
      expectedVersion?: number;
    },
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    this.assertVersion(complaint, input.expectedVersion);
    if (isComplaintFinalStatus(complaint.status)) {
      throw new Error(`Complaint ${complaint.ticketNumber} is already ${complaint.status}.`);
    }
    if (complaint.status !== 'processing' && complaint.status !== 'pending-verification' && complaint.status !== 'under-review') {
      throw new Error('A resolution can only be recommended while the complaint is under verification.');
    }
    const settings = this.getSettings();
    if (input.resolutionType === 'exchange' && !settings.exchangeEnabled) {
      throw new Error('Exchange recommendations are disabled in Complaint Settings.');
    }
    if (input.resolutionType === 'service' && !settings.serviceEnabled) {
      throw new Error('Service recommendations are disabled in Complaint Settings.');
    }
    if (input.resolutionType === 'refund' && !settings.refundEnabled) {
      throw new Error('Refund recommendations are disabled in Complaint Settings.');
    }
    complaint.status = 'pending-verification';
    complaint.resolutionType = input.resolutionType;
    complaint.resolutionStatus = 'Verification';
    complaint.verificationUserId = actor.id;
    complaint.verificationUserName = actor.name;
    complaint.verifiedAt = nowIso();
    (complaint as any).resolutionHistory = [
      ...((complaint as any).resolutionHistory || []),
      {
        at: nowIso(),
        by: actor.name,
        byRole: actor.role,
        action: 'recommended',
        resolutionType: input.resolutionType,
        note: input.note?.trim() || '',
      },
    ];
    this.appendVerification(complaint, actor, 'recommended', input.note || `Recommended ${input.resolutionType}`, input.resolutionType);
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_RESOLUTION_RECOMMENDED',
      'Complaint',
      complaint.id,
      `Recommended ${input.resolutionType} for ${complaint.ticketNumber}${input.note ? ` — ${input.note}` : ''}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async forwardToAdmin(complaintId: string, note: string, actor: StaffActor): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    if (!complaint.resolutionType) throw new Error('Recommend a resolution before forwarding to Super Admin.');
    complaint.status = 'pending-verification';
    complaint.resolutionStatus = 'Verification';
    this.appendVerification(complaint, actor, 'forwarded', note || 'Forwarded to Super Admin for approval');
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_FORWARDED_TO_ADMIN',
      'Complaint',
      complaint.id,
      `Complaint ${complaint.ticketNumber} forwarded to Super Admin${note ? ` — ${note}` : ''}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async returnForVerification(complaintId: string, note: string, actor: StaffActor): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    if (isComplaintFinalStatus(complaint.status)) throw new Error('Complaint is already finalized.');
    complaint.status = 'under-review';
    this.appendVerification(complaint, actor, 'returned', note || 'Returned to Sales Manager for further verification');
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_RETURNED_FOR_VERIFICATION',
      'Complaint',
      complaint.id,
      `Returned ${complaint.ticketNumber} for verification${note ? ` — ${note}` : ''}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async rejectComplaint(complaintId: string, reason: string, actor: StaffActor): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    if (isComplaintFinalStatus(complaint.status)) throw new Error(`Complaint ${complaint.ticketNumber} is already ${complaint.status}.`);
    const clean = String(reason || '').trim();
    if (clean.length < 4) throw new Error('A rejection reason is required.');
    complaint.status = 'rejected';
    complaint.resolutionStatus = 'Rejected';
    complaint.rejectionReason = clean;
    complaint.closedBy = actor.name;
    complaint.closedAt = nowIso();
    this.appendVerification(complaint, actor, 'rejected', clean);
    this.bumpVersion(complaint);
    const responseMessage =
      complaint.responseSummary ||
      `Complaint reviewed. Your request could not be approved because: ${clean}`;
    complaint.latestCustomerResponse = {
      message: responseMessage,
      authorName: actor.name,
      authorRole: actor.role,
      publishedAt: nowIso(),
    };
    (complaint as any).customerResponseHistory = [
      ...((complaint as any).customerResponseHistory || []),
      complaint.latestCustomerResponse,
    ];
    await this.pushNotification({
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerId: complaint.customerId,
      customerEmail: complaint.customerEmail,
      channel: 'in_app',
      event: 'complaint_rejected',
      subject: `Complaint ${complaint.ticketNumber} update`,
      body: responseMessage,
    });
    await this.pushNotification({
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerId: complaint.customerId,
      customerEmail: complaint.customerEmail,
      channel: 'email',
      event: 'complaint_rejected',
      subject: `KitchKraft Complaint ${complaint.ticketNumber} — Reviewed`,
      body: `Dear ${complaint.customerName},\n\n${responseMessage}\n\nTicket: ${complaint.ticketNumber}\nOrder: ${complaint.orderNumber}`,
      attemptEmail: true,
    });
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_REJECTED',
      'Complaint',
      complaint.id,
      `Rejected ${complaint.ticketNumber}: ${clean}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  /**
   * Super Admin approves a proposed resolution and creates the resolution record
   * (exchange / service / refund request). For refunds, creates the refund request
   * awaiting Accounts execution — it NEVER marks the refund as paid.
   */
  public async approveResolution(
    complaintId: string,
    input: {
      resolutionType: ComplaintResolutionType;
      note?: string;
      // exchange
      productName?: string;
      exchangeReason?: string;
      oldProductDetails?: string;
      replacementProductName?: string;
      replacementProductDetails?: string;
      pickupRequirement?: string;
      replacementDispatch?: string;
      // service
      serviceType?: string;
      serviceDescription?: string;
      technicianTeam?: string;
      scheduledVisit?: string;
      // refund
      approvedRefundAmount?: number;
      refundReason?: string;
      expectedVersion?: number;
    },
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    this.assertVersion(complaint, input.expectedVersion);
    if (isComplaintFinalStatus(complaint.status)) throw new Error(`Complaint ${complaint.ticketNumber} is already ${complaint.status}.`);
    const settings = this.getSettings();
    const d = this.getData();
    const now = nowIso();

    const order = this.findOrder(complaint.orderId);
    const approvedAmount = Number(input.approvedRefundAmount || 0);

    let resolutionRecordId = '';
    let newStatus: ComplaintStatusKey = 'pending-verification';
    let newResolutionStatus: ComplaintResolutionStatusKey = 'Approved';

    if (input.resolutionType === 'exchange') {
      if (!settings.exchangeEnabled) throw new Error('Exchange resolution is disabled in Complaint Settings.');
      const rec: ExchangeRecord = {
        id: safeId('exr'),
        complaintId: complaint.id,
        orderId: complaint.orderId,
        orderNumber: complaint.orderNumber,
        productName: input.productName?.trim() || complaint.productName,
        productId: complaint.productId,
        reason: input.exchangeReason?.trim() || input.note?.trim() || 'Verified defect',
        oldProductDetails: input.oldProductDetails?.trim() || complaint.productName,
        replacementProductName: input.replacementProductName?.trim() || complaint.productName,
        replacementProductDetails: input.replacementProductDetails?.trim() || '',
        pickupRequirement: input.pickupRequirement?.trim() || '',
        replacementDispatch: input.replacementDispatch?.trim() || '',
        status: 'Approved',
        createdAt: now,
        updatedAt: now,
        history: [{ at: now, actor: actor.name, actorRole: actor.role, status: 'Approved', note: input.note?.trim() }],
      };
      const existing = (d.exchangeRecords || []).find((r) => r.complaintId === complaint.id);
      if (existing) {
        existing.status = 'Approved';
        existing.updatedAt = now;
        existing.history.push({ at: now, actor: actor.name, actorRole: actor.role, status: 'Approved', note: input.note?.trim() });
        resolutionRecordId = existing.id;
      } else {
        d.exchangeRecords!.unshift(rec);
        resolutionRecordId = rec.id;
      }
      newStatus = 'exchange-approved';
      newResolutionStatus = 'Approved';
    } else if (input.resolutionType === 'service') {
      if (!settings.serviceEnabled) throw new Error('Service resolution is disabled in Complaint Settings.');
      const rec: ServiceRecord = {
        id: safeId('svr'),
        complaintId: complaint.id,
        orderId: complaint.orderId,
        orderNumber: complaint.orderNumber,
        serviceType: input.serviceType?.trim() || 'On-site Service',
        description: input.serviceDescription?.trim() || input.note?.trim() || 'Service visit approved',
        technicianTeam: input.technicianTeam?.trim() || 'KitchKraft Service Team',
        scheduledVisit: input.scheduledVisit?.trim() || undefined,
        imageUrls: [],
        customerVisibleUpdates: [],
        status: 'Approved',
        createdAt: now,
        updatedAt: now,
        history: [{ at: now, actor: actor.name, actorRole: actor.role, status: 'Approved', note: input.note?.trim() }],
      };
      const existing = (d.serviceRecords || []).find((r) => r.complaintId === complaint.id);
      if (existing) {
        existing.status = 'Approved';
        existing.updatedAt = now;
        existing.history.push({ at: now, actor: actor.name, actorRole: actor.role, status: 'Approved', note: input.note?.trim() });
        resolutionRecordId = existing.id;
      } else {
        d.serviceRecords!.unshift(rec);
        resolutionRecordId = rec.id;
      }
      newStatus = 'service-approved';
      newResolutionStatus = 'Approved';
    } else if (input.resolutionType === 'refund') {
      if (!settings.refundEnabled) throw new Error('Refund resolution is disabled in Complaint Settings.');
      if (!(approvedAmount > 0)) throw new Error('Approved refund amount must be greater than zero.');
      const tx = this.bridge.findOrderTransaction?.(order as Order) || null;
      const refundable = tx ? Math.max(0, Number(tx.amount || 0) - Number(tx.refundedAmount || 0)) : Number(order?.netPayable || 0);
      if (approvedAmount > refundable + 0.01) {
        throw new Error(`Approved refund amount ₹${approvedAmount} exceeds the refundable balance ₹${refundable}.`);
      }
      const existingReq = (d.refundRequests || []).find((r) => r.complaintId === complaint.id);
      if (existingReq && ['Approved', 'Awaiting Accounts', 'Processing', 'Completed'].includes(existingReq.status)) {
        throw new Error(`A refund request (${existingReq.status}) already exists for this complaint.`);
      }
      const req: RefundRequestRecord = existingReq || {
        id: safeId('rfq'),
        complaintId: complaint.id,
        orderId: complaint.orderId,
        orderNumber: complaint.orderNumber,
        invoiceId: order?.invoiceId,
        invoiceNumber: order?.invoiceNumber,
        paymentTransactionId: tx?.id,
        paymentTransactionNumber: tx?.transactionId,
        paymentMethodLabel: tx?.paymentMethodLabel,
        originalPaymentMethod: tx ? `${tx.gateway} / ${tx.mode}${tx.utrReference ? ` (UTR ${tx.utrReference})` : ''}` : 'Offline / Manual',
        requestedAmount: approvedAmount,
        reason: input.refundReason?.trim() || input.note?.trim() || 'Approved complaint refund',
        status: 'Requested',
        requestedBy: actor.name,
        requestedAt: now,
        createdAt: now,
        updatedAt: now,
      };
      req.approvedAmount = approvedAmount;
      req.reason = input.refundReason?.trim() || req.reason;
      req.status = 'Awaiting Accounts';
      req.approvedBy = actor.name;
      req.approvedAt = now;
      req.approvalNote = input.note?.trim() || undefined;
      req.updatedAt = now;
      req.idempotencyKey = `cmp-refund:${complaint.id}`;
      if (existingReq) {
        Object.assign(existingReq, req);
      } else {
        d.refundRequests!.unshift(req);
      }
      complaint.refundRequestId = req.id;
      resolutionRecordId = req.id;
      newStatus = 'awaiting-accounts';
      newResolutionStatus = 'Awaiting Action';
    }

    complaint.resolutionType = input.resolutionType;
    complaint.status = newStatus;
    complaint.resolutionStatus = newResolutionStatus;
    complaint.resolutionRecordId = resolutionRecordId;
    complaint.approvedBy = actor.name;
    complaint.approvedAt = now;
    (complaint as any).resolutionHistory = [
      ...((complaint as any).resolutionHistory || []),
      {
        at: now,
        by: actor.name,
        byRole: actor.role,
        action: 'approved',
        resolutionType: input.resolutionType,
        note: input.note?.trim() || '',
      },
    ];
    this.appendVerification(complaint, actor, 'approved', input.note || `Approved ${input.resolutionType}`, input.resolutionType);
    this.bumpVersion(complaint);

    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_RESOLUTION_APPROVED',
      'Complaint',
      complaint.id,
      `Approved ${input.resolutionType} for ${complaint.ticketNumber}${input.resolutionType === 'refund' ? ` — ₹${approvedAmount}` : ''}${input.note ? ` — ${input.note}` : ''}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    if (input.resolutionType === 'refund') {
      this.bridge.onComplaintEvent?.('refund:updated', {
        complaintId: complaint.id,
        orderId: complaint.orderId,
        customerEmail: complaint.customerEmail,
        actorName: actor.name,
      });
    }
    return this.toAdminView(complaint)!;
  }

  /**
   * Publish a customer-facing response. Preserves previous messages. Never closes the
   * complaint by itself.
   */
  public async publishCustomerResponse(
    complaintId: string,
    message: string,
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    const clean = String(message || '').trim();
    if (clean.length < 4) throw new Error('Customer response message is too short.');
    const now = nowIso();
    complaint.responseSummary = clean;
    complaint.latestCustomerResponse = {
      message: clean,
      authorName: actor.name,
      authorRole: actor.role,
      publishedAt: now,
    };
    (complaint as any).customerResponseHistory = [
      ...((complaint as any).customerResponseHistory || []),
      complaint.latestCustomerResponse,
    ];
    this.appendVerification(complaint, actor, 'response_published', clean);
    this.bumpVersion(complaint);
    await this.pushNotification({
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerId: complaint.customerId,
      customerEmail: complaint.customerEmail,
      channel: 'in_app',
      event: 'complaint_response_published',
      subject: `Complaint ${complaint.ticketNumber} — KitchKraft response`,
      body: clean,
    });
    await this.pushNotification({
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerId: complaint.customerId,
      customerEmail: complaint.customerEmail,
      channel: 'email',
      event: 'complaint_response_published',
      subject: `KitchKraft Complaint ${complaint.ticketNumber} — Update`,
      body: `Dear ${complaint.customerName},\n\n${clean}\n\nTicket: ${complaint.ticketNumber}\nOrder: ${complaint.orderNumber}`,
      attemptEmail: true,
    });
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_CUSTOMER_RESPONSE_PUBLISHED',
      'Complaint',
      complaint.id,
      `Published customer response for ${complaint.ticketNumber}.`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async updateExchange(
    complaintId: string,
    input: {
      status?: ComplaintResolutionStatusKey;
      replacementDispatch?: string;
      replacementTrackingNumber?: string;
      replacementDeliveredAt?: string;
      pickupRequirement?: string;
      note?: string;
    },
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    if (complaint.resolutionType !== 'exchange') throw new Error('This complaint has no exchange resolution.');
    const d = this.getData();
    const rec = (d.exchangeRecords || []).find((r) => r.complaintId === complaint.id);
    if (!rec) throw new Error('Exchange record not found.');
    const now = nowIso();
    if (input.replacementDispatch !== undefined) rec.replacementDispatch = String(input.replacementDispatch).trim().slice(0, 500);
    if (input.replacementTrackingNumber !== undefined) rec.replacementTrackingNumber = String(input.replacementTrackingNumber).trim().slice(0, 120);
    if (input.replacementDeliveredAt !== undefined && input.replacementDeliveredAt) rec.replacementDeliveredAt = String(input.replacementDeliveredAt).trim();
    if (input.pickupRequirement !== undefined) rec.pickupRequirement = String(input.pickupRequirement).trim().slice(0, 500);
    if (input.status && input.status !== rec.status) {
      const allowed: ComplaintResolutionStatusKey[] = ['Processing', 'Awaiting Action', 'Completed', 'Customer Notified', 'Closed'];
      if (!allowed.includes(input.status)) throw new Error(`Invalid exchange status "${input.status}".`);
      rec.status = input.status;
      rec.history.push({ at: now, actor: actor.name, actorRole: actor.role, status: input.status, note: input.note?.trim() });
    }
    rec.updatedAt = now;
    complaint.resolutionStatus = rec.status;
    if (rec.status === 'Completed' || rec.status === 'Customer Notified' || rec.status === 'Closed') {
      complaint.status = 'resolved';
      if (!complaint.latestCustomerResponse) {
        complaint.latestCustomerResponse = {
          message: 'Exchange completed. Replacement product has been delivered and the exchange is closed.',
          authorName: actor.name,
          authorRole: actor.role,
          publishedAt: now,
        };
        (complaint as any).customerResponseHistory = [
          ...((complaint as any).customerResponseHistory || []),
          complaint.latestCustomerResponse,
        ];
      }
      if (rec.status === 'Closed') {
        complaint.status = 'closed';
        complaint.closedBy = actor.name;
        complaint.closedAt = now;
      }
    }
    (complaint as any).resolutionHistory = [
      ...((complaint as any).resolutionHistory || []),
      { at: now, by: actor.name, byRole: actor.role, action: 'exchange_updated', resolutionType: 'exchange', status: rec.status, note: input.note?.trim() || '' },
    ];
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'EXCHANGE_UPDATED',
      'Complaint',
      complaint.id,
      `Exchange ${rec.id} for ${complaint.ticketNumber} updated (status ${rec.status}).`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async updateService(
    complaintId: string,
    input: {
      status?: ComplaintResolutionStatusKey;
      serviceType?: string;
      description?: string;
      technicianTeam?: string;
      scheduledVisit?: string;
      completionDate?: string;
      customerVisibleUpdate?: string;
      note?: string;
    },
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    if (complaint.resolutionType !== 'service') throw new Error('This complaint has no service resolution.');
    const d = this.getData();
    const rec = (d.serviceRecords || []).find((r) => r.complaintId === complaint.id);
    if (!rec) throw new Error('Service record not found.');
    const now = nowIso();
    if (input.serviceType !== undefined) rec.serviceType = String(input.serviceType).trim().slice(0, 200);
    if (input.description !== undefined) rec.description = String(input.description).trim().slice(0, 2000);
    if (input.technicianTeam !== undefined) rec.technicianTeam = String(input.technicianTeam).trim().slice(0, 200);
    if (input.scheduledVisit !== undefined) rec.scheduledVisit = String(input.scheduledVisit).trim().slice(0, 60);
    if (input.completionDate !== undefined) rec.completionDate = String(input.completionDate).trim().slice(0, 60);
    if (input.customerVisibleUpdate && input.customerVisibleUpdate.trim()) {
      rec.customerVisibleUpdates.push({ at: now, message: input.customerVisibleUpdate.trim().slice(0, 2000), author: actor.name });
    }
    if (input.status && input.status !== rec.status) {
      const allowed: ComplaintResolutionStatusKey[] = ['Processing', 'Awaiting Action', 'Completed', 'Customer Notified', 'Closed'];
      if (!allowed.includes(input.status)) throw new Error(`Invalid service status "${input.status}".`);
      rec.status = input.status;
      rec.history.push({ at: now, actor: actor.name, actorRole: actor.role, status: input.status, note: input.note?.trim() });
    }
    rec.updatedAt = now;
    complaint.resolutionStatus = rec.status;
    if (rec.status === 'Completed' || rec.status === 'Customer Notified' || rec.status === 'Closed') {
      complaint.status = 'resolved';
      if (!complaint.latestCustomerResponse) {
        complaint.latestCustomerResponse = {
          message: 'Service completed. Our service team has finished the visit and the issue is resolved.',
          authorName: actor.name,
          authorRole: actor.role,
          publishedAt: now,
        };
        (complaint as any).customerResponseHistory = [
          ...((complaint as any).customerResponseHistory || []),
          complaint.latestCustomerResponse,
        ];
      }
      if (rec.status === 'Closed') {
        complaint.status = 'closed';
        complaint.closedBy = actor.name;
        complaint.closedAt = now;
      }
    }
    (complaint as any).resolutionHistory = [
      ...((complaint as any).resolutionHistory || []),
      { at: now, by: actor.name, byRole: actor.role, action: 'service_updated', resolutionType: 'service', status: rec.status, note: input.note?.trim() || '' },
    ];
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'SERVICE_UPDATED',
      'Complaint',
      complaint.id,
      `Service ${rec.id} for ${complaint.ticketNumber} updated (status ${rec.status}).`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async closeComplaint(
    complaintId: string,
    input: { note?: string; resolutionType?: ComplaintResolutionType },
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    if (complaint.status === 'closed') throw new Error('Complaint is already closed.');
    // Complaint must have a completed resolution before closing.
    if (complaint.resolutionType === 'exchange') {
      const rec = (this.getData().exchangeRecords || []).find((r) => r.complaintId === complaint.id);
      if (!rec || !['Completed', 'Customer Notified'].includes(rec.status)) {
        throw new Error('Mark the exchange Completed before closing the complaint.');
      }
      rec.status = 'Closed';
    } else if (complaint.resolutionType === 'service') {
      const rec = (this.getData().serviceRecords || []).find((r) => r.complaintId === complaint.id);
      if (!rec || !['Completed', 'Customer Notified'].includes(rec.status)) {
        throw new Error('Mark the service Completed before closing the complaint.');
      }
      rec.status = 'Closed';
    } else if (complaint.resolutionType === 'refund') {
      const req = (this.getData().refundRequests || []).find((r) => r.complaintId === complaint.id);
      if (!req || req.status !== 'Completed') {
        throw new Error('Refund must be completed by Accounts before closing the complaint.');
      }
    } else if (complaint.status !== 'rejected') {
      throw new Error('Approve a resolution before closing the complaint.');
    }
    const now = nowIso();
    complaint.status = 'closed';
    complaint.resolutionStatus = 'Closed';
    complaint.closedBy = actor.name;
    complaint.closedAt = now;
    this.appendVerification(complaint, actor, 'closed', input.note || 'Complaint closed after resolution.');
    this.bumpVersion(complaint);
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_CLOSED',
      'Complaint',
      complaint.id,
      `Closed complaint ${complaint.ticketNumber}${input.note ? ` — ${input.note}` : ''}`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('complaint:updated', {
      complaintId: complaint.id,
      orderId: complaint.orderId,
      customerEmail: complaint.customerEmail,
      actorName: actor.name,
    });
    return this.toAdminView(complaint)!;
  }

  public async archiveComplaint(
    complaintId: string,
    reason: string,
    actor: StaffActor
  ): Promise<ComplaintAdminRecord> {
    const complaint = this.findComplaint(complaintId);
    if (!complaint) throw new Error('Complaint not found.');
    if (!isComplaintFinalStatus(complaint.status)) {
      throw new Error('Only resolved/rejected/closed complaints can be archived. Evidence for active complaints is preserved.');
    }
    complaint.archived = true;
    complaint.archivedAt = nowIso();
    complaint.archivedBy = actor.name;
    complaint.updatedAt = complaint.archivedAt;
    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'COMPLAINT_ARCHIVED',
      'Complaint',
      complaint.id,
      `Archived complaint ${complaint.ticketNumber}${reason ? ` — ${reason}` : ''}. Evidence and communications preserved.`
    );
    await this.bridge.persist();
    return this.toAdminView(complaint)!;
  }

  // ---------------------------------------------------------------- accounts refund execution

  public listRefundTasks(filters?: { status?: string; search?: string }): RefundRequestRecord[] {
    const d = this.getData();
    let list = [...(d.refundRequests || [])];
    if (filters?.status && filters.status !== 'ALL') list = list.filter((r) => r.status === filters.status);
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      list = list.filter((r) =>
        [r.orderNumber, r.complaintId, r.paymentTransactionNumber, r.requestedBy, r.reason]
          .join(' ')
          .toLowerCase()
          .includes(q)
      );
    }
    return list;
  }

  /**
   * Accounts executes an ALREADY-APPROVED refund request. Approval must be present
   * and the accounts refund button must be enabled in settings.
   */
  public async executeRefundTask(
    refundRequestId: string,
    input: {
      action: 'execute' | 'mark_failed' | 'cancel';
      bankRefundReference?: string;
      remarks?: string;
      expectedStatus?: string;
      idempotencyKey?: string;
    },
    actor: StaffActor,
    options?: { allowManualExecute?: boolean }
  ): Promise<{ refundRequest: RefundRequestRecord; centralRefund?: PaymentRefundRecord }> {
    const d = this.getData();
    const settings = this.getSettings();
    const req = (d.refundRequests || []).find((r) => r.id === refundRequestId);
    if (!req) throw new Error('Refund request not found.');
    if (!settings.accountsRefundButtonEnabled && !options?.allowManualExecute) {
      throw new Error('Accounts refund execution is disabled in Order, Complaint & Refund Settings.');
    }
    if (req.status === 'Completed') {
      if (input.idempotencyKey && req.idempotencyKey === input.idempotencyKey) {
        return { refundRequest: req, centralRefund: this.findCentralRefundFor(req) };
      }
      throw new Error(`Refund request ${req.id} is already completed. Duplicate execution prevented.`);
    }
    if (!req.approvedBy || !req.approvedAt) {
      throw new Error('This refund has not been approved by Super Admin. Accounts cannot execute unapproved refunds.');
    }
    if (req.executedBy && req.executedBy === actor.name && req.status === 'Processing') {
      // Guard against duplicate click storm while already processing
      throw new Error('This refund is already being processed.');
    }
    if (input.action === 'cancel') {
      req.status = 'Cancelled';
      req.updatedAt = nowIso();
      req.failureReason = input.remarks?.trim() || 'Cancelled by Accounts';
      await this.bridge.persist();
      return { refundRequest: req };
    }
    if (input.action === 'mark_failed') {
      req.status = 'Failed';
      req.failureReason = input.remarks?.trim() || 'Refund execution failed.';
      req.updatedAt = nowIso();
      await this.bridge.addAuditLog(
        actor.name,
        actor.role,
        'REFUND_EXECUTION_FAILED',
        'RefundRequest',
        req.id,
        `Refund for ${req.orderNumber} marked failed: ${req.failureReason}`
      );
      await this.bridge.persist();
      this.bridge.onComplaintEvent?.('refund:updated', { orderId: req.orderId, actorName: actor.name });
      return { refundRequest: req };
    }
    if (!['Approved', 'Awaiting Accounts', 'Failed', 'Processing', 'Requested'].includes(req.status)) {
      throw new Error(`Refund request in status "${req.status}" cannot be executed.`);
    }
    if (req.status === 'Failed' && (req as any).executionAttempts && req.executedBy) {
      // Retry after failure is allowed; reset processing marker
      delete (req as any).executionAttempts;
    }
    (req as any).executionAttempts = ((req as any).executionAttempts || 0) + 1;
    if ((req as any).executionAttempts > 3) {
      throw new Error('Maximum refund execution attempts reached. Contact Super Admin.');
    }

    const amount = Number(req.approvedAmount || req.requestedAmount || 0);
    if (!(amount > 0)) throw new Error('Refund amount is invalid.');

    // Identify matching central transaction; if missing, create an offline/manual refund
    // record against the existing ledger? We must never fabricate success without a real
    // payment record. If no central transaction exists, require a bank reference and record
    // an audited manual refund entry.
    const centralTx = req.paymentTransactionId
      ? (d.centralPaymentTransactions || []).find((t) => t.id === req.paymentTransactionId || t.transactionId === req.paymentTransactionNumber)
      : (d.centralPaymentTransactions || []).find(
        (t) => (t.orderId && t.orderId === req.orderId) || (t.orderNumber && t.orderNumber === req.orderNumber)
      );

    const now = nowIso();
    let centralRefund: PaymentRefundRecord | undefined;

    if (centralTx) {
      // Reuse existing central payment refund workflow (Razorpay API or manual bank UTR).
      // Step 1: request refund if none exists for this complaint request.
      const existingCentral = (d.centralPaymentRefunds || []).find(
        (r) => (req as any).centralRefundRef && r.refundReference === (req as any).centralRefundRef
      );
      let workingRefund = existingCentral;
      if (!workingRefund) {
        // Create a pending central refund record linked to the task. We call the existing
        // processRefund which validates and executes the real gateway/manual refund.
        const pendingRefund: PaymentRefundRecord = {
          id: `ref-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          refundReference: this.nextCentralRefundReference(),
          transactionId: centralTx.transactionId,
          internalTransactionId: centralTx.id,
          entityType: centralTx.entityType,
          entityNumber: centralTx.invoiceNumber || centralTx.quotationNumber || centralTx.orderNumber || centralTx.entityType,
          customerName: centralTx.customerName,
          customerEmail: centralTx.customerEmail,
          customerMobile: centralTx.customerMobile,
          gateway: centralTx.gateway,
          mode: centralTx.mode,
          originalAmount: centralTx.amount,
          refundAmount: amount,
          reason: req.reason,
          approvalStatus: 'Approved',
          refundStatus: 'Requested',
          requestedBy: req.approvedBy || 'Super Admin',
          requestedAt: req.approvedAt || now,
          approvedBy: req.approvedBy,
          approvedAt: req.approvedAt,
          updatedAt: now,
        };
        d.centralPaymentRefunds!.unshift(pendingRefund);
        workingRefund = pendingRefund;
        (req as any).centralRefundRef = pendingRefund.refundReference;
        (req as any).centralRefundId = pendingRefund.id;
      }
      const isOnline = centralTx.gateway === 'Razorpay' && Boolean(centralTx.razorpayPaymentId);
      const manualBankRef = String(input.bankRefundReference || '').trim();
      // Offline / manual payment refunds MUST carry the actual Bank Refund UTR / Reference
      // before we invoke the existing manual refund workflow — never fabricate a success.
      if (!isOnline && manualBankRef.length < 4) {
        throw new Error(
          'Manual bank refund requires the actual Bank Refund UTR / Reference Number after completing the bank transfer.'
        );
      }
      try {
        if (this.bridge.processCentralRefund) {
          centralRefund = await this.bridge.processCentralRefund(
            workingRefund.id,
            {
              action: 'approve_and_execute',
              bankRefundReference: manualBankRef || undefined,
              remarks: input.remarks?.trim() || `Refund for complaint ${req.complaintId} executed by Accounts.`,
            },
            actor.name,
            actor.role
          );
        } else {
          throw new Error('Payments service unavailable for refund execution.');
        }
      } catch (err: any) {
        // The gateway/validation failed — keep the request in Processing/Failed state.
        workingRefund.refundStatus = 'Failed';
        workingRefund.remarks = err?.message || 'Refund failed.';
        workingRefund.updatedAt = nowIso();
        req.status = 'Failed';
        req.failureReason = err?.message || 'Refund failed.';
        req.executedBy = actor.name;
        req.executedAt = nowIso();
        req.updatedAt = nowIso();
        await this.bridge.addAuditLog(
          actor.name,
          actor.role,
          'REFUND_EXECUTION_FAILED',
          'RefundRequest',
          req.id,
          `Refund execution failed for ${req.orderNumber}: ${req.failureReason}`
        );
        await this.bridge.persist();
        this.bridge.onComplaintEvent?.('refund:updated', { orderId: req.orderId, actorName: actor.name });
        throw err;
      }
      if (centralRefund.refundStatus !== 'Refunded') {
        req.status = 'Failed';
        req.failureReason = centralRefund.remarks || 'Gateway did not confirm refund.';
        req.updatedAt = nowIso();
        await this.bridge.persist();
        throw new Error(req.failureReason);
      }
      req.executionMode = isOnline ? 'razorpay' : 'manual';
      req.gatewayRefundId = centralRefund.razorpayRefundId;
      req.bankRefundReference = centralRefund.bankRefundReference;
      req.transactionReference = centralRefund.razorpayRefundId || centralRefund.bankRefundReference || centralRefund.refundReference;
    } else {
      // Offline payment without a central ledger row: require verified manual bank UTR.
      const bankRef = String(input.bankRefundReference || '').trim();
      if (bankRef.length < 4) {
        throw new Error('No verified online payment found. Enter the actual Bank Refund UTR / Reference Number after completing the manual transfer.');
      }
      req.executionMode = 'manual';
      req.bankRefundReference = bankRef;
      req.transactionReference = bankRef;
    }

    req.status = 'Completed';
    req.executedBy = actor.name;
    req.executedAt = nowIso();
    req.processedAmount = amount;
    req.updatedAt = nowIso();
    if (input.remarks?.trim()) req.approvalNote = req.approvalNote ? `${req.approvalNote} | ${input.remarks.trim()}` : input.remarks.trim();
    if (input.idempotencyKey) req.idempotencyKey = input.idempotencyKey;

    // Issue a refund receipt (reuses refund reference structure)
    const receipt: RefundReceiptRecord = {
      id: safeId('rfrcpt'),
      refundId: req.id,
      receiptNumber: `KK-REF-RCPT-${new Date().getFullYear()}-${String(d.refundReceipts!.length + 1).padStart(4, '0')}`,
      orderId: req.orderId,
      orderNumber: req.orderNumber,
      complaintId: req.complaintId,
      amount,
      mode: req.executionMode || 'manual',
      reference: req.transactionReference || '',
      issuedAt: req.executedAt,
      issuedBy: actor.name,
    };
    d.refundReceipts!.unshift(receipt);

    // Sync complaint + order + notification
    const complaint = this.findComplaint(req.complaintId);
    if (complaint) {
      complaint.refundRequestId = req.id;
      complaint.paymentRefundId = centralRefund?.id;
      complaint.resolutionStatus = 'Completed';
      complaint.status = 'resolved';
      const responseMessage = `Refund completed. Your refund transaction has been recorded (${req.executionMode === 'razorpay' ? `Razorpay Refund ${req.gatewayRefundId || ''}` : `Bank Ref ${req.bankRefundReference || ''}`} — ₹${amount.toLocaleString('en-IN')}).`;
      complaint.latestCustomerResponse = {
        message: responseMessage,
        authorName: 'KitchKraft Accounts',
        authorRole: actor.role,
        publishedAt: nowIso(),
      };
      (complaint as any).customerResponseHistory = [
        ...((complaint as any).customerResponseHistory || []),
        complaint.latestCustomerResponse,
      ];
      (complaint as any).resolutionHistory = [
        ...((complaint as any).resolutionHistory || []),
        { at: nowIso(), by: actor.name, byRole: actor.role, action: 'refund_completed', resolutionType: 'refund', note: req.transactionReference || '' },
      ];
      complaint.version = (complaint.version || 1) + 1;
      complaint.updatedAt = nowIso();
      await this.pushNotification({
        complaintId: complaint.id,
        orderId: complaint.orderId,
        customerId: complaint.customerId,
        customerEmail: complaint.customerEmail,
        channel: 'in_app',
        event: 'refund_completed',
        subject: `Refund completed for complaint ${complaint.ticketNumber}`,
        body: responseMessage,
      });
      await this.pushNotification({
        complaintId: complaint.id,
        orderId: complaint.orderId,
        customerId: complaint.customerId,
        customerEmail: complaint.customerEmail,
        channel: 'email',
        event: 'refund_completed',
        subject: `KitchKraft Refund Completed — Order ${req.orderNumber}`,
        body: `Dear ${complaint.customerName},\n\n${responseMessage}\n\nReference: ${req.transactionReference || ''}\nOrder: ${req.orderNumber}\nComplaint: ${complaint.ticketNumber}`,
        attemptEmail: true,
      });
      this.bridge.onComplaintEvent?.('complaint:updated', {
        complaintId: complaint.id,
        orderId: complaint.orderId,
        customerEmail: complaint.customerEmail,
        actorName: actor.name,
      });
    }

    await this.bridge.addAuditLog(
      actor.name,
      actor.role,
      'REFUND_EXECUTED',
      'RefundRequest',
      req.id,
      `Refund of ₹${amount} executed for order ${req.orderNumber} via ${req.executionMode} (Ref: ${req.transactionReference || '—'}).`
    );
    await this.bridge.persist();
    this.bridge.onComplaintEvent?.('refund:updated', {
      complaintId: req.complaintId,
      orderId: req.orderId,
      actorName: actor.name,
    });
    return { refundRequest: req, centralRefund };
  }

  private findCentralRefundFor(req: RefundRequestRecord): PaymentRefundRecord | undefined {
    const d = this.getData();
    const ref = (req as any).centralRefundRef;
    const id = (req as any).centralRefundId;
    return (d.centralPaymentRefunds || []).find((r) => (ref && r.refundReference === ref) || (id && r.id === id));
  }

  private nextCentralRefundReference(): string {
    const d = this.getData();
    d.centralRefundSeq = (d.centralRefundSeq || 0) + 1;
    return `KK-REF-${new Date().getFullYear()}-${String(d.centralRefundSeq).padStart(4, '0')}`;
  }

  // ---------------------------------------------------------------- attachments

  public resolveAttachmentForAccess(
    attachmentId: string,
    viewer:
      | { kind: 'customer'; email: string }
      | { kind: 'employee'; role: string }
  ): { filePath: string; mimeType: string } | null {
    const d = this.getData();
    const att = (d.complaintAttachments || []).find((a) => a.id === attachmentId);
    if (!att) return null;
    const complaint = (d.complaints || []).find((c) => c.id === att.complaintId);
    if (!complaint) return null;
    if (viewer.kind === 'customer') {
      if (String(complaint.customerEmail || '').toLowerCase() !== String(viewer.email || '').toLowerCase()) return null;
    }
    const safeName = path.basename(att.storedFileName);
    if (!/^[a-zA-Z0-9._-]+$/.test(safeName)) return null;
    const filePath = path.resolve(this.attachmentsDir, safeName);
    if (!filePath.startsWith(this.attachmentsDir + path.sep)) return null;
    if (!fs.existsSync(filePath)) return null;
    return { filePath, mimeType: att.mimeType };
  }

  // ---------------------------------------------------------------- deletion logs

  public async logDeletion(entry: Omit<RecordDeletionLogEntry, 'id' | 'timestamp'>): Promise<RecordDeletionLogEntry> {
    const d = this.getData();
    const rec: RecordDeletionLogEntry = {
      id: safeId('del'),
      timestamp: nowIso(),
      ...entry,
    };
    d.recordDeletionLogs!.unshift(rec);
    if (d.recordDeletionLogs!.length > 2000) d.recordDeletionLogs!.length = 2000;
    await this.bridge.persist();
    return rec;
  }

  public listDeletionLogs(limit = 200): RecordDeletionLogEntry[] {
    return [...(this.getData().recordDeletionLogs || [])].slice(0, limit);
  }
}