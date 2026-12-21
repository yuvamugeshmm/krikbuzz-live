function getAdminStatus(req, res) {
  return res.status(200).json({
    status: 'ok',
    message: 'Admin access granted.',
    role: req.user.role,
  });
}

module.exports = { getAdminStatus };
