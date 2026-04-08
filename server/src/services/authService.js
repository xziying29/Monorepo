const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('../db/init');

const JWT_SECRET = process.env.JWT_SECRET || 'notepad-dev-secret';
const JWT_EXPIRES_IN = '7d';

/**
 * 注册新用户
 * @param {string} username
 * @param {string} email
 * @param {string} password
 * @returns {{ token: string, user: object }}
 */
function register(username, email, password) {
  // 输入校验
  if (!username || !email || !password) {
    const err = new Error('用户名、邮箱和密码不能为空');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  if (password.length < 6) {
    const err = new Error('密码长度不能少于 6 位');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  // 检查邮箱是否已存在
  const existingUser = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (existingUser) {
    const err = new Error('该邮箱已被注册');
    err.statusCode = 409;
    err.code = 'EMAIL_EXISTS';
    throw err;
  }

  // 检查用户名是否已存在
  const existingUsername = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existingUsername) {
    const err = new Error('该用户名已被使用');
    err.statusCode = 409;
    err.code = 'USERNAME_EXISTS';
    throw err;
  }

  // 哈希密码并插入用户
  const passwordHash = bcrypt.hashSync(password, 10);
  const result = db.prepare(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
  ).run(username, email, passwordHash);

  // 生成 JWT
  const token = jwt.sign({ userId: result.lastInsertRowid }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });

  return {
    token,
    user: {
      id: result.lastInsertRowid,
      username,
      email,
    },
  };
}

/**
 * 用户登录
 * @param {string} email
 * @param {string} password
 * @returns {{ token: string, user: object }}
 */
function login(email, password) {
  if (!email || !password) {
    const err = new Error('邮箱和密码不能为空');
    err.statusCode = 400;
    err.code = 'VALIDATION_ERROR';
    throw err;
  }

  // 查找用户
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user) {
    const err = new Error('邮箱或密码错误');
    err.statusCode = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  // 验证密码
  const isMatch = bcrypt.compareSync(password, user.password_hash);
  if (!isMatch) {
    const err = new Error('邮箱或密码错误');
    err.statusCode = 401;
    err.code = 'INVALID_CREDENTIALS';
    throw err;
  }

  // 生成 JWT
  const token = jwt.sign({ userId: user.id }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });

  return {
    token,
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
    },
  };
}

/**
 * 获取当前用户信息
 * @param {number} userId
 * @returns {{ id: number, username: string, email: string, created_at: string }}
 */
function getMe(userId) {
  const user = db.prepare(
    'SELECT id, username, email, created_at FROM users WHERE id = ?'
  ).get(userId);

  if (!user) {
    const err = new Error('用户不存在');
    err.statusCode = 404;
    err.code = 'USER_NOT_FOUND';
    throw err;
  }

  return user;
}

module.exports = { register, login, getMe };
