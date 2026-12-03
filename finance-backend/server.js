// server.js
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const nodemailer = require('nodemailer'); 
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

// Connect to MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log('MongoDB Connected'))
  .catch(err => console.log(err));

// --- Mongoose Models ---
const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  phone: { type: String, required: true, unique: true },
  password: { type: String, required: true } 
});
const User = mongoose.model('User', UserSchema);

const ClientSchema = new mongoose.Schema({
  userId: String,
  day: String,
  name: String,
  phone: String,
  village: String,
  principal: Number,
  interest: Number,
  totalPaid: { type: Number, default: 0 },
  paymentHistory: Array,
  createdAt: { type: Date, default: Date.now }
});
const Client = mongoose.model('Client', ClientSchema);

// --- NodeMailer Email OTP System Setup ---
const otpStore = {}; // Temporary memory store for OTPs, keyed by "purpose:email"
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function issueOtp(purpose, email) {
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  otpStore[`${purpose}:${email}`] = { otp, expires: Date.now() + OTP_TTL_MS, attempts: 0 };
  return otp;
}

// Returns true only for a correct, unexpired OTP; consumes it on success.
function checkOtp(purpose, email, otp) {
  const key = `${purpose}:${email}`;
  const entry = otpStore[key];
  if (!entry || Date.now() > entry.expires || entry.attempts >= OTP_MAX_ATTEMPTS) {
    delete otpStore[key];
    return false;
  }
  entry.attempts++;
  if (entry.otp !== String(otp)) return false;
  delete otpStore[key];
  return true;
}

// Render's free tier blocks outbound SMTP (ports 25/465/587), so prefer an HTTPS
// email API (Brevo) when BREVO_API_KEY is set; fall back to Gmail SMTP otherwise.
async function sendOtpMail(email, otp, subject, heading) {
  const html = `<h2>${heading}</h2><p>Your OTP is: <b style="font-size: 24px;">${otp}</b></p><p>It expires in 5 minutes.</p>`;
  const fromEmail = process.env.MAIL_FROM || 'deepeshkumart7@gmail.com';

  if (process.env.BREVO_API_KEY) {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Karuppanan Finance', email: fromEmail },
        to: [{ email }],
        subject,
        htmlContent: html
      })
    });
    if (!r.ok) throw new Error(`Brevo ${r.status}: ${await r.text()}`);
    return;
  }

  return transporter.sendMail({
    from: `Karuppanan Finance <${fromEmail}>`,
    to: email,
    subject,
    html
  });
}

function maskEmail(email) {
  const [name, domain] = email.split('@');
  return `${name.slice(0, 2)}***@${domain}`;
}

// Configure NodeMailer with your Gmail (Using Port 587 STARTTLS)
const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false, // Must be false for port 587. It automatically upgrades to TLS.
  requireTLS: true,
  connectionTimeout: 10000,
  greetingTimeout: 10000,
  socketTimeout: 15000,
  auth: {
    user: 'deepeshkumart7@gmail.com', 
    pass: 'ydoecucvbgxcwyqy' 
  }
});

// --- Auth Routes ---

// 1. Send OTP for Registration
app.post('/api/auth/send-otp', async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  if (await User.findOne({ email })) {
    return res.status(400).json({ error: 'An account with this email already exists.' });
  }

  const otp = issueOtp('signup', email);
  try {
    await sendOtpMail(email, otp, 'Your Registration OTP', 'Welcome to Karuppanan Finance');
    res.json({ message: 'OTP sent to email successfully' });
  } catch (error) {
    console.error("NODEMAILER ERROR:", error);
    res.status(500).json({ error: 'Failed to send email OTP' });
  }
});

// 2. Verify OTP & Register User
app.post('/api/auth/register', async (req, res) => {
  const { email, phone, password, otp } = req.body;

  if (!checkOtp('signup', email, otp)) {
    return res.status(400).json({ error: 'Invalid or expired OTP.' });
  }
  try {
    const user = new User({ email, phone, password });
    await user.save();
    res.json({ uid: user._id, email: user.email, phone: user.phone });
  } catch (err) {
    res.status(400).json({ error: 'Email or Phone number already exists.' });
  }
});

// 3a. Login step 1: check password, then email an OTP (no session is granted yet)
app.post('/api/auth/login', async (req, res) => {
  const { identifier, password } = req.body; // identifier can be email or phone

  const user = await User.findOne({
    $or: [{ email: identifier }, { phone: identifier }],
    password: password
  });
  if (!user) return res.status(401).json({ error: 'Invalid email/phone or password.' });

  const otp = issueOtp('login', user.email);
  try {
    await sendOtpMail(user.email, otp, 'Your Login OTP', 'Karuppanan Finance Login');
    res.json({ otpRequired: true, maskedEmail: maskEmail(user.email) });
  } catch (error) {
    console.error("NODEMAILER ERROR:", error);
    res.status(500).json({ error: 'Failed to send login OTP' });
  }
});

// 3b. Login step 2: verify the OTP and return the user
app.post('/api/auth/login/verify', async (req, res) => {
  const { identifier, otp } = req.body;

  const user = await User.findOne({ $or: [{ email: identifier }, { phone: identifier }] });
  if (!user || !checkOtp('login', user.email, otp)) {
    return res.status(401).json({ error: 'Invalid or expired OTP.' });
  }
  res.json({ uid: user._id, email: user.email, phone: user.phone });
});

// 4. Password Reset Route
app.post('/api/auth/reset-password', async (req, res) => {
  const { email, newPassword } = req.body;
  try {
    const user = await User.findOne({ email });
    if (!user) return res.status(404).json({ error: 'No account found with this email' });

    user.password = newPassword;
    await user.save();
    res.json({ success: true, message: 'Password updated successfully!' });
  } catch (err) {
    res.status(500).json({ error: 'Server error during password reset' });
  }
});

// --- Client Routes ---
app.get('/api/clients', async (req, res) => {
  const { userId, day } = req.query;
  const clients = await Client.find({ userId, day });
  res.json(clients);
});

app.post('/api/clients', async (req, res) => {
  const client = new Client(req.body);
  await client.save();
  res.json(client);
});

app.put('/api/clients/:id', async (req, res) => {
  const client = await Client.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(client);
});

app.delete('/api/clients/:id', async (req, res) => {
  await Client.findByIdAndDelete(req.params.id);
  res.json({ success: true });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));