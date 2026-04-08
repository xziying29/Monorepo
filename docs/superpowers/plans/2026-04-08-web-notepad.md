# 在线记事本实施计划

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 构建一个个人在线记事本，支持 Markdown 分屏编辑、文件夹+标签组织、用户认证、导出导入和暗色模式。

**Architecture:** React 18 + Vite + TailwindCSS 前端 SPA，Express + better-sqlite3 后端 RESTful API，npm workspaces monorepo。JWT 无状态认证，前端通过 fetch 调用后端 API。

**Tech Stack:** React 18, Vite, TailwindCSS, Express, better-sqlite3, jsonwebtoken, bcryptjs, CodeMirror 6, react-markdown, remark-gfm

**Spec:** `docs/superpowers/specs/2026-04-08-web-notepad-design.md`

**规则：implementer 每次任务只完成一个 chunk，完成后交由审阅，审阅通过再继续下一个。**

---

## 文件结构总览

```
web-notepad/
├── package.json                          # monorepo 根，npm workspaces
├── client/
│   ├── package.json
│   ├── index.html
│   ├── vite.config.js
│   ├── tailwind.config.js
│   ├── postcss.config.js
│   └── src/
│       ├── main.jsx                      # React 入口
│       ├── App.jsx                       # 路由配置
│       ├── index.css                     # TailwindCSS 基础样式
│       ├── contexts/
│       │   ├── AuthContext.jsx           # 认证状态管理
│       │   └── ThemeContext.jsx          # 主题状态管理
│       ├── services/
│       │   └── api.js                    # 统一 API 调用封装
│       ├── hooks/
│       │   ├── useAutoSave.js            # 自动保存 hook
│       │   └── useDebounce.js            # 防抖 hook
│       ├── pages/
│       │   └── AuthPage.jsx              # 登录/注册页
│       └── components/
│           ├── Layout.jsx                # 三栏主布局
│           ├── Sidebar.jsx               # 侧边栏（文件夹、标签、设置）
│           ├── NoteList.jsx              # 记事列表 + 搜索
│           ├── NoteEditor.jsx            # 记事编辑器（标题+分屏+标签）
│           ├── TagSelector.jsx           # 标签选择/管理组件
│           ├── MarkdownEditor.jsx        # CodeMirror 6 编辑区
│           └── MarkdownPreview.jsx       # react-markdown 渲染区
├── server/
│   ├── package.json
│   ├── index.js                          # 服务器启动入口
│   └── src/
│       ├── app.js                        # Express 应用配置
│       ├── db/
│       │   └── init.js                   # 数据库初始化 + 建表
│       ├── middleware/
│       │   ├── auth.js                   # JWT 认证中间件
│       │   └── errorHandler.js           # 统一错误处理中间件
│       ├── routes/
│       │   ├── auth.js                   # 认证路由
│       │   ├── folders.js                # 文件夹路由
│       │   ├── notes.js                  # 记事路由
│       │   ├── tags.js                   # 标签路由
│       │   └── exportImport.js           # 导出/导入路由
│       └── services/
│           ├── authService.js            # 认证业务逻辑
│           ├── folderService.js          # 文件夹业务逻辑
│           ├── noteService.js            # 记事业务逻辑
│           ├── tagService.js             # 标签业务逻辑
│           └── exportImportService.js    # 导出/导入业务逻辑
└── docs/
```

---

## Chunk 1: 项目脚手架 + 数据库初始化

**目标：** 搭建 monorepo 结构，初始化前后端项目，创建数据库 schema，确保 `npm install` 和后端启动正常。

**改动范围：** 根 `package.json`、`server/` 全部基础文件、`client/` 基础文件

**验证方式：** 后端启动后数据库文件被创建，所有表存在；前端 dev server 启动显示欢迎页面。

### Task 1: 创建 monorepo 根配置

**Files:**
- Create: `package.json`

- [ ] **Step 1: 创建根 package.json**

```json
{
  "name": "web-notepad",
  "private": true,
  "workspaces": ["client", "server"],
  "scripts": {
    "dev:server": "npm run dev --workspace=server",
    "dev:client": "npm run dev --workspace=client",
    "dev": "concurrently \"npm run dev:server\" \"npm run dev:client\""
  },
  "devDependencies": {
    "concurrently": "^8.2.0"
  }
}
```

- [ ] **Step 2: 运行 npm install 确认根配置正常**

Run: `npm install`
Expected: 成功安装 concurrently

- [ ] **Step 3: 提交**

```bash
git add package.json package-lock.json
git commit -m "feat: 初始化 monorepo 根配置"
```

