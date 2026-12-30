import { waitUntil } from 'cloudflare:workers'

/**
 * Reports a player's action to Recount from the server. The tracker in the page loses about a third of the players in
 * the LINE and Instagram in-app browsers, so the counts that matter (played, finished, groups) are sent from here,
 * where every answer arrives. Names start with "Server" so they are never added to the page's own events.
 *
 * The visitor is the tracker's cookie when the page set one, so the event joins that browser visit; otherwise an id
 * made from the player's cookie. `tracker` says which: 0 means the tracker never ran in that browser.
 */
export function report(request: Request, pid: string, name: string, props: Record<string, string | number> = {}) {
  const url = new URL(request.url)
  if (url.hostname !== 'sugoquiz.com') return
  const h = request.headers
  const vid = /(?:^|;\s*)rc_vid=([A-Za-z0-9_-]{8,64})/.exec(h.get('cookie') ?? '')?.[1]
  // The page the player is on, with its utm tags, so a visit that starts here still has its source.
  const page = h.get('referer')?.startsWith('https://sugoquiz.com/') ? h.get('referer')! : 'https://sugoquiz.com/'
  const headers = new Headers({ 'content-type': 'text/plain', 'user-agent': h.get('user-agent') ?? '' })
  const ip = h.get('cf-connecting-ip')
  if (ip) headers.set('x-forwarded-for', ip)
  const country = (request as Request & { cf?: { country?: string } }).cf?.country
  if (country) headers.set('x-recount-country', country)
  const lang = h.get('accept-language')
  if (lang) headers.set('accept-language', lang)
  const body = { n: name, d: 'sugoquiz.com', u: page, v: vid ?? `p-${pid.replace(/-/g, '')}`, p: { ...props, tracker: vid ? 1 : 0 } }
  try {
    waitUntil(fetch('https://recount.tools/api/event', { method: 'POST', headers, body: JSON.stringify(body) }).then(() => {}, () => {}))
  } catch {
    // Outside a request (tests): nothing to report.
  }
}
