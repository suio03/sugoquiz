// Sending a link. LINE is the one big button (where families and friends already talk); copy, the phone's own share
// sheet and X are small ones under it. Plain buttons, not links: content blockers hide links to share pages.
import { useEffect, useState } from 'react'
import { inAppBrowser, track } from '../lib/client'

export const ShareIcon = {
  instagram: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2">
      <rect x="3" y="3" width="18" height="18" rx="5.5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  ),
  line: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2.5C6.2 2.5 1.5 6.3 1.5 11c0 4.2 3.7 7.7 8.8 8.4.3.1.8.2.9.5.1.3.1.7 0 1l-.1.9c0 .3-.2 1 .9.5s6-3.5 8.2-6.1c1.5-1.6 2.3-3.3 2.3-5.2C22.5 6.3 17.8 2.5 12 2.5Z" />
      <path fill="#06c755" d="M6.3 13.4h2.1c.3 0 .5-.2.5-.5s-.2-.5-.5-.5H6.8V9c0-.3-.2-.5-.5-.5s-.5.2-.5.5v3.9c0 .3.2.5.5.5Zm3.4-.5V9c0-.3-.2-.5-.5-.5s-.5.2-.5.5v3.9c0 .3.2.5.5.5s.5-.2.5-.5Zm4.6 0V9c0-.3-.2-.5-.5-.5s-.5.2-.5.5v2.4l-2-2.7a.5.5 0 0 0-.9.3v3.9c0 .3.2.5.5.5s.5-.2.5-.5v-2.4l2 2.7c.1.1.2.2.4.2h.2c.2-.1.3-.3.3-.5Zm3.4-2.4c.3 0 .5-.2.5-.5s-.2-.5-.5-.5h-1.6V9h1.6c.3 0 .5-.2.5-.5s-.2-.5-.5-.5h-2.1c-.3 0-.5.2-.5.5v3.9c0 .3.2.5.5.5h2.1c.3 0 .5-.2.5-.5s-.2-.5-.5-.5h-1.6v-.9h1.6Z" />
    </svg>
  ),
  x: (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M18.9 1.2h3.7l-8 9.2L24 22.8h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9 6.1-6.9Zm-1.3 19.5h2L6.5 3.2H4.3l13.3 17.5Z" />
    </svg>
  ),
  more: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v12M7 8l5-5 5 5" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </svg>
  ),
  copy: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="9" width="12" height="12" rx="2.5" />
      <path d="M5 15H4.5A1.5 1.5 0 0 1 3 13.5v-9A1.5 1.5 0 0 1 4.5 3h9A1.5 1.5 0 0 1 15 4.5V5" />
    </svg>
  ),
  check: (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  ),
}

export function openOut(url: string) {
  const w = window.open(url, '_blank')
  if (w) w.opener = null
  else location.href = url
}

export async function copyText(text: string) {
  try {
    // Some browsers leave the promise pending (unfocused page): don't wait on it forever.
    const ok = await Promise.race([
      navigator.clipboard.writeText(text).then(() => true),
      new Promise<false>((r) => window.setTimeout(() => r(false), 1200)),
    ])
    if (ok) return true
    throw new Error('clipboard')
  } catch {
    // In-app browsers: copy through a hidden field.
    const t = document.createElement('textarea')
    t.value = text
    t.setAttribute('readonly', '')
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.appendChild(t)
    t.select()
    const ok = document.execCommand('copy')
    t.remove()
    return ok
  }
}

/** The link with where it was sent from. Kept short (`?ref=line`): a long tail of tracking words in a chat message looks like an ad. */
export const tagged = (url: string, via: string) => `${url}${url.includes('?') ? '&' : '?'}ref=${via}`
export const lineHref = (text: string, url: string) => `https://line.me/R/share?text=${encodeURIComponent(`${text}\n${url}`)}`
/** Only phones and tablets: a computer's share sheet has little in it. */
export function useSheet() {
  const [sheet, setSheet] = useState(false)
  useEffect(() => setSheet(typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches), [])
  return sheet
}

/** Kinds of group chat, named so the sender thinks of each one ("there is the family chat too") instead of a vague "share". */
export const KINDS = [
  { id: 'family', label: '家族' },
  { id: 'best', label: '親友' },
  { id: 'work', label: '職場' },
  { id: 'club', label: 'サークル' },
  { id: 'class', label: '同級生' },
] as const

