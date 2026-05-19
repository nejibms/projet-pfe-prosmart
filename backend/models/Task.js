const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Le titre de la tâche est requis'],
    trim: true
  },
  description: {
    type: String,
    default: ''
  },
  status: {
    type: String,
    enum: ['todo', 'inprogress', 'blocked', 'done'],
    default: 'todo'
  },
  priority: {
    type: String,
    enum: ['Haute', 'Moyenne', 'Basse'],
    default: 'Moyenne'
  },
  category: {
    type: String,
    enum: ['Backlog', 'Feature', 'Bug', 'Test', 'Dev', 'Backend', 'Database', 'DevOps', 'Documentation'],
    default: 'Feature'
  },
  progress: {
    type: Number,
    default: 0,
    min: 0,
    max: 100
  },
  project: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Project',
    required: true
  },
  assignee: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  deadline: {
    type: Date
  },
  startDate: {
    type: Date,
    default: Date.now
  },
  duration: {
    type: Number,
    default: 1 // in days
  },
  dependencies: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Task'
  }],
  blockedBy: {
    type: String,
    default: ''
  },
  attachments: [{
    filename: String,
    originalName: String,
    mimetype: String,
    size: Number,
    uploadedAt: { type: Date, default: Date.now },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }],
  ganttColor: {
    type: String,
    enum: ['green', 'blue', 'yellow', 'purple', 'red', 'gray'],
    default: 'blue'
  },
  ganttStartOffset: {
    type: Number,
    default: 0 // days from project start
  },
  aiDurationEstimate: {
    type: Number,
    default: 0
  },
  aiSuggestions: [{
    name: String,
    score: Number,
    isOverloaded: Boolean
  }],
  overloadWarning: {
    type: Boolean,
    default: false
  },
  declaration: {
    type: String,
    default: ''
  },
  declarationStatus: {
    type: String,
    enum: ['none', 'pending', 'accepted', 'rejected'],
    default: 'none'
  },
  declaredBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  declaredAt: {
    type: Date
  },
  reviewedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  reviewedAt: {
    type: Date
  },
  reviewComment: {
    type: String,
    default: ''
  }
}, {
  timestamps: true
});

module.exports = mongoose.model('Task', taskSchema);
