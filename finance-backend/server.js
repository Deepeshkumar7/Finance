// Karuppanan Finance API
require('dotenv').config();
const crypto = require('crypto');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const rateLimit = require('express-rate-limit');

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const TOKEN_TTL = '30d';

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
let JWT_SECRET = process.env.JWT_SECRET;
if (!JWT_SECRET) {
  JWT_SECRET = crypto.randomBytes(48).toString('hex');
  console.warn('WARNING: JWT_SECRET is not set. Using a temporary secret; everyone is logged out on each restart.');
}

const app = express();
app.set('trust proxy', 1); // behind Render's proxy: needed for correct client IPs in rate limiting
app.use(cors());
app.use(express.json({ limit: '100kb' }));

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Database
// ---------------------------------------------------------------------------
const UserSchema = new mongoose.Schema({
  name: { type: String, default: '', trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true, unique: true, trim: true },
  password: { type: String, required: true } // bcrypt hash (legacy plain-text values are upgraded on next login)
});
const User = mongoose.model('User', UserSchema);

const PaymentSchema = new mongoose.Schema(
  { id: String, date: String, amount: Number, mode: { type: String, default: 'cash' } },
  { _id: false }
);

const ClientSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true },
    clientId: { type: String, index: true }, // id generated on the device; stable across devices
    day: String,
    collectionType: { type: String, default: 'weekly' }, // 'route' (daily/area route) | 'weekly' (weekly day route)
    name: String,
    phone: String,
    village: String,
    principal: Number,
    interest: Number,
    loanType: { type: String, default: 'weekly' },
    installments: { type: Number, default: 10 },
    startDate: { type: String, default: '' },
    openingPaid: { type: Number, default: 0 }, // payments recorded before payment ids existed
    totalPaid: { type: Number, default: 0 },
    paymentHistory: [PaymentSchema]
  },
  { timestamps: true }
);
ClientSchema.index({ userId: 1, clientId: 1 }, { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } });
const Client = mongoose.model('Client', ClientSchema);

// Give legacy records a clientId and remember how much was paid outside the history.
async function migrateLegacyClients() {
  await Client.collection.updateMany({ clientId: { $exists: false } }, [
    { $set: { clientId: { $toString: '$_id' } } }
  ]);
  await Client.collection.updateMany({ openingPaid: { $exists: false } }, [
    {
      $set: {
        openingPaid: {
          $max: [0, { $subtract: [{ $ifNull: ['$totalPaid', 0] }, { $sum: { $ifNull: ['$paymentHistory.amount', []] } }] }]
        }
      }
    }
  ]);
}

if (!process.env.MONGO_URI) {
  console.error('MONGO_URI is not set. Add it to your environment variables.');
} else {
  mongoose
    .connect(process.env.MONGO_URI)
    .then(async () => {
      console.log('MongoDB connected');
      await migrateLegacyClients();
    })
    .catch((err) => console.error('MongoDB connection/migration error:', err.message));
}

// ---------------------------------------------------------------------------
// Email (OTP delivery via Google Apps Script HTTPS relay and/or Gmail SMTP)
// ---------------------------------------------------------------------------
const MAIL_WEBHOOK_URL = (process.env.MAIL_WEBHOOK_URL || '').trim();
const MAIL_WEBHOOK_SECRET = (process.env.MAIL_WEBHOOK_SECRET || '').trim();
const GMAIL_USER = (process.env.GMAIL_USER || '').trim();
const GMAIL_APP_PASSWORD = (process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');
const MAIL_FROM = (process.env.MAIL_FROM || GMAIL_USER).trim();

function createGmailTransport(port, secure) {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port,
    secure,
    ...(secure ? {} : { requireTLS: true }),
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD }
  });
}

const smtpPrimary = GMAIL_USER && GMAIL_APP_PASSWORD ? createGmailTransport(465, true) : null;
const smtpFallback = GMAIL_USER && GMAIL_APP_PASSWORD ? createGmailTransport(587, false) : null;
const hasWebhook = Boolean(MAIL_WEBHOOK_URL);

const mailProvider =
  hasWebhook && smtpPrimary
    ? 'Apps Script HTTPS + Gmail SMTP'
    : hasWebhook
      ? 'Apps Script HTTPS'
      : smtpPrimary
        ? 'Gmail SMTP'
        : 'NONE';

