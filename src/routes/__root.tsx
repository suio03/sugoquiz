/// <reference types="vite/client" />
import { useEffect, type ReactNode } from 'react'
import { HeadContent, Link, Outlet, Scripts, createRootRoute } from '@tanstack/react-router'
import { SITE } from '../lib/game'
import { backupTracker, watchErrors } from '../lib/client'
import css from '../styles.css?url'

const TITLE = 'すごクイズ｜答えがたくさんある、毎日7問のすごろくクイズ'
const DESC = '「おでんの具を1つ」「都道府県を1つ」。正解がたくさんあるお題に答えて、ほかの人とかぶらないほど大きく進める毎日7問の無料クイズ。東海道や四国遍路をすごろくで旅しよう。'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content' },
      { title: TITLE },
      { name: 'description', content: DESC },
      { name: 'theme-color', content: '#121c37' },
      { property: 'og:site_name', content: 'すごクイズ' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESC },
      { property: 'og:type', content: 'website' },
      { property: 'og:url', content: SITE },
      { property: 'og:locale', content: 'ja_JP' },
      { property: 'og:image', content: `${SITE}/og.png` },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { property: 'og:image:alt', content: 'すごクイズ：答えがたくさんある、毎日7問のすごろくクイズ' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
    links: [
      { rel: 'stylesheet', href: css },
      { rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
    ],
    scripts: [{ src: 'https://recount.tools/js/script.js', defer: true, 'data-domain': 'sugoquiz.com' }],
  }),
  shellComponent: Shell,
  component: () => <Outlet />,
  notFoundComponent: () => (
    <main className="page">
      <h1>ページが見つかりません</h1>
      <p><Link to="/">今日のお題へ</Link></p>
    </main>
  ),
})

function Shell({ children }: { children: ReactNode }) {
  useEffect(watchErrors, [])
  useEffect(backupTracker, [])
  return (
    <html lang="ja">
      <head>
        <HeadContent />
      </head>
      <body>
        <header className="top">
          <div className="top-in">
            <Link to="/" className="logo">
              <img src="/favicon.svg" alt="" width="36" height="36" />
              <span>すご<em>クイズ</em></span>
            </Link>
            <nav>
              <Link to="/kumi">組で対戦</Link>
              <Link to="/kako">これまでのお題</Link>
              <Link to="/asobikata">遊び方</Link>
            </nav>
          </div>
          <div className="mizuhiki" />
        </header>
        {children}
        <div className="grow" />
        <footer className="foot">
          <div className="foot-in">
          <nav>
            <Link to="/">今日のお題</Link>
            <Link to="/kumi">組で対戦</Link>
            <Link to="/kako">これまでのお題</Link>
            <Link to="/tabi">旅と番付</Link>
            <Link to="/asobikata">遊び方</Link>
            <Link to="/toukou">お題を投稿する</Link>
            <Link to="/oshirase">お知らせ</Link>
          </nav>
          <p>答えのまちがいや抜けを見つけたら、答えたあとの「これも正解では？」から教えてください。</p>
          <p>© すごクイズ</p>
          </div>
        </footer>
        <Scripts />
      </body>
    </html>
  )
}
