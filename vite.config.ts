import { defineConfig } from 'vitest/config'
import vue from '@vitejs/plugin-vue'

// vite.config 在 node 环境执行；typecheck 不引入 node 类型，此处窄声明即可。
declare const process: { env: Record<string, string | undefined> }

// 本地 e2e 冒烟可用 VITE_API_TARGET 指向其他后端端口（默认 8000 开发实例）。
const apiTarget = process.env.VITE_API_TARGET ?? 'http://127.0.0.1:8000'
const googleTag = /<!-- Google tag \(gtag\.js\) -->[\s\S]*?<!-- End Google tag -->/

export default defineConfig(({ command, mode }) => ({
  plugins: [vue(), {
    name: 'platform-html',
    transformIndexHtml(html: string) {
      if (mode === 'bilitoy') {
        return html.replace(googleTag, '<script defer src="https://s1.hdslb.com/bfs/seed/toy/app/sdk/toy-sdk.js"></script>')
          .replace(/\s*<link rel="manifest"[^>]*>/, '')
      }
      return command === 'serve' ? html.replace(googleTag, '') : html
    },
  }],
  ...(mode === 'bilitoy' ? { build: { outDir: 'dist-bilitoy', emptyOutDir: true } } : {}),
  css: {
    postcss: {
      plugins: [{
        postcssPlugin: 'webview-theme-colors',
        Once(root, { list }) {
          // Android WebView 114 可能把复合声明中的动态混色渲染为文字色。
          // 先用变量解析每层颜色，再将颜色传给边框或阴影。
          root.walkDecls(/^(border|box-shadow|text-shadow)$/, decl => {
            if (!decl.value.includes('color-mix(') || !decl.value.includes('var(')) return
            const layers = list.comma(decl.value).map((layer, index) => {
              const tokens = list.space(layer)
              const colorIndex = tokens.findIndex(token => token.startsWith('color-mix(') && token.includes('var('))
              if (colorIndex < 0) return layer
              const color = `--webview-${decl.prop}-color-${index}`
              decl.cloneBefore({ prop: color, value: tokens[colorIndex] })
              tokens[colorIndex] = `var(${color})`
              return tokens.join(' ')
            })
            decl.value = layers.join(', ')
          })
        },
      }],
    },
  },
  // 完整规则按需加载，提前优化解析器以免首次打开时开发页面重载。
  optimizeDeps: { include: ['markdown-it'] },
  test: {
    // Bound this checkout's tests; dependency-store snapshots and other worktrees are not this suite.
    dir: './src',
    // 单测只跑 src 下的 *.test.ts / *.spec.ts。Playwright 的 e2e（tests/e2e）走
    // `npm run test:e2e`，不能被 vitest 收集，否则 @playwright/test 的
    // test.describe.configure() 会在这里报错。
    exclude: ['**/node_modules/**', '**/dist/**', 'tests/e2e/**'],
  },
  // 相对 base：部署到未知子目录（如 /项目名/）也能加载资源。
  // 注意：静态站点须以「目录 + 尾斜杠」形式访问（/项目名/），否则 ./ 相对解析会错位。
  base: './',
  server: {
    port: 4173,
    /**
     * 开发服务器不该因为**编辑器/工具的原子写临时文件**而崩掉。
     * 实测：Agent 的写入是"临时目录 + 改名"，Windows 上 chokidar 去 watch 那个临时文件会拿到
     * EBUSY，而 Vite 对 watcher 的 error 事件是致命的 ⇒ 整个 dev server 退出，
     * 正在跑的 e2e 随即 net::ERR_CONNECTION_REFUSED。这里把这类临时产物排除掉。
     */
    watch: {
      ignored: ['**/tmp/**', '**/test-results/**', '**/*.tmpdir/**', '**/*.tmp', '**/.*.tmpdir/**'],
    },
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      },
      '/ws': {
        target: apiTarget,
        changeOrigin: true,
        ws: true,
      },
    }
  },
}))
