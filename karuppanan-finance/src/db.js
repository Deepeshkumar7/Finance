import Dexie from 'dexie';

export const db = new Dexie('FinanceLocalDB');

db.version(1).stores({
  clients: 'id, userId, day, name, phone, village, principal, interest, totalPaid, isPendingSync'
});

// v2 adds soft-delete (isDeleted) and modifiedAt for safe offline sync; no index changes needed.
db.version(2).stores({
  clients: 'id, userId, day, name, phone, village, principal, interest, totalPaid, isPendingSync'
});

db.version(3).stores({
  clients: 'id, userId, day, name, phone, village, principal, interest, totalPaid, isPendingSync',
  expenses: 'id, userId, date, category, mode, isPendingSync'
});

db.version(4).stores({
  clients: 'id, userId, day, name, phone, village, principal, interest, totalPaid, isPendingSync',
  expenses: null
});
