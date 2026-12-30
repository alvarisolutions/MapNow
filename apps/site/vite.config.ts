import { defineConfig } from 'vite'
import { resolve } from 'node:path'
import { libraryMarkup } from './library'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { storyContent } from './story-markup'
import {
  ListVideo,
  ArrowLeft,
  Link2,
  LogIn,
  ArrowUpRight,
  Menu,
  X,
  ArrowRight,
  CirclePlay,
  LockKeyhole,
  MapPin,
  Layers3,
  ScanText,
  RefreshCw,
  DraftingCompass,
  Leaf,
  Download,
  Maximize2,
  Play,
  Clock3,
  Printer,
  FileText,
  Plus,
  ArrowUp,
} from 'lucide-react'
import { sheets } from './sheets'
import { launchContent } from './launch'

const icons = {
  ListVideo,
  ArrowLeft,
  Link2,
  LogIn,
  ArrowUpRight,
  Menu,
  X,
  ArrowRight,
  CirclePlay,
  LockKeyhole,
  MapPin,
  Layers3,
  ScanText,
  RefreshCw,
  DraftingCompass,
  Leaf,
  Download,
  Maximize2,
  Play,
  Clock3,
  Printer,
  FileText,
  Plus,
  ArrowUp,
}

export default defineConfig({
  root: 'apps/site',
  build: {
    outDir: '../../dist-site',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: resolve('apps/site/index.html'),
        practice: resolve('apps/site/practice.html'),
        overview: resolve('apps/site/overview.html'),
        watch: resolve('apps/site/watch.html'),
        wattlebend: resolve('apps/site/wattlebend.html'),
        'map-library': resolve('apps/site/map-library.html'),
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5174,
    strictPort: true,
    fs: { allow: ['apps/site', 'node_modules'] },
  },
  plugins: [
    {
      name: 'static-site-markup',
      transformIndexHtml: {
        order: 'pre',
        handler(html) {
          if (html.includes('{{REFERENCE_LIBRARY}}'))
            return html.replace('{{REFERENCE_LIBRARY}}', () => libraryMarkup())
          const configured =
            process.env.MAPNOW_CONNECTED_STAGE === '1' && process.env.MAPNOW_RUNTIME_PROVISIONED === '1'
          const enquiries =
            process.env.MAPNOW_ENQUIRIES === 'enabled' &&
            !!process.env.SUPABASE_URL &&
            !!process.env.SUPABASE_PUBLISHABLE_KEY &&
            (configured || !!process.env.MAPNOW_ENQUIRY_KEY)
          const pilot =
            process.env.MAPNOW_CONNECTED_STAGE === '1' &&
            process.env.MAPNOW_PILOT === 'enabled' &&
            !!process.env.SUPABASE_URL &&
            !!process.env.SUPABASE_PUBLISHABLE_KEY &&
            (configured || !!process.env.MAPNOW_PILOT_KEY)
          return launchContent(storyContent(html), enquiries, pilot)
            .replace(
              '{{SHEETS}}',
              sheets
                .map(
                  ([id, title], i) =>
                    '<button type="button" aria-pressed="' +
                    (i === 4) +
                    '"><span>' +
                    id +
                    '</span>' +
                    title +
                    '{{ArrowRight}}</button>',
                )
                .join('\n'),
            )
            .replace(/\{\{(\w+)\}\}/g, (_, key: keyof typeof icons) => {
              const icon = icons[key]
              if (!icon) throw Error('Unknown icon ' + key)
              return renderToStaticMarkup(createElement(icon, { 'aria-hidden': true, focusable: false }))
            })
        },
      },
    },
  ],
})
