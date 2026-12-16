exports.notFound = (req, res) => res.status(404).render('errors/error', { title: 'Page not found', code: 404, message: 'That page does not exist or has moved.' });
exports.handler = (err, req, res, next) => {
  if (err.status === 403) return res.status(403).render('errors/error', { title: 'Not allowed', code: 403, message: 'You do not have permission to do that, or your form expired. Go back and try again.' });
  console.error(err);
  res.status(500).render('errors/error', { title: 'Something went wrong', code: 500, message: 'We hit a problem loading this page. Try again in a moment.' });
};
