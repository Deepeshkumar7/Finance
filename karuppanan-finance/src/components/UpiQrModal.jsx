import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode, X, ExternalLink, Check } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatMoney } from '../lib/format';
import { saveBizSettings } from '../lib/settings';

export default function UpiQrModal({ biz, onBizChange, customerName = '', amount = 0, onClose }) {
  const { t } = useTranslation();
  const [upiInput, setUpiInput] = useState(biz.upiId || '');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [editingUpi, setEditingUpi] = useState(!biz.upiId);

  const activeUpi = (biz.upiId || '').trim();
  const upiUri = activeUpi
    ? `upi://pay?pa=${encodeURIComponent(activeUpi)}&pn=${encodeURIComponent(biz.businessName || 'Karuppanan Finance')}${
        Number(amount) > 0 ? `&am=${Number(amount)}` : ''
      }&cu=INR${customerName ? `&tn=${encodeURIComponent(customerName)}` : ''}`
    : '';

  useEffect(() => {
    let active = true;
    if (!upiUri) return undefined;
    QRCode.toDataURL(upiUri, { width: 240, margin: 2, color: { dark: '#0f172a', light: '#ffffff' } })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiUri]);

  const handleSaveUpi = (e) => {
    e.preventDefault();
    const cleaned = upiInput.trim();
    if (!cleaned) return;
    const next = { ...biz, upiId: cleaned };
    saveBizSettings(next);
    onBizChange(next);
    setEditingUpi(false);
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="animate-modal-pop bg-white w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden">
        <div className="bg-slate-900 text-white px-5 py-4 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <QrCode size={18} className="text-emerald-400" />
            <h3 className="font-bold text-base">{t('upi_qr')}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel')}
            className="p-1.5 bg-slate-800 hover:bg-slate-700 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5 text-center space-y-4">
          {editingUpi || !activeUpi ? (
            <form onSubmit={handleSaveUpi} className="space-y-3 text-left">
              <p className="text-xs font-semibold text-slate-600">{t('enter_upi_prompt')}</p>
              <input
                type="text"
                required
                autoFocus
                value={upiInput}
                onChange={(e) => setUpiInput(e.target.value)}
                placeholder={t('upi_id_placeholder')}
                className="w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 rounded-xl text-sm flex items-center justify-center gap-1.5"
              >
                <Check size={16} /> {t('save_upi_settings')}
              </button>
            </form>
          ) : (
            <>
              {customerName && <p className="text-sm font-extrabold text-slate-900">{customerName}</p>}
              {Number(amount) > 0 && (
                <p className="text-2xl font-black text-emerald-600 tabular-nums">{formatMoney(amount)}</p>
              )}

              {qrDataUrl && (
                <div className="inline-block p-3 bg-white border-2 border-slate-100 rounded-2xl shadow-sm">
                  <img src={qrDataUrl} alt="UPI QR" className="w-52 h-52 mx-auto" />
                </div>
              )}

              <div className="space-y-1">
                <p className="text-xs font-bold text-slate-700">{activeUpi}</p>
                <p className="text-[11px] font-medium text-slate-400">{t('scan_to_pay')}</p>
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setEditingUpi(true)}
                  className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs"
                >
                  {t('edit_details')}
                </button>
                <a
                  href={upiUri}
                  className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs flex items-center justify-center gap-1"
                >
                  <ExternalLink size={14} /> {t('open_upi_app')}
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
