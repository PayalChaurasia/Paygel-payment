import crypto from 'node:crypto';
import { getDb } from '../db/database.js';

export function logAudit(
  userId: string,
  action: string,
  resourceType: string,
  resourceId?: string | null,
  details?: string | null,
): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO audit_logs (id, user_id, action, resource_type, resource_id, details, timestamp)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    `aud_${crypto.randomUUID().slice(0, 12)}`,
    userId,
    action,
    resourceType,
    resourceId ?? null,
    details ?? null,
    new Date().toISOString(),
  );
}