console.log(`Mail provider: ${mailProvider}`);
if (!hasWebhook && !smtpPrimary) {
  console.warn('WARNING: Set MAIL_WEBHOOK_URL (recommended on Render Free) or GMAIL_USER + GMAIL_APP_PASSWORD. OTP emails cannot be sent.');
} else if (smtpPrimary) {
  smtpPrimary
    .verify()
    .then(() => console.log('Gmail SMTP ready (port 465)'))
    .catch((err) => {
      console.warn('Gmail SMTP port 465 verify failed, checking port 587:', err.message);
      smtpFallback
        .verify()
        .then(() => console.log('Gmail SMTP ready (port 587)'))
        .catch((err2) => console.error('Gmail SMTP verify error:', err2.message));
    });
}

// Apps Script Web Apps bypass outbound SMTP port blocks (465/587) on free cloud hosts via HTTPS (443).
async function sendViaWebhook(to, subject, html, text) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(MAIL_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ to, subject, html, text, secret: MAIL_WEBHOOK_SECRET }),
      signal: controller.signal
    });
    const raw = await res.text();
    let data = null;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error(`Mail webhook returned non-JSON HTTP ${res.status} (check "Who has access: Anyone" on Apps Script deploy)`);
    }
    if (!res.ok || !data?.ok) {
      throw new Error(data?.error || `Mail webhook failed with HTTP ${res.status}`);
    }
  } finally {
    clearTimeout(timeout);
  }
}

async function sendViaSmtp(mail) {
  try {
    await smtpPrimary.sendMail(mail);
  } catch (err) {
    if (err.responseCode === 535 || err.code === 'EAUTH') throw err;
    console.warn('Gmail SMTP port 465 send failed, retrying port 587:', err.message);
    await smtpFallback.sendMail(mail);
  }
}

async function sendOtpEmail(to, otp, subject, heading) {
  if (!hasWebhook && !smtpPrimary) {
    throw new Error('Email provider is not configured (set MAIL_WEBHOOK_URL or GMAIL_USER and GMAIL_APP_PASSWORD)');
  }
  const html = `
    <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#0f172a">
      <h2 style="margin:0 0 8px;color:#059669">${heading}</h2>
      <p style="margin:0 0 16px;color:#475569">Use the verification code below to continue:</p>
      <div style="background:#f1f5f9;padding:16px;border-radius:8px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px;color:#0f172a">${otp}</div>
      <p style="margin:16px 0 0;font-size:13px;color:#64748b">This code expires in 5 minutes. If you did not request it, you can safely ignore this email.</p>
    </div>
  `;
  const text = `${heading}: Your Karuppanan Finance verification code is ${otp}. This code expires in 5 minutes.`;

  if (hasWebhook) {
    try {
      await sendViaWebhook(to, subject, html, text);
      return;
    } catch (err) {
      if (!smtpPrimary) throw err;
      console.warn('Mail webhook send failed, falling back to Gmail SMTP:', err.message);
    }
  }
  await sendViaSmtp({ from: `Karuppanan Finance <${MAIL_FROM}>`, to, subject, text, html });
}

// ---------------------------------------------------------------------------
// OTP store (in memory; keyed by "purpose:email")
// ---------------------------------------------------------------------------
const otpStore = new Map();

setInterval(() => {
  const now = Date.now();
  for (const [key, entry] of otpStore) if (now > entry.expires) otpStore.delete(key);
}, 60 * 1000).unref();

// Creates an OTP and emails it. Throws HttpError on cooldown or delivery failure.
async function issueAndSendOtp(purpose, email, subject, heading) {
  const key = `${purpose}:${email}`;
  const previous = otpStore.get(key);
  if (previous && Date.now() - previous.sentAt < OTP_RESEND_MS) {
    const wait = Math.ceil((OTP_RESEND_MS - (Date.now() - previous.sentAt)) / 1000);
    throw new HttpError(429, `Please wait ${wait} seconds before requesting another OTP.`);
  }
  const otp = crypto.randomInt(100000, 1000000).toString();
  try {
    await sendOtpEmail(email, otp, subject, heading);
  } catch (err) {
    console.error('OTP EMAIL ERROR:', err.message);
    throw new HttpError(502, 'We could not send the OTP email right now. Please try again in a moment.');
  }
  otpStore.set(key, { otp, sentAt: Date.now(), expires: Date.now() + OTP_TTL_MS, attempts: 0 });
}

