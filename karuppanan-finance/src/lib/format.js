const money = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });

export const formatMoney = (n) => `₹${money.format(Number(n) || 0)}`;

const round2 = (n) => Math.round(n * 100) / 100;

export function todayStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function isSameDay(isoOrDate, targetYmd = todayStr()) {
  if (!isoOrDate) return false;
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate === targetYmd;
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}` === targetYmd;
}

export function parseRecordDate(value) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d, 12, 0, 0);
  }
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0);
}

export function getPeriodRanges(mode = 'rolling') {
  const now = new Date();
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);

  if (mode === 'calendar') {
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay(), 0, 0, 0, 0);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    return {
      week: { start: weekStart, end },
      month: { start: monthStart, end }
    };
  }

  const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6, 0, 0, 0, 0);
  const monthStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29, 0, 0, 0, 0);
  return {
    week: { start: weekStart, end },
    month: { start: monthStart, end }
  };
}

export function isInRange(value, range) {
  const d = parseRecordDate(value);
  if (!d) return false;
  return d >= range.start && d <= range.end;
}

// Flat interest: total = principal + principal * rate%
export function loanTotals(client) {
  const principal = Number(client.principal) || 0;
  const total = round2(principal + (principal * (Number(client.interest) || 0)) / 100);
  const paid = round2(Number(client.totalPaid) || 0);
  const remaining = round2(Math.max(total - paid, 0));
  const installments = Math.max(1, Number(client.installments) || 10);
  const installmentAmount = total > 0 ? round2(total / installments) : 0;
  const installmentsPaid = installmentAmount > 0 ? Math.min(installments, Math.floor((paid + 0.01) / installmentAmount)) : 0;
  const today = todayStr();
  const paidToday = round2(
    (client.paymentHistory || []).reduce((sum, p) => (isSameDay(p.date, today) ? sum + (Number(p.amount) || 0) : sum), 0)
  );
  return {
    total,
    paid,
    remaining,
    isPaid: total > 0 && remaining <= 0,
    installments,
    installmentAmount,
    installmentsPaid,
    paidToday
  };
}

const LOCALES = { en: 'en-IN', ta: 'ta-IN', ml: 'ml-IN', te: 'te-IN' };

export function formatShortDate(dateObj, lang = 'en') {
  return dateObj.toLocaleDateString(LOCALES[lang] || 'en-IN', { day: '2-digit', month: 'short' });
}

// New payments store an ISO timestamp; older ones store a pre-formatted date string.
export function formatDate(value, lang = 'en') {
  if (/^\d{4}-\d{2}-\d{2}/.test(value || '')) {
    const parsed = value.length === 10 ? new Date(`${value}T00:00:00`) : new Date(value);
    return parsed.toLocaleDateString(LOCALES[lang] || 'en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  }
  return value || '';
}
