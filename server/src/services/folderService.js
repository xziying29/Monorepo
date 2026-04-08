/**
 * 文件夹业务逻辑层
 * 所有方法查询时都带 user_id = ? 做数据隔离
 */

// 默认使用生产数据库，可通过 _setDb 注入测试数据库
let _db;
function getDb() {
  if (!_db) {
    _db = require('../db/init');
  }
  return _db;
}

/**
 * 获取当前用户所有文件夹
 * @param {number} userId
 * @returns {Array} 文件夹列表
 */
function list(userId) {
  const db = getDb();

  return db.prepare(
    'SELECT * FROM folders WHERE user_id = ? ORDER BY sort_order ASC, created_at ASC'
  ).all(userId);
}

/**
 * 创建文件夹
 * @param {number} userId
 * @param {string} name
 * @returns {object} 新创建的文件夹对象
 */
function create(userId, name) {
  const db = getDb();

  // 检查重名
  const existing = db.prepare(
    'SELECT id FROM folders WHERE user_id = ? AND name = ?'
  ).get(userId, name);

  if (existing) {
    const err = new Error('同名文件夹已存在');
    err.statusCode = 409;
    err.code = 'FOLDER_NAME_EXISTS';
    throw err;
  }

  const result = db.prepare(
    'INSERT INTO folders (user_id, name) VALUES (?, ?)'
  ).run(userId, name);

  return db.prepare(
    'SELECT * FROM folders WHERE id = ?'
  ).get(Number(result.lastInsertRowid));
}

/**
 * 更新文件夹（重命名）
 * @param {number} userId
 * @param {number} folderId
 * @param {string} name
 * @returns {object} 更新后的文件夹对象
 */
function update(userId, folderId, name) {
  const db = getDb();

  // 先确认文件夹存在且属于当前用户
  const existing = db.prepare(
    'SELECT * FROM folders WHERE id = ? AND user_id = ?'
  ).get(folderId, userId);

  if (!existing) {
    const err = new Error('文件夹不存在');
    err.statusCode = 404;
    err.code = 'FOLDER_NOT_FOUND';
    throw err;
  }

  // 检查重名（排除自身）
  const duplicate = db.prepare(
    'SELECT id FROM folders WHERE user_id = ? AND name = ? AND id != ?'
  ).get(userId, name, folderId);

  if (duplicate) {
    const err = new Error('同名文件夹已存在');
    err.statusCode = 409;
    err.code = 'FOLDER_NAME_EXISTS';
    throw err;
  }

  db.prepare(
    'UPDATE folders SET name = ? WHERE id = ? AND user_id = ?'
  ).run(name, folderId, userId);

  return db.prepare(
    'SELECT * FROM folders WHERE id = ?'
  ).get(folderId);
}

/**
 * 删除文件夹（记事 folder_id 自动 SET NULL）
 * @param {number} userId
 * @param {number} folderId
 */
function remove(userId, folderId) {
  const db = getDb();

  const result = db.prepare(
    'DELETE FROM folders WHERE id = ? AND user_id = ?'
  ).run(folderId, userId);

  if (result.changes === 0) {
    const err = new Error('文件夹不存在');
    err.statusCode = 404;
    err.code = 'FOLDER_NOT_FOUND';
    throw err;
  }
  // notes 的 folder_id 通过数据库 ON DELETE SET NULL 自动处理
}

/**
 * 测试辅助：注入测试数据库
 */
function _setDb(testDb) {
  _db = testDb;
}

/**
 * 测试辅助：重置为生产数据库
 */
function _resetDb() {
  _db = null;
}

module.exports = {
  list,
  create,
  update,
  remove,
  _setDb,
  _resetDb,
};