### Task 2: 初始化后端项目 + 数据库

**Files:**
- Create: `server/package.json`
- Create: `server/index.js`
- Create: `server/src/app.js`
- Create: `server/src/db/init.js`
- Create: `server/src/middleware/errorHandler.js`

- [ ] **Step 1: 创建 server/package.json**

```json
{
  "name": "server",
  "private": true,
  "scripts": {
    "dev": "node --watch index.js",
    "start": "node index.js"
  },
  "dependencies": {
    "express": "^4.18.0",
    "better-sqlite3": "^11.0.0",
    "jsonwebtoken": "^9.0.0",
    "bcryptjs": "^2.4.3",
    "cors": "^2.8.5",
    "multer": "^1.4.5-lts.1"
  }
}
```

- [ ] **Step 2: 创建数据库初始化模块 `server/src/db/init.js`**

实现：
- 使用 better-sqlite3 打开/创建数据库文件 `server/data/notepad.db`
- 开启 WAL 模式和外键约束
- 执行建表 SQL（users, folders, notes, tags, note_tags）
- 创建索引（notes_user_id, notes_folder_id, folders_user_id, tags_user_id）
- 导出 db 实例

建表 SQL 严格按照 spec 中的 schema，包括 `UNIQUE(user_id, name)` 约束。

- [ ] **Step 3: 创建错误处理中间件 `server/src/middleware/errorHandler.js`**

实现：
- 统一错误响应格式 `{ error: { code, message } }`
- 区分已知错误（有 statusCode）和未知错误（500）

- [ ] **Step 4: 创建 Express 应用 `server/src/app.js`**

实现：
- 配置 `express.json()`、`cors()`
- 挂载错误处理中间件
- 预留路由挂载点（暂用 health check: `GET /api/health`）

- [ ] **Step 5: 创建服务器入口 `server/index.js`**

实现：
- 导入 app，监听 `PORT` 环境变量或默认 `3001`
- 启动时打印监听地址

- [ ] **Step 6: 安装依赖并启动验证**

Run: `cd server && npm install && node index.js`
Expected:
- 控制台打印监听地址
- `server/data/notepad.db` 文件被创建
- `GET http://localhost:3001/api/health` 返回 200

- [ ] **Step 7: 提交**

```bash
git add server/
git commit -m "feat: 初始化后端项目、数据库 schema 和 Express 应用"
```

### Task 3: 初始化前端项目

**Files:**
- Create: `client/package.json`
- Create: `client/index.html`
- Create: `client/vite.config.js`
- Create: `client/tailwind.config.js`
- Create: `client/postcss.config.js`
- Create: `client/src/main.jsx`
- Create: `client/src/App.jsx`
- Create: `client/src/index.css`

- [ ] **Step 1: 创建 client/package.json**

```json
{
  "name": "client",
  "private": true,
  "scripts": {
    "dev": "vite",
    "build": "vite build",
    "preview": "vite preview"
  },
  "dependencies": {
    "react": "^18.3.0",
    "react-dom": "^18.3.0",
    "react-router-dom": "^6.20.0"
  },
  "devDependencies": {
    "@vitejs/plugin-react": "^4.2.0",
    "vite": "^5.4.0",
    "tailwindcss": "^3.4.0",
    "postcss": "^8.4.0",
    "autoprefixer": "^10.4.0"
  }
}
```

- [ ] **Step 2: 创建 Vite 配置**

`client/vite.config.js`:
- React 插件
- 开发时 API 代理到 `http://localhost:3001`

- [ ] **Step 3: 创建 TailwindCSS 配置**

`client/tailwind.config.js`:
- `darkMode: 'class'`
- content 指向 `./src/**/*.{js,jsx}`

`client/postcss.config.js`:
- tailwindcss + autoprefixer

- [ ] **Step 4: 创建前端入口文件**

`client/index.html` + `client/src/main.jsx` + `client/src/App.jsx` + `client/src/index.css`:
- index.css 包含 Tailwind 三层指令
- App.jsx 显示 "在线记事本" 欢迎文字
- 确认 TailwindCSS 样式生效

- [ ] **Step 5: 安装依赖并启动验证**

Run: `cd client && npm install && npx vite --host 0.0.0.0`
Expected: 浏览器访问显示 "在线记事本" 文字，TailwindCSS 样式生效

- [ ] **Step 6: 提交**

```bash
git add client/
git commit -m "feat: 初始化前端项目（React + Vite + TailwindCSS）"
```

---

## Chunk 2: 用户认证（后端 API + 前端页面）

**目标：** 实现注册、登录、JWT 认证中间件，以及前端登录/注册页面。

