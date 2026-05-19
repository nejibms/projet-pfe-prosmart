const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Le nom du projet est requis'],
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  shortCode: {
    type: String,
    uppercase: true,
    required: true
  },
  status: {
    type: String,
    enum: ['En cours', 'Planifié', 'En retard', 'Terminé', 'Suspendu'],
    default: 'Planifié'
  },
  priority: {
    type: String,
    enum: ['Haute', 'Moyenne', 'Basse'],
    default: 'Moyenne'
  },
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  budget: {
    type: Number,
    default: 0
  },
  deadline: {
    type: Date,
    required: [true, 'La deadline est requise']
  },
  startDate: {
    type: Date,
    default: Date.now
  },
  manager: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  members: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  color: {
    type: String,
    default: '#6EE7B7'
  },
  completedTasks: {
    type: Number,
    default: 0
  },
  totalTasks: {
    type: Number,
    default: 0
  },
  aiRiskScore: {
    type: Number,
    default: 0
  },
  aiDelayProbability: {
    type: String,
    default: '0%'
  },
  aiAlerts: [{
    type: String
  }]
  
}, {
  timestamps: true
});

// Auto-generate short code from name
projectSchema.pre('validate', function(next) {
  if (!this.shortCode && this.name) {
    this.shortCode = this.name
      .split(' ')
      .map(w => w.charAt(0))
      .join('')
      .toUpperCase()
      .substring(0, 3);
  }
  next();
});

module.exports = mongoose.model('Project', projectSchema);
