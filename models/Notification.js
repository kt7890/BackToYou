const mongoose = require('mongoose');
const s = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, required: true }, message: { type: String, required: true }, link: String,
  read: { type: Boolean, default: false },
  key: { type: String, unique: true, sparse: true } // prevents duplicate match alerts
}, { timestamps: true });
s.index({ user: 1, read: 1, createdAt: -1 });
module.exports = mongoose.model('Notification', s);
