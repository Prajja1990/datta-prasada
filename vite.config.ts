import { createElement as h, Suspense } from 'react'
import { renderToString } from 'react-dom/server'
import { MenuFrame, StoreFrame } from './src/components/common/MenuFrame.tsx'
import { menuCopy } from './src/locales/menuCopy.ts'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), {
    name: 'menu-first-paint',
    transformIndexHtml(html, context) {
      // The initial stylesheet is about 11 KB compressed. Avoid a second
      // network round trip before the browser can paint the menu.
      const bundle = context.bundle
      if (bundle) {
        html = html.replace(/<link rel="stylesheet" crossorigin href="\/(assets\/index-[\w-]+\.css)">/, (link, file: string) => {
          const css = bundle[file]
          if (css?.type !== 'asset' || typeof css.source !== 'string' || css.source.length > 100000) return link
          return '<style>' + css.source + '</style>'
        })
      }
      const render = (copy: typeof menuCopy.en) => renderToString(
        h(Suspense, null, h(StoreFrame, { children: h(MenuFrame, { copy }) }))
      )
      const en = render(menuCopy.en)
      const kn = render(menuCopy.kn)
      if (!en.includes(menuCopy.en.title) || !kn.includes(menuCopy.kn.title)) throw Error('Menu rendering failed')
      return html.replace('__MENU_EN__', () => en).replace('__MENU_KN__', () => kn)
    },
  }],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/node_modules/@supabase/')) return 'supabase'
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react'
        },
      },
    },
  },
})
