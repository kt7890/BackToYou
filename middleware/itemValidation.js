const { body } = require('express-validator');
const { CATEGORIES, LOCATIONS } = require('../config/campus');
const opt = (f, max) => body(f).optional({ checkFalsy: true }).isString().trim().isLength({ max }).withMessage(`Keep this under ${max} characters.`);
exports.item = [
  body('title').isString().trim().isLength({ min: 3, max: 120 }).withMessage('Item name must be 3-120 characters.'),
  body('category').isIn(CATEGORIES).withMessage('Choose a category.'),
  body('description').isString().trim().isLength({ min: 10, max: 2000 }).withMessage('Describe the item in 10-2000 characters.'),
  body('location').isIn(LOCATIONS).withMessage('Choose a location.'),
  body('dateEvent').isISO8601().withMessage('Enter a valid date.').custom(v => new Date(v) <= new Date()).withMessage('The date cannot be in the future.'),
  body('timeApprox').optional({ checkFalsy: true }).matches(/^\d{2}:\d{2}$/).withMessage('Enter a valid time.'),
  opt('color', 40), opt('brand', 40), opt('identifiers', 500), opt('reward', 100), opt('questions', 800),
  body('contactPref').optional({ checkFalsy: true }).isIn(['in-app', 'email', 'phone']).withMessage('Choose a contact preference.'),
  body('storage').optional({ checkFalsy: true }).isIn(['finder', 'security', 'desk']).withMessage('Choose where the item is now.')
];
