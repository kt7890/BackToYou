// Usage: npm run make-user -- someone@college.edu admin   (roles: student, faculty, security, admin)
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('../models/User');
(async () => {
  const [email, role] = process.argv.slice(2);
  if (!email || !['student', 'faculty', 'security', 'admin'].includes(role)) { console.log('Usage: npm run make-user -- <email> <student|faculty|security|admin>'); process.exit(1); }
  await mongoose.connect(process.env.MONGODB_URI);
  const u = await User.findOneAndUpdate({ email: email.toLowerCase() }, { role }, { new: true });
  console.log(u ? `${u.email} is now ${u.role}` : 'No user with that email. Register first.');
  await mongoose.disconnect();
})();
