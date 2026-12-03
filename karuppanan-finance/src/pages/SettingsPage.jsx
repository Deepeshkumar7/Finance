import React, { useState } from 'react';
import {
  CheckCircle2,
  RefreshCw,
  HardDrive,
  Download,
  QrCode,
  ShieldCheck,
  Lock,
  LogOut,
  UserCog,
  KeyRound,
  Eye,
  EyeOff,
  Mail,
  MessageCircle,
  Headphones,
  Phone
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { LANGUAGES } from '../i18n';
import { ApiError, request } from '../lib/api';
import { openEmail, openPhoneCall, openWhatsApp, SUPPORT_EMAIL, SUPPORT_PHONE, SUPPORT_PHONE_INTL } from '../lib/contact';
import { loanTotals } from '../lib/format';
import { saveBizSettings } from '../lib/settings';

function PasswordField({ value, onChange, placeholder, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className="w-full px-3.5 py-2.5 pr-10 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:border-emerald-500"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}

export default function SettingsPage({
  user,
  onUserUpdated,
  sync,
  pendingCount,
  totalClientsCount,
  allClients,
  isOnline,
  i18n,
  biz,
  onBizChange,
  hasPin,
  onOpenPinSetup,
  onRemovePin,
  onLockNow,
  onLogout,
  onNotify
}) {
  const { t } = useTranslation();
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [bizForm, setBizForm] = useState(biz);

  // Edit profile state
  const [profileName, setProfileName] = useState(user.name || '');
  const [profilePhone, setProfilePhone] = useState(user.phone || '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [profileErr, setProfileErr] = useState('');

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passBusy, setPassBusy] = useState(false);
  const [passErr, setPassErr] = useState('');

  const syncText = {
    idle: t('all_synced'),
    syncing: t('syncing'),
    error: sync.error || t('sync_failed')
  }[sync.status];

  const displayName = user.name || user.email?.split('@')[0] || user.phone || 'Admin';
  const initials = displayName.slice(0, 2).toUpperCase();

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileErr('');
    setProfileBusy(true);
    try {
      const updated = await request('/auth/profile', {
        method: 'PUT',
        token: user.token,
        body: { name: profileName, phone: profilePhone }
      });
      onUserUpdated?.(updated);
      onNotify?.(t('profile_updated'));
    } catch (err) {
      setProfileErr(err instanceof ApiError ? err.message : t('err_generic'));
    } finally {
      setProfileBusy(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPassErr('');
    if (newPassword.length < 6) return setPassErr(t('err_min_password'));
    if (newPassword !== confirmPassword) return setPassErr(t('err_password_mismatch'));
    setPassBusy(true);
    try {
      await request('/auth/change-password', {
        method: 'POST',
        token: user.token,
        body: { currentPassword, newPassword }
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onNotify?.(t('password_changed'));
    } catch (err) {
      setPassErr(err instanceof ApiError ? err.message : t('err_generic'));
    } finally {
      setPassBusy(false);
    }
  };

  const handleSaveBiz = (e) => {
    e.preventDefault();
    const cleaned = {
      businessName: (bizForm.businessName || '').trim() || 'Karuppanan Finance',
      upiId: (bizForm.upiId || '').trim()
    };
    saveBizSettings(cleaned);
    onBizChange(cleaned);
    onNotify?.(t('upi_saved'));
  };

  const exportCsv = () => {
    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['Section', 'Day', 'Plan', 'Installments', 'Name', 'Phone', 'Village', 'Principal', 'Interest%', 'Total', 'Paid', 'Due'];
    const rows = allClients.map((c) => {
      const { total, paid, remaining, installments } = loanTotals(c);
      return [
        c.collectionType === 'route' ? 'Route' : 'Weekly',
        c.day,
        c.loanType || 'weekly',
        installments,
        c.name,
        c.phone || '',
        c.village || '',
        c.principal,
        c.interest || 0,
        total,
        paid,
        remaining
      ]
        .map(escapeCsv)
        .join(',');
    });
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `karuppanan-finance-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    onNotify?.(t('export_success'));
  };

  const handleSignOutClick = () => {
    if (pendingCount > 0 && !confirmSignOut) {
      setConfirmSignOut(true);
      return;
    }
    onLogout();
  };

  return (
    <div className="p-4 sm:p-6 space-y-4 max-w-5xl mx-auto">
      {/* Header Card */}
      <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200/80 flex flex-col items-center">
        <div className="w-20 h-20 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-3xl flex items-center justify-center mb-3 text-white text-2xl font-black shadow-lg shadow-emerald-500/20 ring-4 ring-emerald-100">
          {initials}
        </div>
        <h2 className="text-lg font-extrabold text-slate-900 text-center">{displayName}</h2>
        <p className="text-xs text-slate-500 font-semibold mt-0.5 break-all text-center">{user.email}</p>
        {user.phone && <p className="text-xs text-slate-400 font-medium mt-0.5">{user.phone}</p>}
        <span className="mt-2 px-3 py-1 rounded-full bg-slate-100 text-slate-600 text-[11px] font-bold uppercase tracking-wider">
          {t('administrator')}
        </span>

        {/* Sync Status */}
        <div
          className={`mt-5 w-full flex items-center justify-between gap-3 text-xs font-bold p-3.5 rounded-2xl border ${
            sync.status === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-700'
              : 'bg-slate-50 border-slate-200/80 text-slate-600'
          }`}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5">
              {sync.status === 'idle' && <CheckCircle2 size={14} className="text-emerald-600 shrink-0" />}
              <span className="truncate">{syncText}</span>
            </div>
            <p className="text-[11px] font-medium text-slate-400">
              {pendingCount > 0
                ? t('changes_waiting', { count: pendingCount })
                : sync.lastSyncedAt
                  ? t('last_synced_at', {
                      time: sync.lastSyncedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                    })
                  : t('cloud_backup_enabled')}
            </p>
          </div>
          <button
            type="button"
            onClick={sync.syncNow}
            disabled={sync.status === 'syncing' || !isOnline}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 text-emerald-600 hover:bg-emerald-50 disabled:opacity-50 shrink-0 transition-colors"
          >
            <RefreshCw size={14} className={sync.status === 'syncing' ? 'animate-spin' : ''} /> {t('sync_now')}
          </button>
        </div>

        {/* Offline Storage & CSV Backup */}
        <div className="mt-3 w-full bg-emerald-50/60 border border-emerald-100 rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800">
              <HardDrive size={14} className="shrink-0" />
              <span>{t('offline_storage_title')}</span>
            </div>
            <p className="text-[11px] font-medium text-emerald-700">{t('offline_ready')}</p>
            <p className="text-[11px] font-medium text-emerald-600/80">
              {t('offline_cached_customers', { count: totalClientsCount })}
            </p>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            disabled={totalClientsCount === 0}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50 text-xs font-bold shrink-0 transition-colors"
          >
            <Download size={14} /> {t('export_csv')}
          </button>
        </div>
      </div>

      {/* Edit Profile & Change Password (2-col on PC/Laptop) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleSaveProfile} className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-3 flex flex-col justify-between">
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
              <UserCog size={14} className="text-emerald-600" /> {t('edit_profile')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                maxLength={80}
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder={t('full_name')}
                className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:border-emerald-500"
              />
              <input
                type="tel"
                required
                value={profilePhone}
                onChange={(e) => setProfilePhone(e.target.value)}
                placeholder={t('phone_number')}
                className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:border-emerald-500"
              />
            </div>
            {profileErr && <p className="text-xs font-bold text-rose-600">{profileErr}</p>}
          </div>
          <button
            type="submit"
            disabled={profileBusy || !isOnline}
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors"
          >
            {profileBusy ? t('saving') : t('save_profile')}
          </button>
        </form>

        <form onSubmit={handleChangePassword} className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <KeyRound size={14} className="text-emerald-600" /> {t('change_password')}
          </h3>
          <PasswordField
            value={currentPassword}
            onChange={setCurrentPassword}
            placeholder={t('current_password')}
            autoComplete="current-password"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <PasswordField
              value={newPassword}
              onChange={setNewPassword}
              placeholder={t('new_password')}
              autoComplete="new-password"
            />
            <PasswordField
              value={confirmPassword}
              onChange={setConfirmPassword}
              placeholder={t('confirm_new_password')}
              autoComplete="new-password"
            />
          </div>
          {passErr && <p className="text-xs font-bold text-rose-600">{passErr}</p>}
          <button
            type="submit"
            disabled={passBusy || !isOnline}
            className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition-colors"
          >
            {passBusy ? t('saving') : t('update_password')}
          </button>
        </form>
      </div>

      {/* Business & UPI Settings + PIN Lock + Language */}
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-5">
        <form onSubmit={handleSaveBiz} className="space-y-3">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <QrCode size={14} className="text-emerald-600" /> {t('upi_qr')}
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={bizForm.businessName}
              onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })}
              placeholder={t('business_name_label')}
              className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:border-emerald-500"
            />
            <input
              type="text"
              value={bizForm.upiId}
              onChange={(e) => setBizForm({ ...bizForm, upiId: e.target.value })}
              placeholder={t('upi_id_placeholder')}
              className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold outline-none focus:border-emerald-500"
            />
          </div>
          <button
            type="submit"
            className="w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-bold transition-colors"
          >
            {t('save_upi_settings')}
          </button>
        </form>

        <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-slate-800 flex items-center gap-1.5">
              {hasPin ? <ShieldCheck size={15} className="text-emerald-600" /> : <Lock size={15} className="text-slate-500" />}
              {t('security_lock')}
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">{hasPin ? t('pin_enabled') : t('pin_disabled')}</p>
          </div>
          <div className="flex flex-wrap gap-1.5 shrink-0">
            {hasPin ? (
              <>
                <button
                  type="button"
                  onClick={onLockNow}
                  className="px-3 py-2 bg-slate-900 text-white rounded-xl text-xs font-bold hover:bg-slate-800"
                >
                  {t('lock_now')}
                </button>
                <button
                  type="button"
                  onClick={onOpenPinSetup}
                  className="px-3 py-2 bg-slate-100 text-slate-700 rounded-xl text-xs font-bold hover:bg-slate-200"
                >
                  {t('change_pin')}
                </button>
                <button
                  type="button"
                  onClick={onRemovePin}
                  className="px-3 py-2 bg-rose-50 text-rose-600 rounded-xl text-xs font-bold hover:bg-rose-100"
                >
                  {t('remove_pin')}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenPinSetup}
                className="px-3.5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700"
              >
                {t('set_pin')}
              </button>
            )}
          </div>
        </div>

        <div className="pt-5 border-t border-slate-100">
          <p className="text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">{t('app_language')}</p>
          <div className="grid grid-cols-2 gap-2.5">
            {LANGUAGES.map(([code, label]) => (
              <button
                key={code}
                type="button"
                onClick={() => i18n.changeLanguage(code)}
                className={`py-3 rounded-2xl font-bold text-sm border transition-all ${
                  i18n.language === code
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-700 shadow-sm'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Contact & Support */}
      <div className="bg-white p-5 rounded-3xl shadow-sm border border-slate-200/80 space-y-3">
        <div className="flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-50 text-emerald-700 shrink-0">
            <Headphones size={18} />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">{t('contact_support')}</h3>
            <p className="text-xs text-slate-500 mt-0.5">{t('contact_desc')}</p>
            <p className="text-[11px] font-bold text-slate-600 mt-1.5">
              {SUPPORT_PHONE} · {SUPPORT_EMAIL}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() =>
              openEmail(
                SUPPORT_EMAIL,
                'Karuppanan Finance Support',
                `Hello Karuppanan Finance Team,\n\nUser: ${user.email || user.phone || ''}\nMessage: `
              )
            }
            className="py-2.5 px-2.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 flex items-center justify-center gap-1.5 transition-colors"
          >
            <Mail size={14} className="text-emerald-600 shrink-0" /> <span className="truncate">{t('email_support')}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              openWhatsApp(
                SUPPORT_PHONE_INTL,
                `Hello Karuppanan Finance Support, I need help (Account: ${user.email || user.phone || ''}).`
              )
            }
            className="py-2.5 px-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-700 flex items-center justify-center gap-1.5 transition-colors"
          >
            <MessageCircle size={14} className="shrink-0" /> <span className="truncate">{t('whatsapp_support')}</span>
          </button>
          <button
            type="button"
            onClick={() => openPhoneCall(`+${SUPPORT_PHONE_INTL}`)}
            className="py-2.5 px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Phone size={14} className="text-emerald-400 shrink-0" /> <span className="truncate">{t('call')}</span>
          </button>
        </div>
      </div>

      {/* Sign Out */}
      {confirmSignOut ? (
        <div className="bg-rose-50 border border-rose-200 rounded-3xl p-4 space-y-3">
          <p className="text-xs font-bold text-rose-700 text-center">
            {t('sign_out_pending_warning', { count: pendingCount })}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setConfirmSignOut(false)}
              className="flex-1 py-2.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-700"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="flex-1 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-bold hover:bg-rose-700"
            >
              {t('sign_out')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleSignOutClick}
          className="w-full bg-rose-50 hover:bg-rose-100 text-rose-600 font-bold py-3.5 rounded-2xl border border-rose-200/80 flex items-center justify-center gap-2 transition-colors"
        >
          <LogOut size={18} /> {t('sign_out')}
        </button>
      )}
    </div>
  );
}
