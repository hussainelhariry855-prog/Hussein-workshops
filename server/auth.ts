import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

// Keep signing secret in process.env or ephemeral random fallback in memory
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

export type UserRole = 'student' | 'organizer' | 'admin';

export interface AuthUser {
  id: string;
  name: string;
  name_ar: string;
  email: string;
  role: UserRole;
  university: string;
  college: string;
  major: string;
  career_goal: string;
  interests: string[];
  avatar_url: string;
  passport_public: boolean;
  bio: string;
}

export interface AuthedRequest extends Request {
  user?: AuthUser;
}

interface TokenPayload {
  sub: string;
  role: UserRole;
  exp: number;
}

export function signAuthToken(userId: string, role: UserRole): string {
  const payload: TokenPayload = {
    sub: userId,
    role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const data = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  return `${data}.${sig}`;
}

export function verifyAuthToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [data, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(data).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(data, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.sub || !parsed.exp || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function loadUserById(userId: string): AuthUser | null {
  const row = db
    .prepare(
      `SELECT id, name, name_ar, email, role, university, college, major, career_goal, interests_json, avatar_url, passport_public, bio
       FROM users WHERE id = ?`
    )
    .get(userId) as
    | {
        id: string;
        name: string;
        name_ar: string;
        email: string;
        role: UserRole;
        university: string;
        college: string;
        major: string;
        career_goal: string;
        interests_json: string;
        avatar_url: string;
        passport_public: number;
        bio: string;
      }
    | undefined;
  if (!row) return null;
  let interests: string[] = [];
  try {
    interests = JSON.parse(row.interests_json || '[]');
  } catch {
    interests = [];
  }
  return {
    id: row.id,
    name: row.name,
    name_ar: row.name_ar,
    email: row.email,
    role: row.role,
    university: row.university,
    college: row.college,
    major: row.major,
    career_goal: row.career_goal || '',
    interests,
    avatar_url: row.avatar_url || '',
    passport_public: Boolean(row.passport_public),
    bio: row.bio || '',
  };
}

export function attachOptionalUser(req: AuthedRequest, _res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice(7).trim();
    const payload = verifyAuthToken(token);
    if (payload) {
      const user = loadUserById(payload.sub);
      if (user) {
        req.user = user;
      }
    }
  }
  next();
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid.' });
    return;
  }
  const user = loadUserById(payload.sub);
  if (!user) {
    res.status(401).json({ error: 'Account not found.' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

export function isSafeHttpUrl(urlStr: string): boolean {
  if (!urlStr) return true;
  try {
    const parsed = new URL(urlStr);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
