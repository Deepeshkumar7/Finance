import { Capacitor } from '@capacitor/core';

export const SUPPORT_PHONE = '8074165921';
export const SUPPORT_PHONE_INTL = '918074165921';
export const SUPPORT_EMAIL = 'karuppananfinance@gmail.com';

function normalizeWhatsAppPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  return digits.length === 10 ? `91${digits}` : digits;
}

export function isMobileOrNative() {
  if (Capacitor.isNativePlatform()) return true;
  if (typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)) return true;
  return false;
}

export function openWhatsApp(phone = SUPPORT_PHONE_INTL, message = '') {
  const intlPhone = normalizeWhatsAppPhone(phone);
  const encoded = encodeURIComponent(message);
  const webUrl = intlPhone
    ? `https://wa.me/${intlPhone}${encoded ? `?text=${encoded}` : ''}`
    : `https://wa.me/${encoded ? `?text=${encoded}` : ''}`;

  if (isMobileOrNative() && intlPhone) {
    const appUrl = `whatsapp://send?phone=${intlPhone}${encoded ? `&text=${encoded}` : ''}`;
    window.location.href = appUrl;
    setTimeout(() => {
      if (document.visibilityState === 'visible') {
        window.open(webUrl, '_blank', 'noopener,noreferrer');
      }
    }, 650);
    return;
  }

  window.open(webUrl, '_blank', 'noopener,noreferrer');
}

export function openEmail(to = SUPPORT_EMAIL, subject = 'Karuppanan Finance Support', body = '') {
  const sub = encodeURIComponent(subject);
  const bod = encodeURIComponent(body);
  const mailtoUrl = `mailto:${to}?subject=${sub}&body=${bod}`;

  if (isMobileOrNative()) {
    window.location.href = mailtoUrl;
    return;
  }

  // On PC/Laptop, open Gmail web compose directly (guaranteed to work even without an OS mail client)
  const gmailComposeUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(to)}&su=${sub}&body=${bod}`;
  window.open(gmailComposeUrl, '_blank', 'noopener,noreferrer');
}

export function openPhoneCall(phone = `+${SUPPORT_PHONE_INTL}`) {
  window.location.href = `tel:${phone}`;
}
