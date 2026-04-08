const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const tagService = require('../services/tagService');

/**
 * GET /api/tags
 * 获取当前用户所有标签
 */
router.get('/', auth, (req, res, next) => {
  try {
    const tags = tagService.list(req.user.userId);
    res.json(tags);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/tags
 * 创建标签
 */
router.post('/', auth, (req, res, next) => {
  try {
    const { name, color } = req.body;
    if (!name || !name.trim()) {
      const err = new Error('标签名称不能为空');
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    const tag = tagService.create(req.user.userId, name.trim(), color);
    res.status(201).json(tag);
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/tags/:id
 * 更新标签
 */
router.put('/:id', auth, (req, res, next) => {
  try {
    const { name, color } = req.body;
    if (name !== undefined && !name.trim()) {
      const err = new Error('标签名称不能为空');
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    const tag = tagService.update(req.user.userId, Number(req.params.id), {
      name: name !== undefined ? name.trim() : undefined,
      color,
    });
    res.json(tag);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/tags/:id
 * 删除标签
 */
router.delete('/:id', auth, (req, res, next) => {
  try {
    tagService.remove(req.user.userId, Number(req.params.id));
    res.json({ message: '删除成功' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
