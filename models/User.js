const mongoose = require('mongoose');
const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  institutionalId: { type: String, required: true, unique: true, trim: true },
  passwordHash: { type: String, required: true },
  role: { type: String, enum: ['student', 'faculty', 'security', 'admin'], default: 'student' },
  status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  department: { type: String, trim: true }, course: { type: String, trim: true },
  year: { type: Number, min: 1, max: 6 }, phone: { type: String, trim: true }
}, { timestamps: true });
userSchema.index({ role: 1, status: 1 });
module.exports = mongoose.model('User', userSchema);
