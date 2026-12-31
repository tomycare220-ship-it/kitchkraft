import type { IncomingMessage, Server as HttpServer } from 'http';
import type { Duplex } from 'stream';
import { WebSocketServer, WebSocket } from 'ws';
import { OrderRealtimeEvent } from '../types';
import { hasEmployeePermission } from '../utils/erpRbac';

interface AuthenticatedClient {
  socket: WebSocket;
  scope: 'staff' | 'customer';
  email: string;
  userId: string;
  name: string;
  isAlive: boolean;
}

export interface SessionResolver {
  getSessionByToken: (token?: string) => any;
}

function isEmployeeRole(role: string | undefined): boolean {
  return role === 'super_admin' || role === 'sales_manager' || role === 'accountant' || role === 'admin';
}

export class OrderRealtimeHub {
  private wss: WebSocketServer | null = null;
  private clients = new Map<WebSocket, AuthenticatedClient>();
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;

  public attach(server: HttpServer, sessionResolver: SessionResolver): void {
    if (this.wss) return;

    this.wss = new WebSocketServer({ noServer: true });

    server.on('upgrade', (request: IncomingMessage, socket: Duplex, head: Buffer) => {
      try {
        const parsed = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
        if (parsed.pathname !== '/ws/orders') {
          return;
        }
        this.wss!.handleUpgrade(request, socket, head, (ws) => {
          this.wss!.emit('connection', ws, request);
        });
      } catch {
        socket.destroy();
      }
    });

    this.wss.on('connection', (ws: WebSocket) => {
      // Require an explicit auth frame within 6 seconds (never trust unauthenticated sockets)
      const authTimeout = setTimeout(() => {
        if (!this.clients.has(ws) && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'auth:error', error: 'Authentication timed out.' }));
          ws.close(4001, 'Authentication required');
        }
      }, 6000);

      ws.on('pong', () => {
        const client = this.clients.get(ws);
        if (client) client.isAlive = true;
      });

      ws.on('message', (raw) => {
        try {
          const payload = JSON.parse(String(raw));
          if (payload?.type === 'ping') {
            ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
            return;
          }

          if (payload?.type === 'auth' && typeof payload.token === 'string') {
            clearTimeout(authTimeout);
            const session = sessionResolver.getSessionByToken(payload.token.trim());
            if (!session) {
              ws.send(JSON.stringify({ type: 'auth:error', error: 'Invalid or expired session token.' }));
              ws.close(4001, 'Unauthorized');
              return;
            }

            const staffAuthorized =
              isEmployeeRole(session.role) &&
              (hasEmployeePermission(session, 'orders.view') ||
                hasEmployeePermission(session, 'orders.manage') ||
                hasEmployeePermission(session, 'payments.verify') ||
                hasEmployeePermission(session, 'complaints.view') ||
                hasEmployeePermission(session, 'refunds.execute'));

            const scope: 'staff' | 'customer' = staffAuthorized ? 'staff' : 'customer';
            const client: AuthenticatedClient = {
              socket: ws,
              scope,
              email: String(session.email || '').trim().toLowerCase(),
              userId: String(session.userId || ''),
              name: String(session.name || 'User'),
              isAlive: true,
            };
            this.clients.set(ws, client);

            ws.send(
              JSON.stringify({
                type: 'auth:ok',
                scope,
                connectedStaffCount: this.getStaffCount(),
                timestamp: new Date().toISOString(),
              })
            );
          }
        } catch {
          // Ignore malformed client frames
        }
      });

      ws.on('close', () => {
        clearTimeout(authTimeout);
        this.clients.delete(ws);
      });

      ws.on('error', () => {
        clearTimeout(authTimeout);
        this.clients.delete(ws);
      });
    });

    this.heartbeatTimer = setInterval(() => {
      for (const [ws, client] of this.clients.entries()) {
        if (!client.isAlive) {
          this.clients.delete(ws);
          ws.terminate();
          continue;
        }
        client.isAlive = false;
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      }
    }, 30000);
  }

  public getStaffCount(): number {
    let count = 0;
    for (const client of this.clients.values()) {
      if (client.scope === 'staff' && client.socket.readyState === WebSocket.OPEN) {
        count += 1;
      }
    }
    return count;
  }

  public broadcast(event: OrderRealtimeEvent): void {
    const orderOwnerEmail = String(
      event.order?.customer?.email ||
        (event as any).invoice?.email ||
        event.customerEmail ||
        ''
    )
      .trim()
      .toLowerCase();
    const serialized = JSON.stringify(event);

    for (const [ws, client] of this.clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;

      if (client.scope === 'staff') {
        ws.send(serialized);
      } else if (client.scope === 'customer' && orderOwnerEmail && client.email === orderOwnerEmail) {
        ws.send(serialized);
      }
    }
  }

  public close(): void {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.wss) {
      this.wss.close();
      this.wss = null;
    }
    this.clients.clear();
  }
}

export const orderRealtimeHub = new OrderRealtimeHub();
