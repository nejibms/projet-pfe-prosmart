const nodemailer = require('nodemailer');
const { logToSheet } = require('./googleSheets');
const User = require('../models/User');

const createTransporter = () => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
};

const sendMail = async (to, subject, html, event = 'email') => {
  const transporter = createTransporter();
  if (!transporter) {
    console.warn('[Mail] ⚠️ SMTP non configuré (SMTP_USER / SMTP_PASS manquants)');
    await logToSheet(event, to, subject, 'non configuré');
    return;
  }
  try {
    await transporter.sendMail({
      from: `"ProSmart" <${process.env.SMTP_USER}>`,
      to,
      subject,
      html,
    });
    console.log(`[Mail] ✅ Email envoyé à ${to}`);
    await logToSheet(event, to, subject, 'envoyé');
  } catch (err) {
    console.warn(`[Mail] ⚠️ Échec envoi email: ${err.message}`);
    await logToSheet(event, to, subject, `erreur: ${err.message}`);
  }
};

// ── Événement 1: Membre soumet une déclaration → email à l'admin ──────────────
const mailDeclarationSubmitted = async (data) => {
  const appUrl = process.env.APP_URL || 'http://localhost:3004';

  // Toujours envoyer à ADMIN_EMAIL (Gmail réel de l'admin)
  const adminEmails = new Set();
  if (process.env.ADMIN_EMAIL) adminEmails.add(process.env.ADMIN_EMAIL);

  // Ajouter aussi les contactEmail des admins en DB (si configurés)
  try {
    const admins = await User.find({ role: 'Administrateur' }, 'contactEmail').lean();
    admins.forEach(a => { if (a.contactEmail) adminEmails.add(a.contactEmail); });
  } catch (err) {
    console.warn('[Mail] ⚠️ Impossible de récupérer les admins:', err.message);
  }

  if (adminEmails.size === 0) return;

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;background:#f9fafb;padding:24px;border-radius:12px">
      <h2 style="color:#6366f1">Nouvelle déclaration d'incapacité</h2>
      <p>Le membre <strong>${data.memberName}</strong> a soumis une déclaration pour la tâche :</p>
      <div style="background:#fff;border-left:4px solid #6366f1;padding:12px 16px;border-radius:6px;margin:16px 0">
        <p style="margin:0;font-weight:bold">${data.taskTitle}</p>
      </div>
      <p><strong>Raison :</strong> ${data.reason}</p>
      <p><strong>Email membre :</strong> ${data.memberEmail}</p>
      <p><strong>Date :</strong> ${new Date().toLocaleString('fr-FR')}</p>
      <a href="${appUrl}/tasks" style="display:inline-block;margin-top:16px;background:#6366f1;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none">
        Voir les tâches →
      </a>
    </div>
  `;

  for (const email of adminEmails) {
    await sendMail(email, `[ProSmart] Déclaration d'incapacité — ${data.taskTitle}`, html, 'declaration_submitted');
  }
};

// ── Événement 2: Admin répond à la déclaration → email au membre ──────────────
const mailDeclarationReviewed = async (data) => {
  const memberEmail = data.memberContactEmail || data.memberEmail;
  if (!memberEmail) return;
  const appUrl = process.env.APP_URL || 'http://localhost:3004';
  const accepted = data.status === 'accepted';
  const color = accepted ? '#22c55e' : '#ef4444';
  const label = accepted ? 'Acceptée' : 'Refusée';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;background:#f9fafb;padding:24px;border-radius:12px">
      <h2 style="color:${color}">Déclaration ${label}</h2>
      <p>Votre déclaration pour la tâche <strong>${data.taskTitle}</strong> a été <strong>${accepted ? 'acceptée' : 'refusée'}</strong>.</p>
      ${data.reviewComment ? `<div style="background:#fff;border-left:4px solid ${color};padding:12px 16px;border-radius:6px;margin:16px 0"><p style="margin:0"><strong>Commentaire :</strong> ${data.reviewComment}</p></div>` : ''}
      <p><strong>Répondu par :</strong> ${data.reviewedBy}</p>
      <p><strong>Date :</strong> ${new Date().toLocaleString('fr-FR')}</p>
      <a href="${appUrl}/tasks" style="display:inline-block;margin-top:16px;background:${color};color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none">
        Voir mes tâches →
      </a>
    </div>
  `;
  await sendMail(memberEmail, `[ProSmart] Déclaration ${accepted ? 'acceptée' : 'refusée'} — ${data.taskTitle}`, html, 'declaration_reviewed');
};

// ── Événement 3: Nouvelle tâche assignée → email au membre ────────────────────
const mailTaskAssigned = async (data) => {
  const memberEmail = data.memberContactEmail || data.memberEmail;
  if (!memberEmail) return;
  const appUrl = process.env.APP_URL || 'http://localhost:3004';
  const priorityColor = { high: '#ef4444', medium: '#f59e0b', low: '#22c55e' }[data.priority] || '#6366f1';
  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;background:#f9fafb;padding:24px;border-radius:12px">
      <h2 style="color:#6366f1">Nouvelle tâche assignée</h2>
      <p>Bonjour <strong>${data.memberName}</strong>, une nouvelle tâche vous a été assignée :</p>
      <div style="background:#fff;border-left:4px solid #6366f1;padding:12px 16px;border-radius:6px;margin:16px 0">
        <p style="margin:0 0 6px;font-weight:bold;font-size:16px">${data.taskTitle}</p>
        <span style="background:${priorityColor}20;color:${priorityColor};padding:2px 8px;border-radius:4px;font-size:12px;font-weight:bold">
          ${(data.priority || 'normal').toUpperCase()}
        </span>
        ${data.category ? `<span style="margin-left:6px;background:#6366f120;color:#6366f1;padding:2px 8px;border-radius:4px;font-size:12px">${data.category}</span>` : ''}
      </div>
      ${data.deadline ? `<p><strong>Deadline :</strong> ${new Date(data.deadline).toLocaleDateString('fr-FR')}</p>` : ''}
      <p><strong>Assigné par :</strong> ${data.assignedBy}</p>
      <p><strong>Date :</strong> ${new Date().toLocaleString('fr-FR')}</p>
      <a href="${appUrl}/tasks" style="display:inline-block;margin-top:16px;background:#6366f1;color:#fff;padding:10px 20px;border-radius:8px;text-decoration:none">
        Voir la tâche →
      </a>
    </div>
  `;
  await sendMail(memberEmail, `[ProSmart] Nouvelle tâche — ${data.taskTitle}`, html, 'task_assigned');
};

module.exports = { mailDeclarationSubmitted, mailDeclarationReviewed, mailTaskAssigned };
