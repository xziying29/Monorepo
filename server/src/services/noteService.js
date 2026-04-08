/**
 * 记事业务逻辑层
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
 * 分页查询记事列表
 * @param {number} userId
 * @param {{ folderId?: number, tagId?: number, search?: string, page?: number, limit?: number }} options
 * @returns {{ data: Array, total: number, page: number, limit: number }}
 */
function list(userId, { folderId, tagId, search, page = 1, limit = 20 } = {}) {
  const db = getDb();

  // limit 上限为 100
  limit = Math.min(limit, 100);
  page = Math.max(page, 1);
  const offset = (page - 1) * limit;

  let fromClause = 'FROM notes n';
  const params = [];
  const conditions = ['n.user_id = ?'];
  params.push(userId);

  // 按标签筛选需要 JOIN note_tags
  if (tagId) {
    fromClause += ' INNER JOIN note_tags nt ON n.id = nt.note_id';
    conditions.push('nt.tag_id = ?');
    params.push(tagId);
  }

  // 按文件夹筛选
  if (folderId !== undefined && folderId !== null) {
    conditions.push('n.folder_id = ?');
    params.push(folderId);
  }

  // 搜索
  if (search) {
    conditions.push('(n.title LIKE ? OR n.content LIKE ?)');
    const likeTerm = `%${search}%`;
    params.push(likeTerm, likeTerm);
  }

  const whereClause = ' WHERE ' + conditions.join(' AND ');

  // 获取总数
  const countResult = db.prepare(
    `SELECT COUNT(DISTINCT n.id) as total ${fromClause}` + whereClause
  ).get(...params);
  const total = countResult.total;

  // 排序：置顶优先，再按 updated_at 降序
  const dataSql = `SELECT n.* ${fromClause}` + whereClause +
    ` ORDER BY n.is_pinned DESC, n.updated_at DESC LIMIT ? OFFSET ?`;

  const data = db.prepare(dataSql).all(...params, limit, offset);

  return { data, total, page, limit };
}

/**
 * 查询单条记事，附带标签列表
 * @param {number} userId
 * @param {number} noteId
 * @returns {object} 记事对象，包含 tags 数组
 */
function getById(userId, noteId) {
  const db = getDb();

  const note = db.prepare(
    'SELECT * FROM notes WHERE id = ? AND user_id = ?'
  ).get(noteId, userId);

  if (!note) {
    const err = new Error('记事不存在');
    err.statusCode = 404;
    err.code = 'NOTE_NOT_FOUND';
    throw err;
  }

  // 获取标签列表
  const tags = db.prepare(`
    SELECT t.id, t.name, t.color
    FROM tags t
    INNER JOIN note_tags nt ON t.id = nt.tag_id
    WHERE nt.note_id = ?
  `).all(noteId);

  return { ...note, tags };
}

/**
 * 创建记事
 * @param {number} userId
 * @param {{ title?: string, content?: string, folderId?: number }} data
 * @returns {object} 新创建的记事对象
 */
function create(userId, { title, content, folderId } = {}) {
  const db = getDb();

  const result = db.prepare(
    'INSERT INTO notes (user_id, folder_id, title, content) VALUES (?, ?, ?, ?)'
  ).run(userId, folderId ?? null, title || '无标题', content || '');

  return getById(userId, Number(result.lastInsertRowid));
}

/**
 * 更新记事
 * @param {number} userId
 * @param {number} noteId
 * @param {{ title?: string, content?: string, folderId?: number, isPinned?: boolean }} data
 * @returns {object} 更新后的记事对象
 */
function update(userId, noteId, { title, content, folderId, isPinned } = {}) {
  const db = getDb();

  // 先确认记事存在且属于当前用户
  const existing = db.prepare(
    'SELECT * FROM notes WHERE id = ? AND user_id = ?'
  ).get(noteId, userId);

  if (!existing) {
    const err = new Error('记事不存在');
    err.statusCode = 404;
    err.code = 'NOTE_NOT_FOUND';
    throw err;
  }

  // 构建动态 UPDATE 语句
  const updates = [];
  const params = [];

  if (title !== undefined) {
    updates.push('title = ?');
    params.push(title);
  }
  if (content !== undefined) {
    updates.push('content = ?');
    params.push(content);
  }
  if (folderId !== undefined) {
    updates.push('folder_id = ?');
    params.push(folderId);
  }
  if (isPinned !== undefined) {
    updates.push('is_pinned = ?');
    params.push(isPinned ? 1 : 0);
  }

  // 总是更新 updated_at
  updates.push("updated_at = datetime('now')");

  params.push(noteId, userId);

  db.prepare(
    `UPDATE notes SET ${updates.join(', ')} WHERE id = ? AND user_id = ?`
  ).run(...params);

  return getById(userId, noteId);
}

/**
 * 删除记事
 * @param {number} userId
 * @param {number} noteId
 */
function remove(userId, noteId) {
  const db = getDb();

  const result = db.prepare(
    'DELETE FROM notes WHERE id = ? AND user_id = ?'
  ).run(noteId, userId);

  if (result.changes === 0) {
    const err = new Error('记事不存在');
    err.statusCode = 404;
    err.code = 'NOTE_NOT_FOUND';
    throw err;
  }
  // note_tags 通过 CASCADE 自动删除
}

/**
 * 全量替换记事标签
 * @param {number} userId
 * @param {number} noteId
 * @param {number[]} tagIds
 * @returns {Array} 标签列表
 */
function setTags(userId, noteId, tagIds = []) {
  const db = getDb();

  // 先确认记事存在且属于当前用户
  const existing = db.prepare(
    'SELECT * FROM notes WHERE id = ? AND user_id = ?'
  ).get(noteId, userId);

  if (!existing) {
    const err = new Error('记事不存在');
    err.statusCode = 404;
    err.code = 'NOTE_NOT_FOUND';
    throw err;
  }

  // 验证每个 tagId 是否属于当前用户
  if (tagIds.length > 0) {
    const placeholders = tagIds.map(() => '?').join(',');
    const ownedTags = db.prepare(
      `SELECT id FROM tags WHERE id IN (${placeholders}) AND user_id = ?`
    ).all(...tagIds, userId);

    if (ownedTags.length !== tagIds.length) {
      const err = new Error('包含不属于当前用户的标签');
      err.statusCode = 403;
      err.code = 'TAG_OWNERSHIP_ERROR';
      throw err;
    }
  }

  // 使用事务：先删除所有旧标签，再插入新标签
  const deleteStmt = db.prepare('DELETE FROM note_tags WHERE note_id = ?');
  const insertStmt = db.prepare('INSERT INTO note_tags (note_id, tag_id) VALUES (?, ?)');

  const transaction = db.transaction(() => {
    deleteStmt.run(noteId);
    for (const tagId of tagIds) {
      insertStmt.run(noteId, tagId);
    }
  });

  transaction();

  // 返回更新后的标签列表
  const tags = db.prepare(`
    SELECT t.id, t.name, t.color
    FROM tags t
    INNER JOIN note_tags nt ON t.id = nt.tag_id
    WHERE nt.note_id = ?
  `).all(noteId);

  return tags;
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
  getById,
  create,
  update,
  remove,
  setTags,
  _setDb,
  _resetDb,
};
