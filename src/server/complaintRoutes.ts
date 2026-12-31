import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { db } from './db';
import { hasEmployeePermission } from '../utils/erpRbac';
import { orderRealtimeHub } from './orderRealtime';
import { resolveDeliveredTimestamp, computeComplaintWindow } from '../utils/complaintRules';

type AuthSession = {
  token?: string;
  userId?: string;
  id?: string;
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  permissions?: any[];
};

function extractBearerToken(req: express.Request): string | undefined {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) return authHeader.slice(7).trim();
  return undefined;
}

function isEmployeeSession(session: any): boolean {
  return Boolean(
    session &&
    (session.role === 'super_admin' ||
      session.role === 'sales_manager' ||
      session.role === 'accountant' ||
      session.role === 'admin')
  );
}

function isSuperAdmin(session: any): boolean {
  return session?.role === 'super_admin' || session?.role === 'admin';
}

function actorFromSession(session: any) {
  return {
    id: String(session?.userId || session?.id || session?.email || 'unknown'),
    name: String(session?.name || session?.fullName || 'KitchKraft Staff'),
    role: String(session?.role || 'staff'),
  };
}

function requireAuthenticated(req: express.Request, res: express.Response, next: express.NextFunction) {
  const session = db.getSessionByToken(extractBearerToken(req));
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please log in to continue.' });
    return;
  }
  (req as any).authSession = session;
  next();
}

function requirePerm(permission: any) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const session = db.getSessionByToken(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!isEmployeeSession(session) || !hasEmployeePermission(session as any, permission)) {
      res.status(403).json({
        error: `Access denied. Your role (${session.role}) does not have permission "${permission}".`,
      });
      return;
    }
    (req as any).authSession = session;
    next();
  };
}

function requireAnyPerm(permissions: any[]) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const session = db.getSessionByToken(extractBearerToken(req));
    if (!session) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const ok = isEmployeeSession(session) && permissions.some((p) => hasEmployeePermission(session as any, p));
    if (!ok) {
      res.status(403).json({ error: `Access denied. Your role (${session.role}) is not authorized for this action.` });
      return;
    }
    (req as any).authSession = session;
    next();
  };
}

const IMAGE_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

const MAGIC_SIGNATURES: Record<string, (buf: Buffer) => boolean> = {
  jpg: (buf) => buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  jpeg: (buf) => buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff,
  png: (buf) => buf.length > 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47,
  webp: (buf) => buf.length > 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP',
};

const RATE_LIMIT_BUCKETS = new Map<string, number[]>();
function complaintRateLimit(req: express.Request, res: express.Response, next: express.NextFunction) {
  const key = String(req.ip || req.socket.remoteAddress || 'unknown');
  const now = Date.now();
  const prev = (RATE_LIMIT_BUCKETS.get(key) || []).filter((t) => now - t < 15 * 60 * 1000);
  if (prev.length >= 30) {
    res.status(429).json({ error: 'Too many complaint requests. Please try again shortly.' });
    return;
  }
  prev.push(now);
  RATE_LIMIT_BUCKETS.set(key, prev);
  next();
}

