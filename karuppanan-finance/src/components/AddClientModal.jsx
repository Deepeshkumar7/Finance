import React, { useState } from 'react';
import { X, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DAYS } from '../lib/config';
import { formatMoney, loanTotals, todayStr } from '../lib/format';
import { addClient } from '../lib/store';

const DEFAULT_INSTALLMENTS = { daily: '100', weekly: '10', monthly: '12' };
const inputCls =
  'w-full px-3.5 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 focus:bg-white outline-none mt-1.5 text-sm font-medium text-slate-900 transition-all';
const labelCls = 'text-[11px] font-bold text-slate-500 uppercase tracking-wider';

export default function AddClientModal({ userId, day, defaultCollectionType = 'weekly', onClose, onSaved }) {
  const { t } = useTranslation();
  const isRouteDefault = defaultCollectionType === 'route';
  const [form, setForm] = useState({
    collectionType: isRouteDefault ? 'route' : 'weekly',
    day,
    name: '',
    phone: '',
    village: '',
    principal: '',
    interest: '',
    loanType: isRouteDefault ? 'daily' : 'weekly',
    installments: isRouteDefault ? '100' : '10',
    startDate: todayStr()
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const set = (key) => (e) => {
    setError('');
    setForm({ ...form, [key]: e.target.value });
  };

  const handleCollectionTypeChange = (type) => {
    setError('');
    const nextPlan = type === 'route' ? 'daily' : 'weekly';
    setForm((prev) => ({
      ...prev,
      collectionType: type,
      loanType: nextPlan,
      installments: DEFAULT_INSTALLMENTS[nextPlan]
    }));
  };

  const handlePlanChange = (plan) => {
    setError('');
    setForm((prev) => ({
      ...prev,
      loanType: plan,
      installments: DEFAULT_INSTALLMENTS[plan] || prev.installments
    }));
  };

  const preview = loanTotals({
    principal: form.principal,
    interest: form.interest,
    installments: form.installments,
    totalPaid: 0
  });

  const submit = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) return setError(t('err_name_required'));
    if (!(Number(form.principal) > 0)) return setError(t('err_loan_gt_zero'));
    if (!(Number(form.interest || 0) >= 0)) return setError(t('err_interest_negative'));
    setSaving(true);
    try {
      await addClient(userId, day, form);
      onSaved?.(form.name.trim(), form.collectionType, form.day || day);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="animate-modal-pop bg-white w-full sm:max-w-lg sm:rounded-3xl rounded-t-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="bg-slate-900 text-white px-5 py-4 flex justify-between items-center shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-emerald-500/20 text-emerald-400 rounded-xl">
              <UserPlus size={18} />
            </div>
            <h3 className="font-bold text-base tracking-tight">
              {form.collectionType === 'route' ? t('add_route_customer') : t('add_weekly_customer')}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t('cancel')}
            className="p-2 bg-slate-800 hover:bg-slate-700 rounded-full transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={submit} className="p-5 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className={labelCls}>{t('collection_category')}</label>
            <div className="grid grid-cols-2 gap-2 mt-1.5">
              {[
                ['route', t('route_collection_title')],
                ['weekly', t('weekly_finance_title')]
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleCollectionTypeChange(id)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    form.collectionType === id
                      ? 'bg-slate-900 border-slate-900 text-white shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className={`grid gap-4 ${form.collectionType === 'weekly' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
            {form.collectionType === 'weekly' && (
              <div>
                <label className={labelCls}>{t('route_day')}</label>
                <select value={form.day} onChange={set('day')} className={inputCls}>
                  {DAYS.map((d) => (
                    <option key={d} value={d}>
                      {t(`days.${d}`)}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div>
              <label className={labelCls}>{t('start_date')}</label>
              <input type="date" value={form.startDate} onChange={set('startDate')} className={inputCls} />
            </div>
          </div>

          <div>
            <label className={labelCls}>{t('loan_type')}</label>
            <div className="grid grid-cols-3 gap-2 mt-1.5">
              {['daily', 'weekly', 'monthly'].map((plan) => (
                <button
                  key={plan}
                  type="button"
                  onClick={() => handlePlanChange(plan)}
                  className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                    form.loanType === plan
                      ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm'
                      : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {t(`loan_types.${plan}`)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className={labelCls}>{t('customer_name')}</label>
            <input
              type="text"
              required
              autoFocus
              maxLength={100}
              value={form.name}
              onChange={set('name')}
              className={inputCls}
              placeholder={t('name_placeholder')}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelCls}>{t('phone')}</label>
              <input type="tel" value={form.phone} onChange={set('phone')} className={inputCls} placeholder={t('optional')} />
            </div>
            <div>
              <label className={labelCls}>{t('village_area')}</label>
              <input type="text" value={form.village} onChange={set('village')} className={inputCls} placeholder={t('optional')} />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className={labelCls}>{t('loan_amount_rs')}</label>
              <input
                type="number"
                min="1"
                step="any"
                required
                inputMode="decimal"
                value={form.principal}
                onChange={set('principal')}
                className={inputCls}
                placeholder="10000"
              />
            </div>
            <div>
              <label className={labelCls}>{t('interest_pct')}</label>
              <input
                type="number"
                min="0"
                max="1000"
                step="any"
                inputMode="decimal"
                value={form.interest}
                onChange={set('interest')}
                className={inputCls}
                placeholder="10"
              />
            </div>
            <div>
              <label className={labelCls}>{t('installments_count')}</label>
              <input
                type="number"
                min="1"
                max="3650"
                inputMode="numeric"
                value={form.installments}
                onChange={set('installments')}
                className={inputCls}
                placeholder="10"
              />
            </div>
          </div>

          {Number(form.principal) > 0 && (
            <div className="bg-emerald-50 border border-emerald-100 rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">{t('total_payable')}</p>
                <p className="text-xs text-emerald-600 mt-0.5">
                  {t('principal_plus_interest', { rate: Number(form.interest || 0) })}
                </p>
                <p className="text-xs font-bold text-emerald-800 mt-1">
                  {t('per_installment', { amount: formatMoney(preview.installmentAmount) })}
                </p>
              </div>
              <p className="text-xl font-extrabold text-emerald-800 tabular-nums shrink-0">{formatMoney(preview.total)}</p>
            </div>
          )}

          {error && (
            <p role="alert" className="text-red-700 text-sm font-bold bg-red-50 p-3 rounded-xl border border-red-100">
              {error}
            </p>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={saving}
              className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold py-3.5 rounded-xl shadow-lg shadow-emerald-500/20 active:scale-[0.99] transition-all text-base"
            >
              {saving ? t('saving') : t('save_customer')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
