import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

export default defineConfig(({ mode }) => {
  /*
   * 双轨构建：
   * - 默认（在线部署 npm run build）：标准 ES 模块 + 动态 import 代码分割，
   *   将 1.89 MB 中文字体、pdf-lib 与 fontkit 拆入异步 chunk，仅在导出 PDF 时按需加载。
   * - 单文件模式（npm run build:single / --mode single）：IIFE 经典脚本 + 全量内联，
   *   确保双击 file:// 打开 trade-cost-engine.html 时不受浏览器不透明源 CORS 限制。
   */
  const single = mode === 'single';

  return {
    // 独立离线介绍页在仓库中链接单文件工具，在静态站点中链接 index 入口。
    plugins: [{
      name: 'project-introduction',
      generateBundle() {
        const source = readFileSync(new URL('./project-introduction.html', import.meta.url), 'utf8');
        this.emitFile({ type: 'asset', fileName: 'project-introduction.html', source: source.replace('href="trade-cost-engine.html"', 'href="index.html"') });
        const walkthrough = readFileSync(new URL('./china-import-walkthrough.html', import.meta.url), 'utf8');
        this.emitFile({ type: 'asset', fileName: 'china-import-walkthrough.html', source: walkthrough.replace('href="trade-cost-engine.html"', 'href="index.html"') });
      },
    }],
    // 相对路径：构建产物既能放在子目录，也能直接双击打开
    base: './',
    build: {
      target: 'es2020',
      cssCodeSplit: !single,
      assetsInlineLimit: single ? 100_000_000 : 4096,
      modulePreload: { polyfill: false },
      rollupOptions: {
        output: single
          ? {
              format: 'iife',
              inlineDynamicImports: true,
              entryFileNames: 'assets/[name].js',
              assetFileNames: 'assets/[name].[ext]',
            }
          : {
              format: 'es',
              entryFileNames: 'assets/[name]-[hash].js',
              chunkFileNames: 'assets/[name]-[hash].js',
              assetFileNames: 'assets/[name]-[hash].[ext]',
            },
      },
    },
  };
});
