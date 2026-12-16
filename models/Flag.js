const mongoose = require('mongoose');
const s = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason: { type: String, enum: ['fraud', 'inappropriate', 'spam', 'other'], required: true },
  details: { type: String, maxlength: 300 },
  status: { type: String, enum: ['open', 'dismissed', 'actioned'], default: 'open' },
  resolvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, { timestamps: true });
s.index({ item: 1, reporter: 1 }, { unique: true });
s.index({ status: 1, createdAt: -1 });
module.exports = mongoose.model('Flag', s);