**改动范围：** `server/src/middleware/auth.js`、`server/src/services/authService.js`、`server/src/routes/auth.js`、`server/src/app.js`、`client/src/` 多个文件

**先写什么测试：** 用 curl 测试注册/登录 API 返回正确 JWT；前端登录后跳转到主页面。

**验证方式：** curl 调用注册/登录接口成功返回 token；前端表单提交后 localStorage 存入 JWT 并跳转。

### Task 4: 后端认证 API

**Files:**
- Create: `server/src/middleware/auth.js`
- Create: `server/src/services/authService.js`
- Create: `server/src/routes/auth.js`
- Modify: `server/src/app.js`

- [ ] **Step 1: 创建 JWT 认证中间件 `server/src/middleware/auth.js`**

实现：
- 从 `Authorization: Bearer <token>` 提取 token
- 验证 token，将 `userId` 注入 `req.user`
- 无 token 或无效 token 返回 401

- [ ] **Step 2: 创建认证业务逻辑 `server/src/services/authService.js`**

实现：
- `register(username, email, password)`: 校验输入 → bcrypt 哈希密码 → 插入 users 表 → 返回 JWT
- `login(email, password)`: 查找用户 → bcrypt 比对 → 返回 JWT
- `getMe(userId)`: 按 id 查用户，返回 `{ id, username, email, created_at }`
- JWT secret 从环境变量 `JWT_SECRET` 读取，默认 `'notepad-dev-secret'`
- JWT 有效期 7 天

- [ ] **Step 3: 创建认证路由 `server/src/routes/auth.js`**

实现：
- `POST /api/auth/register` → 调用 authService.register
- `POST /api/auth/login` → 调用 authService.login
- `GET /api/auth/me` → 需要 auth 中间件，调用 authService.getMe

- [ ] **Step 4: 挂载路由到 app.js**

Modify `server/src/app.js`：挂载 `/api/auth` 路由

- [ ] **Step 5: 用 curl 验证**

```bash
# 注册
curl -X POST http://localhost:3001/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"username":"test","email":"test@test.com","password":"123456"}'
# Expected: { "token": "eyJ..." }

# 登录
curl -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"123456"}'
# Expected: { "token": "eyJ..." }

# 获取用户信息
curl http://localhost:3001/api/auth/me \
  -H "Authorization: Bearer <token>"
# Expected: { "id": 1, "username": "test", "email": "test@test.com", ... }
```

- [ ] **Step 6: 提交**

```bash
git add server/src/
git commit -m "feat: 实现用户认证 API（注册/登录/JWT 中间件）"
```

### Task 5: 前端认证上下文 + API 层 + 登录注册页面

**Files:**
- Create: `client/src/services/api.js`
- Create: `client/src/contexts/AuthContext.jsx`
- Create: `client/src/pages/AuthPage.jsx`
- Modify: `client/src/App.jsx`

- [ ] **Step 1: 创建 API 调用封装 `client/src/services/api.js`**

实现：
- 封装 `fetchApi(url, options)` 函数
- 自动附加 `Authorization` header（从 localStorage 读 token）
- 自动处理 JSON 解析
- 非 2xx 响应抛出错误
- 导出具体方法：`authApi.register()`, `authApi.login()`, `authApi.getMe()`

- [ ] **Step 2: 创建 AuthContext `client/src/contexts/AuthContext.jsx`**

实现：
- 管理 `user` 和 `loading` 状态
- 提供 `login(email, password)`, `register(username, email, password)`, `logout()` 方法
- 组件挂载时检查 localStorage 中的 token，调用 `getMe` 恢复登录态
- token 无效时自动清除

- [ ] **Step 3: 创建登录注册页面 `client/src/pages/AuthPage.jsx`**

实现：
- 登录/注册 tab 切换
- 表单字段：登录（email, password）、注册（username, email, password）
- 客户端验证：邮箱格式、密码 ≥ 6 位
- 提交时调用 AuthContext 方法
- 显示错误提示
- TailwindCSS 居中布局

- [ ] **Step 4: 更新 App.jsx 路由配置**

实现：
- 使用 `react-router-dom` 的 `BrowserRouter`
- 包裹 `AuthProvider`
- 未登录 → 显示 AuthPage
- 已登录 → 显示主界面（暂用占位文字 "欢迎, {username}"）

- [ ] **Step 5: 启动前后端验证**

验证：注册新用户 → 自动登录跳转到主页面占位内容 → 刷新页面保持登录态 → 登出后回到登录页

- [ ] **Step 6: 提交**

