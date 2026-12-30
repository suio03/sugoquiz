import { useEffect, useState } from 'react'
import { PIECES, PIECE_NAME } from '../lib/game'

/** Nickname and piece, with an optional group name above them: the form for starting a group and for joining one. */
export function JoinForm({ withGroup, button, onSend }: { withGroup: boolean; button: string; onSend: (v: { group: string; name: string; piece: string }) => Promise<void> }) {
  const [group, setGroup] = useState('')
  const [name, setName] = useState('')
  const [piece, setPiece] = useState<string>(PIECES[0])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  // The nickname and piece used last time.
  useEffect(() => {
    try {
      setName(localStorage.getItem('sq_name') ?? '')
      const p = localStorage.getItem('sq_piece')
      if (p && (PIECES as readonly string[]).includes(p)) setPiece(p)
    } catch {}
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      localStorage.setItem('sq_name', name.trim())
      localStorage.setItem('sq_piece', piece)
    } catch {}
    try {
      await onSend({ group: group.trim(), name: name.trim(), piece })
    } catch (err) {
      setError(err instanceof Error ? err.message : '送信できませんでした')
      setBusy(false)
    }
  }

  return (
    <form className="form join" onSubmit={submit}>
      {withGroup && (
        <label>
          組の名前
          <input value={group} onChange={(e) => setGroup(e.target.value)} maxLength={16} required placeholder="例：山田家、3年2組" />
        </label>
      )}
      <label>
        あなたのニックネーム
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={10} required placeholder="例：お父さん" autoComplete="nickname" />
      </label>
      <fieldset className="pieces">
        <legend>コマを選ぶ</legend>
        {PIECES.map((p) => (
          <label key={p} className={p === piece ? 'piece-pick piece-on' : 'piece-pick'}>
            <input type="radio" name="piece" value={p} checked={p === piece} onChange={() => setPiece(p)} />
            <img src={`/stickers/${p}.webp`} alt={PIECE_NAME[p]} width="52" height="52" />
          </label>
        ))}
      </fieldset>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn btn-main" disabled={busy}>{busy ? '送信中…' : button}</button>
      <p className="fine">登録は不要です。ニックネームは同じ組の人と、招待リンクを知っている人に表示されます。</p>
    </form>
  )
}
