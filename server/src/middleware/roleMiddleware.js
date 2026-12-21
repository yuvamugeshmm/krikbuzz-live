const AppError = require('../utils/AppError');

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError('Forbidden: you do not have permission to access this resource.', 403));
    }

    return next();
  };
}

module.exports = { requireRole };
