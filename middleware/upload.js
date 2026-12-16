const multer = require('multer');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 3 * 1024 * 1024, files: 1, fields: 20 } });
// Runs multer but turns its errors into req.uploadError so the form can re-render.
exports.single = field => (req, res, next) => upload.single(field)(req, res, err => {
  if (err) req.uploadError = err.code === 'LIMIT_FILE_SIZE' ? 'Image must be under 3 MB.' : 'Could not read the image upload.';
  next();
});
// Detects the real file type from its first bytes, ignoring the client-supplied name and MIME type.
exports.detectType = b => {
  if (b.length < 12) return null;
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'jpg';
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]))) return 'png';
  if (b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP') return 'webp';
  return null;
};
exports.saveImage = async file => {
  const ext = exports.detectType(file.buffer);
  if (!ext) return null;
  const name = crypto.randomBytes(12).toString('hex') + '.' + ext;
  await fs.promises.writeFile(path.join(__dirname, '..', 'public', 'uploads', name), file.buffer);
  return '/uploads/' + name;
};
exports.removeImage = url => { if (url && /^\/uploads\/[a-f0-9]+\.(jpg|png|webp)$/.test(url)) fs.unlink(path.join(__dirname, '..', 'public', url), () => {}); };
