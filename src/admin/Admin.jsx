// The dashboard: edit every text on the site and manage projects, then save straight to the repository.
// Saving commits src/content.json; the existing GitHub Actions workflow rebuilds and republishes the site.
import { useEffect, useMemo, useRef, useState } from 'react'
import bundled from '../content.json'
import { REPO_DEFAULTS, loadContent, saveContent } from './github.js'

const SKILLS = [['web', 'Web'], ['mobile', 'Mobile'], ['backend', 'Backend'], ['games', 'Games and 3D'], ['hardware', 'Hardware'], ['teaching', 'Teaching']]
const SECTIONS = [['projects', 'Projects'], ['contact', 'Contact'], ['hero', 'First screen'], ['star', 'About me'], ['skills', 'Skills'], ['comet', 'Certificates'], ['more', 'Other texts']]
const clone = (x) => JSON.parse(JSON.stringify(x))
// GitHub's template link for a fine-grained token: everything but the repository choice is filled in
const tokenUrl = (cfg) => 'https://github.com/settings/personal-access-tokens/new?' + new URLSearchParams({
  name: `${cfg.repo} dashboard`, description: `Lets the site dashboard save ${cfg.path}`, target_name: cfg.owner, expires_in: '366', contents: 'write',
})
const store = {
  get(k) { try { return localStorage.getItem(k) } catch { return null } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v) } catch { /* private mode */ } },
}

function setIn(obj, path, value) {
  const next = Array.isArray(obj) ? [...obj] : { ...obj }
  if (path.length === 1) { next[path[0]] = value; return next }
  next[path[0]] = setIn(obj[path[0]] ?? (typeof path[1] === 'number' ? [] : {}), path.slice(1), value)
  return next
}
const getIn = (obj, path) => path.reduce((o, k) => (o == null ? o : o[k]), obj)

function validate(data) {
  const problems = []
  data.projects.forEach((p, i) => {
    const n = i + 1
    if (!p.en.title.trim() && !p.ar.title.trim()) problems.push(`Project ${n} has no title. Give it a title in at least one language.`)
    if (p.href && !/^https?:\/\/\S+$/.test(p.href.trim())) problems.push(`Project ${n}: the link must start with https:// (or http://).`)
  })
  if (data.contact.email && !/^\S+@\S+\.\S+$/.test(data.contact.email.trim())) problems.push('The email address does not look complete.')
  for (const lang of ['en', 'ar']) if (!data[lang].hero.name[0].trim()) problems.push(`The name on the first screen is empty (${lang === 'en' ? 'English' : 'Arabic'}).`)
  return problems
}

// the JSON may come from an older save: fill anything missing so the forms never hit undefined
function normalize(raw) {
  const d = clone(raw)
  d.contact = { phone: '', instagram: '', email: '', ...(d.contact || {}) }
  d.projects = (d.projects || []).map((p, i) => ({ id: p.id || `p${i}`, skill: p.skill || 'web', href: p.href || '', en: { title: '', text: '', ...(p.en || {}) }, ar: { title: '', text: '', ...(p.ar || {}) } }))
  for (const lang of ['en', 'ar']) {
    const b = bundled[lang]
    d[lang] = { ...clone(b), ...(d[lang] || {}) }
    d[lang].worlds = { ...clone(b.worlds), ...(d[lang].worlds || {}) }
  }
  return d
}