```bash
git add client/src/
git commit -m "feat: 实现前端认证（登录/注册页面 + AuthContext）"
```

---

## Chunk 3: 记事 CRUD（后端 API）

**目标：** 实现记事的增删改查后端 API，含分页和搜索。

**改动范围：** `server/src/services/noteService.js`、`server/src/routes/notes.js`、`server/src/app.js`

**先写什么测试：** curl 创建记事 → 查询列表 → 更新 → 搜索 → 删除。

**验证方式：** 所有 curl 命令返回正确响应。

### Task 6: 记事后端 API

**Files:**
- Create: `server/src/services/noteService.js`
- Create: `server/src/routes/notes.js`
- Modify: `server/src/app.js`

- [ ] **Step 1: 创建记事业务逻辑 `server/src/services/noteService.js`**

实现：
- `list(userId, { folderId, tagId, search, page, limit })`:
  - 分页查询，默认 limit=20，上限 100
  - 支持按 folder_id / tag_id / search 过滤
  - search 用 `WHERE (title LIKE ? OR content LIKE ?)` 实现
  - 置顶记事优先，再按 updated_at 降序
  - 返回 `{ data: [...], total, page, limit }`
- `getById(userId, noteId)`: 查询单条记事，附带标签列表
- `create(userId, { title, content, folderId })`: 插入记事，返回新记事
- `update(userId, noteId, { title, content, folderId, isPinned })`:
  - 更新指定字段
  - 手动更新 `updated_at` 为当前时间
- `remove(userId, noteId)`: 删除记事（CASCADE 自动删 note_tags）
- `setTags(userId, noteId, tagIds)`: 全量替换记事标签

所有方法查询时都带 `user_id = ?` 做数据隔离。

- [ ] **Step 2: 创建记事路由 `server/src/routes/notes.js`**

实现：
- 所有路由需 auth 中间件
- `GET /api/notes` → noteService.list
- `GET /api/notes/:id` → noteService.getById
- `POST /api/notes` → noteService.create
- `PUT /api/notes/:id` → noteService.update
- `DELETE /api/notes/:id` → noteService.remove
- `PUT /api/notes/:id/tags` → noteService.setTags

- [ ] **Step 3: 挂载路由到 app.js**

- [ ] **Step 4: 用 curl 验证全部端点**

```bash
# 先登录获取 token
TOKEN=$(curl -s -X POST http://localhost:3001/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"123456"}' | node -e "process.stdin.on('data',d=>process.stdout.write(JSON.parse(d).token))")

# 创建记事
curl -X POST http://localhost:3001/api/notes \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"测试记事","content":"# Hello\n这是内容"}'

# 获取列表
curl "http://localhost:3001/api/notes" \
  -H "Authorization: Bearer $TOKEN"

# 搜索
curl "http://localhost:3001/api/notes?search=Hello" \
  -H "Authorization: Bearer $TOKEN"

# 更新
curl -X PUT http://localhost:3001/api/notes/1 \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title":"更新标题","is_pinned":1}'

# 删除
curl -X DELETE http://localhost:3001/api/notes/1 \
  -H "Authorization: Bearer $TOKEN"
```

- [ ] **Step 5: 提交**

```bash
git add server/src/
git commit -m "feat: 实现记事 CRUD API（含分页搜索和标签管理）"
```

---

## Chunk 4: 文件夹和标签 CRUD（后端 API）

**目标：** 实现文件夹和标签的增删改查后端 API。

**改动范围：** `server/src/services/folderService.js`、`server/src/services/tagService.js`、`server/src/routes/folders.js`、`server/src/routes/tags.js`、`server/src/app.js`

**先写什么测试：** curl 测试文件夹和标签的 CRUD。

**验证方式：** 所有 curl 命令返回正确响应；重名创建返回错误。

### Task 7: 文件夹后端 API

**Files:**
- Create: `server/src/services/folderService.js`
- Create: `server/src/routes/folders.js`

- [ ] **Step 1: 创建文件夹业务逻辑和路由**

folderService 实现：
- `list(userId)`: 按 sort_order 排序返回所有文件夹
- `create(userId, name)`: 创建文件夹，重名返回 409
- `update(userId, folderId, name)`: 重命名
- `remove(userId, folderId)`: 删除文件夹（记事 folder_id 自动 SET NULL）

路由：
- `GET /api/folders` → list
- `POST /api/folders` → create
- `PUT /api/folders/:id` → update
- `DELETE /api/folders/:id` → remove

- [ ] **Step 2: 用 curl 验证**

- [ ] **Step 3: 提交**

