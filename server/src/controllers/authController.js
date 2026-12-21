const { validateSignupInput, validateLoginInput } = require('../utils/validators');
const { signupUser, loginUser, getUserById } = require('../services/authService');

async function signup(req, res, next) {
  try {
    const { isValid, errors, data } = validateSignupInput(req.body);
    if (!isValid) {
      return res.status(400).json({ message: errors[0], errors });
    }

    const result = await signupUser(data);
    return res.status(201).json(result);
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { isValid, errors, data } = validateLoginInput(req.body);
    if (!isValid) {
      return res.status(400).json({ message: errors[0], errors });
    }

    const result = await loginUser(data);
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

async function adminLogin(req, res, next) {
  try {
    const { isValid, errors, data } = validateLoginInput(req.body);
    if (!isValid) {
      return res.status(400).json({ message: errors[0], errors });
    }

    const result = await loginUser({ ...data, requireAdmin: true });
    return res.status(200).json(result);
  } catch (error) {
    return next(error);
  }
}

async function getMe(req, res, next) {
  try {
    const user = await getUserById(req.user.id);
    return res.status(200).json({ user });
  } catch (error) {
    return next(error);
  }
}

module.exports = { signup, login, adminLogin, getMe };
