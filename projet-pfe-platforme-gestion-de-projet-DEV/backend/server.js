const dns = require('dns');
dns.setServers(['8.8.8.8', '8.8.4.4']); // Force Google DNS for Atlas SRV
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const ensureDemoUsers = require('./seed/ensureDemoUsers');
require('dotenv').config();

// Connect to database
connectDB().then(async () => {
  // One-time migration: convert legacy attachments Number field to Array
  try {
    const Task = require('./models/Task');
    const result = await Task.updateMany(
      { attachments: { $not: { $type: 'array' } } },
      { $set: { attachments: [] } }
    );
    if (result.modifiedCount > 0) {
      console.log(`Migration: ${result.modifiedCount} tâches migrées (attachments: Number → Array)`);
    }
  } catch (e) {
    console.warn('Migration attachments ignorée:', e.message);
  }

  // Seed default roles
  try {
    const Role = require('./models/Role');
    const { ALL_PERMISSIONS, DEFAULT_ROLE_PERMISSIONS } = require('./utils/permissions');
    const defaultRoleColors = {
      'Administrateur': '#F87171', 'Chef projet': '#6EE7B7', 'Direction': '#A855F7',
      'Membre': '#8B949E',
      'Développeur': '#60A5FA', 'Designer': '#F472B6', 'Data Engineer': '#FBB924', 'DevOps': '#34D399'
    };
    for (const [name, permissions] of Object.entries(DEFAULT_ROLE_PERMISSIONS)) {
      await Role.findOneAndUpdate(
        { name },
        { name, permissions, color: defaultRoleColors[name] || '#6EE7B7', isDefault: true, description: `Rôle ${name} — ${permissions.length} permissions` },
        { upsert: true, new: true }
      );
    }
    console.log('✅ Rôles par défaut synchronisés');
  } catch (e) {
    console.warn('Seed rôles ignoré:', e.message);
  }

  // Load SMTP settings from DB into process.env (DB overrides .env)
  try {
    const Settings = require('./models/Settings');
    const keys = ['SMTP_USER', 'SMTP_PASS', 'ADMIN_EMAIL', 'GOOGLE_SHEET_ID'];
    const docs = await Settings.find({ key: { $in: keys } }).lean();
    docs.forEach(d => {
      if (d.value) process.env[d.key] = d.value;
    });
    if (docs.length > 0) console.log('✅ Paramètres SMTP chargés depuis la DB');
  } catch (e) {
    console.warn('Chargement settings DB ignoré:', e.message);
  }
});
ensureDemoUsers().catch((err) => {
  console.warn('Initialisation comptes demo ignoree:', err.message);
});

const path = require('path');
const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/projects', require('./routes/projects'));
app.use('/api/tasks', require('./routes/tasks'));
app.use('/api/teams', require('./routes/teams'));
app.use('/api/roles', require('./routes/roles'));
app.use('/api/dashboard', require('./routes/dashboard'));
app.use('/api/analytics', require('./routes/analytics'));
app.use('/api/ai', require('./routes/ai'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/settings', require('./routes/settings'));

// Health check
app.get('/api/health', (req, res) => {
  res.json({ success: true, message: 'ProSmart API en ligne', timestamp: new Date() });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ success: false, message: 'Erreur serveur interne' });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`🚀 ProSmart API démarrée sur le port ${PORT}`);
  console.log(`📡 API disponible sur http://localhost:${PORT}/api`);
});