/** One chip per kind of group chat; each opens LINE with the same words. */
export function Kinds({ text, url, event, from }: { text: string; url: string; event: string; from: string }) {
  const [sent, setSent] = useState<string[]>([])
  return (
    <div className="kinds">
      {KINDS.map((k) => (
        <button
          key={k.id}
          type="button"
          className={sent.includes(k.id) ? 'kind kind-on' : 'kind'}
          onClick={() => {
            track(event, { via: 'line', from, kind: k.id })
            setSent((v) => [...v, k.id])
            openOut(lineHref(text, tagged(url, 'line')))
          }}
        >
          {sent.includes(k.id) && <span className="kind-ok">{ShareIcon.check}</span>}
          {k.label}
        </button>
      ))}
    </div>
  )
}

type Props = {
  /** The words, without the link. */
  text: string
  /** The page to open, without tracking words. */
  url: string
  /** The analytics event; it gets `via` and `from`. */
  event: string
  from: string
  /** The words on the big LINE button. Without them LINE is a small button like the others. */
  lineLabel?: string
  /** What the copy button is called, and whether it copies the words too or the link alone. */
  copyLabel: string
  copyLinkOnly?: boolean
  x?: boolean
  /** Without it there is no Instagram button. */
  noIg?: boolean
  hashtag?: boolean
  onSent?: () => void
}

export default function Share({ text, url, event, from, lineLabel, copyLabel, copyLinkOnly, x, noIg, hashtag, onSent }: Props) {
  const [note, setNote] = useState('')
  const sheet = useSheet()
  const [inApp, setInApp] = useState<ReturnType<typeof inAppBrowser>>(null)
  useEffect(() => setInApp(inAppBrowser()), [])
  const line = () => {
    track(event, { via: 'line', from })
    onSent?.()
    openOut(lineHref(text, tagged(url, 'line')))
  }
  const copy = async () => {
    const ok = await copyText(copyLinkOnly ? tagged(url, 'copy') : `${text}\n${tagged(url, 'copy')}`)
    // Says where to paste it: a copied link that stays in the clipboard brings no one.
    setNote(ok ? (copyLinkOnly ? 'リンクをコピーしました。グループに貼りつけよう！' : 'コピーしました。LINEやSNSに貼りつけよう！') : 'コピーできませんでした')
    if (!ok) return
    track(event, { via: 'copy', from })
    onSent?.()
  }
  // Instagram takes no link from a button: the link is copied, and the words say where to paste it.
  const instagram = async () => {
    const ok = await copyText(tagged(url, 'instagram'))
    setNote(ok ? 'リンクをコピーしました。InstagramのDMか、ストーリーのリンクスタンプに貼ってね。' : 'コピーできませんでした')
    if (!ok) return
    track(event, { via: 'instagram', from })
    onSent?.()
  }
  const ig = (
    <button key="ig" type="button" className="mini" onClick={instagram}><span className="mini-ic m-ig">{ShareIcon.instagram}</span>Instagram</button>
  )
  // Inside Instagram's own browser its button comes first.
  const igFirst = !noIg && inApp === 'instagram'
  return (
    <div className="send">
      {lineLabel && (
        <button type="button" className="btn btn-line" onClick={line}>
          <span className="btn-ic">{ShareIcon.line}</span>{lineLabel}
        </button>
      )}
      <div className="send-minis">
        {!lineLabel && (
          <button type="button" className="mini" onClick={line}><span className="mini-ic m-line">{ShareIcon.line}</span>LINE</button>
        )}
        {igFirst && ig}
        <button type="button" className="mini" onClick={copy}><span className="mini-ic m-copy">{ShareIcon.copy}</span>{copyLabel}</button>
        {!igFirst && !noIg && ig}
        {sheet && (
          <button type="button" className="mini" onClick={async () => { try { await navigator.share({ text, url: tagged(url, 'share') }); track(event, { via: 'sheet', from }); onSent?.() } catch {} }}>
            <span className="mini-ic m-more">{ShareIcon.more}</span>その他
          </button>
        )}
        {x && (
          <button type="button" className="mini" onClick={() => { track(event, { via: 'x', from }); openOut(`https://x.com/intent/post?${new URLSearchParams({ text, url: tagged(url, 'x'), ...(hashtag ? { hashtags: 'すごクイズ' } : {}) })}`) }}>
            <span className="mini-ic m-x">{ShareIcon.x}</span>X
          </button>
        )}
      </div>
      {note && <p className="send-note" role="status">{note}</p>}
    </div>
  )
}