```bash
git add server/src/
git commit -m "feat: 实现文件夹 CRUD API"
```

### Task 8: 标签后端 API

**Files:**
- Create: `server/src/services/tagService.js`
- Create: `server/src/routes/tags.js`

- [ ] **Step 1: 创建标签业务逻辑和路由**

tagService 实现：
- `list(userId)`: 返回所有标签
- `create(userId, name, color)`: 创建标签，重名返回 409
- `update(userId, tagId, { name, color })`: 更新
- `remove(userId, tagId)`: 删除（CASCADE 自动删 note_tags 关联）

路由：
- `GET /api/tags` → list
- `POST /api/tags` → create
- `PUT /api/tags/:id` → update
- `DELETE /api/tags/:id` → remove

- [ ] **Step 2: 挂载文件夹和标签路由到 app.js**

- [ ] **Step 3: 用 curl 验证**

- [ ] **Step 4: 提交**

```bash
git add server/src/
git commit -m "feat: 实现标签 CRUD API"
```

---

## Chunk 5: 前端主布局 + 记事列表 + 基础编辑器

**目标：** 实现三栏布局框架、侧边栏（文件夹+标签）、记事列表和基础编辑器（纯文本，暂不接 CodeMirror）。

**改动范围：** `client/src/components/` 多个文件、`client/src/services/api.js` 扩展

**先写什么测试：** 前端能正确展示文件夹列表、记事列表；点击记事能编辑；创建/删除操作生效。

**验证方式：** 手动操作验证完整 CRUD 流程。

### Task 9: 扩展 API 层 + 三栏布局

**Files:**
- Modify: `client/src/services/api.js`（添加 notes/folders/tags API）
- Create: `client/src/components/Layout.jsx`
- Create: `client/src/components/Sidebar.jsx`
- Create: `client/src/components/NoteList.jsx`
- Create: `client/src/components/NoteEditor.jsx`
- Modify: `client/src/App.jsx`

- [ ] **Step 1: 扩展 api.js**

添加：
- `notesApi`: list, getById, create, update, remove, setTags
- `foldersApi`: list, create, update, remove
- `tagsApi`: list, create, update, remove

- [ ] **Step 2: 创建 Layout.jsx**

实现：
- 三栏响应式布局（Sidebar / NoteList / NoteEditor）
- 管理当前选中的 folderId、tagId、noteId 状态
- 管理 folders、tags、notes 的数据加载
- 移动端：侧边栏抽屉式，列表和编辑器切换显示

- [ ] **Step 3: 创建 Sidebar.jsx**

实现：
- "全部笔记" 按钮
- 文件夹列表（可点击筛选，可新增/重命名/删除）
- 标签列表（可点击筛选，显示颜色圆点）
- 底部：暗色模式开关占位、导入/导出占位

- [ ] **Step 4: 创建 NoteList.jsx**

实现：
- 顶部搜索框（debounce 300ms）
- 新建记事「+」按钮
- 记事卡片列表（标题、内容摘要前 100 字、更新时间）
- 置顶记事优先显示（带图标标记）
- 点击选中记事
- 空状态提示

- [ ] **Step 5: 创建 NoteEditor.jsx（基础版）**

实现：
- 标题输入框
- 内容编辑区（暂用 `<textarea>`，后续替换为 CodeMirror）
- 文件夹选择下拉框
- 置顶切换
- 未选中记事时显示空状态

- [ ] **Step 6: 更新 App.jsx**

登录后显示 Layout 组件

- [ ] **Step 7: 启动验证**

验证流程：
1. 登录 → 看到三栏布局
2. 创建文件夹 → 侧边栏显示
3. 新建记事 → 编辑标题和内容 → 列表刷新
4. 切换文件夹筛选 → 列表过滤
5. 搜索 → 结果过滤
6. 删除记事 → 列表移除

- [ ] **Step 8: 提交**

```bash
git add client/src/
git commit -m "feat: 实现三栏布局、侧边栏、记事列表和基础编辑器"
```

---

## Chunk 6: Markdown 分屏编辑器 + 自动保存

**目标：** 将基础 textarea 替换为 CodeMirror 6 编辑器，右侧 react-markdown 渲染预览，实现自动保存。

**改动范围：** `client/src/components/MarkdownEditor.jsx`、`client/src/components/MarkdownPreview.jsx`、`client/src/hooks/`、`client/src/components/NoteEditor.jsx` 修改

**先写什么测试：** 在编辑器输入 Markdown → 右侧实时渲染；停止输入 1.5 秒后自动保存。

**验证方式：** 输入 Markdown 语法，右侧正确渲染；观察网络请求确认自动保存触发。

