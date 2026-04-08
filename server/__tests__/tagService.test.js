/**
 * tagService 集成测试
 * 使用内存 SQLite 数据库进行测试
 */
const Database = require('better-sqlite3');
const tagService = require('../src/services/tagService');
const noteService = require('../src/services/noteService');

let testDb;

beforeAll(() => {
  testDb = new Database(':memory:');
  testDb.pragma('journal_mode = WAL');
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

  testDb.prepare(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
  ).run('testuser', 'test@test.com', 'hash123');

  testDb.prepare(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
  ).run('otheruser', 'other@test.com', 'hash456');

  tagService._setDb(testDb);
  noteService._setDb(testDb);
});

afterAll(() => {
  tagService._resetDb();
  noteService._resetDb();
  testDb.close();
});

describe('tagService', () => {
  const userId = 1;
  const otherUserId = 2;

  describe('create', () => {
    test('应创建标签并返回新对象', () => {
      const tag = tagService.create(userId, '重要', '#ef4444');

      expect(tag).toBeDefined();
      expect(tag.id).toBe(1);
      expect(tag.name).toBe('重要');
      expect(tag.color).toBe('#ef4444');
      expect(tag.user_id).toBe(userId);
    });

    test('不指定颜色时应使用默认颜色', () => {
      const tag = tagService.create(userId, '待办');

      expect(tag.color).toBe('#6b7280');
    });

    test('重名应抛出 409 错误', () => {
      try {
        tagService.create(userId, '重要', '#00ff00');
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(409);
        expect(err.code).toBe('TAG_NAME_EXISTS');
      }
    });

    test('不同用户可以创建同名标签', () => {
      const tag = tagService.create(otherUserId, '重要', '#ff0000');
      expect(tag.name).toBe('重要');
      expect(tag.user_id).toBe(otherUserId);
    });
  });

  describe('list', () => {
    test('应返回当前用户所有标签', () => {
      tagService.create(userId, '学习', '#8b5cf6');

      const tags = tagService.list(userId);

      expect(tags).toHaveLength(3); // 重要 + 待办 + 学习
      expect(tags.every(t => t.user_id === userId)).toBe(true);
    });

    test('应数据隔离：只返回当前用户的标签', () => {
      const tags = tagService.list(otherUserId);
      expect(tags).toHaveLength(1); // 只有"重要"
    });
  });

  describe('update', () => {
    test('应更新标签名称和颜色', () => {
      const updated = tagService.update(userId, 2, { name: '已完成', color: '#22c55e' });

      expect(updated.id).toBe(2);
      expect(updated.name).toBe('已完成');
      expect(updated.color).toBe('#22c55e');
    });

    test('只更新名称不传颜色时应保留原色', () => {
      const updated = tagService.update(userId, 2, { name: '待办2' });

      expect(updated.name).toBe('待办2');
      expect(updated.color).toBe('#22c55e');
    });

    test('不存在的标签应抛出 404', () => {
      try {
        tagService.update(userId, 99999, { name: '不存在' });
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
        expect(err.code).toBe('TAG_NOT_FOUND');
      }
    });

    test('不应更新其他用户的标签', () => {
      try {
        tagService.update(otherUserId, 1, { name: '越权' });
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
      }
    });

    test('重命名为已有名称应抛出 409', () => {
      try {
        tagService.update(userId, 2, { name: '重要' });
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(409);
        expect(err.code).toBe('TAG_NAME_EXISTS');
      }
    });
  });

  describe('remove', () => {
    test('应删除标签', () => {
      const tag = tagService.create(userId, '待删除', '#ff00ff');
      const tagId = tag.id;

      tagService.remove(userId, tagId);

      const tags = tagService.list(userId);
      expect(tags.find(t => t.id === tagId)).toBeUndefined();
    });

    test('删除标签后 note_tags 关联应级联删除', () => {
      // 创建标签和记事
      const tag = tagService.create(userId, '级联测试', '#123456');
      const tagId = tag.id;

      const note = noteService.create(userId, { title: '标签测试记事' });
      const noteId = note.id;

      // 设置标签
      noteService.setTags(userId, noteId, [tagId]);

      // 验证标签已设置
      const noteBefore = noteService.getById(userId, noteId);
      expect(noteBefore.tags).toHaveLength(1);

      // 删除标签
      tagService.remove(userId, tagId);

      // 验证记事的标签关联已级联删除
      const noteAfter = noteService.getById(userId, noteId);
      expect(noteAfter.tags).toHaveLength(0);
    });

    test('不存在的标签应抛出 404', () => {
      try {
        tagService.remove(userId, 99999);
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
        expect(err.code).toBe('TAG_NOT_FOUND');
      }
    });

    test('不应删除其他用户的标签', () => {
      try {
        tagService.remove(userId, 3); // otherUserId 创建的标签 id
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
      }
    });
  });
});
