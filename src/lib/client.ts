// Small helpers for the pages.

export async function api<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? {} : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const data = (await res.json().catch(() => ({}))) as T & { error?: string }
  if (!res.ok) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data
}

/** The app whose built-in browser this page is open in, if any. Links sent in LINE or Instagram open there, not in Safari or Chrome. */
export type InApp = 'line' | 'instagram' | 'facebook' | 'tiktok' | null
export function inAppBrowser(): InApp {
  const ua = navigator.userAgent
  if (/\bLine\//i.test(ua)) return 'line'
  if (/Instagram/i.test(ua)) return 'instagram'
  if (/FBAN|FBAV|FB_IAB/i.test(ua)) return 'facebook'
  if (/musical_ly|BytedanceWebview|TikTok/i.test(ua)) return 'tiktok'
  return null
}

type Props = Record<string, string | number>
const waiting: [string, Props][] = []
let timer = 0
/**
 * Sends an analytics event. Every event says which app's browser it came from (`app`: line, instagram, …, or browser),
 * since nobody on the team can open the site inside LINE to look. Events sent before the tracker has loaded wait for it.
 */
export function track(name: string, props?: Props) {
  const all: Props = { ...props, app: inAppBrowser() ?? 'browser' }
  const w = window as unknown as { plausible?: (n: string, o?: { props?: Props }) => void }
  if (w.plausible) return w.plausible(name, { props: all })
  waiting.push([name, all])
  if (timer) return
  let tries = 0
  timer = window.setInterval(() => {
    if (w.plausible) for (const [n, p] of waiting.splice(0)) w.plausible(n, { props: p })
    if (w.plausible || ++tries > 40) {
      window.clearInterval(timer)
      timer = 0
    }
  }, 250)
}

let backup = false
/**
 * Three seconds after the page starts, a tracker that has not loaded gets a second try from this site's own address:
 * some phones block the tracker's address. The events that waited are sent once it is there.
 */
export function backupTracker() {
  if (backup) return
  backup = true
  window.setTimeout(() => {
    if ((window as unknown as { plausible?: unknown }).plausible) return
    const s = document.createElement('script')
    s.src = '/rc/script.js'
    s.setAttribute('data-domain', 'sugoquiz.com')
    s.setAttribute('data-api', '/rc/event')
    document.head.appendChild(s)
  }, 3000)
}

let watching = false
/** Reports script errors as `Client Error` events (at most 3 a page load), so a page that breaks inside an app's browser shows up. */
export function watchErrors() {
  if (watching) return
  watching = true
  let left = 3
  const send = (msg: string, at: string) => {
    // A browser notice, not a failure: layout simply took one more frame. 'Script error.' is another site's script, with nothing to read. 'Java object is gone' is Instagram's own script on Android.
    if (/ResizeObserver loop|^Script error\.?$|Java object is gone/.test(msg)) return
    if (left-- > 0) track('Client Error', { msg: msg.slice(0, 120), at: at.slice(0, 80), path: location.pathname.replace(/\/(kumi|c)\/[a-z0-9]+/, '/$1/:id') })
  }
  window.addEventListener('error', (e) => send(e.message || 'error', `${(e.filename || '').split('/').pop()}:${e.lineno}`))
  window.addEventListener('unhandledrejection', (e) => send(String((e.reason as Error)?.message ?? e.reason), 'promise'))
}

const KEY = 'sq_days'
/** The days this browser finished, oldest first. */
export function finishedDays(): number[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((n) => Number.isInteger(n)) : []
  } catch {
    return []
  }
}
export function markFinished(day: number) {
  const days = finishedDays()
  if (!days.includes(day)) {
    days.push(day)
    try {
      localStorage.setItem(KEY, JSON.stringify(days.sort((a, b) => a - b).slice(-400)))
    } catch {}
  }
  return days
}
/** How many days in a row end at `day`. */
export function streakAt(days: number[], day: number) {
  let n = 0
  while (days.includes(day - n)) n++
  return n
}
