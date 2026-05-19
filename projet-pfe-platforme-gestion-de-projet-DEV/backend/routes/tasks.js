const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const {
  getTasks,
  getTasksKanban,
  getTask,
  createTask,
  updateTask,
  updateTaskStatus,
  deleteTask,
  getTaskStats,
  createDeclaration,
  reviewDeclaration
} = require('../controllers/taskController');
const Task = require('../models/Task');
const Comment = require('../models/Comment');
const { protect, authorize, requirePermission } = require('../middleware/auth');

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../uploads');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const unique = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `${unique}-${file.originalname.replace(/[^a-zA-Z0-9.\-_]/g, '_')}`);
  }
});
const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = /pdf|doc|docx|xls|xlsx|png|jpg|jpeg|gif|zip|txt|ppt|pptx/;
    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    if (allowed.test(ext)) cb(null, true);
    else cb(new Error('Type de fichier non autorisé'));
  }
});

router.get('/kanban', protect, getTasksKanban);
router.get('/stats/overview', protect, getTaskStats);
router.put('/:id/status', protect, updateTaskStatus);
router.put('/:id/progress', protect, async (req, res) => {
  try {
    const { progress } = req.body;
    const task = await require('../models/Task').findByIdAndUpdate(
      req.params.id,
      { progress: Math.min(100, Math.max(0, Number(progress) || 0)) },
      { new: true }
    ).populate('project', 'name shortCode').populate('assignee', 'firstName lastName initials');
    if (!task) return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    res.json({ success: true, data: task });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
// Upload a file attachment to a task
router.post('/:id/upload', protect, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'Aucun fichier fourni' });
    
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    
    // Check if file with same name already exists
    const existingAttachment = task.attachments.find(a => a.originalName === req.file.originalname);
    if (existingAttachment) {
      return res.status(400).json({ success: false, message: 'Ce fichier est déjà attaché à cette tâche' });
    }
    
    // Migrate legacy documents where attachments was stored as a Number (old schema)
    await Task.updateOne(
      { _id: req.params.id, attachments: { $not: { $type: 'array' } } },
      { $set: { attachments: [] } }
    );
    const attachment = {
      filename: req.file.filename,
      originalName: req.file.originalname,
      mimetype: req.file.mimetype,
      size: req.file.size,
      uploadedBy: req.user._id
    };
    const updatedTask = await Task.findByIdAndUpdate(
      req.params.id,
      { $push: { attachments: attachment } },
      { new: true }
    ).populate('project', 'name shortCode').populate('assignee', 'firstName lastName initials');
    if (!updatedTask) return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    res.json({ success: true, data: updatedTask });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// Delete an attachment
router.delete('/:id/attachments/:filename', protect, async (req, res) => {
  try {
    const task = await Task.findById(req.params.id);
    if (!task) return res.status(404).json({ success: false, message: 'Tâche non trouvée' });
    const attachment = task.attachments.find(a => a.filename === req.params.filename);
    if (!attachment) return res.status(404).json({ success: false, message: 'Fichier non trouvé' });
    // Delete file from disk
    const filePath = path.join(__dirname, '../uploads', req.params.filename);
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    await Task.findByIdAndUpdate(req.params.id, { $pull: { attachments: { filename: req.params.filename } } });
    res.json({ success: true, message: 'Fichier supprimé' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// --- COMMENTAIRES ---

// GET comments for a task
router.get('/:id/comments', protect, async (req, res) => {
  try {
    const comments = await Comment.find({ task: req.params.id })
      .populate('author', 'firstName lastName initials')
      .sort({ createdAt: 1 });
    res.json({ success: true, data: comments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST a new comment
router.post('/:id/comments', protect, async (req, res) => {
  try {
    const { text, mentions } = req.body;
    if (!text?.trim()) return res.status(400).json({ success: false, message: 'Commentaire vide' });
    const comment = await Comment.create({
      task: req.params.id,
      author: req.user._id,
      text: text.trim(),
      mentions: Array.isArray(mentions) ? mentions : []
    });
    const populated = await comment.populate('author', 'firstName lastName initials');
    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE a comment
router.delete('/:id/comments/:commentId', protect, async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Commentaire non trouvé' });
    if (
      comment.author.toString() !== req.user._id.toString() &&
      !['Administrateur', 'Chef projet'].includes(req.user.role)
    ) {
      return res.status(403).json({ success: false, message: 'Non autorisé' });
    }
    await comment.deleteOne();
    res.json({ success: true, message: 'Commentaire supprimé' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Create a declaration for a task
router.post('/:id/declaration', protect, createDeclaration);

// Review a declaration (accept/reject)
router.put('/:id/declaration/review', protect, reviewDeclaration);

router.route('/')
  .get(protect, getTasks)
  .post(protect, createTask);
router.route('/:id')
  .get(protect, getTask)
  .put(protect, updateTask)
  .delete(protect, deleteTask);

module.exports = router;