### Task 10: 安装 Markdown 相关依赖

**Files:**
- Modify: `client/package.json`

- [ ] **Step 1: 安装依赖**

```bash
cd client && npm install @codemirror/lang-markdown @codemirror/language-data codemirror @codemirror/state @codemirror/view @codemirror/commands @codemirror/theme-one-dark react-markdown remark-gfm
```

- [ ] **Step 2: 提交**

```bash
git add client/package.json client/package-lock.json
git commit -m "chore: 添加 CodeMirror 6 和 react-markdown 依赖"
```

### Task 11: Markdown 编辑器和预览组件

**Files:**
- Create: `client/src/components/MarkdownEditor.jsx`
- Create: `client/src/components/MarkdownPreview.jsx`
- Create: `client/src/hooks/useAutoSave.js`
- Create: `client/src/hooks/useDebounce.js`
- Modify: `client/src/components/NoteEditor.jsx`

- [ ] **Step 1: 创建 useDebounce hook**

实现：接受 value 和 delay，返回 debounced value。

- [ ] **Step 2: 创建 useAutoSave hook**

实现：
- 接受 `{ noteId, data, onSave }`
- 内容变化后 debounce 1.5 秒触发 onSave
- 管理保存状态：'saved' | 'saving' | 'error'
- 保存失败时标记 error，下次编辑时重试

- [ ] **Step 3: 创建 MarkdownEditor.jsx**

实现：
- 封装 CodeMirror 6 编辑器
- Markdown 语法高亮（@codemirror/lang-markdown）
- 受控组件：接受 `value` 和 `onChange` props
- 支持暗色模式（one-dark 主题）

- [ ] **Step 4: 创建 MarkdownPreview.jsx**

实现：
- 使用 react-markdown + remark-gfm 渲染
- 支持 GFM（表格、任务列表、删除线等）
- TailwindCSS Typography 样式（或自定义 Markdown 样式）

- [ ] **Step 5: 修改 NoteEditor.jsx**

- 替换 textarea 为分屏布局：左 MarkdownEditor + 右 MarkdownPreview
- 集成 useAutoSave，顶部显示保存状态标签
- 分屏各占 50% 宽度，中间分隔线

- [ ] **Step 6: 验证**

验证流程：
1. 输入 `# 标题\n**粗体** *斜体*` → 右侧正确渲染
2. 输入 GFM 表格 → 右侧渲染表格
3. 停止输入 1.5 秒 → 观察网络请求确认保存
4. 刷新页面 → 内容保持

- [ ] **Step 7: 提交**

```bash
git add client/src/
git commit -m "feat: 实现 Markdown 分屏编辑器和自动保存"
```

---

## Chunk 7: 标签管理 UI

**目标：** 在编辑器底部实现标签管理功能：显示当前标签、添加/移除标签、新建标签并选颜色。

**改动范围：** `client/src/components/NoteEditor.jsx` 修改、可能新增 `TagSelector` 子组件

**先写什么测试：** 为记事添加标签 → 移除标签 → 新建标签 → 按标签筛选记事。

**验证方式：** 标签操作后列表和编辑器同步更新。

### Task 12: 标签管理 UI

**Files:**
- Create: `client/src/components/TagSelector.jsx`
- Modify: `client/src/components/NoteEditor.jsx`
- Modify: `client/src/components/Sidebar.jsx`

- [ ] **Step 1: 创建 TagSelector.jsx**

实现：
- 显示当前记事已有标签（带颜色圆点 + 删除按钮）
- 下拉菜单选择已有标签添加
- "新建标签" 选项：输入名称 + 选择颜色（预设几种颜色）
- 调用 notesApi.setTags 保存

- [ ] **Step 2: 集成到 NoteEditor.jsx**

在分屏编辑器下方放置 TagSelector

- [ ] **Step 3: 更新 Sidebar.jsx 标签筛选**

点击标签时用 tagId 筛选记事列表

- [ ] **Step 4: 验证**

1. 新建标签 "重要"（红色）→ 添加到记事
2. 新建标签 "待办"（蓝色）→ 添加到同一记事
3. 移除 "待办" 标签
4. 侧边栏点击 "重要" 标签 → 列表只显示带该标签的记事

- [ ] **Step 5: 提交**

```bash
git add client/src/
git commit -m "feat: 实现标签管理 UI（添加/移除/新建/筛选）"
```

---

## Chunk 8: 暗色模式

**目标：** 实现亮/暗主题切换，偏好持久化。

**改动范围：** `client/src/contexts/ThemeContext.jsx`、`client/src/components/Sidebar.jsx`、全局样式微调

