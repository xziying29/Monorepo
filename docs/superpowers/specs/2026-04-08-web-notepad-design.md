# 在线记事本设计文档

## 概述

个人在线记事本应用，支持 Markdown 分屏编辑、文件夹 + 标签组织、用户注册登录和数据隔离。不含多人协作功能。

## 技术栈

| 层 | 选择 | 说明 |
|---|------|------|
| 前端 | React 18 + Vite + TailwindCSS | SPA，快速构建，暗色模式天然支持 |
| 后端 | Express + better-sqlite3 | 同步 SQLite 驱动，RESTful API |
| 认证 | JWT (jsonwebtoken + bcryptjs) | 无状态认证 |
| Markdown 渲染 | react-markdown + remark-gfm | 成熟渲染方案 |
| 代码编辑器 | CodeMirror 6 | Markdown 语法高亮 |
| 项目管理 | npm workspaces (monorepo) | client/ + server/ 两个包 |

## 项目结构

```
web-notepad/
├── client/                    # React 前端 (Vite)
│   ├── src/
│   │   ├── components/        # 可复用 UI 组件
│   │   ├── pages/             # 页面级组件
│   │   ├── hooks/             # 自定义 hooks
│   │   ├── contexts/          # React Context
│   │   ├── services/          # API 调用封装
│   │   ├── utils/             # 工具函数
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── tailwind.config.js
│   └── vite.config.js
├── server/                    # Express 后端
│   ├── src/
│   │   ├── routes/            # 路由 (auth, notes, folders, tags)
│   │   ├── middleware/        # 中间件 (auth, error)
│   │   ├── db/                # 数据库初始化 + 迁移
│   │   ├── services/          # 业务逻辑层
│   │   └── app.js             # Express 应用入口
│   └── index.js               # 服务器启动
├── package.json               # monorepo 根
└── docs/
```

## 数据模型

```sql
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
```

**设计要点：**

- 所有表带 `user_id`，查询时强制过滤实现数据隔离
- `folder_id` 允许 NULL，未分类记事放在"全部笔记"视图
- `note_tags` 关联表实现多对多标签关系
- `is_pinned` 支持记事置顶
- 搜索基于 SQLite LIKE 匹配标题和内容
- `updated_at` 由应用层在每次 PUT 时手动更新（SQLite 无 ON UPDATE 触发）
- 为 `notes(user_id)`、`notes(folder_id)`、`folders(user_id)`、`tags(user_id)` 创建索引

## API 设计

### 认证

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/auth/register` | 注册（username, email, password） |
| POST | `/api/auth/login` | 登录，返回 JWT |
| GET | `/api/auth/me` | 获取当前用户信息 |

### 文件夹

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/folders` | 获取当前用户所有文件夹 |
| POST | `/api/folders` | 创建文件夹 |
| PUT | `/api/folders/:id` | 重命名文件夹 |
| DELETE | `/api/folders/:id` | 删除文件夹（记事 folder_id 置 NULL） |

### 记事

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/notes` | 列表（?folder_id=&tag_id=&search=&page=&limit=） |
| GET | `/api/notes/:id` | 详情（含标签） |
| POST | `/api/notes` | 创建 |
| PUT | `/api/notes/:id` | 更新（标题/内容/文件夹/置顶） |
| DELETE | `/api/notes/:id` | 删除 |
| PUT | `/api/notes/:id/tags` | 设置标签列表（全量替换） |

### 标签

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/tags` | 获取所有标签 |
| POST | `/api/tags` | 创建标签 |
| PUT | `/api/tags/:id` | 更新标签 |
| DELETE | `/api/tags/:id` | 删除标签 |

### 导出/导入

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/notes/:id/export?format=md` | 导出单条为 Markdown |
| GET | `/api/export/notes?format=json` | 导出全部为 JSON |
| POST | `/api/import/notes` | 导入 Markdown（multipart/form-data，限 1MB） |

**通用约定：**

- 除认证接口外，所有路由需 JWT 认证中间件
- 分页默认 `limit=20`，上限 `100`，返回 `{ data: [], total, page, limit }`
- 错误统一返回 `{ error: { code, message } }`

## 前端页面与交互

### 页面结构

**登录/注册页：** 表单居中布局，登录/注册 tab 切换，表单验证（邮箱格式、密码 ≥ 6 位），JWT 存入 localStorage。

**主界面（三栏布局）：**

```
┌──────────────┬───────────────┬────────────────────────┐
│   侧边栏      │   记事列表      │      编辑器区域          │
│              │               │                        │
│  [全部笔记]   │  [搜索框]      │  [标题输入框]            │
│  [文件夹列表]  │  [记事卡片1]   │  ┌──────┬───────┐      │
│    📁 工作    │  [记事卡片2]   │  │Markdown│ 预览  │      │
│    📁 生活    │  [记事卡片3]   │  │ 源码   │ 渲染  │      │
│  [标签列表]   │    ...        │  └──────┴───────┘      │
│    🏷 重要    │               │  [文件夹选择] [标签管理]  │
│    🏷 待办    │               │                        │
│  ─────────   │               │                        │
│  [暗色模式]   │               │                        │
│  [导入/导出]  │               │                        │
└──────────────┴───────────────┴────────────────────────┘
```

### 移动端适配

- 侧边栏默认折叠，汉堡菜单展开（抽屉式）
- 移动端在「记事列表」和「编辑器」之间切换，不同时显示
- 断点：`md:768px` 以下为移动端布局

### 核心交互

| 交互 | 实现 |
|------|------|
| 自动保存 | 内容变化后 debounce 1.5 秒，自动 PUT，顶部显示"已保存"；保存失败时显示"保存失败"并在下次编辑时重试 |
| 新建记事 | 点击「+」，创建空记事后跳转编辑 |
| 搜索 | 输入后 debounce 300ms，调用列表 API 刷新；无结果时展示空状态提示 |
| 暗色模式 | TailwindCSS `dark:` + ThemeContext，偏好存 localStorage |
| 标签管理 | 编辑器底部标签区，点击添加/移除，支持新建+选颜色 |
| 导出 | 单条导出 Markdown，全量导出 JSON |
| 导入 | 文件选择器选 .md 文件上传 |

### 关键组件

- `AuthPage` — 登录/注册
- `Layout` — 三栏主布局 + 响应式
- `Sidebar` — 文件夹、标签、主题切换、导入导出
- `NoteList` — 搜索 + 记事卡片列表
- `NoteEditor` — 标题 + 分屏编辑器 + 标签管理
- `MarkdownEditor` — CodeMirror 6 编辑区
- `MarkdownPreview` — react-markdown 渲染区

## 不做的功能

- 多人协作
- 软删除/回收站
- 全文搜索索引（SQLite LIKE 足够）
- 富文本所见即所得模式
