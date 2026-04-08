/**
 * 记事路由集成测试
 * 测试 HTTP 请求/响应，包含认证和路由层
 */
const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');

const JWT_SECRET = 'notepad-dev-secret';

// 创建测试 app
let app;
let testDb;
let token;
let userId;

beforeAll(() => {
  // 创建内存数据库
  testDb = new Database(':memory:');
  testDb.pragma('foreign_keys = ON');

  testDb.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, name)
    );
    CREATE TABLE notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      folder_id INTEGER REFERENCES folders(id) ON DELETE SET NULL,
      title TEXT NOT NULL DEFAULT '无标题',
      content TEXT DEFAULT '',
      is_pinned INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      name TEXT NOT NULL,
      color TEXT DEFAULT '#6b7280',
      UNIQUE(user_id, name)
    );
    CREATE TABLE note_tags (
      note_id INTEGER NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
      tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (note_id, tag_id)
    );
  `);

  // 插入测试用户
  testDb.prepare(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
  ).run('routeuser', 'route@test.com', 'hash');
  userId = 1;

  // 生成 JWT
  token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });

  // 注入测试数据库到 noteService
  const noteService = require('../src/services/noteService');
  noteService._setDb(testDb);

  // 创建测试 Express app
  app = express();
  app.use(express.json());

  // 简单的 auth 中间件（复用生产逻辑）
  const auth = require('../src/middleware/auth');
  app.use((req, res, next) => {
    // 注入 JWT_SECRET（已在 auth 模块中使用默认值）
    next();
  });

  // 挂载 notes 路由
  const notesRoutes = require('../src/routes/notes');
  app.use('/api/notes', notesRoutes);

  // 错误处理
  const errorHandler = require('../src/middleware/errorHandler');
  app.use(errorHandler);
});

afterAll(() => {
  const noteService = require('../src/services/noteService');
  noteService._resetDb();
  testDb.close();
});

describe('Notes Routes', () => {
  describe('POST /api/notes', () => {
    test('应创建新记事并返回 201', async () => {
      const res = await request(app)
        .post('/api/notes')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '测试记事', content: '# Hello' });

      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      expect(res.body.title).toBe('测试记事');
      expect(res.body.content).toBe('# Hello');
    });

    test('无 token 应返回 401', async () => {
      const res = await request(app)
        .post('/api/notes')
        .send({ title: '无token记事' });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/notes', () => {
    test('应返回记事列表', async () => {
      const res = await request(app)
        .get('/api/notes')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toBeInstanceOf(Array);
      expect(res.body.total).toBeDefined();
      expect(res.body.page).toBeDefined();
      expect(res.body.limit).toBeDefined();
    });

    test('应支持搜索参数', async () => {
      const res = await request(app)
        .get('/api/notes?search=Hello')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data.length).toBeGreaterThan(0);
    });

    test('应支持分页参数', async () => {
      const res = await request(app)
        .get('/api/notes?page=1&limit=1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.limit).toBe(1);
    });

    test('无 token 应返回 401', async () => {
      const res = await request(app)
        .get('/api/notes');

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/notes/:id', () => {
    test('应返回指定记事', async () => {
      const res = await request(app)
        .get('/api/notes/1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(1);
      expect(res.body.tags).toBeDefined();
    });

    test('不存在的记事应返回 404', async () => {
      const res = await request(app)
        .get('/api/notes/99999')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe('NOTE_NOT_FOUND');
    });
  });

  describe('PUT /api/notes/:id', () => {
    test('应更新记事', async () => {
      const res = await request(app)
        .put('/api/notes/1')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '更新后的标题', is_pinned: 1 });

      expect(res.status).toBe(200);
      expect(res.body.title).toBe('更新后的标题');
      expect(res.body.is_pinned).toBe(1);
    });

    test('不存在的记事应返回 404', async () => {
      const res = await request(app)
        .put('/api/notes/99999')
        .set('Authorization', `Bearer ${token}`)
        .send({ title: '不存在' });

      expect(res.status).toBe(404);
    });
  });

  describe('PUT /api/notes/:id/tags', () => {
    test('应设置记事标签', async () => {
      // 创建标签
      testDb.prepare(
        'INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)'
      ).run(userId, '重要', '#ef4444');

      const res = await request(app)
        .put('/api/notes/1/tags')
        .set('Authorization', `Bearer ${token}`)
        .send({ tagIds: [1] });

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(1);
      expect(res.body[0].name).toBe('重要');
    });
  });

  describe('DELETE /api/notes/:id', () => {
    test('应删除记事', async () => {
      const res = await request(app)
        .delete('/api/notes/1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
    });

    test('删除不存在的记事应返回 404', async () => {
      const res = await request(app)
        .delete('/api/notes/99999')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });
});
