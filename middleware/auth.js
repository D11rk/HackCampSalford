// Must be logged in
function requireLogin(req, res, next) {
  if (!req.session.user) return res.redirect('/login');
  next();
}

// Must be logged in AND have the given role
function requireRole(role) {
  return (req, res, next) => {
    if (!req.session.user) return res.redirect('/login');
    if (req.session.user.role !== role) return res.status(403).render('403', { title: 'Forbidden' });
    next();
  };
}

module.exports = { requireLogin, requireRole };
