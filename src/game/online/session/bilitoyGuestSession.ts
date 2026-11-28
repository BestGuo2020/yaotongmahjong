interface GuestSession {
  sessionToken: string
  expiresAt: number
}

const STORAGE_KEY = 'yaotong.bilitoy.session'
let current: GuestSession | undefined
let pending: Promise<GuestSession> | undefined

function loadSession(): GuestSession | undefined {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return undefined
    const saved = JSON.parse(raw) as Partial<GuestSession>
    if (typeof saved.sessionToken === 'string' && typeof saved.expiresAt === 'number') {
      return { sessionToken: saved.sessionToken, expiresAt: saved.expiresAt }
    }
  } catch { /* Restricted WebViews can still play in this page. */ }
  return undefined
}

export function clearBiliToyGuestSession(token: string) {
  if (current?.sessionToken !== token) return
  current = undefined
  try { sessionStorage.removeItem(STORAGE_KEY) } catch { /* Storage may be unavailable. */ }
}

export async function bilitoyGuestToken(apiBase: string): Promise<string> {
  current ??= loadSession()
  if (current && current.expiresAt > Date.now() / 1000 + 3600) return current.sessionToken
  if (!pending) {
    const headers = new Headers({ 'Content-Type': 'application/json' })
    if (current && current.expiresAt > Date.now() / 1000) {
      headers.set('Authorization', `Bearer ${current.sessionToken}`)
    }
    pending = fetch(`${apiBase}/api/bilitoy/session`, {
      method: 'POST', headers, credentials: 'omit',
    }).then(async (response) => {
      if (!response.ok) throw new Error('BILITOY_SESSION_UNAVAILABLE')
      current = await response.json() as GuestSession
      try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify(current)) }
      catch { /* Keep the session available in this page. */ }
      return current
    }).finally(() => { pending = undefined })
  }
  return (await pending).sessionToken
}