export function registerComplaintRoutes(app: express.Express): void {
  // =============================================================
  // SUPER ADMIN SETTINGS
  // =============================================================
  app.get('/api/admin/complaints/settings', requireAnyPerm(['complaints.settings', 'complaints.view']), (_req, res) => {
    try {
      res.json({
        settings: db.complaints.getSettings(),
        history: (db as any).data?.complaintSettingsHistory?.slice(0, 80) || [],
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load complaint settings.' });
    }
  });

  app.put('/api/admin/complaints/settings', requirePerm('complaints.settings'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const settings = await db.complaints.updateSettings(req.body || {}, actorFromSession(session));
      res.json({
        success: true,
        settings,
        history: (db as any).data?.complaintSettingsHistory?.slice(0, 80) || [],
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update complaint settings.' });
    }
  });

  app.get('/api/admin/complaints/staff-options', requireAnyPerm(['complaints.view', 'complaints.verify', 'complaints.approve']), (_req, res) => {
    try {
      const employees = db.getEmployees().filter((e) => e.isActive !== false);
      res.json({ employees });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load staff options.' });
    }
  });

  // =============================================================
  // CUSTOMER COMPLAINT ROUTES
  // =============================================================
  app.get('/api/complaints/config', (req, res) => {
    try {
      const session = db.getSessionByToken(extractBearerToken(req));
      if (!session) {
        res.status(401).json({ error: 'Authentication required.' });
        return;
      }
      const settings = db.complaints.getSettings();
      res.json({
        complaintWindowMinutes: settings.complaintWindowMinutes,
        categories: settings.complaintCategories.filter((c) => c.enabled),
        allowedImageFormats: settings.allowedImageFormats,
        maxImagesPerComplaint: settings.maxImagesPerComplaint,
        maxImageSizeMb: settings.maxImageSizeMb,
        exchangeEnabled: settings.exchangeEnabled,
        serviceEnabled: settings.serviceEnabled,
        refundEnabled: settings.refundEnabled,
        grievanceOfficerName: settings.grievanceOfficerName,
        grievanceOfficerEmail: settings.grievanceOfficerEmail,
        grievanceOfficerPhone: settings.grievanceOfficerPhone,
        serverTime: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load complaint configuration.' });
    }
  });

  app.get('/api/complaints/order/:orderId', requireAuthenticated, (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      const order = db.getOrderById(req.params.orderId);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (!isEmployeeSession(session) && String(order.customer?.email || '').toLowerCase() !== String(session.email || '').toLowerCase()) {
        res.status(403).json({ error: 'Access denied for this order.' });
        return;
      }
      const email = isEmployeeSession(session) ? order.customer?.email || '' : session.email || '';
      res.json(db.complaints.buildOrderSnapshot(order.id, email));
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load complaint eligibility.' });
    }
  });

  app.post(
    '/api/complaints',
    requireAuthenticated,
    complaintRateLimit,
    express.json({ limit: '30mb' }),
    async (req, res) => {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      if (isEmployeeSession(session)) {
        res.status(403).json({ error: 'Complaints can only be registered by the customer who placed the order.' });
        return;
      }
      const body = req.body || {};
      const orderId = String(body.orderId || '').trim();
      const category = String(body.category || '').trim();
      const message = String(body.message || '');
      const orderItemId = body.orderItemId ? String(body.orderItemId) : undefined;
      const idempotencyKey = String(body.idempotencyKey || req.headers['x-idempotency-key'] || '').trim();
      if (!orderId) {
        res.status(400).json({ error: 'Order ID is required.' });
        return;
      }

      const order = db.getOrderById(orderId);
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (String(order.customer?.email || '').toLowerCase() !== String(session.email || '').toLowerCase()) {
        res.status(403).json({ error: 'Access denied for this order.' });
        return;
      }

      // Idempotent retry: if this exact request (same idempotency key) already produced a
      // complaint, return the original confirmed complaint BEFORE re-validating the window
      // or attachments. Prevents duplicates from retries / double-clicks.
      const earlyIdemKey = String(body.idempotencyKey || req.headers['x-idempotency-key'] || '').trim();
      if (earlyIdemKey) {
        const existing = db.complaints.findComplaintByIdempotencyKey(earlyIdemKey, session.email || '');
        if (existing) {
          const existingFull = db.getOrderById(order.id)
            ? db.complaints.buildOrderSnapshot(order.id, session.email || '')
            : db.complaints.buildOrderSnapshot(existing.orderId, session.email || '');
          res.status(200).json({
            success: true,
            idempotentReplay: true,
            complaint: db.complaints.getComplaintForCustomer(existing.id, session.email || ''),
            snapshot: existingFull,
            serverTime: new Date().toISOString(),
          });
          return;
        }
      }

      const settings = db.complaints.getSettings();
      // Server-side window enforcement (server clock, never browser-supplied timestamps)
      const window = computeComplaintWindow(order, settings.complaintWindowMinutes, new Date());
      const complaintsForOrder = db.complaints
        .listComplaintsForCustomer(session.email || '')
        .filter((c) => c.orderId === order.id);
      const hasActive = complaintsForOrder.some((c) => !['resolved', 'rejected', 'closed'].includes(c.status));
      const eligible = db.complaints.canSubmitForOrder(order, { id: session.userId || '', email: session.email || '' });
      if (!eligible.allowed) {
        const code = window.isDelivered && window.deadlinePassed && !hasActive ? 'COMPLAINT_WINDOW_CLOSED' : 'COMPLAINT_NOT_ALLOWED';
        res.status(hasActive ? 409 : 403).json({
          error: eligible.reason || 'Complaint cannot be registered for this order.',
          code,
          window: {
            deliveredAt: resolveDeliveredTimestamp(order),
            deadlineAt: window.deadlineAt,
            windowMinutes: settings.complaintWindowMinutes,
            serverNow: window.serverNow,
            deadlinePassed: window.deadlinePassed,
          },
        });
        return;
      }

      const rawImages = Array.isArray(body.images) ? body.images : [];
      if (rawImages.length === 0) {
        res.status(400).json({ error: 'At least one complaint image is required.' });
        return;
      }
      if (rawImages.length > settings.maxImagesPerComplaint) {
        res.status(400).json({ error: `You can upload up to ${settings.maxImagesPerComplaint} images per complaint.` });
        return;
      }

      const maxBytes = Math.floor(settings.maxImageSizeMb * 1024 * 1024);
      const validated: Array<{
        buffer: Buffer;
        ext: string;
        mimeType: string;
        originalFileName: string;
      }> = [];
      for (const img of rawImages) {
        const originalName = String(img?.name || 'complaint-image').slice(0, 160);
        const dataUrl = String(img?.dataUrl || img?.contentBase64 || '');
        const m = dataUrl.match(/^data:([a-zA-Z0-9/+.-]+);base64,([A-Za-z0-9+/=\r\n]+)$/);
        if (!m) {
          res.status(400).json({ error: `Invalid image payload for "${originalName}".` });
          return;
        }
        const declaredMime = m[1].toLowerCase();
        const buf = Buffer.from(m[2].replace(/[\r\n]/g, ''), 'base64');
        if (buf.length === 0) {
          res.status(400).json({ error: `Empty image file: "${originalName}".` });
          return;
        }
        if (buf.length > maxBytes) {
          res.status(400).json({
            error: `"${originalName}" is ${(buf.length / (1024 * 1024)).toFixed(2)} MB — the limit is ${settings.maxImageSizeMb} MB per image.`,
          });
          return;
        }
        const ext = originalName.includes('.')
          ? originalName.split('.').pop()!.toLowerCase()
          : Object.keys(IMAGE_MIME_BY_EXT).find((e) => IMAGE_MIME_BY_EXT[e] === declaredMime) || '';
        if (!settings.allowedImageFormats.includes(ext)) {
          res.status(400).json({
            error: `Unsupported image format "${ext || declaredMime}". Allowed formats: ${settings.allowedImageFormats.join(', ').toUpperCase()}.`,
          });
          return;
        }
        const expectedMime = IMAGE_MIME_BY_EXT[ext];
        if (declaredMime !== expectedMime) {
          res.status(400).json({ error: `File "${originalName}" content does not match its extension.` });
          return;
        }
        const magicOk = MAGIC_SIGNATURES[ext]?.(buf);
        if (!magicOk) {
          res.status(400).json({ error: `File "${originalName}" is not a valid ${ext.toUpperCase()} image.` });
          return;
        }
        validated.push({ buffer: buf, ext, mimeType: expectedMime, originalFileName: originalName });
      }

      const uploadsDir = path.resolve(db.complaints['attachmentsDir']);
      fs.mkdirSync(uploadsDir, { recursive: true });
      const stored: Array<{ originalFileName: string; storedFileName: string; mimeType: string; sizeBytes: number }> = [];
      for (const v of validated) {
        const storedName = `cmpatt_${Date.now()}_${crypto.randomBytes(6).toString('hex')}.${v.ext}`;
        const target = path.resolve(uploadsDir, storedName);
        if (!target.startsWith(uploadsDir + path.sep)) {
          res.status(400).json({ error: 'Invalid upload path.' });
          return;
        }
        fs.writeFileSync(target, v.buffer);
        stored.push({
          originalFileName: v.originalFileName,
          storedFileName: storedName,
          mimeType: v.mimeType,
          sizeBytes: v.buffer.length,
        });
      }

      try {
        const { complaint, snapshot } = await db.complaints.createComplaint({
          customer: {
            id: String(session.userId || session.id || ''),
            name: String(session.name || order.customer?.fullName || 'Customer'),
            email: String(session.email || ''),
            phone: String(session.phone || order.customer?.phone || ''),
          },
          orderId: order.id,
          orderItemId,
          category,
          message,
          attachments: stored,
          idempotencyKey,
        });
        res.status(201).json({
          success: true,
          complaint: db.complaints.getComplaintForCustomer(complaint.id, session.email || ''),
          snapshot,
          serverTime: new Date().toISOString(),
        });
      } catch (err: any) {
        // Remove files written for a failed complaint creation so no orphans remain
        for (const s of stored) {
          try {
            fs.unlinkSync(path.resolve(uploadsDir, s.storedFileName));
          } catch {
            // ignore cleanup errors
          }
        }
        throw err;
      }
    }
  );

  app.get('/api/complaints/my', requireAuthenticated, (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      if (isEmployeeSession(session)) {
        res.status(403).json({ error: 'Use the staff Complaint Management dashboard.' });
        return;
      }
      const orders = db.getOrders().filter(
        (o) =>
          String(o.customer?.email || '').toLowerCase() === String(session.email || '').toLowerCase() &&
          !o.hiddenForCustomerAt
      );
      const orderSnapshots: Record<string, any> = {};
      const settings = db.complaints.getSettings();
      for (const o of orders) {
        const w = computeComplaintWindow(o, settings.complaintWindowMinutes, new Date());
        if (!w.isDelivered) continue;
        orderSnapshots[o.id] = db.complaints.buildOrderSnapshot(o.id, session.email || '');
      }
      res.json({
        complaints: db.complaints.listComplaintsForCustomer(session.email || ''),
        orderSnapshots,
        serverTime: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load your complaints.' });
    }
  });

  app.get('/api/complaints/my/:id', requireAuthenticated, (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      if (isEmployeeSession(session)) {
        res.status(403).json({ error: 'Use the staff Complaint Management dashboard.' });
        return;
      }
      const c = db.complaints.getComplaintForCustomer(req.params.id, session.email || '');
      if (!c) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }
      res.json({ complaint: c, serverTime: new Date().toISOString() });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load complaint.' });
    }
  });

  // Private attachment access (owner customer or authorized employee only)
  app.get('/api/complaints/attachments/:attachmentId', requireAuthenticated, (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      const viewer = isEmployeeSession(session)
        ? { kind: 'employee' as const, role: String(session.role || '') }
        : { kind: 'customer' as const, email: String(session.email || '') };
      const resolved = db.complaints.resolveAttachmentForAccess(req.params.attachmentId, viewer);
      if (!resolved) {
        res.status(404).json({ error: 'Attachment not found.' });
        return;
      }
      res.setHeader('Content-Type', resolved.mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Disposition', 'inline');
      res.setHeader('Cache-Control', 'private, no-store');
      res.sendFile(resolved.filePath);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load attachment.' });
    }
  });

  // =============================================================
  // STAFF COMPLAINT MANAGEMENT
  // =============================================================
  app.get('/api/admin/complaints', requireAnyPerm(['complaints.view']), (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      const filters: any = {
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        bucket: typeof req.query.bucket === 'string' ? req.query.bucket : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        from: typeof req.query.from === 'string' ? req.query.from : undefined,
        to: typeof req.query.to === 'string' ? req.query.to : undefined,
        includeArchived: req.query.includeArchived === '1' || req.query.includeArchived === 'true',
      };
      // Sales Manager sees only complaints in the Sales workflow; Accounts see complaints
      // linked to approved refunds or refunds execution permission; Super Admin sees all.
      if (session.role === 'sales_manager') {
        filters.assignedOnlyTo = undefined;
      }
      if (session.role === 'accountant' && !isSuperAdmin(session)) {
        const all = db.complaints.listAdminComplaints(filters);
        // Accounts: only refund-related complaints (approved refund / awaiting accounts / completed)
        const refundOnly = all.filter(
          (c) => c.resolutionType === 'refund' && c.refundRequest && c.refundRequest.approvedBy
        );
        res.json({
          complaints: refundOnly,
          settings: db.complaints.getSettings(),
          serverTime: new Date().toISOString(),
        });
        return;
      }
      res.json({
        complaints: db.complaints.listAdminComplaints(filters),
        settings: db.complaints.getSettings(),
        serverTime: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load complaints.' });
    }
  });

  app.get('/api/admin/complaints/:id', requireAnyPerm(['complaints.view']), (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      const complaint = db.complaints.getAdminComplaint(req.params.id);
      if (!complaint) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }
      if (session.role === 'accountant' && !isSuperAdmin(session)) {
        if (complaint.resolutionType !== 'refund' || !complaint.refundRequest?.approvedBy) {
          res.status(403).json({ error: 'Accounts can only view complaints linked to an approved refund.' });
          return;
        }
      }
      const order = db.getOrderById(complaint.orderId);
      const invoice = order ? db.getInvoices().find((i) => i.id === order.invoiceId || i.invoiceNumber === order.invoiceNumber) : undefined;
      res.json({
        complaint,
        order,
        invoice,
        settings: db.complaints.getSettings(),
        serverTime: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load complaint.' });
    }
  });

  app.post('/api/admin/complaints/:id/internal-notes', requirePerm('complaints.verify'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.saveInternalNote(
        req.params.id,
        String(req.body?.note || ''),
        actorFromSession(session)
      );
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to save internal note.' });
    }
  });

  app.patch('/api/admin/complaints/:id/status', requireAnyPerm(['complaints.verify', 'complaints.approve']), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.setStatus(
        req.params.id,
        {
          status: req.body?.status,
          expectedVersion: req.body?.expectedVersion,
          note: req.body?.note,
          assignedToId: req.body?.assignedToId,
          assignedTeam: req.body?.assignedTeam,
          requiresCustomerInfo: req.body?.requiresCustomerInfo,
        },
        actorFromSession(session)
      );
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      const status = err?.code === 'VERSION_CONFLICT' ? 409 : 400;
      res.status(status).json({ error: err?.message || 'Failed to update complaint status.', code: err?.code });
    }
  });

  app.post('/api/admin/complaints/:id/recommend', requirePerm('complaints.verify'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.recommendResolution(
        req.params.id,
        {
          resolutionType: req.body?.resolutionType,
          note: req.body?.note,
          expectedVersion: req.body?.expectedVersion,
        },
        actorFromSession(session)
      );
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to recommend resolution.' });
    }
  });

  app.post('/api/admin/complaints/:id/forward', requirePerm('complaints.verify'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.forwardToAdmin(req.params.id, String(req.body?.note || ''), actorFromSession(session));
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to forward complaint.' });
    }
  });

  app.post('/api/admin/complaints/:id/return-for-verification', requirePerm('complaints.approve'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.returnForVerification(req.params.id, String(req.body?.note || ''), actorFromSession(session));
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to return complaint.' });
    }
  });

  app.post('/api/admin/complaints/:id/reject', requirePerm('complaints.approve'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.rejectComplaint(req.params.id, String(req.body?.reason || ''), actorFromSession(session));
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to reject complaint.' });
    }
  });

  app.post('/api/admin/complaints/:id/approve', requireAnyPerm(['complaints.approve', 'refunds.approve']), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!isSuperAdmin(session)) {
        res.status(403).json({ error: 'Super Admin approval is required to approve a complaint resolution.' });
        return;
      }
      const updated = await db.complaints.approveResolution(
        req.params.id,
        {
          resolutionType: req.body?.resolutionType,
          note: req.body?.note,
          productName: req.body?.productName,
          exchangeReason: req.body?.exchangeReason,
          oldProductDetails: req.body?.oldProductDetails,
          replacementProductName: req.body?.replacementProductName,
          replacementProductDetails: req.body?.replacementProductDetails,
          pickupRequirement: req.body?.pickupRequirement,
          replacementDispatch: req.body?.replacementDispatch,
          serviceType: req.body?.serviceType,
          serviceDescription: req.body?.serviceDescription,
          technicianTeam: req.body?.technicianTeam,
          scheduledVisit: req.body?.scheduledVisit,
          approvedRefundAmount: req.body?.approvedRefundAmount,
          refundReason: req.body?.refundReason,
          expectedVersion: req.body?.expectedVersion,
        },
        actorFromSession(session)
      );
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      const status = err?.code === 'VERSION_CONFLICT' ? 409 : 400;
      res.status(status).json({ error: err?.message || 'Failed to approve resolution.', code: err?.code });
    }
  });

  app.post('/api/admin/complaints/:id/customer-response', requirePerm('complaints.approve'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.publishCustomerResponse(
        req.params.id,
        String(req.body?.message || ''),
        actorFromSession(session)
      );
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to publish customer response.' });
    }
  });

  app.patch('/api/admin/complaints/:id/exchange', requireAnyPerm(['complaints.verify', 'complaints.approve']), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.updateExchange(req.params.id, req.body || {}, actorFromSession(session));
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update exchange.' });
    }
  });

  app.patch('/api/admin/complaints/:id/service', requireAnyPerm(['complaints.verify', 'complaints.approve']), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.updateService(req.params.id, req.body || {}, actorFromSession(session));
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to update service.' });
    }
  });

  app.post('/api/admin/complaints/:id/close', requirePerm('complaints.approve'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.closeComplaint(
        req.params.id,
        { note: req.body?.note, resolutionType: req.body?.resolutionType },
        actorFromSession(session)
      );
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to close complaint.' });
    }
  });

  app.post('/api/admin/complaints/:id/archive', requirePerm('complaints.approve'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const updated = await db.complaints.archiveComplaint(req.params.id, String(req.body?.reason || ''), actorFromSession(session));
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to archive complaint.' });
    }
  });

  app.post('/api/admin/complaints/notifications/:notificationId/retry', requireAnyPerm(['complaints.view', 'complaints.verify']), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      const notification = await db.complaints.retryNotification(req.params.notificationId, actorFromSession(session));
      res.json({ success: true, notification });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to retry notification.' });
    }
  });

  app.get('/api/admin/complaints/deletion-logs', requirePerm('complaints.settings'), (_req, res) => {
    try {
      res.json({ logs: db.complaints.listDeletionLogs(300) });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load deletion logs.' });
    }
  });

  // =============================================================
  // ACCOUNTS — REFUND TASKS & EXECUTION
  // =============================================================
  app.get('/api/admin/refunds/tasks', requireAnyPerm(['refunds.execute', 'refunds.approve', 'complaints.view']), (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      if (!isSuperAdmin(session) && !hasEmployeePermission(session as any, 'refunds.execute') && !hasEmployeePermission(session as any, 'complaints.view')) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
      const settings = db.complaints.getSettings();
      const tasks = db.complaints.listRefundTasks({
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
      });
      // Include linked transaction / complaint info for display
      const complaints = db.complaints.listAdminComplaints({ includeArchived: true });
      const complaintByTicket: Record<string, any> = {};
      for (const c of complaints) complaintByTicket[c.id] = c;
      res.json({
        tasks,
        complaints: complaintByTicket,
        settings,
        canExecute: settings.accountsRefundButtonEnabled && (hasEmployeePermission(session as any, 'refunds.execute') || isSuperAdmin(session)),
        canApprove: isSuperAdmin(session) && hasEmployeePermission(session as any, 'refunds.approve'),
        serverTime: new Date().toISOString(),
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || 'Failed to load refund tasks.' });
    }
  });

  app.post('/api/admin/refunds/tasks/:id/execute', requirePerm('refunds.execute'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      const result = await db.complaints.executeRefundTask(
        req.params.id,
        {
          action: req.body?.action === 'mark_failed' ? 'mark_failed' : req.body?.action === 'cancel' ? 'cancel' : 'execute',
          bankRefundReference: req.body?.bankRefundReference,
          remarks: req.body?.remarks,
          idempotencyKey: String(req.body?.idempotencyKey || req.headers['x-idempotency-key'] || '').trim() || undefined,
        },
        actorFromSession(session),
        { allowManualExecute: isSuperAdmin(session) }
      );
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Refund execution failed.' });
    }
  });

  // Staff-sent customer-facing "awaiting info" message (does not change status)
  app.post('/api/admin/complaints/:id/customer-message', requirePerm('complaints.verify'), async (req, res) => {
    try {
      const session: AuthSession = (req as any).authSession;
      if (!session) return;
      const updated = await db.complaints.publishCustomerResponse(
        req.params.id,
        String(req.body?.message || ''),
        actorFromSession(session)
      );
      res.json({ success: true, complaint: updated });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || 'Failed to send customer message.' });
    }
  });

  // Realtime check: notify hub that complaints channels are alive
  void orderRealtimeHub;
}