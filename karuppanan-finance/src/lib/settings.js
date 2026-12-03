const BIZ_KEY = 'financeBizSettings';
const PIN_KEY = 'financePinHash';

export function loadBizSettings() {
  try {
    const parsed = JSON.parse(localStorage.getItem(BIZ_KEY));
    return {
      businessName: parsed?.businessName || 'Karuppanan Finance',
      upiId: parsed?.upiId || ''
    };
  } catch {
    return { businessName: 'Karuppanan Finance', upiId: '' };
  }
}

export function saveBizSettings(settings) {
  try {
    localStorage.setItem(BIZ_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export async function hashPin(pin) {
  const str = `kf-pin:${pin}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
    return Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(str);
}

export function getPinHash() {
  try {
    return localStorage.getItem(PIN_KEY) || '';
  } catch {
    return '';
  }
}

export function setPinHash(hash) {
  try {
    if (hash) localStorage.setItem(PIN_KEY, hash);
    else localStorage.removeItem(PIN_KEY);
  } catch {
    // ignore storage errors
  }
}
