import React, { useState } from 'react';
import { Lock, Delete, X, ShieldCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { hashPin } from '../lib/settings';

export default function PinLockModal({ mode = 'unlock', storedHash = '', onUnlock, onSavePin, onClose }) {
  const { t } = useTranslation();
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  const handleDigit = async (digit) => {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setError('');
    setPin(next);
    if (next.length === 4) {
      const hashed = await hashPin(next);
      if (mode === 'create') {
        onSavePin?.(hashed);
        setPin('');
      } else if (hashed === storedHash) {
        onUnlock?.();
      } else {
        setError(t('wrong_pin'));
        setPin('');
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/95 backdrop-blur-md z-50 flex items-center justify-center p-4">
      <div className="animate-modal-pop bg-white w-full max-w-xs rounded-3xl p-6 shadow-2xl text-center relative">
        {mode === 'create' && onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel')}
            className="absolute right-4 top-4 p-1.5 rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
          >
            <X size={16} />
          </button>
        )}

        <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-3">
          {mode === 'create' ? <ShieldCheck size={26} /> : <Lock size={26} />}
        </div>

        <h3 className="text-lg font-extrabold text-slate-900">{mode === 'create' ? t('create_pin') : t('enter_pin')}</h3>
        <p className="text-xs font-medium text-slate-400 mt-0.5">
          {t('app_first')} {t('app_second')}
        </p>

        <div className="flex justify-center gap-3 my-6">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className={`w-4 h-4 rounded-full transition-all ${
                idx < pin.length ? 'bg-emerald-600 scale-110' : 'bg-slate-200'
              }`}
            />
          ))}
        </div>

        {error && <p className="text-xs font-bold text-rose-600 mb-3">{error}</p>}

        <div className="grid grid-cols-3 gap-2.5">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-lg font-extrabold text-slate-800 transition-all"
            >
              {d}
            </button>
          ))}
          <div />
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="h-12 rounded-2xl bg-slate-100 hover:bg-slate-200 active:scale-95 text-lg font-extrabold text-slate-800 transition-all"
          >
            0
          </button>
          <button
            type="button"
            onClick={() => setPin((p) => p.slice(0, -1))}
            aria-label="Backspace"
            className="h-12 rounded-2xl bg-slate-50 hover:bg-slate-100 active:scale-95 flex items-center justify-center text-slate-600 transition-all"
          >
            <Delete size={20} />
          </button>
        </div>
      </div>
    </div>
  );
}
