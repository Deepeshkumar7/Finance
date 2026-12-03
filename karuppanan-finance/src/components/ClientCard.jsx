import React, { useState } from 'react';
import {
  X,
  Edit2,
  Trash2,
  MapPin,
  Phone,
  ChevronDown,
  CheckCircle2,
  Clock,
  MessageCircle,
  QrCode,
  Share2
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DAYS } from '../lib/config';
import { openPhoneCall, openWhatsApp } from '../lib/contact';
import { addPayment, updateClient, deleteClient } from '../lib/store';
import { formatMoney, formatDate, loanTotals } from '../lib/format';

const editInput =
  'w-full border border-slate-200 px-3 py-2.5 rounded-xl bg-slate-50 text-sm focus:border-emerald-500 focus:bg-white outline-none transition-all';

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export default function ClientCard({ client, businessName = 'Karuppanan Finance', isExpanded, onToggleExpand, onShowQr, onNotify }) {
  const { t, i18n } = useTranslation();
  const [localExpanded, setLocalExpanded] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState('cash');
  const [isEditing, setIsEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editData, setEditData] = useState(client);
  const [error, setError] = useState('');
  const [justPaid, setJustPaid] = useState(false);

  const expanded = typeof isExpanded === 'boolean' ? isExpanded : localExpanded;
  const toggleExpanded = () => (onToggleExpand ? onToggleExpand(client.id) : setLocalExpanded((prev) => !prev));

  const { total, paid, remaining, isPaid, installments, installmentAmount, installmentsPaid, paidToday } = loanTotals(client);
  const progressPct = total > 0 ? Math.min(100, Math.round((paid / total) * 100)) : 0;
  const loanType = client.loanType || 'weekly';

  const handlePayment = async (e) => {
    e.preventDefault();
    const amount = Number(payAmount);
    if (!Number.isFinite(amount) || amount <= 0) return setError(t('err_amount_positive'));
    if (amount > remaining) return setError(t('err_amount_exceeds', { amount: formatMoney(remaining) }));
    setError('');
    await addPayment(client, amount, payMode);
    setPayAmount('');
    setJustPaid(true);
    setTimeout(() => setJustPaid(false), 1200);
    const settledNow = amount >= remaining;
    onNotify?.(
      settledNow
        ? t('toast_settled', { name: client.name })
        : t('toast_collected', { amount: formatMoney(amount), name: client.name }),
      { burst: true, amount }
    );
  };

  const handleDelete = async () => {
    await deleteClient(client.id);
    onNotify?.(t('toast_deleted', { name: client.name }));
  };

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (!editData.name?.trim()) return setError(t('err_name_required'));
    if (!(Number(editData.principal) >= 0) || editData.principal === '') return setError(t('err_valid_loan'));
    if (!(Number(editData.interest || 0) >= 0)) return setError(t('err_valid_interest'));
    setError('');
    await updateClient(client.id, editData);
    setIsEditing(false);
    onNotify?.(t('toast_updated', { name: editData.name.trim() }));
  };

  const startEdit = () => {
    setEditData({
      ...client,
      collectionType: client.collectionType === 'route' ? 'route' : 'weekly',
      day: DAYS.includes(client.day) ? client.day : DAYS[new Date().getDay()],
      loanType: client.loanType || 'weekly',
      installments: client.installments || 10,
      startDate: client.startDate || ''
    });
    setError('');
    setConfirmDelete(false);
    setIsEditing(true);
  };

  const cleanPhone = String(client.phone || '').replace(/[^+\d]/g, '');
  const reminderText = t('whatsapp_reminder', { name: client.name, due: formatMoney(remaining) });

  const shareReceipt = async (payment) => {
    const modeLabel = payment.mode === 'upi' ? t('payment_mode_upi') : t('payment_mode_cash');
    const text = t('receipt_text', {
      business: businessName,
      name: client.name,
      amount: formatMoney(payment.amount),
      mode: modeLabel,
      paid: formatMoney(paid),
      due: formatMoney(remaining),
      date: formatDate(payment.date, i18n.language)
    });
    if (navigator.share) {
      try {
        await navigator.share({ title: t('share_receipt'), text });
        return;
      } catch {
        // fallback to WhatsApp if user cancelled or share unsupported
      }
    }
    openWhatsApp(cleanPhone, text);
  };

  if (isEditing) {
    const editPreview = loanTotals({
      principal: editData.principal,
      interest: editData.interest,
      installments: editData.installments,
      totalPaid: paid
    });
    return (
      <form onSubmit={handleUpdate} className="bg-white p-4 rounded-2xl shadow-sm border-2 border-emerald-500 space-y-3">
        <div className="flex justify-between items-center pb-2 border-b border-slate-100">
          <span className="text-xs font-extrabold text-emerald-600 uppercase tracking-wider">{t('edit_customer')}</span>
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            aria-label={t('cancel')}
            className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-400"
          >
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {[
            ['route', t('route_collection_title')],
            ['weekly', t('weekly_finance_title')]
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setEditData({ ...editData, collectionType: id })}
              className={`py-2 rounded-xl text-xs font-bold border transition-all ${
                (editData.collectionType || 'weekly') === id
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={`grid gap-3 ${(editData.collectionType || 'weekly') === 'weekly' ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
          <input
            type="text"
            required
            value={editData.name}
            onChange={(e) => setEditData({ ...editData, name: e.target.value })}
            className={`${editInput} font-bold`}
            placeholder={t('customer_name')}
          />
          {(editData.collectionType || 'weekly') === 'weekly' && (
            <select
              value={editData.day || DAYS[0]}
              onChange={(e) => setEditData({ ...editData, day: e.target.value })}
              className={`${editInput} font-semibold`}
            >
              {DAYS.map((d) => (
                <option key={d} value={d}>
                  {t(`days.${d}`)}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <input
            type="tel"
            value={editData.phone || ''}
            onChange={(e) => setEditData({ ...editData, phone: e.target.value })}
            className={editInput}
            placeholder={t('phone')}
          />
          <input
            type="text"
            value={editData.village || ''}
            onChange={(e) => setEditData({ ...editData, village: e.target.value })}
            className={editInput}
            placeholder={t('village_area')}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase">{t('loan_type')}</label>
            <select
              value={editData.loanType || 'weekly'}
              onChange={(e) => setEditData({ ...editData, loanType: e.target.value })}
              className={`${editInput} mt-1 font-semibold`}
            >
              {['daily', 'weekly', 'monthly'].map((plan) => (
                <option key={plan} value={plan}>
                  {t(`loan_types.${plan}`)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase">{t('installments_count')}</label>
            <input
              type="number"
              min="1"
              max="3650"
              value={editData.installments || 10}
              onChange={(e) => setEditData({ ...editData, installments: e.target.value })}
              className={`${editInput} mt-1`}
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase">{t('start_date')}</label>
            <input
              type="date"
              value={editData.startDate || ''}
              onChange={(e) => setEditData({ ...editData, startDate: e.target.value })}
              className={`${editInput} mt-1`}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase">{t('loan_amount')}</label>
            <input
              type="number"
              min="0"
              step="any"
              value={editData.principal}
              onChange={(e) => setEditData({ ...editData, principal: e.target.value })}
              className={`${editInput} mt-1`}
              placeholder={t('loan_amount')}
            />
          </div>
          <div>
            <label className="text-[10px] font-bold text-slate-400 uppercase">{t('interest_pct')}</label>
            <input
              type="number"
              min="0"
              step="any"
              value={editData.interest}
              onChange={(e) => setEditData({ ...editData, interest: e.target.value })}
              className={`${editInput} mt-1`}
              placeholder={t('interest_pct')}
            />
          </div>
        </div>

        <div className="text-xs text-slate-500 flex justify-between bg-slate-50 px-3 py-2 rounded-xl">
          <span>
            {t('new_total')}: <strong className="text-slate-800">{formatMoney(editPreview.total)}</strong>
          </span>
          <span>
            {t('due')}: <strong className="text-red-600">{formatMoney(editPreview.remaining)}</strong>
          </span>
        </div>

        {error && (
          <p role="alert" className="text-xs font-bold text-red-600">
            {error}
          </p>
        )}

        <div className="flex gap-2 pt-1">
          <button
            type="button"
            onClick={() => setIsEditing(false)}
            className="flex-1 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-sm transition-colors"
          >
            {t('cancel')}
          </button>
          <button
            type="submit"
            className="flex-1 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-sm transition-colors"
          >
            {t('save_changes')}
          </button>
        </div>
      </form>
    );
  }

  return (
    <div
      className={`bg-white rounded-3xl shadow-[0_2px_12px_-3px_rgba(15,23,42,0.06)] hover:shadow-[0_10px_28px_-8px_rgba(15,23,42,0.12)] border overflow-hidden transition-all duration-200 ${
        justPaid ? 'animate-payment-flash ' : ''
      }${
        client.isPendingSync === 1
          ? 'border-amber-300'
          : isPaid
            ? 'border-emerald-200'
            : 'border-slate-200/80 hover:border-slate-300'
      }`}
    >
      <div className="p-4">
        <div
          role="button"
          tabIndex={0}
          onClick={toggleExpanded}
          onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), toggleExpanded())}
          aria-expanded={expanded}
          className="cursor-pointer select-none"
        >
          <div className="flex justify-between items-start gap-3 mb-3">
            <div className="flex items-start gap-3 min-w-0">
              <div
                className={`w-11 h-11 rounded-2xl flex items-center justify-center font-extrabold text-xs shrink-0 shadow-sm ${
                  isPaid
                    ? 'bg-gradient-to-br from-emerald-400 to-teal-600 text-white'
                    : 'bg-gradient-to-br from-slate-800 to-slate-900 text-white'
                }`}
              >
                {getInitials(client.name)}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="text-base font-extrabold text-slate-900 truncate">{client.name}</h3>
                  {isPaid && (
                    <span className="inline-flex items-center gap-1 bg-emerald-100 text-emerald-700 text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wide">
                      <CheckCircle2 size={10} /> {t('fully_paid')}
                    </span>
                  )}
                  {!isPaid && paidToday > 0 && (
                    <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      <CheckCircle2 size={10} /> {t('paid_today')}
                    </span>
                  )}
                  {client.isPendingSync === 1 && (
                    <span className="inline-flex items-center gap-1 bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
                      <Clock size={10} /> {t('sync_pending')}
                    </span>
                  )}
                </div>

                <div className="flex items-center flex-wrap text-xs text-slate-500 font-medium mt-1 gap-x-2.5 gap-y-1">
                  <span className="px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[10px] font-bold">
                    {t(`loan_types.${loanType}`)} · {t('installment_progress', { paid: installmentsPaid, total: installments })}
                  </span>
                  {client.village && (
                    <span className="flex items-center gap-1">
                      <MapPin size={12} className="text-slate-400" /> {client.village}
                    </span>
                  )}
                  {client.phone && (
                    <a
                      href={`tel:${client.phone}`}
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-1 text-emerald-700 hover:underline font-semibold"
                    >
                      <Phone size={12} /> {client.phone}
                    </a>
                  )}
                </div>
              </div>
            </div>

            <div
              className={`flex items-center justify-center w-8 h-8 rounded-full bg-slate-50 text-slate-400 transition-transform shrink-0 ${
                expanded ? 'rotate-180 bg-slate-100 text-slate-600' : ''
              }`}
            >
              <ChevronDown size={18} />
            </div>
          </div>

          <div className="grid grid-cols-3 divide-x divide-slate-100 bg-slate-50/80 rounded-xl py-2.5 border border-slate-100">
            <div className="text-center px-1">
              <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5">{t('total')}</p>
              <p className="text-xs font-extrabold text-slate-700 tabular-nums">{formatMoney(total)}</p>
            </div>
            <div className="text-center px-1">
              <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5">{t('paid')}</p>
              <p className="text-xs font-extrabold text-emerald-600 tabular-nums">{formatMoney(paid)}</p>
            </div>
            <div className="text-center px-1">
              <p className="text-[10px] font-bold text-slate-400 uppercase mb-0.5">{t('due')}</p>
              <p className={`text-xs font-extrabold tabular-nums ${isPaid ? 'text-emerald-600' : 'text-rose-600'}`}>
                {formatMoney(remaining)}
              </p>
            </div>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden relative">
              <div
                className={`h-full rounded-full transition-all duration-500 relative overflow-hidden ${
                  isPaid
                    ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_8px_rgba(16,185,129,0.45)]'
                    : 'bg-gradient-to-r from-emerald-500 to-emerald-400'
                }`}
                style={{ width: `${progressPct}%` }}
              >
                {progressPct > 0 && !isPaid && (
                  <span className="animate-shimmer absolute inset-y-0 w-10 bg-gradient-to-r from-transparent via-white/45 to-transparent" />
                )}
              </div>
            </div>
            <span className="text-[10px] font-bold text-slate-400 tabular-nums w-8 text-right">{progressPct}%</span>
          </div>
        </div>
      </div>

      {expanded && (
        <div className="bg-slate-50/90 border-t border-slate-100 p-4 space-y-4">
          {!isPaid ? (
            <form onSubmit={handlePayment} className="space-y-2.5">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-sm">₹</span>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    inputMode="decimal"
                    placeholder={t('enter_amount')}
                    value={payAmount}
                    onChange={(e) => {
                      setPayAmount(e.target.value);
                      setError('');
                    }}
                    className="w-full pl-8 pr-3 py-2.5 bg-white border border-slate-200 rounded-xl outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/15 font-bold text-sm"
                  />
                </div>
                <div className="flex bg-white border border-slate-200 rounded-xl p-1 shrink-0">
                  {['cash', 'upi'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPayMode(mode)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
                        payMode === mode ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      {t(`payment_mode_${mode}`)}
                    </button>
                  ))}
                </div>
                <button
                  type="submit"
                  className={`px-4 py-2.5 rounded-xl font-bold shadow-sm active:scale-[0.98] transition-all whitespace-nowrap text-sm flex items-center gap-1.5 ${
                    justPaid ? 'bg-slate-900 text-emerald-300' : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {justPaid ? (
                    <>
                      <CheckCircle2 size={15} /> {t('collected_done')}
                    </>
                  ) : (
                    t('collect')
                  )}
                </button>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {installmentAmount > 0 && installmentAmount < remaining && (
                  <button
                    type="button"
                    onClick={() => {
                      setPayAmount(String(installmentAmount));
                      setError('');
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-900 text-white text-[11px] font-bold hover:bg-slate-800 transition-colors"
                  >
                    {t('pay_installment', { amount: formatMoney(installmentAmount) })}
                  </button>
                )}
                {[500, 1000, 2000]
                  .filter((preset) => preset < remaining && preset !== installmentAmount)
                  .map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setPayAmount(String(preset));
                        setError('');
                      }}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-bold text-slate-600 hover:border-emerald-400 hover:text-emerald-700 transition-colors"
                    >
                      +{formatMoney(preset)}
                    </button>
                  ))}
                <button
                  type="button"
                  onClick={() => {
                    setPayAmount(String(remaining));
                    setError('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 transition-colors"
                >
                  {t('full_due')} ({formatMoney(remaining)})
                </button>
              </div>

              {error && (
                <p role="alert" className="text-xs font-bold text-rose-600">
                  {error}
                </p>
              )}
            </form>
          ) : (
            <div className="text-center text-xs font-bold text-emerald-700 bg-emerald-50 py-2.5 rounded-xl border border-emerald-100">
              {t('loan_settled')}
            </div>
          )}

          {!isPaid && (
            <div className="flex flex-wrap gap-2">
              {cleanPhone && (
                <button
                  type="button"
                  onClick={() => openPhoneCall(client.phone)}
                  className="flex-1 min-w-[90px] flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <Phone size={14} className="text-emerald-600" /> {t('call')}
                </button>
              )}
              {cleanPhone && (
                <button
                  type="button"
                  onClick={() => openWhatsApp(cleanPhone, reminderText)}
                  className="flex-1 min-w-[90px] flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-emerald-700 transition-colors"
                >
                  <MessageCircle size={14} className="text-emerald-600" /> {t('remind')}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  onShowQr?.({
                    name: client.name,
                    amount: Number(payAmount) > 0 ? Number(payAmount) : Math.min(remaining, installmentAmount || remaining)
                  })
                }
                className="flex-1 min-w-[90px] flex items-center justify-center gap-1.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <QrCode size={14} className="text-slate-700" /> {t('upi_qr')}
              </button>
            </div>
          )}

          {client.paymentHistory?.length > 0 && (
            <div className="bg-white rounded-xl border border-slate-200/80 p-3">
              <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">
                {t('payment_history')} ({client.paymentHistory.length})
              </p>
              <div className="max-h-40 overflow-y-auto divide-y divide-slate-100">
                {[...client.paymentHistory].reverse().map((payment, index) => (
                  <div key={payment.id || index} className="flex justify-between items-center py-2 text-xs gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-slate-500 font-medium truncate">{formatDate(payment.date, i18n.language)}</span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold uppercase">
                        {payment.mode === 'upi' ? t('payment_mode_upi') : t('payment_mode_cash')}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-emerald-600 tabular-nums">+ {formatMoney(payment.amount)}</span>
                      <button
                        type="button"
                        onClick={() => shareReceipt(payment)}
                        title={t('share_receipt')}
                        aria-label={t('share_receipt')}
                        className="p-1 rounded-lg bg-slate-50 hover:bg-emerald-50 text-slate-500 hover:text-emerald-700 transition-colors"
                      >
                        <Share2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex justify-between items-center border-t border-slate-200/80 pt-3">
            <div className="text-[11px] text-slate-400 font-semibold">
              {t('past_payments', { count: client.paymentHistory?.length || 0 })}
            </div>

            {confirmDelete ? (
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-rose-600">{t('delete_confirm')}</span>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="px-3 py-1.5 bg-rose-600 text-white text-xs font-bold rounded-lg hover:bg-rose-700"
                >
                  {t('yes')}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-3 py-1.5 bg-white border border-slate-200 text-slate-600 text-xs font-bold rounded-lg hover:bg-slate-50"
                >
                  {t('no')}
                </button>
              </div>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={startEdit}
                  aria-label={t('edit_customer')}
                  className="p-2 bg-white text-slate-600 rounded-lg border border-slate-200 shadow-sm hover:bg-slate-50 transition-colors"
                >
                  <Edit2 size={15} />
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  aria-label={t('delete_confirm')}
                  className="p-2 bg-white text-rose-600 rounded-lg border border-slate-200 shadow-sm hover:bg-rose-50 transition-colors"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
