import { NextFunction, Request, Response } from 'express';
import jwt, { JwtPayload, SignOptions } from 'jsonwebtoken';
import { User } from '../../frontend/src/types/index.ts';
import { store } from './store.ts';

const TOKEN_COOKIE = 'stocktine_token';
const TOKEN_LIFETIME_SECONDS = 60 * 60 * 8;
const ADMIN_TOKEN_COOKIE = 'stocktine_admin';
const ADMIN_TOKEN_LIFETIME_SECONDS = 60 * 30;

declare global {
  namespace Express {
    interface Request {
      authUser?: User;
    }
  }
}

export function jwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured and contain at least 32 characters');
  }
  return secret;
}

export function issueAuthToken(user: User): string {
  const options: SignOptions = {
    algorithm: 'HS256',
    expiresIn: TOKEN_LIFETIME_SECONDS,
    issuer: 'stocktine',
    audience: 'stocktine-app'
  };

  return jwt.sign({}, jwtSecret(), {
    ...options,
    subject: user.id
  });
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(TOKEN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: TOKEN_LIFETIME_SECONDS * 1000,
    path: '/api'
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(TOKEN_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api'
  });
}

export function issueAdminToken(): string {
  return jwt.sign({ scope: 'admin' }, jwtSecret(), {
    algorithm: 'HS256',
    expiresIn: ADMIN_TOKEN_LIFETIME_SECONDS,
    issuer: 'stocktine-admin',
    audience: 'stocktine-admin',
    subject: 'admin'
  });
}

export function setAdminAuthCookie(res: Response, token: string): void {
  res.cookie(ADMIN_TOKEN_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    maxAge: ADMIN_TOKEN_LIFETIME_SECONDS * 1000,
    path: '/api/admin'
  });
}

export function clearAdminAuthCookie(res: Response): void {
  res.clearCookie(ADMIN_TOKEN_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/api/admin'
  });
}

export function requireAdminAuth(req: Request, res: Response, next: NextFunction): void {
  const token = req.cookies?.[ADMIN_TOKEN_COOKIE];
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required' });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'stocktine-admin',
      audience: 'stocktine-admin'
    });
    if (typeof payload !== 'object' || payload.sub !== 'admin' || payload.scope !== 'admin') {
      clearAdminAuthCookie(res);
      res.status(401).json({ error: 'Invalid admin session' });
      return;
    }
    next();
  } catch {
    clearAdminAuthCookie(res);
    res.status(401).json({ error: 'Invalid or expired admin session' });
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authorization = req.get('authorization');
  const bearerToken = authorization?.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length)
    : undefined;
  const token = req.cookies?.[TOKEN_COOKIE] || bearerToken;

  if (!token) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'stocktine',
      audience: 'stocktine-app'
    });

    if (typeof payload.sub !== 'string') {
      clearAuthCookie(res);
      res.status(401).json({ error: 'Invalid authentication token' });
      return;
    }

    const user = store.getUserById(payload.sub);
    if (!user) {
      clearAuthCookie(res);
      res.status(401).json({ error: 'Account no longer exists' });
      return;
    }
    if (store.getUserBanStatus(payload.sub).isBanned) {
      clearAuthCookie(res);
      res.status(403).json({
        error: 'This account has been suspended. Please contact the administrator.',
        accountSuspended: true
      });
      return;
    }

    req.authUser = user;
    next();
  } catch {
    clearAuthCookie(res);
    res.status(401).json({ error: 'Invalid or expired authentication token' });
  }
}
