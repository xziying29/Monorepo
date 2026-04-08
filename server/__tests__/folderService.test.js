/**
 * folderService 集成测试
 * 使用内存 SQLite 数据库进行测试
 */
const Database = require('better-sqlite3');
const folderService = require('../src/services/folderService');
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

  // 插入测试用户
  testDb.prepare(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
  ).run('testuser', 'test@test.com', 'hash123');

  testDb.prepare(
    'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)'
  ).run('otheruser', 'other@test.com', 'hash456');

  folderService._setDb(testDb);
  noteService._setDb(testDb);
});

afterAll(() => {
  folderService._resetDb();
  noteService._resetDb();
  testDb.close();
});

describe('folderService', () => {
  const userId = 1;
  const otherUserId = 2;

  describe('create', () => {
    test('应创建文件夹并返回新对象', () => {
      const folder = folderService.create(userId, '工作');

      expect(folder).toBeDefined();
      expect(folder.id).toBe(1);
      expect(folder.name).toBe('工作');
      expect(folder.user_id).toBe(userId);
    });

    test('重名应抛出 409 错误', () => {
      try {
        folderService.create(userId, '工作');
        expect(true).toBe(false); // 不应到这里
      } catch (err) {
        expect(err.statusCode).toBe(409);
        expect(err.code).toBe('FOLDER_NAME_EXISTS');
      }
    });

    test('不同用户可以创建同名文件夹', () => {
      const folder = folderService.create(otherUserId, '工作');
      expect(folder.name).toBe('工作');
      expect(folder.user_id).toBe(otherUserId);
    });
  });

  describe('list', () => {
    test('应返回当前用户所有文件夹', () => {
      folderService.create(userId, '生活');

      const folders = folderService.list(userId);

      expect(folders).toHaveLength(2); // 工作 + 生活
      expect(folders.every(f => f.user_id === userId)).toBe(true);
    });

    test('应按 sort_order 排序', () => {
      const folders = folderService.list(userId);
      for (let i = 1; i < folders.length; i++) {
        expect(folders[i].sort_order).toBeGreaterThanOrEqual(folders[i - 1].sort_order);
      }
    });

    test('应数据隔离：只返回当前用户的文件夹', () => {
      const folders = folderService.list(otherUserId);
      expect(folders).toHaveLength(1); // 只有"工作"
    });
  });

  describe('update', () => {
    test('应重命名文件夹', () => {
      // id=3 是 userId 的"生活"文件夹
      const updated = folderService.update(userId, 3, '学习');

      expect(updated.id).toBe(3);
      expect(updated.name).toBe('学习');
    });

    test('不存在的文件夹应抛出 404', () => {
      try {
        folderService.update(userId, 99999, '不存在');
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
        expect(err.code).toBe('FOLDER_NOT_FOUND');
      }
    });

    test('不应更新其他用户的文件夹', () => {
      try {
        // id=2 属于 otherUserId
        folderService.update(otherUserId, 1, '越权');
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
      }
    });

    test('重命名为已有名称应抛出 409', () => {
      try {
        // id=3（学习）重命名为"工作"（id=1 已存在同名）
        folderService.update(userId, 3, '工作');
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(409);
        expect(err.code).toBe('FOLDER_NAME_EXISTS');
      }
    });
  });

  describe('remove', () => {
    test('应删除文件夹', () => {
      const folder = folderService.create(userId, '待删除');
      const folderId = folder.id;

      folderService.remove(userId, folderId);

      const folders = folderService.list(userId);
      expect(folders.find(f => f.id === folderId)).toBeUndefined();
    });

    test('删除文件夹后关联记事的 folder_id 应变为 null', () => {
      // 创建文件夹和关联记事
      const folder = folderService.create(userId, '有记事的文件夹');
      const folderId = folder.id;

      const note = noteService.create(userId, {
        title: '文件夹中的记事',
        folderId: folderId,
      });
      const noteId = note.id;

      // 删除文件夹
      folderService.remove(userId, folderId);

      // 验证记事的 folder_id 变为 null
      const updatedNote = noteService.getById(userId, noteId);
      expect(updatedNote.folder_id).toBeNull();
    });

    test('不存在的文件夹应抛出 404', () => {
      try {
        folderService.remove(userId, 99999);
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
        expect(err.code).toBe('FOLDER_NOT_FOUND');
      }
    });

    test('不应删除其他用户的文件夹', () => {
      // id=2 属于 otherUserId（"工作"）
      try {
        folderService.remove(userId, 2);
        expect(true).toBe(false);
      } catch (err) {
        expect(err.statusCode).toBe(404);
      }
    });
  });
});
