const nodemailer = require('nodemailer');

const getTransporter = () => {
  const user = process.env.SMTP_USER;
  const pass = (process.env.SMTP_PASS || '').replace(/\s/g, ''); // remove spaces
  if (!user || !pass) return null;
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: { user, pass },
    tls: { rejectUnauthorized: false },
  });
};

/**
 * Send welcome email to a new member with their login credentials.
 * Fire-and-forget: does NOT throw, logs errors only.
 */
const sendWelcomeEmail = async ({ toEmail, firstName, loginEmail, password }) => {
  const transporter = getTransporter();
  if (!transporter) {
    console.warn('[Email] SMTP non configuré — email de bienvenue non envoyé.');
    return;
  }

  const appUrl = process.env.APP_URL || 'http://localhost:3004';

  const html = `
    <div style="font-family:'Segoe UI',sans-serif;max-width:520px;margin:auto;background:#0d1117;border-radius:16px;overflow:hidden;border:1px solid #21262d">
      <div style="background:linear-gradient(135deg,#6366f1,#8b5cf6);padding:32px 32px 24px;text-align:center">
        <div style="display:inline-flex;align-items:center;gap:10px;margin-bottom:8px">
          <div style="width:36px;height:36px;background:rgba(255,255,255,0.15);border-radius:10px;display:flex;align-items:center;justify-content:center">
            <span style="color:#fff;font-size:18px">⚡</span>
          </div>
          <span style="color:#fff;font-size:22px;font-weight:800;letter-spacing:-0.5px">ProSmart</span>
        </div>
        <h1 style="color:#fff;font-size:20px;font-weight:700;margin:0">Bienvenue sur ProSmart !</h1>
        <p style="color:rgba(255,255,255,0.8);font-size:14px;margin:8px 0 0">Votre compte a été créé par l'administrateur</p>
      </div>

      <div style="padding:32px">
        <p style="color:#e6edf3;font-size:15px;margin:0 0 24px">Bonjour <strong>${firstName}</strong>,</p>
        <p style="color:#8b949e;font-size:14px;margin:0 0 24px">
          Votre compte a été créé. Voici vos identifiants de connexion :
        </p>

        <div style="background:#161b22;border:1px solid #30363d;border-radius:12px;padding:20px;margin-bottom:24px">
          <div style="margin-bottom:16px">
            <p style="color:#8b949e;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px">Adresse email</p>
            <p style="color:#e6edf3;font-size:15px;font-weight:600;margin:0;background:#0d1117;padding:10px 14px;border-radius:8px;border:1px solid #21262d">${loginEmail}</p>
          </div>
          <div>
            <p style="color:#8b949e;font-size:11px;font-weight:600;text-transform:uppercase;letter-spacing:0.08em;margin:0 0 6px">Mot de passe</p>
            <p style="color:#e6edf3;font-size:15px;font-weight:600;margin:0;background:#0d1117;padding:10px 14px;border-radius:8px;border:1px solid #21262d;letter-spacing:0.1em">${password}</p>
          </div>
        </div>

        <a href="${appUrl}/login" style="display:block;text-align:center;background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;text-decoration:none;padding:14px 24px;border-radius:10px;font-weight:700;font-size:15px;margin-bottom:24px">
          Se connecter à ProSmart →
        </a>

        <p style="color:#8b949e;font-size:12px;margin:0;text-align:center">
          Pensez à changer votre mot de passe après votre première connexion.
        </p>
      </div>

      <div style="padding:16px 32px;border-top:1px solid #21262d;text-align:center">
        <p style="color:#484f58;font-size:11px;margin:0">ProSmart · Plateforme de gestion de projets</p>
      </div>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `"ProSmart" <${process.env.SMTP_USER}>`,
      to: toEmail,
      subject: '🎉 Bienvenue sur ProSmart — vos identifiants de connexion',
      html,
    });
    console.log(`[Email] Email de bienvenue envoyé à ${toEmail}`);
  } catch (err) {
    console.error(`[Email] Échec envoi à ${toEmail}: ${err.message}`);
  }
};

module.exports = { sendWelcomeEmail };
