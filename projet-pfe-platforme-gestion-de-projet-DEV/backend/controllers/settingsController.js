const Settings = require('../models/Settings');
const nodemailer = require('nodemailer');

const ALLOWED_KEYS = ['SMTP_USER', 'SMTP_PASS', 'ADMIN_EMAIL', 'GOOGLE_SHEET_ID'];

// @desc  Get all settings (SMTP_PASS masked)
// @route GET /api/settings
exports.getSettings = async (req, res) => {
  try {
    const docs = await Settings.find({ key: { $in: ALLOWED_KEYS } }).lean();

    // Build map: DB values override .env
    const result = {};
    ALLOWED_KEYS.forEach(k => {
      result[k] = process.env[k] || '';
    });
    docs.forEach(d => { result[d.key] = d.value; });

    // Mask SMTP_PASS
    if (result.SMTP_PASS) {
      result.SMTP_PASS_MASKED = result.SMTP_PASS.replace(/./g, '•').slice(0, -4) + result.SMTP_PASS.slice(-4);
      result.SMTP_PASS = ''; // never send real pass to frontend
    }

    res.json({ success: true, data: result });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Update settings
// @route PUT /api/settings
exports.updateSettings = async (req, res) => {
  try {
    const updates = req.body; // { SMTP_USER: '...', SMTP_PASS: '...', ... }

    for (const [key, value] of Object.entries(updates)) {
      if (!ALLOWED_KEYS.includes(key)) continue;
      if (key === 'SMTP_PASS' && !value) continue; // skip empty password (keep existing)

      await Settings.findOneAndUpdate(
        { key },
        { key, value: String(value).trim() },
        { upsert: true, new: true }
      );

      // Also update process.env for current session
      if (value) process.env[key] = String(value).trim();
    }

    res.json({ success: true, message: 'Paramètres mis à jour avec succès' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// @desc  Send test email
// @route POST /api/settings/test-email
exports.testEmail = async (req, res) => {
  const smtpUser = process.env.SMTP_USER;
  const smtpPass = process.env.SMTP_PASS;
  const adminEmail = process.env.ADMIN_EMAIL;

  if (!smtpUser || !smtpPass) {
    return res.status(400).json({ success: false, message: 'SMTP_USER et SMTP_PASS non configurés' });
  }
  if (!adminEmail) {
    return res.status(400).json({ success: false, message: 'ADMIN_EMAIL non configuré' });
  }

  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 587,
      secure: false,
      auth: { user: smtpUser, pass: smtpPass.replace(/\s/g, '') },
      tls: { rejectUnauthorized: false },
    });

    await transporter.sendMail({
      from: `"ProSmart" <${smtpUser}>`,
      to: adminEmail,
      subject: '[ProSmart] Test de configuration email',
      html: `
        <div style="font-family:sans-serif;max-width:500px;margin:auto;background:#f9fafb;padding:24px;border-radius:12px">
          <h2 style="color:#6366f1">Configuration email OK</h2>
          <p>Si vous recevez cet email, la configuration SMTP de ProSmart fonctionne correctement.</p>
          <p style="color:#6b7280;font-size:12px">Envoyé depuis : ${smtpUser}<br>Destinataire : ${adminEmail}</p>
        </div>
      `,
    });

    res.json({ success: true, message: `Email test envoyé à ${adminEmail}` });
  } catch (err) {
    res.status(500).json({ success: false, message: `Échec : ${err.message}` });
  }
};