export default function Admin() {
  const [data, setData] = useState(() => normalize(bundled))
  const [saved, setSaved] = useState(() => JSON.stringify(normalize(bundled)))
  const [section, setSection] = useState('projects')
  const [cfg, setCfg] = useState(() => ({ ...REPO_DEFAULTS, ...(JSON.parse(store.get('edb-repo') || 'null') || {}) }))
  const [token, setToken] = useState(() => store.get('edb-token') || '')
  const [remember, setRemember] = useState(() => !!store.get('edb-token'))
  const [sha, setSha] = useState(null)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState(null) // { kind: 'ok' | 'error' | 'info', text, link? }
  const [showRepo, setShowRepo] = useState(false)
  const [rev, setRev] = useState(0) // bumps whenever the whole content is replaced, so list boxes reload
  const [confirmDel, setConfirmDel] = useState(null)
  const fileRef = useRef(null)

  const dirty = useMemo(() => JSON.stringify(data) !== saved, [data, saved])
  const connected = sha != null
  const edit = (path, value) => setData((d) => setIn(d, path, value))

  useEffect(() => {
    const warn = (e) => { if (dirty) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  async function connect() {
    if (!token.trim()) { setNotice({ kind: 'error', text: 'Paste the GitHub token first.' }); return }
    setBusy('Loading from GitHub…'); setNotice(null)
    try {
      const { data: remote, sha: s } = await loadContent(cfg, token.trim())
      const n = normalize(remote)
      setData(n); setSaved(JSON.stringify(n)); setSha(s); setRev((r) => r + 1)
      store.set('edb-repo', JSON.stringify(cfg)); store.set('edb-token', remember ? token.trim() : null)
      setNotice({ kind: 'ok', text: 'Connected. You are editing the version currently saved on GitHub.' })
    } catch (err) { setNotice({ kind: 'error', text: err.message }) }
    setBusy('')
  }

  async function save() {
    const problems = validate(data)
    if (problems.length) { setNotice({ kind: 'error', text: problems.join(' ') }); return }
    if (!connected) { setNotice({ kind: 'error', text: 'Connect to GitHub first (top of the page), or use “Download file” to save a copy by hand.' }); return }
    setBusy('Saving…'); setNotice(null)
    try {
      const out = await saveContent(cfg, token.trim(), data, sha, 'Update site content from the dashboard')
      setSha(out.sha); setSaved(JSON.stringify(data))
      setNotice({ kind: 'ok', text: 'Saved to GitHub. The site takes about 2 minutes to rebuild. After that, reload the site with Ctrl+F5 (on a phone, close and reopen the tab); a normal reload can show the old version for up to 10 more minutes.', link: out.commitUrl })
    } catch (err) { setNotice({ kind: 'error', text: err.message }) }
    setBusy('')
  }

  function download() {
    const problems = validate(data)
    if (problems.length) { setNotice({ kind: 'error', text: problems.join(' ') }); return }
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2) + '\n'], { type: 'application/json' }))
    const a = document.createElement('a'); a.href = url; a.download = 'content.json'; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    setNotice({ kind: 'info', text: 'Downloaded content.json. Put it in the project’s src folder (replacing the old one) and push.' })
  }

  function importFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    f.text().then((txt) => { setData(normalize(JSON.parse(txt))); setRev((r) => r + 1); setNotice({ kind: 'info', text: `Loaded ${f.name}. Nothing is saved until you press Save.` }) })
      .catch(() => setNotice({ kind: 'error', text: 'That file is not a valid content.json.' }))
  }

  function forget() { store.set('edb-token', null); setToken(''); setRemember(false); setSha(null); setNotice({ kind: 'info', text: 'Token removed from this device.' }) }

  // ----- small form pieces -----
  const Pair = ({ label, path, area, hint, rows = 3 }) => {
    const Tag = area ? 'textarea' : 'input'
    return (
      <fieldset className="pair">
        <legend>{label}</legend>
        {hint && <p className="hint">{hint}</p>}
        <div className="pair-cols">
          {['en', 'ar'].map((lang) => (
            <label key={lang}>
              <span>{lang === 'en' ? 'English' : 'Arabic'}</span>
              <Tag dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} rows={area ? rows : undefined} value={getIn(data, [lang, ...path]) ?? ''} onChange={(e) => edit([lang, ...path], e.target.value)} />
            </label>
          ))}
        </div>
      </fieldset>
    )
  }
  const Lines = ({ label, path, hint, sep = '\n', rows = 5 }) => (
    <fieldset className="pair">
      <legend>{label}</legend>
      {hint && <p className="hint">{hint}</p>}
      <div className="pair-cols">
        {['en', 'ar'].map((lang) => (
          <label key={lang}>
            <span>{lang === 'en' ? 'English' : 'Arabic'}</span>
            <textarea dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang} rows={rows}
              defaultValue={(getIn(data, [lang, ...path]) || []).join(sep === '\n' ? '\n' : ', ')}
              key={`${lang}-${path.join('.')}-${rev}`}
              onChange={(e) => edit([lang, ...path], e.target.value.split(sep === '\n' ? '\n' : /[,،]/).map((x) => x.trim()).filter(Boolean))} />
          </label>
        ))}
      </div>
    </fieldset>
  )

  const projects = data.projects
  const setProjects = (list) => edit(['projects'], list)
  const addProject = () => setProjects([...projects, { id: `p${Date.now().toString(36)}`, skill: 'web', href: '', en: { title: '', text: '' }, ar: { title: '', text: '' } }])
  const move = (i, d) => { const l = [...projects]; const j = i + d; if (j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; setProjects(l) }
  const remove = (i) => { setProjects(projects.filter((_, k) => k !== i)); setConfirmDel(null) }

  return (
    <div className="admin">
      <header className="bar">
        <a className="mark" href="./">e.db</a>
        <span className="bar-title">Dashboard</span>
        <span className={`state ${dirty ? 'is-dirty' : ''}`} aria-live="polite">{busy || (dirty ? 'Unsaved changes' : connected ? 'All changes saved' : 'Not connected')}</span>
        <button className="primary" onClick={save} disabled={!!busy || !dirty}>Save to site</button>
      </header>

      <section className="connect" aria-label="GitHub connection">
        <div className="connect-row">
          <label className="grow">
            <span>GitHub token</span>
            <input type="password" autoComplete="off" spellCheck="false" value={token} onChange={(e) => setToken(e.target.value)} placeholder="github_pat_…" />
          </label>
          <label className="check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> Remember on this device</label>
          <button onClick={connect} disabled={!!busy}>{!connected ? 'Connect' : dirty ? 'Discard changes and reload' : 'Reload from GitHub'}</button>
          {store.get('edb-token') && <button className="quiet" onClick={forget}>Forget token</button>}
        </div>
        <p className="hint">
          Saving goes to <strong>{cfg.owner}/{cfg.repo}</strong>, branch <strong>{cfg.branch}</strong>.{' '}
          <button className="link" onClick={() => setShowRepo(!showRepo)}>{showRepo ? 'Hide repository details' : 'Change repository'}</button>
        </p>
        {showRepo && (
          <div className="connect-row">
            {['owner', 'repo', 'branch', 'path'].map((k) => (
              <label key={k} className="grow"><span>{k === 'repo' ? 'Repository' : k[0].toUpperCase() + k.slice(1)}</span><input value={cfg[k]} spellCheck="false" onChange={(e) => { setCfg({ ...cfg, [k]: e.target.value.trim() }); setSha(null) }} /></label>
            ))}
          </div>
        )}
        <details>
          <summary>How to make the token (once)</summary>
          <ol>
            <li><a href={tokenUrl(cfg)} target="_blank" rel="noreferrer">Open GitHub with the token form filled in</a>. Name, one-year expiry and <strong>Contents: Read and write</strong> are already set.</li>
            <li>Under Repository access, choose “Only select repositories” and pick <strong>{cfg.repo}</strong>. GitHub does not let a link pre-select this.</li>
            <li>Press Generate token, copy it and paste it above.</li>
          </ol>
          <p>The token only ever goes from this browser to api.github.com. If you tick “Remember”, it is kept in this browser’s storage on this device; use “Forget token” on a shared computer.</p>
        </details>
        {notice && (
          <p className={`notice notice-${notice.kind}`} role={notice.kind === 'error' ? 'alert' : 'status'}>
            {notice.text} {notice.link && <a href={notice.link} target="_blank" rel="noreferrer">View the change on GitHub</a>}
          </p>
        )}
      </section>

      <div className="work">
        <nav className="sections" aria-label="Sections">
          {SECTIONS.map(([id, name]) => (
            <button key={id} className={section === id ? 'is-on' : ''} onClick={() => setSection(id)} aria-current={section === id ? 'page' : undefined}>
              {name}{id === 'projects' && <span className="count">{projects.length}</span>}
            </button>
          ))}
          <div className="file-tools">
            <button className="quiet" onClick={download}>Download file</button>
            <button className="quiet" onClick={() => fileRef.current?.click()}>Load a file</button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={importFile} />
          </div>
        </nav>

        <main className="form">
          {section === 'projects' && (
            <>
              <h1>Projects</h1>
              <p className="hint">Each project becomes a line on the projects sheet. The projects world joins the journey as soon as there is at least one. Order here is the order on the site.</p>
              {projects.length === 0 && <p className="empty">No projects yet. Add the first one.</p>}
              {projects.map((p, i) => (
                <article key={p.id} className="project">
                  <div className="project-head">
                    <strong>{i + 1}. {p.en.title || p.ar.title || 'New project'}</strong>
                    <button className="quiet" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                    <button className="quiet" onClick={() => move(i, 1)} disabled={i === projects.length - 1} aria-label="Move down">↓</button>
                    {confirmDel === p.id
                      ? <><button className="quiet danger" onClick={() => remove(i)}>Yes, delete</button><button className="quiet" onClick={() => setConfirmDel(null)}>Keep</button></>
                      : <button className="quiet danger" onClick={() => setConfirmDel(p.id)}>Delete</button>}
                  </div>
                  <div className="pair-cols">
                    <label><span>Skill it belongs to</span>
                      <select value={p.skill} onChange={(e) => edit(['projects', i, 'skill'], e.target.value)}>{SKILLS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                    </label>
                    <label><span>Link (optional)</span><input type="url" dir="ltr" placeholder="https://…" value={p.href} onChange={(e) => edit(['projects', i, 'href'], e.target.value)} /></label>
                  </div>
                  <div className="pair-cols">
                    <label><span>Title, English</span><input value={p.en.title} onChange={(e) => edit(['projects', i, 'en', 'title'], e.target.value)} /></label>
                    <label><span>Title, Arabic</span><input dir="rtl" lang="ar" value={p.ar.title} onChange={(e) => edit(['projects', i, 'ar', 'title'], e.target.value)} /></label>
                  </div>
                  <div className="pair-cols">
                    <label><span>One or two lines about it, English</span><textarea rows={2} value={p.en.text} onChange={(e) => edit(['projects', i, 'en', 'text'], e.target.value)} /></label>
                    <label><span>One or two lines about it, Arabic</span><textarea rows={2} dir="rtl" lang="ar" value={p.ar.text} onChange={(e) => edit(['projects', i, 'ar', 'text'], e.target.value)} /></label>
                  </div>
                </article>
              ))}
              <button className="primary" onClick={addProject}>Add project</button>
              <h2>Text on the projects sheet</h2>
              {Pair({ label: 'Heading', path: ['worlds', 'projects', 'title'] })}
              {Pair({ label: 'Line under the heading', path: ['worlds', 'projects', 'text'], area: true, rows: 2 })}
            </>
          )}

          {section === 'contact' && (
            <>
              <h1>Contact</h1>
              <p className="hint">Shown on the last screen. Leave a field empty to hide it.</p>
              <div className="pair-cols">
                <label><span>Phone</span><input dir="ltr" value={data.contact.phone} onChange={(e) => edit(['contact', 'phone'], e.target.value)} /></label>
                <label><span>Email</span><input type="email" dir="ltr" value={data.contact.email} onChange={(e) => edit(['contact', 'email'], e.target.value)} /></label>
              </div>
              <div className="pair-cols">
                <label><span>Instagram user name (without @)</span><input dir="ltr" value={data.contact.instagram} onChange={(e) => edit(['contact', 'instagram'], e.target.value.replace(/^@/, ''))} /></label>
              </div>
              {Pair({ label: 'Heading', path: ['dawn', 'title'] })}
              {Pair({ label: 'Text', path: ['dawn', 'text'], area: true })}
              {Lines({ label: 'Handwritten note on the desk', path: ['note'], hint: 'Three short lines. The last one is the signature.', rows: 3 })}
            </>
          )}

          {section === 'hero' && (
            <>
              <h1>First screen</h1>
              {Pair({ label: 'Name, first line', path: ['hero', 'name', 0] })}
              {Pair({ label: 'Name, second line', path: ['hero', 'name', 1] })}
              {Pair({ label: 'Sentence under the name', path: ['hero', 'line'], area: true })}
            </>
          )}

          {section === 'star' && (
            <>
              <h1>About me</h1>
              {Pair({ label: 'Heading', path: ['worlds', 'star', 'title'] })}
              {Pair({ label: 'Text', path: ['worlds', 'star', 'text'], area: true, rows: 4 })}
              <h2>Facts</h2>
              {(data.en.worlds.star.facts || []).map((_, i) => (
                <div key={i} className="fact-row">
                  {Pair({ label: `Fact ${i + 1}, label`, path: ['worlds', 'star', 'facts', i, 0] })}
                  {Pair({ label: `Fact ${i + 1}, text`, path: ['worlds', 'star', 'facts', i, 1], area: true, rows: 2 })}
                  <button className="quiet danger" onClick={() => setData((d) => { let n = d; for (const l of ['en', 'ar']) n = setIn(n, [l, 'worlds', 'star', 'facts'], (n[l].worlds.star.facts || []).filter((_, k) => k !== i)); return n })}>Delete fact {i + 1}</button>
                </div>
              ))}
              <button onClick={() => setData((d) => { let n = d; for (const l of ['en', 'ar']) n = setIn(n, [l, 'worlds', 'star', 'facts'], [...(n[l].worlds.star.facts || []), ['', '']]); return n })}>Add fact</button>
            </>
          )}

          {section === 'skills' && (
            <>
              <h1>Skills</h1>
              <p className="hint">One world each. Tools are separated by commas.</p>
              {SKILLS.map(([id, name]) => (
                <article key={id} className="project">
                  <div className="project-head"><strong>{name}</strong></div>
                  {Pair({ label: 'Heading', path: ['worlds', id, 'title'] })}
                  {Pair({ label: 'Text', path: ['worlds', id, 'text'], area: true })}
                  {Lines({ label: 'Tools', path: ['worlds', id, 'tools'], sep: ',', rows: 2 })}
                </article>
              ))}
            </>
          )}

          {section === 'comet' && (
            <>
              <h1>Certificates</h1>
              {Pair({ label: 'Heading', path: ['worlds', 'comet', 'title'] })}
              {Pair({ label: 'Line under the heading', path: ['worlds', 'comet', 'text'], area: true, rows: 2 })}
              {Lines({ label: 'Certificates', path: ['worlds', 'comet', 'list'], hint: 'One per line.', rows: 7 })}
            </>
          )}

          {section === 'more' && (
            <>
              <h1>Other texts</h1>
              <h2>The world still forming</h2>
              {Pair({ label: 'Heading', path: ['worlds', 'proto', 'title'] })}
              {Pair({ label: 'Text', path: ['worlds', 'proto', 'text'], area: true })}
            </>
          )}
        </main>
      </div>
    </div>
  )
}
