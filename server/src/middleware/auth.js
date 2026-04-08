const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'notepad-dev-secret';

/**
 * JWT 认证中间件
 * 从 Authorization: Bearer <token> 提取 token，验证后将 userId 注入 req.user
 */
function auth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const err = new Error('未提供认证令牌');
    err.statusCode = 401;
    err.code = 'UNAUTHORIZED';
    return next(err);
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = { userId: decoded.userId };
    next();
  } catch (err) {
    const error = new Error('无效或已过期的令牌');
    error.statusCode = 401;
    error.code = 'INVALID_TOKEN';
    next(error);
  }
}

module.exports = auth;
module.exports.JWT_SECRET = JWT_SECRET;
