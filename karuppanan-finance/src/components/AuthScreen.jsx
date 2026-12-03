import React, { useEffect, useState } from 'react';
import { Wallet, X, ShieldCheck, Loader2, Eye, EyeOff, ArrowLeft, Globe, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { FloatingMoneyLayer } from './LiveEffects';
import { LANGUAGES } from '../i18n';
import { request, ApiError } from '../lib/api';

const inputCls =
  'w-full p-4 bg-gray-50 border border-slate-200 rounded-xl focus:bg-white focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 outline-none transition-all text-slate-900 font-medium';
const primaryBtn =
  'w-full bg-emerald-600 text-white py-4 rounded-xl font-bold hover:bg-emerald-700 shadow-lg shadow-emerald-500/20 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2 transition-all active:scale-[0.99]';
const linkBtn = 'text-emerald-600 font-bold hover:underline disabled:opacity-50 disabled:no-underline';

const TITLE_KEYS = {
  login: ['auth_login_title', 'auth_login_sub'],
  'login-otp': ['auth_login_otp_title', 'auth_login_otp_sub'],
  signup: ['auth_signup_title', 'auth_signup_sub'],
  'signup-otp': ['auth_signup_otp_title', 'auth_signup_otp_sub'],
  forgot: ['auth_forgot_title', 'auth_forgot_sub'],
  'forgot-otp': ['auth_forgot_otp_title', 'auth_forgot_otp_sub']
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9]{10,15}$/;

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="block text-sm font-bold text-slate-700 mb-2">{label}</span>
      {children}
    </label>
  );
}

function PasswordInput({ value, onChange, placeholder, autoComplete }) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input
        type={show ? 'text' : 'password'}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        className={`${inputCls} pr-12`}
        placeholder={placeholder}
      />
      <button
        type="button"
        onClick={() => setShow(!show)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
      >
        {show ? <EyeOff size={20} /> : <Eye size={20} />}
      </button>
    </div>
  );
}

function OtpInput({ value, onChange }) {
  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus
      required
      maxLength={6}
      pattern="[0-9]{6}"
      value={value}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      className={`${inputCls} text-center tracking-[0.5em] text-xl`}
      placeholder="------"
    />
  );
}

