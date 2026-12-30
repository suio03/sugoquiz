import { useState } from 'react'
import { Link, createFileRoute } from '@tanstack/react-router'
import { PREFS, SITE, SUBJECTS } from '../lib/game'
import { api, track } from '../lib/client'

export const Route = createFileRoute('/toukou')({
  head: () => ({
    meta: [{ title: 'お題を投稿する｜すごクイズ' }, { name: 'description', content: 'すごクイズのお題を募集しています。答えがたくさんあるお題を送ってください。' }],
    links: [{ rel: 'canonical', href: SITE + '/toukou' }],
  }),
  component: Page,
})

function Page() {
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle')
  const [error, setError] = useState('')
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const f = Object.fromEntries(new FormData(e.currentTarget))
    setState('busy')
    setError('')
    try {
      await api('/api/suggest', f)
      setState('done')
      track('Suggest')
    } catch (err) {
      setError(err instanceof Error ? err.message : '送信できませんでした')
      setState('idle')
    }
  }
  return (
    <main className="page">
      <h1>お題を投稿する</h1>
      <p>「答えがたくさんあるお題」を募集しています。10個以上の正解が思いつくものが向いています。採用されたら「〇〇さん（大阪府）のお題」として出題します。</p>
      {state === 'done' ? (
        <div className="card">
          <h2>ありがとうございます</h2>
          <p>お題を受け取りました。</p>
          <p><button className="btn" onClick={() => setState('idle')}>もう1つ投稿する</button>　<Link to="/">今日のお題へ</Link></p>
        </div>
      ) : (
        <form className="form" onSubmit={submit}>
          <label>
            <span>お題 <span className="must">必須</span></span>
            <input name="question" required minLength={4} maxLength={120} placeholder="例：コンビニのおにぎりの具を1つ" />
          </label>
          <label>
            ジャンル
            <select name="subject" defaultValue="">
              <option value="">えらばない</option>
              {SUBJECTS.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
          <label>
            正解の例
            <textarea name="answers" maxLength={300} rows={3} placeholder="例：ツナマヨ、鮭、梅、昆布" />
          </label>
          <div className="row">
            <label>
              お名前（ニックネーム）
              <input name="name" maxLength={20} placeholder="例：たろう" />
            </label>
            <label>
              都道府県
              <select name="pref" defaultValue="">
                <option value="">えらばない</option>
                {PREFS.map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-main" disabled={state === 'busy'}>{state === 'busy' ? '送信中' : '投稿する'}</button>
        </form>
      )}
    </main>
  )
}
