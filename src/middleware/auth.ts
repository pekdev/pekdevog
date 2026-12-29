import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  dbUser?: typeof users.$inferSelect;
}

const DEFAULT_ADMIN_EMAIL = (process.env['ADMIN_EMAIL'] || 'pequenakiduga1@gmail.com')
  .trim()
  .toLowerCase();

export function resolveInitialRole(email: string): string {
  return email.trim().toLowerCase() === DEFAULT_ADMIN_EMAIL ? 'super_admin' : 'member';
}

export async function syncFirebaseUser(decoded: DecodedIdToken) {
  const email = (decoded.email ?? '').trim().toLowerCase();
  const displayName = typeof decoded.name === 'string' ? decoded.name : null;
  const photoUrl = typeof decoded.picture === 'string' ? decoded.picture : null;

  try {
    const existingByUid = await db
      .select()
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    if (existingByUid.length > 0) {
      const current = existingByUid[0];
      const nextRole =
        email === DEFAULT_ADMIN_EMAIL ? 'super_admin' : current.role;
      const updated = await db
        .update(users)
        .set({
          email: email || current.email,
          displayName: displayName ?? current.displayName,
          photoUrl: photoUrl ?? current.photoUrl,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated[0];
    }

    const existingByEmail = email
      ? await db.select().from(users).where(eq(users.email, email)).limit(1)
      : [];

    if (existingByEmail.length > 0) {
      const current = existingByEmail[0];
      const nextRole =
        email === DEFAULT_ADMIN_EMAIL ? 'super_admin' : current.role;
      const updated = await db
        .update(users)
        .set({
          uid: decoded.uid,
          displayName: displayName ?? current.displayName,
          photoUrl: photoUrl ?? current.photoUrl,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated[0];
    }

    const inserted = await db
      .insert(users)
      .values({
        uid: decoded.uid,
        email: email || `${decoded.uid}@pekdev.local`,
        displayName,
        photoUrl,
        role: resolveInitialRole(email),
        isActive: true,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: email || `${decoded.uid}@pekdev.local`,
          displayName,
          photoUrl,
          updatedAt: new Date(),
        },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Database user sync failed:', error);
    throw new Error('Erreur lors de la synchronisation du compte.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentification requise.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Jeton manquant.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
    if (!req.dbUser.isActive) {
      res.status(403).json({ error: 'Ce compte est désactivé.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Session invalide ou expirée.' });
  }
};

export function requireRoles(allowed: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser || !allowed.includes(req.dbUser.role)) {
      res.status(403).json({ error: 'Droits insuffisants pour cette action.' });
      return;
    }
    next();
  };
}
