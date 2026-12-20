// Reads and writes src/content.json in the repository through the GitHub REST API.
// The token never leaves this browser except in requests to api.github.com.
export const REPO_DEFAULTS = { owner: 'ebrahem8db', repo: 'portfolio', branch: 'main', path: 'src/content.json' }

const toBase64 = (text) => {
  const bytes = new TextEncoder().encode(text)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}
const fromBase64 = (b64) => {
  const bin = atob(b64.replace(/\s/g, ''))
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))
}

const explain = (status, body) => {
  const detail = body?.message ? ` GitHub said: “${body.message}”.` : ''
  if (status === 401) return 'GitHub rejected the token. Check that it was copied in full and has not expired.' + detail
  if (status === 403) return 'The token is not allowed to do this. It needs “Contents: Read and write” on this repository.' + detail
  if (status === 404) return 'GitHub could not find the repository, branch or file. Check the repository details, and that the token covers this repository.' + detail
  if (status === 409 || status === 422) return 'The file changed on GitHub since it was loaded here. Load the latest version, then make the change again.' + detail
  return `GitHub answered with error ${status}.` + detail
}

async function call(cfg, token, method, body) {
  const url = `https://api.github.com/repos/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/contents/${cfg.path.split('/').map(encodeURIComponent).join('/')}` + (method === 'GET' ? `?ref=${encodeURIComponent(cfg.branch)}&t=${Date.now()}` : '')
  let res
  try {
    res = await fetch(url, {
      method,
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    })
  } catch {
    throw new Error('Could not reach GitHub. Check the internet connection and try again.')
  }
  const json = await res.json().catch(() => null)
  if (!res.ok) throw new Error(explain(res.status, json))
  return json
}

export async function loadContent(cfg, token) {
  const file = await call(cfg, token, 'GET')
  let data
  try { data = JSON.parse(fromBase64(file.content)) } catch { throw new Error('The content file on GitHub is not valid JSON, so it cannot be edited here.') }
  return { data, sha: file.sha }
}

export async function saveContent(cfg, token, data, sha, message) {
  const out = await call(cfg, token, 'PUT', { message, content: toBase64(JSON.stringify(data, null, 2) + '\n'), sha, branch: cfg.branch })
  return { sha: out.content.sha, commitUrl: out.commit?.html_url || '' }
}
