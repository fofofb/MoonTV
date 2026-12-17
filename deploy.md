# MoonTV Cloudflare Workers 部署指南

本项目已从原先的 Cloudflare Pages（`@cloudflare/next-on-pages`）迁移为 **Cloudflare Workers** 原生部署方式，基于 `vinext` + `Vite` + `@cloudflare/vite-plugin` + Cloudflare 官方 `cf` CLI 构建运行。

---

## 一、迁移变更概览

- **移除**：`@cloudflare/next-on-pages` 依赖与 `pages:build` 脚本
- **新增**：
  - `cloudflare.config.ts`：Cloudflare Workers 配置文件（已启用 `nodejs_compat` 与静态资源绑定）
  - `vite.config.ts`：`vinext` + `@cloudflare/vite-plugin` 构建配置
- **适配**：
  - `src/lib/d1.db.ts`：通过 `cloudflare:workers` 的 `env.DB` 读取 D1 数据库绑定（兼容 `process.env.DB` 降级）
  - `src/lib/db.ts`：改为运行时动态读取 `NEXT_PUBLIC_STORAGE_TYPE`，避免 Workers 环境变量延迟注入问题
  - `scripts/*.js` & `next.config.js`：适配 ESM（`"type": "module"`）
  - `package.json`：统一 `dev` / `build` / `preview` / `deploy` 脚本，并自动在构建前执行 `config.json` 与 `manifest.json` 生成脚本

---

## 二、前置环境要求

- **Node.js**：推荐 Node.js 20 LTS 或更高版本（本项目已在 Node.js 24 下验证）
- **pnpm**：推荐使用项目指定的 pnpm 10（如本机未全局安装 pnpm，可执行 `corepack enable` 启用）
- **Cloudflare 账号**：免费版 Workers 即可部署运行

---

## 三、部署方式一：Cloudflare 控制台连接 GitHub 自动部署（推荐）

先将代码推送到你的 GitHub 仓库（见文末推送命令），然后按以下步骤操作：

