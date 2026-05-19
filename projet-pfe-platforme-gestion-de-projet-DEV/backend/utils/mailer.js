const nodemailer = require('nodemailer');
const { logToSheet } = require('./googleSheets');
const User = require('../models/User');

const createTransporter = () => {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS.replace(/\s/g, ''),
    },
    tls: { rejectUnauthorized: false },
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
  const appUrl = process.env.APP_URL || 'http://localhost:3004';
  const priorityColor = { Haute: '#ef4444', Moyenne: '#f59e0b', Basse: '#22c55e' }[data.priority] || '#6366f1';

  const html = `
    <div style="font-family:sans-serif;max-width:600px;margin:auto;background:#f9fafb;padding:24px;border-radius:12px">
      <div style="background:#6366f1;padding:16px 24px;border-radius:8px 8px 0 0;margin:-24px -24px 24px">
        <h2 style="color:#fff;margin:0;font-size:20px">📋 Nouvelle tâche assignée</h2>
      </div>
      <p>Bonjour <strong>${data.memberName}</strong>,</p>
      <p>Une nouvelle tâche vous a été assignée sur <strong>ProSmart</strong> :</p>
      <div style="background:#fff;border-left:4px solid #6366f1;padding:16px;border-radius:6px;margin:16px 0;box-shadow:0 1px 3px rgba(0,0,0,0.1)">
        <p style="margin:0 0 8px;font-weight:bold;font-size:16px;color:#1f2937">${data.taskTitle}</p>
        <span style="background:${priorityColor}20;color:${priorityColor};padding:3px 10px;border-radius:20px;font-size:12px;font-weight:bold">
          Priorité : ${data.priority || 'Normale'}
        </span>
        ${data.category ? `<span style="margin-left:8px;background:#6366f115;color:#6366f1;padding:3px 10px;border-radius:20px;font-size:12px">${data.category}</span>` : ''}
      </div>
      ${data.deadline ? `<p><strong>⏰ Deadline :</strong> ${new Date(data.deadline).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>` : ''}
      <p><strong>👤 Assigné par :</strong> ${data.assignedBy}</p>
      <p><strong>🕐 Date :</strong> ${new Date().toLocaleString('fr-FR')}</p>
      <div style="margin-top:24px;text-align:center">
        <a href="${appUrl}/tasks" style="display:inline-block;background:#6366f1;color:#fff;padding:12px 28px;border-radius:8px;text-decoration:none;font-weight:bold;font-size:14px">
          Voir mes tâches →
        </a>
      </div>
      <hr style="margin:24px 0;border:none;border-top:1px solid #e5e7eb"/>
      <p style="color:#9ca3af;font-size:12px;text-align:center">ProSmart — Plateforme de gestion de projets</p>
    </div>
  `;

  const subject = `[ProSmart] Nouvelle tâche assignée — ${data.taskTitle}`;

  // Priorité : Gmail de contact, sinon email de connexion
  const memberEmail = data.memberContactEmail || data.memberEmail;
  if (!memberEmail) return;

  console.log(`[Mail] 📨 Envoi au membre : ${memberEmail}`);
  await sendMail(memberEmail, subject, html, 'task_assigned');
};

module.exports = { mailDeclarationSubmitted, mailDeclarationReviewed, mailTaskAssigned };
