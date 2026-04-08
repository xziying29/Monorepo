const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const folderService = require('../services/folderService');

/**
 * GET /api/folders
 * 获取当前用户所有文件夹
 */
router.get('/', auth, (req, res, next) => {
  try {
    const folders = folderService.list(req.user.userId);
    res.json(folders);
  } catch (err) {
    next(err);
  }
});

/**
 * POST /api/folders
 * 创建文件夹
 */
router.post('/', auth, (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      const err = new Error('文件夹名称不能为空');
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    const folder = folderService.create(req.user.userId, name.trim());
    res.status(201).json(folder);
  } catch (err) {
    next(err);
  }
});

/**
 * PUT /api/folders/:id
 * 重命名文件夹
 */
router.put('/:id', auth, (req, res, next) => {
  try {
    const { name } = req.body;
    if (!name || !name.trim()) {
      const err = new Error('文件夹名称不能为空');
      err.statusCode = 400;
      err.code = 'INVALID_INPUT';
      throw err;
    }
    const folder = folderService.update(req.user.userId, Number(req.params.id), name.trim());
    res.json(folder);
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /api/folders/:id
 * 删除文件夹（记事 folder_id 置 NULL）
 */
router.delete('/:id', auth, (req, res, next) => {
  try {
    folderService.remove(req.user.userId, Number(req.params.id));
    res.json({ message: '删除成功' });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