**先写什么测试：** 切换暗色模式 → 刷新后保持。

**验证方式：** 整个页面颜色方案正确切换。

### Task 13: 暗色模式

**Files:**
- Create: `client/src/contexts/ThemeContext.jsx`
- Modify: `client/src/main.jsx`（包裹 ThemeProvider）
- Modify: `client/src/components/Sidebar.jsx`（添加切换按钮）
- Modify: 各组件（添加 `dark:` 类名）

- [ ] **Step 1: 创建 ThemeContext.jsx**

实现：
- 管理 `theme` 状态（'light' | 'dark'）
- 初始化时从 localStorage 读取，默认跟随系统偏好
- 切换时更新 `document.documentElement.classList` 的 `dark` 类
- 持久化到 localStorage

- [ ] **Step 2: 包裹 ThemeProvider 并添加切换按钮**

Sidebar 底部添加"暗色模式"切换开关（太阳/月亮图标）

- [ ] **Step 3: 为所有组件添加 dark: 变体**

关键样式：
- 背景色：`bg-white dark:bg-gray-900`
- 文字：`text-gray-900 dark:text-gray-100`
- 边框：`border-gray-200 dark:border-gray-700`
- 输入框、卡片等同步处理
- CodeMirror 暗色主题（one-dark）根据 theme 切换

- [ ] **Step 4: 验证**

1. 点击切换 → 全部组件颜色切换
2. 刷新页面 → 保持暗色模式
3. CodeMirror 编辑器主题同步

- [ ] **Step 5: 提交**

```bash
git add client/src/
git commit -m "feat: 实现暗色模式切换"
```

---

## Chunk 9: 导出/导入

**目标：** 实现单条导出 Markdown、全量导出 JSON、导入 Markdown 文件。

**改动范围：** `server/src/services/exportImportService.js`、`server/src/routes/exportImport.js`、`client/src/components/Sidebar.jsx`

**先写什么测试：** curl 测试导出接口返回正确内容和格式；导入 .md 文件后新记事出现。

**验证方式：** 后端 curl 测试 + 前端操作验证。

### Task 14: 后端导出/导入 API

**Files:**
- Create: `server/src/services/exportImportService.js`
- Create: `server/src/routes/exportImport.js`
- Modify: `server/src/app.js`

- [ ] **Step 1: 创建导出/导入业务逻辑**

实现：
- `exportNoteAsMarkdown(userId, noteId)`: 返回 Markdown 字符串（含 YAML frontmatter：title, tags, folder, created_at）
- `exportAllAsJson(userId)`: 返回全部记事 JSON（含文件夹和标签信息）
- `importMarkdown(userId, fileBuffer, folderId?)`: 解析 .md 文件，提取标题（首行 # 或文件名），内容插入记事

- [ ] **Step 2: 创建导出/导入路由**

- `GET /api/notes/:id/export?format=md` → 返回 Markdown 文件下载
- `GET /api/export/notes?format=json` → 返回 JSON 文件下载
- `POST /api/import/notes` → multer 处理上传，限 1MB

注意：在 `app.js` 中 `/api/notes/:id/export` 路由要注册在 `/api/notes/:id` 之前或使用精确匹配，避免路由歧义。实际上 Express 是精确匹配，`/api/notes/:id/export` 和 `/api/notes/:id` 不会冲突（路径段数不同）。

`/api/export/notes` 和 `/api/import/notes` 使用独立路由文件。

- [ ] **Step 3: 用 curl 验证**

```bash
# 导出 Markdown
curl "http://localhost:3001/api/notes/1/export?format=md" \
  -H "Authorization: Bearer $TOKEN"

# 导出全部 JSON
curl "http://localhost:3001/api/export/notes?format=json" \
  -H "Authorization: Bearer $TOKEN"

# 导入 Markdown
curl -X POST "http://localhost:3001/api/import/notes" \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@test.md"
```

- [ ] **Step 4: 提交**

```bash
git add server/src/
git commit -m "feat: 实现导出/导入 API"
```

### Task 15: 前端导出/导入 UI

**Files:**
- Modify: `client/src/services/api.js`
- Modify: `client/src/components/Sidebar.jsx`
- Modify: `client/src/components/NoteEditor.jsx`（单条导出按钮）

- [ ] **Step 1: 扩展 api.js**

添加 exportApi: exportNote, exportAll, importNotes

- [ ] **Step 2: 在 Sidebar 添加导入/导出按钮**

- "导出全部 (JSON)" 按钮 → 下载 JSON 文件
- "导入 Markdown" 按钮 → 打开文件选择器

