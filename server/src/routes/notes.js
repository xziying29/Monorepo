const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const noteService = require('../services/noteService');

/**
 * GET /api/notes
 * 获取记事列表（分页、搜索、筛选）
 * 查询参数: folder_id, tag_id, search, page, limit
 */
router.get('/', auth, (req, res, next) => {
  try {
    const { folder_id, tag_id, search, page, limit } = req.query;
    const result = noteService.list(req.user.userId, {
      folderId: folder_id ? Number(folder_id) : undefined,
      tagId: tag_id ? Number(tag_id) : undefined,
      search: search || undefined,
      page: page ? Number(page) : 1,
      limit: limit ? Number(limit) : 20,
    });
    res.json(result);
  } catch (err) {
    next(err);
  }
});

/**
 * GET /api/notes/:id
 * 获取单条记事详情（含标签）
 */
router.get('/:id', auth, (req, res, next) => {
  try {
    const note = noteService.getById(req.user.userId, Number(req.params.id));
    res.json(note);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/notes
 * 创建新记事
 */
router.post('/', auth, (req, res, next) => {
  try {
    const { title, content, folder_id } = req.body;
    const note = noteService.create(req.user.userId, {
      title,
      content,
      folderId: folder_id || undefined,
    });
    res.status(201).json(note);
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/notes/:id
 * 更新记事
 */
router.put('/:id', auth, (req, res, next) => {
  try {
    const { title, content, folder_id, is_pinned } = req.body;
    const note = noteService.update(req.user.userId, Number(req.params.id), {
      title,
      content,
      folderId: folder_id !== undefined ? folder_id : undefined,
      isPinned: is_pinned !== undefined ? is_pinned : undefined,
    });
    res.json(note);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/notes/:id
 * 删除记事
 */
router.delete('/:id', auth, (req, res, next) => {
  try {
    noteService.remove(req.user.userId, Number(req.params.id));
    res.json({ message: '删除成功' });
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/notes/:id/tags
 * 全量替换记事标签
 */
router.put('/:id/tags', auth, (req, res, next) => {
  try {
    const { tagIds } = req.body;
    const tags = noteService.setTags(req.user.userId, Number(req.params.id), tagIds || []);
    res.json(tags);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
