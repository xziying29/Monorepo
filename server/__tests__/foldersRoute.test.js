/**
 * 文件夹和标签路由集成测试
 * 测试 HTTP 请求/响应，包含认证和路由层
 */
const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');
const Database = require('better-sqlite3');

const JWT_SECRET = 'notepad-dev-secret';

let app;
let testDb;
let token;
let otherToken;
let userId;
let otherUserId;

beforeAll(() => {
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
  testDb.prepare(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
  ).run('otheruser', 'other@test.com', 'hash2');

  userId = 1;
  otherUserId = 2;
  token = jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
  otherToken = jwt.sign({ userId: otherUserId }, JWT_SECRET, { expiresIn: '7d' });

  // 注入测试数据库
  const folderService = require('../src/services/folderService');
  const tagService = require('../src/services/tagService');
  const noteService = require('../src/services/noteService');
  folderService._setDb(testDb);
  tagService._setDb(testDb);
  noteService._setDb(testDb);

  // 创建测试 Express app
  app = express();
  app.use(express.json());

  const foldersRoutes = require('../src/routes/folders');
  const tagsRoutes = require('../src/routes/tags');
  app.use('/api/folders', foldersRoutes);
  app.use('/api/tags', tagsRoutes);

  const errorHandler = require('../src/middleware/errorHandler');
  app.use(errorHandler);
});

afterAll(() => {
  const folderService = require('../src/services/folderService');
  const tagService = require('../src/services/tagService');
  const noteService = require('../src/services/noteService');
  folderService._resetDb();
  tagService._resetDb();
  noteService._resetDb();
  testDb.close();
});

describe('Folders Routes', () => {
  describe('POST /api/folders', () => {
    test('应创建文件夹并返回 201', async () => {
      const res = await request(app)
        .post('/api/folders')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '工作' });

      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      expect(res.body.name).toBe('工作');
    });

    test('重名创建应返回 409', async () => {
      const res = await request(app)
        .post('/api/folders')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '工作' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('FOLDER_NAME_EXISTS');
    });

    test('无 token 应返回 401', async () => {
      const res = await request(app)
        .post('/api/folders')
        .send({ name: '无token' });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/folders', () => {
    test('应返回文件夹列表', async () => {
      const res = await request(app)
        .get('/api/folders')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toBeInstanceOf(Array);
      expect(res.body.length).toBeGreaterThan(0);
    });

    test('应数据隔离', async () => {
      const res = await request(app)
        .get('/api/folders')
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(0);
    });
  });

  describe('PUT /api/folders/:id', () => {
    test('应重命名文件夹', async () => {
      const res = await request(app)
        .put('/api/folders/1')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '工作2' });

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('工作2');
    });

    test('不存在的文件夹应返回 404', async () => {
      const res = await request(app)
        .put('/api/folders/99999')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '不存在' });

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/folders/:id', () => {
    test('应删除文件夹', async () => {
      const res = await request(app)
        .delete('/api/folders/1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
    });

    test('删除不存在的文件夹应返回 404', async () => {
      const res = await request(app)
        .delete('/api/folders/99999')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });
});

describe('Tags Routes', () => {
  describe('POST /api/tags', () => {
    test('应创建标签并返回 201', async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '重要', color: '#ef4444' });

      expect(res.status).toBe(201);
      expect(res.body.id).toBeDefined();
      expect(res.body.name).toBe('重要');
      expect(res.body.color).toBe('#ef4444');
    });

    test('不传颜色应使用默认颜色', async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '待办' });

      expect(res.status).toBe(201);
      expect(res.body.color).toBe('#6b7280');
    });

    test('重名创建应返回 409', async () => {
      const res = await request(app)
        .post('/api/tags')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '重要' });

      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('TAG_NAME_EXISTS');
    });

    test('无 token 应返回 401', async () => {
      const res = await request(app)
        .post('/api/tags')
        .send({ name: '无token' });

      expect(res.status).toBe(401);
    });
  });

  describe('GET /api/tags', () => {
    test('应返回标签列表', async () => {
      const res = await request(app)
        .get('/api/tags')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
      expect(res.body).toBeInstanceOf(Array);
      expect(res.body.length).toBeGreaterThan(0);
    });

    test('应数据隔离', async () => {
      const res = await request(app)
        .get('/api/tags')
        .set('Authorization', `Bearer ${otherToken}`);

      expect(res.status).toBe(200);
      expect(res.body).toHaveLength(0);
    });
  });

  describe('PUT /api/tags/:id', () => {
    test('应更新标签', async () => {
      const res = await request(app)
        .put('/api/tags/1')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '重要事项', color: '#dc2626' });

      expect(res.status).toBe(200);
      expect(res.body.name).toBe('重要事项');
      expect(res.body.color).toBe('#dc2626');
    });

    test('不存在的标签应返回 404', async () => {
      const res = await request(app)
        .put('/api/tags/99999')
        .set('Authorization', `Bearer ${token}`)
        .send({ name: '不存在' });

      expect(res.status).toBe(404);
    });
  });

  describe('DELETE /api/tags/:id', () => {
    test('应删除标签', async () => {
      const res = await request(app)
        .delete('/api/tags/1')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(200);
    });

    test('删除不存在的标签应返回 404', async () => {
      const res = await request(app)
        .delete('/api/tags/99999')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(404);
    });
  });
});
