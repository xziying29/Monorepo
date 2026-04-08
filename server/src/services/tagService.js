/**
 * 标签业务逻辑层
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
 * 获取当前用户所有标签
 * @param {number} userId
 * @returns {Array} 标签列表
 */
function list(userId) {
  const db = getDb();

  return db.prepare(
    'SELECT * FROM tags WHERE user_id = ? ORDER BY id ASC'
  ).all(userId);
}

/**
 * 创建标签
 * @param {number} userId
 * @param {string} name
 * @param {string} [color='#6b7280']
 * @returns {object} 新创建的标签对象
 */
function create(userId, name, color = '#6b7280') {
  const db = getDb();

  // 检查重名
  const existing = db.prepare(
    'SELECT id FROM tags WHERE user_id = ? AND name = ?'
  ).get(userId, name);

  if (existing) {
    const err = new Error('同名标签已存在');
    err.statusCode = 409;
    err.code = 'TAG_NAME_EXISTS';
    throw err;
  }

  const result = db.prepare(
    'INSERT INTO tags (user_id, name, color) VALUES (?, ?, ?)'
  ).run(userId, name, color);

  return db.prepare(
    'SELECT * FROM tags WHERE id = ?'
  ).get(Number(result.lastInsertRowid));
}

/**
 * 更新标签
 * @param {number} userId
 * @param {number} tagId
 * @param {{ name?: string, color?: string }} data
 * @returns {object} 更新后的标签对象
 */
function update(userId, tagId, { name, color } = {}) {
  const db = getDb();

  // 先确认标签存在且属于当前用户
  const existing = db.prepare(
    'SELECT * FROM tags WHERE id = ? AND user_id = ?'
  ).get(tagId, userId);

  if (!existing) {
    const err = new Error('标签不存在');
    err.statusCode = 404;
    err.code = 'TAG_NOT_FOUND';
    throw err;
  }

  // 如果更新名称，检查重名（排除自身）
  if (name && name !== existing.name) {
    const duplicate = db.prepare(
      'SELECT id FROM tags WHERE user_id = ? AND name = ? AND id != ?'
    ).get(userId, name, tagId);

    if (duplicate) {
      const err = new Error('同名标签已存在');
      err.statusCode = 409;
      err.code = 'TAG_NAME_EXISTS';
      throw err;
    }
  }

  const newName = name !== undefined ? name : existing.name;
  const newColor = color !== undefined ? color : existing.color;

  db.prepare(
    'UPDATE tags SET name = ?, color = ? WHERE id = ? AND user_id = ?'
  ).run(newName, newColor, tagId, userId);

  return db.prepare(
    'SELECT * FROM tags WHERE id = ?'
  ).get(tagId);
}

/**
 * 删除标签（note_tags 通过 CASCADE 自动删除关联）
 * @param {number} userId
 * @param {number} tagId
 */
function remove(userId, tagId) {
  const db = getDb();

  const result = db.prepare(
    'DELETE FROM tags WHERE id = ? AND user_id = ?'
  ).run(tagId, userId);

  if (result.changes === 0) {
    const err = new Error('标签不存在');
    err.statusCode = 404;
    err.code = 'TAG_NOT_FOUND';
    throw err;
  }
  // note_tags 通过 CASCADE 自动删除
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
