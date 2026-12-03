import { db } from '../db';
import { todayStr } from './format';

// Every local write marks the record as pending so the sync engine pushes it later.
const touch = (changes) => ({ ...changes, isPendingSync: 1, modifiedAt: Date.now() });

export async function addClient(userId, day, form) {
  const collectionType = form.collectionType === 'route' ? 'route' : 'weekly';
  await db.clients.add(
    touch({
      id: crypto.randomUUID(),
      userId,
      collectionType,
      day: collectionType === 'route' ? 'Daily' : form.day || day,
      name: form.name.trim(),
      phone: (form.phone || '').trim(),
      village: (form.village || '').trim(),
      principal: Number(form.principal),
      interest: Number(form.interest || 0),
      loanType: form.loanType || (collectionType === 'route' ? 'daily' : 'weekly'),
      installments: Math.max(1, Math.round(Number(form.installments) || 10)),
      startDate: form.startDate || todayStr(),
      totalPaid: 0,
      paymentHistory: []
    })
  );
}

export async function updateClient(id, form) {
  const collectionType = form.collectionType === 'route' ? 'route' : form.collectionType === 'weekly' ? 'weekly' : undefined;
  await db.clients.update(
    id,
    touch({
      ...(collectionType && { collectionType }),
      ...(collectionType === 'route' ? { day: 'Daily' } : form.day ? { day: form.day } : {}),
      name: form.name.trim(),
      phone: (form.phone || '').trim(),
      village: (form.village || '').trim(),
      principal: Number(form.principal),
      interest: Number(form.interest || 0),
      ...(form.loanType && { loanType: form.loanType }),
      ...(form.installments !== undefined && { installments: Math.max(1, Math.round(Number(form.installments) || 10)) }),
      ...(form.startDate !== undefined && { startDate: form.startDate })
    })
  );
}

export async function addPayment(client, amount, mode = 'cash') {
  const payment = { id: crypto.randomUUID(), date: new Date().toISOString(), amount, mode };
  await db.clients.update(
    client.id,
    touch({
      totalPaid: (client.totalPaid || 0) + amount,
      paymentHistory: [...(client.paymentHistory || []), payment]
    })
  );
  return payment;
}

// Soft delete: the record stays (hidden) until the server confirms the deletion.
export async function deleteClient(id) {
  await db.clients.update(id, touch({ isDeleted: 1 }));
}
