const mongoose = require('mongoose');
const claimSchema = new mongoose.Schema({
  item: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
  claimant: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  answers: [{ question: String, answer: String }],
  proof: { type: String, maxlength: 500 },
  status: { type: String, enum: ['pending', 'under_review', 'approved', 'rejected', 'completed'], default: 'pending' },
  history: [{ status: String, by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }, note: String, at: { type: Date, default: Date.now } }],
  handoverAt: Date
}, { timestamps: true });
claimSchema.index({ item: 1, claimant: 1 }, { unique: true });
claimSchema.index({ status: 1 });
claimSchema.index({ claimant: 1, createdAt: -1 });
module.exports = mongoose.model('Claim', claimSchema);
