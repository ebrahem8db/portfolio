import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CONTENT, CONTACT, WORLD_ORDER, PROJECTS, HAS_PROJECTS, SKILLS } from './content.js'
import { Experience, TIMELINE, CHAPTERS, stopProgress, pickTier, BODIES } from './experience/Experience.js'
import Snake from './ui/Snake.jsx'

const SIDE = Object.fromEntries(BODIES.map((b) => [b.id, b.side]))

const PER_SHEET = 3
const WORLDS = WORLD_ORDER.filter((id) => id !== 'projects' || HAS_PROJECTS)
const COUNT = Object.fromEntries(SKILLS.map((k) => [k, PROJECTS.filter((p) => p.skill === k).length]))

const isLatin = (list) => list.every((x) => /^[\x20-\x7E]+$/.test(x))

function readLang() {
  try { const v = localStorage.getItem('lang'); if (v === 'ar' || v === 'en') return v } catch { /* storage may be unavailable */ }
  return 'en'
}

function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2')) } catch { return false }
}

export default function App() {
  const [lang, setLang] = useState(readLang)
  const [ready, setReady] = useState(false)
  const [stop, setStop] = useState('hero')
  const [snake, setSnake] = useState(false)
  const [sheet, setSheet] = useState(0)
  const [plain] = useState(() => !hasWebGL() || new URLSearchParams(location.search).has('plain'))
  const t = CONTENT[lang]
  const canvasRef = useRef(null)
  const rootRef = useRef(null)
  const expRef = useRef(null)

  useLayoutEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = t.dir
    try { localStorage.setItem('lang', lang) } catch { /* ignore */ }
  }, [lang, t.dir])

  useEffect(() => {
    if (plain) { setReady(true); return }
    const root = rootRef.current
    const q = (s) => root.querySelector(s)
    const panels = {}
    root.querySelectorAll('[data-chapter]').forEach((el) => { panels[el.dataset.chapter] = el })
    const params = new URLSearchParams(location.search)
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let exp
    try {
      exp = new Experience({
        canvas: canvasRef.current,
        tier: params.get('tier') || pickTier(),
        still: params.has('still'),
        reducedMotion: reduced,
        ui: { root, panels, reticle: q('.reticle'), marker: q('.route'), labels: { kotlin: q('[data-label="kotlin"]'), dart: q('[data-label="dart"]') }, onStop: setStop },
      })
    } catch (err) {
      console.error(err)
      root.classList.add('is-plain'); setReady(true)
      return
    }
    expRef.current = exp
    window.__exp = exp
    const id = requestAnimationFrame(() => setReady(true))
    return () => { cancelAnimationFrame(id); exp.dispose(); expRef.current = null }
  }, [plain])

  // the handwritten note needs its fonts before it can be drawn
  useEffect(() => {
    const exp = expRef.current
    if (!exp) return
    let live = true
    const draw = () => live && exp.setNote(lang, t.note)
    draw()
    const font = lang === 'ar' ? '700 84px "Aref Ruqaa"' : '700 96px "Caveat Variable"'
    document.fonts?.load(font, t.note[0]).then(draw).catch(() => {})
    return () => { live = false }
  }, [lang, t.note, ready])

  const go = (id) => expRef.current?.scrollToProgress(stopProgress(id))
  const scrollHeight = useMemo(() => `${Math.round(TIMELINE.total * 100 + 100)}vh`, [])

  return (
    <div ref={rootRef} className={`site ${plain ? 'is-plain' : ''} ${ready ? 'is-ready' : ''}`} data-scene="night">
      {!plain && <canvas ref={canvasRef} className="stage" aria-hidden="true" />}
      {!plain && <div className="scroll-space" style={{ height: scrollHeight }} />}

      <div className="loader" aria-hidden={ready}>
        <span className="wordmark">e.db</span>
        <span className="loader-text">{t.loading}</span>
      </div>

      <header className="top">
        <a className="wordmark" href="#top" onClick={(e) => { e.preventDefault(); plain ? window.scrollTo({ top: 0 }) : go('hero') }} aria-label="e.db">e.db</a>
        <div className="top-actions">
          <a className="skip" href="#contact" onClick={(e) => { if (!plain) { e.preventDefault(); go('dawn') } }}>{t.skip}</a>
          <button className="lang" onClick={() => setLang(lang === 'en' ? 'ar' : 'en')} aria-label={t.switchLabel} lang={lang === 'en' ? 'ar' : 'en'}>{t.switchTo}</button>
        </div>
      </header>

      <main className="hud">
        {plain && <p className="plain-note">{t.plain}</p>}

        <section className="panel panel-hero" data-chapter="hero" id="top">
          <h1 className="hero-name">{t.hero.name.map((n) => <span key={n}>{n}</span>)}</h1>
          <p className="hero-line">{t.hero.line}</p>
          {!plain && <p className="hero-hint"><span className="hint-key" aria-hidden="true" />{t.hint}</p>}
        </section>

        {WORLDS.map((id) => {
          const w = t.worlds[id]
          const side = SIDE[id] > 0 ? 'at-start-side' : 'at-end-side'
          if (id === 'projects') {
            const sheets = Math.ceil(PROJECTS.length / PER_SHEET)
            const cur = Math.min(sheet, sheets - 1)
            const shown = plain ? PROJECTS : PROJECTS.slice(cur * PER_SHEET, cur * PER_SHEET + PER_SHEET)
            return (
              <section key={id} className={`panel panel-world panel-sheet ${side}`} data-chapter={id} data-world={id}>
                <h2>{w.title}</h2>
                <p className="lead">{w.text}</p>
                <ol className="project-list" start={plain ? 1 : cur * PER_SHEET + 1}>
                  {shown.map((p) => {
                    const c = p[lang]?.title ? p[lang] : p.en?.title ? p.en : p.ar
                    return (
                      <li key={p.id}>
                        <span className="project-skill">{t.stops[p.skill] || ''}</span>
                        <strong>{c.title}</strong>
                        {c.text && <p>{c.text}</p>}
                        {p.href && <a href={p.href} target="_blank" rel="noreferrer" aria-label={`${t.open}: ${c.title}`}>{t.open}</a>}
                      </li>
                    )
                  })}
                </ol>
                {!plain && sheets > 1 && (
                  <div className="sheet-nav">
                    <button onClick={() => setSheet(Math.max(0, cur - 1))} disabled={cur === 0} aria-label={t.prev}><span aria-hidden="true">{t.dir === 'rtl' ? '›' : '‹'}</span></button>
                    <span aria-live="polite">{t.sheet(cur + 1, sheets)}</span>
                    <button onClick={() => setSheet(Math.min(sheets - 1, cur + 1))} disabled={cur === sheets - 1} aria-label={t.next}><span aria-hidden="true">{t.dir === 'rtl' ? '‹' : '›'}</span></button>
                  </div>
                )}
              </section>
            )
          }
          return (
            <section key={id} className={`panel panel-world ${side}`} data-chapter={id} data-world={id}>
              <h2>{w.title}</h2>
              <p className="lead">{w.text}</p>
              {w.facts?.length > 0 && (
                <dl className="facts">
                  {w.facts.map(([k, v]) => (<div key={k}><dt>{k}</dt><dd>{v}</dd></div>))}
                </dl>
              )}
              {w.list?.length > 0 && <ul className="certs">{w.list.map((c) => <li key={c}>{c}</li>)}</ul>}
              {w.tools?.length > 0 && <p className="tools"><span>{t.toolsLabel}</span> {isLatin(w.tools) ? <bdi dir="ltr">{w.tools.join(', ')}</bdi> : w.tools.join(lang === 'ar' ? '، ' : ', ')}</p>}
              <div className="panel-actions">
                {id === 'games' && <button className="btn" onClick={() => setSnake(true)}>{t.play}</button>}
                {COUNT[id] > 0 && <button className="btn btn-quiet" onClick={() => (plain ? document.querySelector('[data-chapter="projects"]')?.scrollIntoView() : go('projects'))}>{t.projectCount(COUNT[id])}</button>}
              </div>
            </section>
          )
        })}

        <section className="panel panel-dawn" data-chapter="dawn" id="contact">
          <h2>{t.dawn.title}</h2>
          <p className="lead">{t.dawn.text}</p>
          <ul className="contact">
            {CONTACT.phone && <li><span>{t.phoneLabel}</span><a href={CONTACT.phoneHref} dir="ltr">{CONTACT.phone}</a></li>}
            {CONTACT.email && <li><span>{t.emailLabel}</span><a href={`mailto:${CONTACT.email}`} dir="ltr">{CONTACT.email}</a></li>}
            {CONTACT.instagram && <li><span>{t.instaLabel}</span><a href={CONTACT.instagramHref} target="_blank" rel="noreferrer" dir="ltr">@{CONTACT.instagram}</a></li>}
          </ul>
          {!plain && <button className="btn btn-quiet" onClick={() => go('hero')}>{t.again}</button>}
          <p className="rights">{t.rights}</p>
        </section>
      </main>

      {!plain && (
        <>
          <div className="reticle" aria-hidden="true"><i /><i /><i /><i /></div>
          <div className="moon-label" data-label="kotlin" aria-hidden="true"><span>{t.moons.kotlin}</span></div>
          <div className="moon-label" data-label="dart" aria-hidden="true"><span>{t.moons.dart}</span></div>
          <nav className="route" aria-label={t.route}>
            <span className="route-line" aria-hidden="true" />
            <span className="route-ship" aria-hidden="true" />
            <ol>
              {CHAPTERS.map((id, i) => (
                <li key={id} style={{ '--i': i / (CHAPTERS.length - 1) }}>
                  <button className={`stop stop-${id} ${stop === id ? 'is-on' : ''}`} onClick={() => go(id)} aria-current={stop === id ? 'step' : undefined}>
                    <span className="dot" aria-hidden="true" />
                    <span className="stop-name">{t.stops[id]}</span>
                  </button>
                </li>
              ))}
            </ol>
          </nav>
        </>
      )}

      {snake && <Snake t={t.snake} onClose={() => setSnake(false)} />}
    </div>
  )
}
