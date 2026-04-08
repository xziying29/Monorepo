const express = require('express');
const cors = require('cors');
const errorHandler = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth');
const notesRoutes = require('./routes/notes');

const app = express();

// 中间件
app.use(cors());
app.use(express.json());

// 健康检查
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// 认证路由
app.use('/api/auth', authRoutes);

// 记事路由
app.use('/api/notes', notesRoutes);

// 路由挂载点（后续 chunk 添加）

// 错误处理中间件（必须放在最后）
app.use(errorHandler);

module.exports = app;
