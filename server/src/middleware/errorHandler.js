/**
 * 统一错误处理中间件
 * 所有错误统一返回 { error: { code, message } } 格式
 */
function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const message = err.message || '服务器内部错误';

  res.status(statusCode).json({
    error: {
      code: err.code || 'INTERNAL_ERROR',
      message,
    },
  });
}

module.exports = errorHandler;