1. 登录 [Cloudflare Dashboard](https://dash.cloudflare.com/)。
2. 进入左侧菜单 **计算（Workers） -> Workers 和 Pages**，点击 **创建**。
3. 选择 **从 Git 仓库导入**（Workers），连接并选择你的 `MoonTV` 仓库。
4. 配置构建与部署命令：
   - **项目名称**：`moontv`（或自定义，需与 `cloudflare.config.ts` 中 `name` 一致或按需修改）
   - **构建命令**：
     ```bash
     pnpm install --frozen-lockfile && pnpm run build
     ```
   - **部署命令**：
     ```bash
     npx cf deploy --prebuilt
     ```
   - **根目录**：留空（项目根目录）
5. 点击 **保存并部署**，等待首次构建部署完成。
6. 部署完成后，进入该 Worker 的 **设置 -> 变量和机密**，至少添加以下密钥（建议选择 **密钥 / Secret** 类型）：
   - `PASSWORD`：访问密码（必填，否则首页会跳转到 `/warning` 提示页）
7. 保存变量后，触发一次重新部署（或直接在设置中点击部署），即可通过分配的 `*.workers.dev` 域名或自定义域名访问。

---

## 四、部署方式二：本地 CLI 直接部署

### 1. 安装依赖

```bash
pnpm install
```

> 若系统未安装全局 `pnpm`，可使用 `corepack pnpm install`。

### 2. 登录 Cloudflare

```bash
npx cf auth login
```

按终端提示在浏览器中完成授权登录，可通过 `npx cf auth whoami` 验证登录状态。

### 3. 本地开发与生产预览（可选）

```bash
# 本地开发模式（默认端口 3000）
pnpm run dev

# 生产构建
pnpm run build

# 本地 workerd 运行时预览构建产物
pnpm run preview
```

### 4. 一键部署到 Cloudflare Workers

```bash
pnpm run deploy
```

或分步构建并部署：

```bash
pnpm run build
npx cf deploy --prebuilt
```

### 5. 配置线上环境变量 / 密钥（以及解决 `cf deploy` 变量冲突）

Cloudflare Workers 的环境变量分为两类：
- **普通明文变量（`vars`）**：如 `NEXT_PUBLIC_STORAGE_TYPE`、`NEXT_PUBLIC_ENABLE_REGISTER`、`SITE_NAME` 等。
  - **推荐在 `cloudflare.config.ts` 的 `worker.env` 中使用 `bindings.text(...)` 声明**：
    ```ts
    env: {
      ASSETS: bindings.assets(),
      DB: bindings.d1({ id: "你的-D1-Database-ID" }),
      NEXT_PUBLIC_STORAGE_TYPE: bindings.text("d1"),
      NEXT_PUBLIC_ENABLE_REGISTER: bindings.text("false"),
    },
    ```
  - 也可在 Cloudflare 控制台 **Workers -> moontv -> 设置 -> 变量和机密** 中添加。
- **敏感密钥（`Secret`）**：如 `PASSWORD`、`USERNAME`、`UPSTASH_TOKEN` 等，切勿明文写入 `cloudflare.config.ts` 或提交到 Git。
  - 可在 Cloudflare 控制台 **Workers -> moontv -> 设置 -> 变量和机密** 中选择 **密钥 / Secret** 类型添加。
  - 或准备本地 `.env.production` 文件（**切勿提交到 Git**），部署时一并上传密钥：
    ```env
    PASSWORD=你的强密码
    USERNAME=admin
    ```
    ```bash
    npx cf deploy --prebuilt --secrets-file .env.production
    ```

> **常见报错：`The local configuration being used ... differs from the remote configuration ... Aborting the upload operation because of conflicts`**
>
> **原因**：你在 Cloudflare 控制台手动添加了明文环境变量（例如 `NEXT_PUBLIC_STORAGE_TYPE`、`NEXT_PUBLIC_ENABLE_REGISTER`），但本地 `cloudflare.config.ts` 的 `env` 中没有声明它们。`cf deploy` 检测到本地配置与远程不一致，为防止覆盖删除远程变量而中止部署（密钥 Secret 不会被覆盖）。
>
> **解决方法（二选一）**：
> 1. **推荐**：将远程的明文变量同步写入本地 `cloudflare.config.ts` 的 `worker.env`（使用 `bindings.text("值")`），然后再执行 `pnpm run deploy`。
> 2. **强制覆盖**：如果你确定要以本地 `cloudflare.config.ts` 为准覆盖远程明文变量，执行：
>    ```bash
>    npx cf deploy --prebuilt --force
>    ```

---

## 五、存储模式配置

MoonTV 在 Cloudflare Workers 下支持 3 种存储模式：

### 模式 1：localStorage（默认，最简单）

- 无需额外数据库，播放记录与收藏保存在浏览器本地。
- 只需配置环境变量 `PASSWORD`。

### 模式 2：Cloudflare D1 数据库（推荐，支持多账户、跨设备同步与 `/admin` 管理后台）

1. **创建 D1 数据库**：
   - 在 Cloudflare 控制台进入 **存储和数据库 -> D1 SQL 数据库 -> 创建数据库**（名称例如 `moontv-db`），记下生成的 **Database ID**。
   - 或使用 CLI 创建：
     ```bash
     npx cf d1 create moontv-db
     ```

2. **初始化数据库表结构与索引**：
   - 打开刚刚创建的 D1 数据库，进入 **Console / Explore Data**。
   - 复制项目根目录 [D1初始化.md](./D1初始化.md) 中的全部 SQL 语句，粘贴并点击 **Execute / Run All** 执行完成。

3. **绑定 D1 数据库到 Worker**（二选一）：
   - **方式 A（控制台绑定）**：进入 Worker `moontv` -> **设置 -> 绑定 -> 添加 -> D1 数据库**，变量名称必须填写 **`DB`**，选择你创建的数据库并保存。
   - **方式 B（配置文件绑定）**：编辑 `cloudflare.config.ts`，取消注释 `DB` 行并填入你的 Database ID：
     ```ts
     env: {
       ASSETS: bindings.assets(),
       DB: bindings.d1({ id: "你的-D1-Database-ID" }),
       NEXT_PUBLIC_STORAGE_TYPE: bindings.text("d1"),
       NEXT_PUBLIC_ENABLE_REGISTER: bindings.text("false"),
     },
     ```

4. **配置环境变量 / 密钥**：
   - `NEXT_PUBLIC_STORAGE_TYPE` = `d1`
   - `USERNAME` = 站长管理员用户名（例如 `admin`）
   - `PASSWORD` = 站长管理员密码（建议使用密钥）
   - `NEXT_PUBLIC_ENABLE_REGISTER` = `false`（建议保持关闭公网注册）

5. **重新部署**：保存后重新部署 Worker，登录站长账号后即可访问 `/admin` 进行源站和用户管理。

### 模式 3：Upstash Redis

1. 在 [Upstash](https://upstash.com/) 创建 Redis 实例，获取 **REST URL** 与 **REST TOKEN**。
2. 在 Worker 环境变量中设置：
   - `NEXT_PUBLIC_STORAGE_TYPE` = `upstash`
   - `UPSTASH_URL` = 你的 REST URL
   - `UPSTASH_TOKEN` = 你的 REST TOKEN（建议使用密钥）
   - `USERNAME` = 站长管理员用户名
   - `PASSWORD` = 站长管理员密码（建议使用密钥）
3. 重新部署生效。

---

## 六、环境变量说明

| 变量名 | 说明 | 可选值 | 默认值 |
| --- | --- | --- | --- |
| `PASSWORD` | 访问密码（非 localStorage 模式下为站长密码） | 任意强密码 | 空（未设置会跳转 `/warning`） |
| `USERNAME` | 非 localStorage 模式下的站长用户名 | 任意字符串 | 空 |
| `SITE_NAME` | 站点名称 | 任意字符串 | `MoonTV` |
| `ANNOUNCEMENT` | 站点公告内容 | 任意字符串 | 默认免责声明 |
| `NEXT_PUBLIC_STORAGE_TYPE` | 数据存储方式 | `localstorage` / `d1` / `upstash` | `localstorage` |
| `UPSTASH_URL` | Upstash Redis REST URL | URL | 空 |
| `UPSTASH_TOKEN` | Upstash Redis REST Token | Token | 空 |
| `NEXT_PUBLIC_ENABLE_REGISTER` | 是否开放注册（仅非 localStorage 生效） | `true` / `false` | `false` |
| `NEXT_PUBLIC_SEARCH_MAX_PAGE` | 搜索接口最大拉取页数 | `1` - `50` | `5` |
| `NEXT_PUBLIC_IMAGE_PROXY` | 浏览器端图片代理前缀 | URL 前缀 | 空 |
| `NEXT_PUBLIC_DOUBAN_PROXY` | 浏览器端豆瓣数据代理前缀 | URL 前缀 | 空 |
| `NEXT_PUBLIC_DISABLE_YELLOW_FILTER` | 是否关闭敏感内容过滤 | `true` / `false` | `false` |

---

## 七、自定义资源站配置

- 直接编辑项目根目录的 `config.json` 增删或修改资源站与自定义分类。
- 每次执行 `pnpm run build` 或 `pnpm run deploy` 时，会自动运行 `scripts/convert-config.js` 将 `config.json` 编译进 `src/lib/runtime.ts`。
- 推送到 GitHub 后，Cloudflare Workers 会自动重新构建并生效。

---

## 八、全新推送到已有 GitHub 仓库命令

目标仓库：`https://github.com/fofofb/MoonTV.git`

> ⚠️ 以下命令中的 `--force` 会**覆盖**远程仓库 `main` 分支的现有内容，请确认目标仓库内没有需要保留的旧代码后再执行。

### 方式一：彻底清空旧 Git 历史，作为全新仓库推送（推荐）

#### Windows PowerShell：

```powershell
cd D:\Users\A\Desktop\MoonTV

# 1. 删除原有 .git 目录，彻底清除旧提交历史
Remove-Item -Recurse -Force .git

# 2. 重新初始化 Git 仓库并指定主分支为 main
git init -b main

# 3. 添加所有文件并创建首次提交
git add .
git commit -m "feat: migrate MoonTV to Cloudflare Workers deployment"

# 4. 关联你的 GitHub 仓库并强制推送
git remote add origin https://github.com/fofofb/MoonTV.git
git push -u origin main --force
```

#### Git Bash / macOS / Linux：

```bash
cd /d/Users/A/Desktop/MoonTV

rm -rf .git
git init -b main
git add .
git commit -m "feat: migrate MoonTV to Cloudflare Workers deployment"
git remote add origin https://github.com/fofofb/MoonTV.git
git push -u origin main --force
```

### 方式二：保留原有提交历史，仅更换远程地址并强制推送

```bash
cd D:\Users\A\Desktop\MoonTV

# 1. 提交当前迁移改动
git add .
git commit -m "feat: migrate MoonTV to Cloudflare Workers deployment"

# 2. 将远程 origin 修改为你的仓库地址
git remote set-url origin https://github.com/fofofb/MoonTV.git

# 3. 强制推送到 main 分支
git push -u origin main --force
```
