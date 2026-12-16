const mongoose = require('mongoose');
const s = new mongoose.Schema({
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, action: { type: String, required: true },
  entityType: String, entityId: mongoose.Schema.Types.ObjectId, meta: mongoose.Schema.Types.Mixed
}, { timestamps: true });
s.index({ entityType: 1, entityId: 1, createdAt: -1 });
module.exports = mongoose.model('ActivityLog', s);
