import { bindings, defineConfig, defineWorker } from "cf/config";

export default defineConfig({
  worker: defineWorker({
    name: "moontv",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-12-17",
    compatibilityFlags: ["nodejs_compat"],
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      // 如需使用 Cloudflare D1 数据库，请取消下面注释并填入你的 D1 数据库 ID（也可在 Cloudflare 控制台绑定名为 DB 的 D1 数据库）：
      DB: bindings.d1({ id: "" }),
      // 普通环境变量（与 Cloudflare 控制台保持一致，避免 cf deploy 报配置冲突）
      NEXT_PUBLIC_STORAGE_TYPE: bindings.text("d1"),
      NEXT_PUBLIC_ENABLE_REGISTER: bindings.text("false"),
    },
  }),
});
