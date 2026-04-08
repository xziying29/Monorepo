const express = require('express');
const router = express.Router();
const authService = require('../services/authService');
const auth = require('../middleware/auth');

/**
 * POST /api/auth/register
 * 注册新用户
 */
router.post('/register', (req, res, next) => {
  try {
    const { username, email, password } = req.body;
    const result = authService.register(username, email, password);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/auth/login
 * 用户登录
 */
router.post('/login', (req, res, next) => {
  try {
    const { email, password } = req.body;
    const result = authService.login(email, password);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/auth/me
 * 获取当前用户信息（需要认证）
 */
router.get('/me', auth, (req, res, next) => {
  try {
    const user = authService.getMe(req.user.userId);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
