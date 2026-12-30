import handler from '@tanstack/react-start/server-entry'
import { handleApi, type E } from './server/api'

const RECOUNT = 'https://recount.tools'

/**
 * The analytics tracker and its events through this site's own address, for browsers where recount.tools cannot be
 * reached (filtering apps on phones block addresses they do not know). Recount takes the visitor's IP and country from
 * the headers set here because the request comes from this site's Worker. Each event is marked `relay: 1`.
 */
async function relay(request: Request, url: URL): Promise<Response> {
  if (url.pathname === '/rc/script.js' && request.method === 'GET') {
    const res = await fetch(`${RECOUNT}/js/script.js`, { cf: { cacheTtl: 3600, cacheEverything: true } })
    if (!res.ok) return new Response('', { status: 502 })
    return new Response(res.body, { headers: { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600' } })
  }
  if (url.pathname === '/rc/event' && request.method === 'POST') {
    const text = (await request.text()).slice(0, 8000)
    let body: Record<string, unknown>
    try { body = JSON.parse(text) as Record<string, unknown> } catch { return new Response('', { status: 400 }) }
    if (!body || typeof body !== 'object' || body.d !== 'sugoquiz.com') return new Response('', { status: 400 })
    body.p = { ...(typeof body.p === 'object' && body.p ? body.p : {}), relay: '1' }
    const headers = new Headers({ 'content-type': 'text/plain', 'user-agent': request.headers.get('user-agent') ?? '' })
    const ip = request.headers.get('cf-connecting-ip')
    if (ip) headers.set('x-forwarded-for', ip)
    const country = (request as Request & { cf?: { country?: string } }).cf?.country
    if (country) headers.set('x-recount-country', country)
    const lang = request.headers.get('accept-language')
    if (lang) headers.set('accept-language', lang)
    const res = await fetch(`${RECOUNT}/api/event`, { method: 'POST', headers, body: JSON.stringify(body) })
    return new Response(null, { status: res.ok ? 202 : 502 })
  }
  return new Response('Not found', { status: 404 })
}

export default {
  async fetch(request: Request, env: E): Promise<Response> {
    const url = new URL(request.url)
    // Plain http and www both go to https://sugoquiz.com in one hop. Not on a developer's machine, which has no https.
    const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    const www = url.hostname.startsWith('www.')
    if (www || (url.protocol === 'http:' && !local)) {
      if (www) url.hostname = url.hostname.slice(4)
      url.protocol = 'https:'
      return Response.redirect(url.toString(), 301)
    }
    if (url.pathname.startsWith('/rc/')) return relay(request, url)
    if (url.pathname.startsWith('/api/')) {
      try {
        return await handleApi(request, env, url)
      } catch (e) {
        console.error('api failed', url.pathname, e)
        return Response.json({ error: 'server error' }, { status: 500 })
      }
    }
    if (url.pathname.startsWith('/assets/')) return new Response('Not found', { status: 404 })
    if (request.method === 'GET' || request.method === 'HEAD') {
      const asset = await env.ASSETS.fetch(request)
      if (asset.status !== 404) return asset
    }
    const page = await handler.fetch(request)
    if (local) return page
    // Browsers that have been here once ask for https from then on.
    const res = new Response(page.body, page)
    res.headers.set('strict-transport-security', 'max-age=31536000')
    return res
  },
}
