const { body } = require('express-validator');
const str = (f, min, max, label) => body(f).isString().withMessage(label + ' is required.').trim()
  .isLength({ min, max }).withMessage(`${label} must be ${min}-${max} characters.`);
exports.register = [
  str('name', 2, 80, 'Full name'),
  body('email').isString().trim().toLowerCase().isEmail().withMessage('Enter a valid college email.'),
  str('institutionalId', 3, 30, 'Student/faculty ID').matches(/^[A-Za-z0-9\-\/]+$/).withMessage('ID can use letters, numbers, - and /.'),
  str('department', 2, 80, 'Department'), str('course', 2, 80, 'Course'),
  body('year').isInt({ min: 1, max: 6 }).withMessage('Choose your academic year.'),
  body('phone').optional({ checkFalsy: true }).matches(/^[0-9+\-\s]{7,15}$/).withMessage('Enter a valid phone number.'),
  body('password').isString().isLength({ min: 8, max: 72 }).withMessage('Password must be 8-72 characters.')
    .matches(/[A-Za-z]/).withMessage('Password needs a letter.').matches(/\d/).withMessage('Password needs a number.'),
  body('confirm').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match.')
];
exports.login = [
  body('email').isString().trim().toLowerCase().notEmpty().withMessage('Enter your email.'),
  body('password').isString().notEmpty().withMessage('Enter your password.')
];
exports.profile = [
  str('name', 2, 80, 'Full name'), str('department', 2, 80, 'Department'), str('course', 2, 80, 'Course'),
  body('year').isInt({ min: 1, max: 6 }).withMessage('Choose your academic year.'),
  body('phone').optional({ checkFalsy: true }).matches(/^[0-9+\-\s]{7,15}$/).withMessage('Enter a valid phone number.')
];
exports.password = [
  body('current').isString().notEmpty().withMessage('Enter your current password.'),
  body('password').isString().isLength({ min: 8, max: 72 }).withMessage('Password must be 8-72 characters.').matches(/[A-Za-z]/).withMessage('Password needs a letter.').matches(/\d/).withMessage('Password needs a number.'),
  body('confirm').custom((v, { req }) => v === req.body.password).withMessage('Passwords do not match.')
];
