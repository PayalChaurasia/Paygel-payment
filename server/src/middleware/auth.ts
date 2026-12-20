import type { Request, Response, NextFunction } from 'express';
import { verifySessionToken } from '../utils/security.js';
import { getDb } from '../db/database.js';

export interface AuthenticatedUser {
  id: string;
  name: string;
  email: string;
  preferred_language: string;
  role: string;
  account_balance: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

export const SESSION_COOKIE_NAME = 'paygle_session';

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const cookieToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
  const authHeader = req.headers.authorization;
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  const token = cookieToken || bearerToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const db = getDb();
  const user = db
    .prepare('SELECT id, name, email, preferred_language, role, account_balance FROM users WHERE id = ?')
    .get(payload.sub) as AuthenticatedUser | undefined;

  if (!user) {
    res.status(401).json({ error: 'User account not found.' });
    return;
  }

  req.user = user;
  next();
}
