import { createFileRoute } from '@tanstack/react-router'
import { SITE, dayOf } from '../lib/game'

export const Route = createFileRoute('/sitemap.xml')({
  server: {
    handlers: {
      GET: () => {
        const paths = ['/', '/kako', '/asobikata', '/toukou', '/oshirase', '/tabi']
        // Past days only: today's answers are not public yet.
        for (let d = dayOf(Date.now()) - 1; d >= 1; d--) paths.push(`/kako/${d}`)
        const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${paths.map((p) => `  <url><loc>${SITE}${p}</loc></url>`).join('\n')}\n</urlset>\n`
        return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8' } })
      },
    },
  },
})
