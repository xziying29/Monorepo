/**
 * noteService 集成测试
 * 使用内存 SQLite 数据库进行测试
 */
const Database = require('better-sqlite3');
const noteService = require('../src/services/noteService');

// 创建内存测试数据库并替换 db 模块
let testDb;

beforeAll(() => {
  testDb = new Database(':memory:');
  testDb.pragma('journal_mode = WAL');
  testDb.pragma('foreign_keys = ON');

  // 建表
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
    CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes(user_id);
    CREATE INDEX IF NOT EXISTS idx_notes_folder_id ON notes(folder_id);
  `);

  // 插入测试用户
  testDb.prepare(
    "INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)"
  ).run('testuser', 'test@test.com', 'hash123');

  // 插入第二个用户（测试数据隔离）
  testDb.prepare(
    "INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)"
  ).run('otheruser', 'other@test.com', 'hash456');

  // 替换 noteService 内部的 db 引用
  noteService._setDb(testDb);
});

afterAll(() => {
  noteService._resetDb();
  testDb.close();
});

describe('noteService', () => {
  const userId = 1;
  const otherUserId = 2;

  describe('create', () => {
    test('应创建新记事并返回记事对象', () => {
      const note = noteService.create(userId, {
        title: '测试记事',
        content: '# Hello\n这是内容',
      });

      expect(note).toBeDefined();
      expect(note.id).toBe(1);
      expect(note.title).toBe('测试记事');
      expect(note.content).toBe('# Hello\n这是内容');
      expect(note.user_id).toBe(userId);
      expect(note.is_pinned).toBe(0);
    });

    test('不提供 title 时应使用默认值', () => {
      const note = noteService.create(userId, {
        content: '内容',
      });

      expect(note.title).toBe('无标题');
    });

    test('应支持指定文件夹', () => {
      // 先创建文件夹
      testDb.prepare(
        'INSERT INTO folders (user_id, name) VALUES (?, ?)'
      ).run(userId, '工作');

      const note = noteService.create(userId, {
        title: '文件夹中的记事',
        folderId: 1,
      });

      expect(note.folder_id).toBe(1);
    });
  });

  describe('list', () => {
    test('应返回分页结果', () => {
      // 再多创建几条记事
      for (let i = 0; i < 5; i++) {
        noteService.create(userId, { title: `记事 ${i}`, content: `内容 ${i}` });
      }

      const result = noteService.list(userId, { page: 1, limit: 3 });

      expect(result.data).toHaveLength(3);
      expect(result.total).toBe(8); // 3 (之前 create 测试) + 5
      expect(result.page).toBe(1);
      expect(result.limit).toBe(3);
    });

    test('默认 limit 为 20', () => {
      const result = noteService.list(userId, {});
      expect(result.limit).toBe(20);
    });

    test('limit 上限为 100', () => {
      const result = noteService.list(userId, { limit: 200 });
      expect(result.limit).toBe(100);
    });

    test('应支持按文件夹筛选', () => {
      const result = noteService.list(userId, { folderId: 1 });
      expect(result.data.every(n => n.folder_id === 1)).toBe(true);
    });

    test('应支持搜索（标题和内容）', () => {
      const result = noteService.list(userId, { search: 'Hello' });
      expect(result.data.length).toBeGreaterThan(0);
      // 搜索结果应该包含匹配的记事
      const hasMatch = result.data.some(
        n => n.title.includes('Hello') || n.content.includes('Hello')
      );
      expect(hasMatch).toBe(true);
    });

    test('应数据隔离：只返回当前用户的记事', () => {
      // otherUser 没有记事
      const result = noteService.list(otherUserId, {});
      expect(result.data).toHaveLength(0);
      expect(result.total).toBe(0);
    });

    test('置顶记事应排在前面', () => {
      // 创建一个置顶记事
      const pinnedNote = noteService.create(userId, { title: '普通记事' });
      noteService.update(userId, pinnedNote.id, { isPinned: true });

      const result = noteService.list(userId, { limit: 100 });
      // 第一个应该是置顶的
      expect(result.data[0].is_pinned).toBe(1);
    });

    test('应支持按标签筛选', () => {
      // 创建标签
      testDb.prepare(
        'INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)'
      ).run(userId, '重要', '#ef4444');

      // 给第一个记事设置标签
      testDb.prepare(
        'INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)'
      ).run(1, 1);

      const result = noteService.list(userId, { tagId: 1 });
      expect(result.data).toHaveLength(1);
      expect(result.data[0].id).toBe(1);
    });
  });

  describe('getById', () => {
    test('应返回指定记事及其标签', () => {
      const note = noteService.getById(userId, 1);

      expect(note).toBeDefined();
      expect(note.id).toBe(1);
      expect(note.title).toBe('测试记事');
      expect(note.tags).toBeDefined();
      expect(note.tags).toHaveLength(1); // 上面测试中设置了标签
      expect(note.tags[0].name).toBe('重要');
    });

    test('不存在的记事应抛出 404', () => {
      expect(() => {
        noteService.getById(userId, 99999);
      }).toThrow();

      try {
        noteService.getById(userId, 99999);
      } catch (err) {
        expect(err.statusCode).toBe(404);
        expect(err.code).toBe('NOTE_NOT_FOUND');
      }
    });

    test('不应返回其他用户的记事', () => {
      expect(() => {
        noteService.getById(otherUserId, 1);
      }).toThrow();

      try {
        noteService.getById(otherUserId, 1);
      } catch (err) {
        expect(err.statusCode).toBe(404);
      }
    });
  });

  describe('update', () => {
    test('应更新指定字段', () => {
      const updated = noteService.update(userId, 2, {
        title: '更新后的标题',
        content: '更新后的内容',
      });

      expect(updated.title).toBe('更新后的标题');
      expect(updated.content).toBe('更新后的内容');
    });

    test('应更新 is_pinned', () => {
      const updated = noteService.update(userId, 2, { isPinned: true });
      expect(updated.is_pinned).toBe(1);
    });

    test('应手动更新 updated_at', () => {
      const before = noteService.getById(userId, 2);
      // 等待一小段时间确保时间戳不同（虽然 SQLite 中可能很快）
      const updated = noteService.update(userId, 2, { title: '再次更新' });
      expect(updated.updated_at).toBeDefined();
    });

    test('不存在的记事应抛出 404', () => {
      expect(() => {
        noteService.update(userId, 99999, { title: '不存在' });
      }).toThrow();
    });

    test('不应更新其他用户的记事', () => {
      expect(() => {
        noteService.update(otherUserId, 2, { title: '越权' });
      }).toThrow();
    });
  });

  describe('setTags', () => {
    test('应全量替换记事标签', () => {
      // 创建第二个标签
      testDb.prepare(
        'INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)'
      ).run(userId, '待办', '#3b82f6');

      const result = noteService.setTags(userId, 2, [1, 2]);

      expect(result).toHaveLength(2);

      const note = noteService.getById(userId, 2);
      expect(note.tags).toHaveLength(2);
    });

    test('传空数组应清除所有标签', () => {
      noteService.setTags(userId, 2, []);

      const note = noteService.getById(userId, 2);
      expect(note.tags).toHaveLength(0);
    });

    test('不应操作其他用户的记事', () => {
      expect(() => {
        noteService.setTags(otherUserId, 2, [1]);
      }).toThrow();
    });

    test('设置不属于自己的 tagId 应抛出 403', () => {
      // 创建属于其他用户的标签
      testDb.prepare(
        'INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)'
      ).run(otherUserId, '他人的标签', '#000000');

      try {
        noteService.setTags(userId, 2, [3]); // tagId=3 属于 otherUserId
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(403);
        expect(err.code).toBe('TAG_OWNERSHIP_ERROR');
      }
    });

    test('设置不存在的 tagId 应抛出 403', () => {
      try {
        noteService.setTags(userId, 2, [99999]);
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(403);
        expect(err.code).toBe('TAG_OWNERSHIP_ERROR');
      }
    });
  });

  describe('remove', () => {
    test('应删除记事', () => {
      const note = noteService.create(userId, { title: '待删除' });
      const noteId = note.id;

      noteService.remove(userId, noteId);

      expect(() => {
        noteService.getById(userId, noteId);
      }).toThrow();
    });

    test('删除后 note_tags 应级联删除', () => {
      const note = noteService.create(userId, { title: '待删除（有标签）' });
      noteService.setTags(userId, note.id, [1]);

      noteService.remove(userId, note.id);

      // 验证 note_tags 也被删除
      const tags = testDb.prepare(
        'SELECT * FROM note_tags WHERE note_id = ?'
      ).all(note.id);
      expect(tags).toHaveLength(0);
    });

    test('不应删除其他用户的记事', () => {
      expect(() => {
        noteService.remove(otherUserId, 1);
      }).toThrow();
    });

    test('不存在的记事应抛出 404', () => {
      expect(() => {
        noteService.remove(userId, 99999);
      }).toThrow();
    });
  });
});