- [ ] **Step 3: 在 NoteEditor 添加单条导出**

工具栏添加 "导出为 Markdown" 按钮

- [ ] **Step 4: 验证**

1. 点击 "导出全部" → 下载 JSON 文件，内容正确
2. 选择记事 → 导出 Markdown → 下载 .md 文件
3. 导入 .md 文件 → 新记事出现在列表中

- [ ] **Step 5: 提交**

```bash
git add client/src/
git commit -m "feat: 实现前端导出/导入功能"
```

---

## Chunk 10: 移动端适配 + 收尾

**目标：** 完善响应式布局，移动端侧边栏抽屉、列表/编辑器切换，最终完善和整合。

**改动范围：** `client/src/components/Layout.jsx`、各组件响应式调整

**先写什么测试：** 窄屏下侧边栏隐藏、汉堡菜单可展开、列表和编辑器切换。

**验证方式：** 浏览器调窄或模拟移动端验证交互。

### Task 16: 移动端适配

**Files:**
- Modify: `client/src/components/Layout.jsx`
- Modify: `client/src/components/Sidebar.jsx`
- Modify: `client/src/components/NoteList.jsx`
- Modify: `client/src/components/NoteEditor.jsx`

- [ ] **Step 1: Layout 响应式逻辑**

实现：
- `md:` 以上：三栏并排
- `md:` 以下：
  - 侧边栏默认隐藏，顶部汉堡菜单点击弹出（overlay 抽屉）
  - 当未选中记事时显示 NoteList
  - 选中记事后显示 NoteEditor（顶部有"返回列表"按钮）
- 添加视口状态管理（useMediaQuery 或 window resize 监听）

- [ ] **Step 2: Sidebar 抽屉模式**

移动端下 Sidebar 为全屏 overlay，点击外部或选择项后关闭

- [ ] **Step 3: NoteList/NoteEditor 切换**

移动端选中记事后隐藏列表、显示编辑器；编辑器返回按钮回到列表

- [ ] **Step 4: 验证**

浏览器 F12 → 切换设备模拟 → 验证：
1. 汉堡菜单展开侧边栏
2. 记事列表正常显示
3. 点击记事 → 切换到编辑器
4. 返回 → 回到列表
5. 分屏编辑器在窄屏变为上下布局（或只显示编辑区）

- [ ] **Step 5: 提交**

```bash
git add client/src/
git commit -m "feat: 实现移动端响应式适配"
```

### Task 17: 生产构建配置

**Files:**
- Modify: `server/src/app.js`（静态文件托管）
- Modify: `package.json`（添加 build 和 start 脚本）

- [ ] **Step 1: 配置生产部署**

- `server/src/app.js`: 添加 `express.static` 托管 `client/dist`
- 所有非 API 路由 fallback 到 `index.html`（SPA history 模式）
- 根 `package.json` 添加:
  - `"build": "npm run build --workspace=client"`
  - `"start": "npm run start --workspace=server"`

- [ ] **Step 2: 验证**

```bash
npm run build
npm start
# 访问 http://localhost:3001 → 完整应用可用
```

- [ ] **Step 3: 提交**

```bash
git add .
git commit -m "feat: 配置生产构建和静态文件托管"
```

---

## 验证清单

完成所有 chunk 后，进入 E2E 测试阶段验证以下场景：

### 后端 API（backend-e2e-tester）
- [ ] 注册 → 登录 → 获取用户信息
- [ ] 创建文件夹 → 重命名 → 删除
- [ ] 创建标签 → 更新颜色 → 删除
- [ ] 创建记事 → 更新 → 搜索 → 分页 → 删除
- [ ] 记事设置标签 → 按标签筛选
- [ ] 记事分配文件夹 → 按文件夹筛选
- [ ] 导出 Markdown → 导出 JSON → 导入 Markdown
- [ ] 数据隔离：用户 A 看不到用户 B 的数据

### 前端（frontend-e2e-tester）
- [ ] 注册新用户 → 自动登录
- [ ] 登录已有用户
- [ ] 创建/编辑/删除文件夹
- [ ] 创建/编辑/删除标签
- [ ] 创建/编辑/删除记事
- [ ] Markdown 编辑 + 实时预览
- [ ] 自动保存（等待 1.5 秒后确认）
- [ ] 搜索记事
- [ ] 按文件夹/标签筛选
- [ ] 暗色模式切换 + 持久化
- [ ] 导出 Markdown / JSON
- [ ] 导入 Markdown
- [ ] 移动端响应式（汉堡菜单、列表/编辑器切换）
