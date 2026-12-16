const mongoose = require('mongoose');
const crypto = require('crypto');
const itemSchema = new mongoose.Schema({
  reportId: { type: String, unique: true, default: () => 'LL-' + crypto.randomBytes(3).toString('hex').toUpperCase() },
  type: { type: String, enum: ['lost', 'found'], required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  category: { type: String, required: true },
  description: { type: String, required: true, maxlength: 2000 },
  color: { type: String, trim: true, maxlength: 40 }, brand: { type: String, trim: true, maxlength: 40 },
  identifiers: { type: String, trim: true, maxlength: 500 }, // private: hidden from the public
  questions: [{ type: String, maxlength: 150 }], // verification questions set by the finder
  location: { type: String, required: true },
  dateEvent: { type: Date, required: true }, timeApprox: String,
  reward: { type: String, trim: true, maxlength: 100 },
  contactPref: { type: String, enum: ['in-app', 'email', 'phone'], default: 'in-app' },
  storage: { type: String, enum: ['finder', 'security', 'desk'] },
  image: String,
  qrToken: { type: String, unique: true, sparse: true, default: () => crypto.randomBytes(8).toString('hex') },
  renewedAt: Date,
  status: { type: String, enum: ['active', 'claimed', 'recovered', 'flagged', 'expired'], default: 'active' },
  reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true }
}, { timestamps: true });
itemSchema.index({ type: 1, status: 1, createdAt: -1 });
itemSchema.index({ category: 1, status: 1 });
itemSchema.index({ location: 1 });
itemSchema.index({ reporter: 1, createdAt: -1 });
module.exports = mongoose.model('Item', itemSchema);