// True only for a correct, unexpired OTP; a correct OTP is consumed.
function checkOtp(purpose, email, otp) {
  const key = `${purpose}:${email}`;
  const entry = otpStore.get(key);
  if (!entry || Date.now() > entry.expires || entry.attempts >= OTP_MAX_ATTEMPTS) {
    otpStore.delete(key);
    return false;
  }
  entry.attempts++;
  const a = Buffer.from(entry.otp);
  const b = Buffer.from(String(otp || ''));
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  otpStore.delete(key);
  return true;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const normalizeEmail = (v) => String(v || '').trim().toLowerCase();
const normalizePhone = (v) => String(v || '').replace(/[\s-]/g, '');
const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const isPhone = (v) => /^\+?[0-9]{10,15}$/.test(v);

function maskEmail(email) {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 2)}***@${domain}`;
}

function findUserByIdentifier(identifier) {
  const id = String(identifier || '').trim();
  if (!id) return null;
  if (id.includes('@')) return User.findOne({ email: new RegExp(`^${escapeRegExp(id)}$`, 'i') });
  return User.findOne({ phone: normalizePhone(id) });
}

// Accepts hashed passwords and (legacy) plain-text ones. Plain-text ones are upgraded to a hash.
async function verifyPassword(user, password) {
  if (typeof password !== 'string' || !password) return false;
  const isHash = /^\$2[aby]\$/.test(user.password);
  const ok = isHash ? await bcrypt.compare(password, user.password) : user.password === password;
  if (ok && !isHash) {
    user.password = await bcrypt.hash(password, 10);
    await user.save();
  }
  return ok;
}

function sessionFor(user) {
  const token = jwt.sign({ uid: String(user._id) }, JWT_SECRET, { expiresIn: TOKEN_TTL });
  return { uid: String(user._id), name: user.name || '', email: user.email, phone: user.phone, token };
}

function validatePassword(password) {
  if (typeof password !== 'string' || password.length < 6) {
    throw new HttpError(400, 'Password must be at least 6 characters.');
  }
  if (password.length > 128) throw new HttpError(400, 'Password is too long.');
}

// ---------------------------------------------------------------------------
// Rate limits
// ---------------------------------------------------------------------------
const limiterMessage = { error: 'Too many attempts. Please wait a few minutes and try again.' };
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false, message: limiterMessage });
const apiLimiter = rateLimit({ windowMs: 60 * 1000, limit: 300, standardHeaders: true, legacyHeaders: false, message: { error: 'Too many requests. Slow down.' } });

// ---------------------------------------------------------------------------
// Auth routes
// ---------------------------------------------------------------------------
const auth = express.Router();
auth.use(authLimiter);

// Signup step 1: email an OTP
auth.post('/send-otp', async (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const phone = normalizePhone(body.phone);
  if (!isEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
  if (phone && !isPhone(phone)) throw new HttpError(400, 'Enter a valid phone number (10-15 digits).');

  if (await User.findOne({ email })) throw new HttpError(409, 'An account with this email already exists. Please log in.');
  if (phone && (await User.findOne({ phone }))) throw new HttpError(409, 'An account with this phone number already exists.');

  await issueAndSendOtp('signup', email, 'Your Karuppanan Finance sign-up code', 'Welcome to Karuppanan Finance');
  res.json({ message: `OTP sent to ${maskEmail(email)}` });
});

// Signup step 2: verify OTP and create the account
auth.post('/register', async (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const phone = normalizePhone(body.phone);
  const { password, otp } = body;
  if (!isEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
  if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid phone number (10-15 digits).');
  validatePassword(password);

  if (!checkOtp('signup', email, otp)) throw new HttpError(400, 'Invalid or expired OTP.');

  try {
    const user = await User.create({ email, phone, password: await bcrypt.hash(password, 10) });
    res.status(201).json(sessionFor(user));
  } catch (err) {
    if (err.code === 11000) throw new HttpError(409, 'Email or phone number already exists.');
    throw err;
  }
});

// Login step 1: check password, then email an OTP (no session yet)
auth.post('/login', async (req, res) => {
  const { identifier, password } = req.body || {};
  const user = await findUserByIdentifier(identifier);
  if (!user || !(await verifyPassword(user, password))) {
    throw new HttpError(401, 'Invalid email/phone or password.');
  }
  await issueAndSendOtp('login', user.email, 'Your Karuppanan Finance login code', 'Karuppanan Finance login');
  res.json({ otpRequired: true, maskedEmail: maskEmail(user.email) });
});

// Login step 2: verify OTP and return the session
auth.post('/login/verify', async (req, res) => {
  const { identifier, otp } = req.body || {};
  const user = await findUserByIdentifier(identifier);
  if (!user || !checkOtp('login', user.email, otp)) throw new HttpError(401, 'Invalid or expired OTP.');
  res.json(sessionFor(user));
});

// Password reset step 1: email an OTP (same response whether or not the account exists)
auth.post('/forgot-password', async (req, res) => {
  const email = normalizeEmail((req.body || {}).email);
  if (!isEmail(email)) throw new HttpError(400, 'Enter a valid email address.');
  const user = await User.findOne({ email });
  if (user) await issueAndSendOtp('reset', email, 'Your Karuppanan Finance password reset code', 'Reset your password');
  res.json({ message: 'If an account exists for this email, an OTP has been sent.' });
});

// Password reset step 2: verify OTP and set the new password
auth.post('/reset-password', async (req, res) => {
  const body = req.body || {};
  const email = normalizeEmail(body.email);
  const { otp, newPassword } = body;
  validatePassword(newPassword);
  const user = await User.findOne({ email });
  if (!user || !checkOtp('reset', email, otp)) throw new HttpError(400, 'Invalid or expired OTP.');
  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ success: true, message: 'Password updated. You can log in now.' });
});

// Authenticated profile update & password change
auth.put('/profile', requireAuth, async (req, res) => {
  const body = req.body || {};
  const user = await User.findById(req.userId);
  if (!user) throw new HttpError(404, 'Account not found.');

  if (body.name !== undefined) {
    user.name = String(body.name || '').trim().slice(0, 80);
  }
  if (body.phone !== undefined) {
    const phone = normalizePhone(body.phone);
    if (!isPhone(phone)) throw new HttpError(400, 'Enter a valid phone number (10-15 digits).');
    if (phone !== user.phone) {
      const taken = await User.findOne({ phone, _id: { $ne: user._id } });
      if (taken) throw new HttpError(409, 'An account with this phone number already exists.');
      user.phone = phone;
    }
  }
  await user.save();
  res.json(sessionFor(user));
});

auth.post('/change-password', requireAuth, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const user = await User.findById(req.userId);
  if (!user || !(await verifyPassword(user, currentPassword))) {
    throw new HttpError(401, 'Current password is incorrect.');
  }
  validatePassword(newPassword);
  user.password = await bcrypt.hash(newPassword, 10);
  await user.save();
  res.json({ success: true, message: 'Password updated successfully.' });
});

app.use('/api/auth', auth);

// ---------------------------------------------------------------------------
// Client routes (require a valid token; data is always scoped to the token's user)
// ---------------------------------------------------------------------------
function requireAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Please log in.'));
  try {
    req.userId = jwt.verify(token, JWT_SECRET).uid;
    next();
  } catch {
    next(new HttpError(401, 'Your session has expired. Please log in again.'));
  }
}

const COLLECTION_TYPES = ['route', 'weekly'];
const LOAN_TYPES = ['daily', 'weekly', 'monthly'];
const PAYMENT_MODES = ['cash', 'upi'];

// Legacy payments have no id; derive a stable one so merging two copies does not duplicate them.
function normalizePayments(list) {
  return (Array.isArray(list) ? list : []).map((p, i) => ({
    id: p.id || `legacy-${i}-${p.date}-${p.amount}`,
    date: String(p.date || ''),
    amount: Number(p.amount) || 0,
    mode: PAYMENT_MODES.includes(p.mode) ? p.mode : 'cash'
  }));
}

function toClient(doc) {
  const paymentHistory = normalizePayments(doc.paymentHistory);
  const fallbackStart = doc.createdAt ? new Date(doc.createdAt).toISOString().slice(0, 10) : '';
  return {
    id: doc.clientId || String(doc._id),
    day: doc.day,
    collectionType: COLLECTION_TYPES.includes(doc.collectionType) ? doc.collectionType : 'weekly',
    name: doc.name,
    phone: doc.phone || '',
    village: doc.village || '',
    principal: doc.principal,
    interest: doc.interest || 0,
    loanType: LOAN_TYPES.includes(doc.loanType) ? doc.loanType : 'weekly',
    installments: Math.max(1, Number(doc.installments) || 10),
    startDate: doc.startDate || fallbackStart,
    totalPaid: (doc.openingPaid || 0) + paymentHistory.reduce((s, p) => s + p.amount, 0),
    paymentHistory
  };
}

function parseClientBody(rawBody) {
  const body = rawBody || {};
  const name = String(body.name || '').trim();
  const principal = Number(body.principal);
  const interest = Number(body.interest || 0);
  const installments = body.installments === undefined || body.installments === '' ? 10 : Number(body.installments);
  const collectionType = COLLECTION_TYPES.includes(body.collectionType) ? body.collectionType : 'weekly';
  if (!name || name.length > 100) throw new HttpError(400, 'Customer name is required (max 100 characters).');
  if (!Number.isFinite(principal) || principal < 0) throw new HttpError(400, 'Loan amount must be a positive number.');
  if (!Number.isFinite(interest) || interest < 0 || interest > 1000) throw new HttpError(400, 'Interest must be between 0 and 1000.');
  if (!Number.isFinite(installments) || installments < 1 || installments > 3650) {
    throw new HttpError(400, 'Installments must be between 1 and 3650.');
  }
  const day = collectionType === 'route' && !DAYS.includes(body.day) ? 'Daily' : body.day;
  if (collectionType === 'weekly' && !DAYS.includes(day)) throw new HttpError(400, 'Invalid collection day.');
  return {
    name,
    principal,
    interest,
    day,
    collectionType,
    loanType: LOAN_TYPES.includes(body.loanType) ? body.loanType : collectionType === 'route' ? 'daily' : 'weekly',
    installments: Math.round(installments),
    startDate: String(body.startDate || '').trim().slice(0, 20),
    phone: String(body.phone || '').trim().slice(0, 20),
    village: String(body.village || '').trim().slice(0, 100)
  };
}

const clients = express.Router();
clients.use(apiLimiter, requireAuth);

clients.get('/', async (req, res) => {
  const docs = await Client.find({ userId: req.userId }).sort({ createdAt: 1 });
  res.json(docs.map(toClient));
});

// Create or update. Payments from every device are merged (never lost) by payment id.
clients.put('/:clientId', async (req, res) => {
  const body = req.body || {};
  const fields = parseClientBody(body);
  const clientId = String(req.params.clientId).slice(0, 100);
  const existing = await Client.findOne({ userId: req.userId, clientId });

  const merged = new Map();
  for (const p of normalizePayments(existing?.paymentHistory)) merged.set(p.id, p);
  for (const p of normalizePayments(body.paymentHistory)) {
    if (Number.isFinite(p.amount) && p.amount > 0) merged.set(p.id, p);
  }

  const paymentHistory = [...merged.values()];
  const openingPaid = existing?.openingPaid || 0;
  const totalPaid = openingPaid + paymentHistory.reduce((s, p) => s + p.amount, 0);

  const doc = await Client.findOneAndUpdate(
    { userId: req.userId, clientId },
    { $set: { ...fields, paymentHistory, totalPaid }, $setOnInsert: { openingPaid: 0 } },
    { upsert: true, returnDocument: 'after', runValidators: true }
  );
  res.json(toClient(doc));
});

clients.delete('/:clientId', async (req, res) => {
  const clientId = String(req.params.clientId).slice(0, 100);
  await Client.deleteOne({ userId: req.userId, clientId });
  res.json({ success: true });
});

app.use('/api/clients', clients);

// ---------------------------------------------------------------------------
// Health, 404 and error handling
// ---------------------------------------------------------------------------
app.get(['/', '/api/health'], (_req, res) => {
  res.json({ ok: true, db: mongoose.connection.readyState === 1, mail: mailProvider });
});

app.use((_req, res) => res.status(404).json({ error: 'Not found' }));

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request body.' });
  console.error('UNHANDLED ERROR:', err);
  res.status(500).json({ error: 'Something went wrong on the server. Please try again.' });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
