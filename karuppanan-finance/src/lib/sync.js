import { useCallback, useEffect, useRef, useState } from 'react';
import { db } from '../db';
import { request, ApiError } from './api';

let running = false;

// Push local changes, then pull the server's copy. Safe to call repeatedly.
async function syncAll(user) {
  const { token, uid } = user;

  const pending = await db.clients.where('isPendingSync').equals(1).and((c) => c.userId === uid).toArray();
  for (const c of pending) {
    if (c.isDeleted) {
      await request(`/clients/${c.id}`, { method: 'DELETE', token });
      await db.clients.delete(c.id);
      continue;
    }
    const { isPendingSync, isDeleted, modifiedAt, userId, ...data } = c; // eslint-disable-line no-unused-vars
    const saved = await request(`/clients/${c.id}`, { method: 'PUT', token, body: data });
    const current = await db.clients.get(c.id);
    if (current && current.modifiedAt === c.modifiedAt) {
      await db.clients.put({ ...saved, userId: uid, isPendingSync: 0, modifiedAt: c.modifiedAt });
    }
  }

  const server = await request('/clients', { token });
  const serverIds = new Set(server.map((s) => s.id));
  await db.transaction('rw', db.clients, async () => {
    for (const s of server) {
      const local = await db.clients.get(s.id);
      if (local?.isPendingSync === 1) continue;
      await db.clients.put({ ...s, userId: uid, isPendingSync: 0, modifiedAt: local?.modifiedAt });
    }
    const mine = await db.clients.where('userId').equals(uid).toArray();
    for (const l of mine) if (l.isPendingSync !== 1 && !serverIds.has(l.id)) await db.clients.delete(l.id);
  });
}

export function useSync(user, isOnline, onUnauthorized) {
  const [status, setStatus] = useState('idle'); // idle | syncing | error
  const [error, setError] = useState('');
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const unauthorized = useRef(onUnauthorized);
  const needsResync = useRef(false);

  useEffect(() => {
    unauthorized.current = onUnauthorized;
  });

  const syncNow = useCallback(async () => {
    if (!user?.token || !navigator.onLine) return;
    if (running) {
      needsResync.current = true;
      return;
    }
    running = true;
    setStatus('syncing');
    try {
      do {
        needsResync.current = false;
        await syncAll(user);
      } while (needsResync.current && navigator.onLine);
      setStatus('idle');
      setError('');
      setLastSyncedAt(new Date());
    } catch (err) {
      needsResync.current = false;
      if (err instanceof ApiError && err.status === 401) {
        unauthorized.current();
        return;
      }
      setStatus('error');
      setError(err.message);
    } finally {
      running = false;
    }
  }, [user]);

  useEffect(() => {
    if (!user || !isOnline) return undefined;
    const first = setTimeout(syncNow, 0);
    const interval = setInterval(syncNow, 20000);
    return () => {
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [user, isOnline, syncNow]);

  return { status, error, lastSyncedAt, syncNow };
}