export default function AuthScreen({ onAuthenticated, initialNotice = '', isOnline = true }) {
  const { t, i18n } = useTranslation();
  const [view, setView] = useState('login');
  const [identifier, setIdentifier] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState(initialNotice);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (!busy) return undefined;
    const timer = setTimeout(() => setSlow(true), 6000);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [busy]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);

  const goTo = (next, { keepNotice = false } = {}) => {
    setView(next);
    setError('');
    if (!keepNotice) setNotice('');
    setOtp('');
  };

  const run = async (action) => {
    setError('');
    setBusy(true);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t('err_generic'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const sendLoginOtp = () =>
    run(async () => {
      const data = await request('/auth/login', { method: 'POST', body: { identifier: identifier.trim(), password } });
      if (!data?.otpRequired) {
        throw new ApiError(t('err_server_no_otp'));
      }
      setView('login-otp');
      setOtp('');
      setNotice(t('otp_sent_to', { target: data.maskedEmail }));
      setCooldown(30);
    });

  const verifyLogin = (e) => {
    e.preventDefault();
    return run(async () => {
      const session = await request('/auth/login/verify', { method: 'POST', body: { identifier: identifier.trim(), otp } });
      onAuthenticated(session);
    });
  };

  const sendSignupOtp = () => {
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.replace(/[\s-]/g, '');
    if (!EMAIL_RE.test(cleanEmail)) return setError(t('err_valid_email'));
    if (!PHONE_RE.test(cleanPhone)) return setError(t('err_valid_phone'));
    if (password.length < 6) return setError(t('err_min_password'));
    if (password !== confirmPassword) return setError(t('err_password_mismatch'));
    return run(async () => {
      await request('/auth/send-otp', { method: 'POST', body: { email: cleanEmail, phone: cleanPhone } });
      setEmail(cleanEmail);
      setPhone(cleanPhone);
      setView('signup-otp');
      setOtp('');
      setNotice(t('otp_sent_to', { target: cleanEmail }));
      setCooldown(30);
    });
  };

  const verifySignup = (e) => {
    e.preventDefault();
    return run(async () => {
      const session = await request('/auth/register', { method: 'POST', body: { email, phone, password, otp } });
      onAuthenticated(session);
    });
  };

  const sendResetOtp = () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) return setError(t('err_valid_email'));
    return run(async () => {
      await request('/auth/forgot-password', { method: 'POST', body: { email: cleanEmail } });
      setEmail(cleanEmail);
      setView('forgot-otp');
      setOtp('');
      setPassword('');
      setConfirmPassword('');
      setNotice(t('otp_reset_notice', { email: cleanEmail }));
      setCooldown(30);
    });
  };

  const submitReset = (e) => {
    e.preventDefault();
    if (password.length < 6) return setError(t('err_min_password'));
    if (password !== confirmPassword) return setError(t('err_password_mismatch'));
    return run(async () => {
      await request('/auth/reset-password', { method: 'POST', body: { email, otp, newPassword: password } });
      setPassword('');
      setConfirmPassword('');
      setIdentifier(email);
      goTo('login', { keepNotice: true });
      setNotice(t('password_updated_notice'));
    });
  };

  const resend = { 'login-otp': sendLoginOtp, 'signup-otp': sendSignupOtp, 'forgot-otp': sendResetOtp }[view];
  const [titleKey, subtitleKey] = TITLE_KEYS[view];
  const submitLabel = (label, busyLabel) => (busy ? <><Loader2 className="animate-spin" size={18} /> {busyLabel}</> : label);

  const submit = (fn) => (e) => {
    e.preventDefault();
    fn();
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-100 via-emerald-50/40 to-slate-200/70 p-4 font-sans selection:bg-emerald-500 selection:text-white relative overflow-hidden">
      <FloatingMoneyLayer />
      <div className="relative z-10 animate-modal-pop max-w-5xl w-full bg-white rounded-3xl shadow-[0_25px_70px_-15px_rgba(15,23,42,0.14)] flex overflow-hidden border border-white/80 min-h-[600px] flex-col md:flex-row">
        <div className="hidden md:flex md:w-5/12 bg-gradient-to-br from-slate-950 via-slate-900 to-emerald-950 p-12 flex-col justify-between relative overflow-hidden">
          <div className="animate-soft-float absolute top-0 right-0 -mr-16 -mt-16 w-72 h-72 rounded-full bg-emerald-500/25 blur-3xl pointer-events-none" />
          <div className="animate-soft-float absolute bottom-0 left-0 -ml-16 -mb-16 w-80 h-80 rounded-full bg-teal-400/15 blur-3xl pointer-events-none" />
          <div className="relative z-10">
            <div className="flex items-center gap-3 mb-12">
              <div className="bg-gradient-to-br from-emerald-400 to-emerald-600 p-2.5 rounded-xl shadow-lg shadow-emerald-500/30 ring-1 ring-white/20">
                <Wallet className="text-white" size={24} />
              </div>
              <span className="text-2xl font-extrabold text-white tracking-tight">
                {t('app_first')}{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">{t('app_second')}</span>
              </span>
            </div>
            <h2 className="text-4xl lg:text-5xl font-extrabold text-white leading-[1.15] mb-6">
              {t('hero_title_1')} <br />
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-400 to-teal-300">
                {t('hero_title_2')}
              </span>
            </h2>
            <p className="text-slate-300/90 text-base lg:text-lg leading-relaxed max-w-sm">{t('hero_desc')}</p>
          </div>

          <div className="relative z-10 flex flex-wrap gap-2 pt-8">
            <span className="px-3 py-1.5 rounded-full bg-white/10 border border-white/10 text-emerald-300 text-xs font-bold backdrop-blur-md">
              ● {t('offline_ready')}
            </span>
          </div>
        </div>

        <div className="w-full md:w-7/12 p-6 sm:p-10 lg:p-14 flex flex-col justify-center overflow-y-auto">
          <div className="flex items-center justify-between gap-2 mb-6">
            <div className="md:hidden flex items-center gap-2.5">
              <div className="bg-gradient-to-br from-emerald-400 to-emerald-600 p-2 rounded-lg shadow-sm">
                <Wallet className="text-white" size={18} />
              </div>
              <span className="text-lg font-extrabold text-slate-900 tracking-tight">
                {t('app_first')} <span className="text-emerald-600">{t('app_second')}</span>
              </span>
            </div>

            <div className="flex items-center gap-1 ml-auto bg-slate-100 p-1 rounded-xl">
              <Globe size={14} className="text-slate-400 ml-1.5 mr-0.5" />
              {LANGUAGES.map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => i18n.changeLanguage(code)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
                    i18n.language === code ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="mb-6">
            <h3 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">{t(titleKey)}</h3>
            <p className="text-slate-500 mt-1.5 text-sm md:text-base font-medium">{t(subtitleKey)}</p>
          </div>

          <div aria-live="polite" className="space-y-3 mb-4 empty:hidden">
            {!isOnline && (
              <p className="text-amber-800 text-xs font-bold bg-amber-50 p-3.5 rounded-xl border border-amber-200 flex items-center gap-2">
                <WifiOff size={16} className="shrink-0" /> <span>{t('offline_auth_note')}</span>
              </p>
            )}
            {error && (
              <p role="alert" className="text-red-700 text-sm font-bold bg-red-50 p-4 rounded-xl border border-red-100 flex items-start gap-2">
                <X size={18} className="shrink-0 mt-0.5" /> <span>{error}</span>
              </p>
            )}
            {notice && !error && (
              <p className="text-emerald-700 text-sm font-bold bg-emerald-50 p-4 rounded-xl border border-emerald-100 flex items-start gap-2">
                <ShieldCheck size={18} className="shrink-0 mt-0.5" /> <span>{notice}</span>
              </p>
            )}
            {busy && slow && (
              <p className="text-amber-800 text-sm font-medium bg-amber-50 p-4 rounded-xl border border-amber-100">
                {t('server_waking')}
              </p>
            )}
          </div>

          {view === 'login' && (
            <form onSubmit={submit(sendLoginOtp)} className="space-y-4">
              <Field label={t('email_or_phone')}>
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className={inputCls}
                  placeholder="you@example.com / +919876543210"
                />
              </Field>
              <Field label={t('password')}>
                <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" placeholder="••••••••" />
              </Field>
              <div className="text-right">
                <button type="button" onClick={() => goTo('forgot')} className={`${linkBtn} text-sm`}>
                  {t('forgot_password')}
                </button>
              </div>
              <button type="submit" disabled={busy || !isOnline} className={primaryBtn}>
                {submitLabel(t('send_login_otp'), t('sending_otp'))}
              </button>
            </form>
          )}

          {view === 'login-otp' && (
            <form onSubmit={verifyLogin} className="space-y-4">
              <Field label={t('otp_label')}>
                <OtpInput value={otp} onChange={setOtp} />
              </Field>
              <button type="submit" disabled={busy || otp.length !== 6} className={primaryBtn}>
                {submitLabel(t('verify_login'), t('verifying'))}
              </button>
              <div className="flex justify-between items-center text-sm pt-2">
                <button type="button" onClick={() => goTo('login')} className="text-slate-500 font-bold flex items-center gap-1">
                  <ArrowLeft size={16} /> {t('back')}
                </button>
                <button type="button" onClick={resend} disabled={busy || cooldown > 0} className={linkBtn}>
                  {cooldown > 0 ? t('resend_in', { seconds: cooldown }) : t('resend_otp')}
                </button>
              </div>
            </form>
          )}

          {view === 'signup' && (
            <form onSubmit={submit(sendSignupOtp)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field label={t('email_address')}>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={inputCls}
                    placeholder="you@email.com"
                  />
                </Field>
                <Field label={t('phone_number')}>
                  <input
                    type="tel"
                    required
                    autoComplete="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className={inputCls}
                    placeholder="+91..."
                  />
                </Field>
              </div>
              <Field label={t('password')}>
                <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" placeholder={t('min_6_chars')} />
              </Field>
              <Field label={t('confirm_password')}>
                <PasswordInput value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" placeholder={t('reenter_password')} />
              </Field>
              <button type="submit" disabled={busy || !isOnline} className={primaryBtn}>
                {submitLabel(t('send_verification_otp'), t('sending_otp'))}
              </button>
            </form>
          )}

          {view === 'signup-otp' && (
            <form onSubmit={verifySignup} className="space-y-4">
              <Field label={t('otp_sent_to_email', { email })}>
                <OtpInput value={otp} onChange={setOtp} />
              </Field>
              <button type="submit" disabled={busy || otp.length !== 6} className={primaryBtn}>
                {submitLabel(t('verify_create_account'), t('verifying'))}
              </button>
              <div className="flex justify-between items-center text-sm pt-2">
                <button type="button" onClick={() => goTo('signup')} className="text-slate-500 font-bold flex items-center gap-1">
                  <ArrowLeft size={16} /> {t('edit_details')}
                </button>
                <button type="button" onClick={resend} disabled={busy || cooldown > 0} className={linkBtn}>
                  {cooldown > 0 ? t('resend_in', { seconds: cooldown }) : t('resend_otp')}
                </button>
              </div>
            </form>
          )}

          {view === 'forgot' && (
            <form onSubmit={submit(sendResetOtp)} className="space-y-4">
              <Field label={t('email_address')}>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputCls}
                  placeholder="you@email.com"
                />
              </Field>
              <button type="submit" disabled={busy || !isOnline} className={primaryBtn}>
                {submitLabel(t('send_reset_otp'), t('sending_otp'))}
              </button>
              <button type="button" onClick={() => goTo('login')} className="w-full text-slate-500 font-bold text-sm flex items-center justify-center gap-1">
                <ArrowLeft size={16} /> {t('back_to_login')}
              </button>
            </form>
          )}

          {view === 'forgot-otp' && (
            <form onSubmit={submitReset} className="space-y-4">
              <Field label={t('otp_label')}>
                <OtpInput value={otp} onChange={setOtp} />
              </Field>
              <Field label={t('new_password')}>
                <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" placeholder={t('min_6_chars')} />
              </Field>
              <Field label={t('confirm_new_password')}>
                <PasswordInput value={confirmPassword} onChange={setConfirmPassword} autoComplete="new-password" placeholder={t('reenter_password')} />
              </Field>
              <button type="submit" disabled={busy || otp.length !== 6} className={primaryBtn}>
                {submitLabel(t('reset_password'), t('saving'))}
              </button>
              <div className="flex justify-between items-center text-sm pt-2">
                <button type="button" onClick={() => goTo('forgot')} className="text-slate-500 font-bold flex items-center gap-1">
                  <ArrowLeft size={16} /> {t('back')}
                </button>
                <button type="button" onClick={resend} disabled={busy || cooldown > 0} className={linkBtn}>
                  {cooldown > 0 ? t('resend_in', { seconds: cooldown }) : t('resend_otp')}
                </button>
              </div>
            </form>
          )}

          {(view === 'login' || view === 'signup') && (
            <div className="mt-8 text-center border-t border-gray-100 pt-6">
              <p className="text-sm text-slate-600 font-medium">
                {view === 'login' ? `${t('no_account')} ` : `${t('have_account')} `}
                <button type="button" onClick={() => goTo(view === 'login' ? 'signup' : 'login')} className={linkBtn}>
                  {view === 'login' ? t('sign_up') : t('log_in')}
                </button>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
