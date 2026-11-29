export const isBiliToy = import.meta.env.MODE === 'bilitoy'

export function normalizeBiliToyRoomCode(value: string): string {
  const cleaned = value.normalize('NFKC').toUpperCase().replace(/\s/g, '')
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(cleaned) ? cleaned : ''
}

export function inviteRoomCode(search: string): string {
  return normalizeBiliToyRoomCode(new URLSearchParams(search).get('room') ?? '')
}

function officialToyInvite(value: string): URL | undefined {
  try {
    const url = new URL(value.trim())
    if (url.origin === 'https://www.bilibili.com' && /^\/toy\/[^/]+(?:\/|$)/.test(url.pathname)) return url
  } catch { /* It can be a room code instead of a URL. */ }
}

export function readBiliToyRoomInput(value: string): string {
  return normalizeBiliToyRoomCode(value) || inviteRoomCode(officialToyInvite(value)?.search ?? '')
}

const roomInvitePath = (roomCode: string) => `index.html?room=${encodeURIComponent(roomCode)}`

const safeAreaEdges = ['top', 'right', 'bottom', 'left'] as const
type SafeArea = Record<typeof safeAreaEdges[number], number>

interface ToyContainerState {
  safeArea: SafeArea
  deviceType: 'phone' | 'tablet' | 'desktop' | 'unknown'
  immersive: boolean
}

export interface BiliToyPlayerProfile {
  nickname: string
  avatar: string
}

export type BiliToySeatProfiles = ReadonlyArray<BiliToyPlayerProfile | null>

interface ToySdk {
  share?(options: { path: string }): Promise<void>
  getQrCode?(options: { path: string }): Promise<{ url: string }>
  getUserProfile?(): Promise<BiliToyPlayerProfile>
  getContainerState?(): Promise<ToyContainerState>
  onContainerChange?(listener: (state: ToyContainerState) => void): () => void
}

function toySdk() {
  return (window as Window & { toy?: ToySdk }).toy
}

export async function requestBiliToyPlayerProfile(): Promise<BiliToyPlayerProfile> {
  const sdk = toySdk()
  if (!isBiliToy || !sdk?.getUserProfile) throw new Error('unsupported')
  // 必须从玩家点击直接进入 SDK，平台在首次授权时展示确认窗口。
  const result = await sdk.getUserProfile()
  const nickname = typeof result?.nickname === 'string' ? result.nickname.trim() : ''
  let avatar = ''
  if (typeof result?.avatar === 'string') {
    const value = result.avatar.trim()
    try {
      const url = new URL(value.startsWith('//') ? `https:${value}` : value)
      if (url.protocol === 'http:') url.protocol = 'https:'
      if (url.protocol === 'https:' && !url.username && !url.password) avatar = url.href
    } catch { /* 无效图片地址使用游戏默认头像。 */ }
  }
  if (!nickname && !avatar) throw new Error('BiliToy returned no player profile')
  return { nickname, avatar }
}

export function setupBiliToySafeArea() {
  if (!isBiliToy) return
  const root = document.documentElement
  // 老客户端仍可能显示胶囊，但没有容器 SDK。
  if (/BiliApp|BiliHarmony/i.test(navigator.userAgent)) {
    root.dataset.bilitoyMobile = ''
    root.dataset.bilitoyCapsule = ''
  }

  async function connect() {
    const sdk = toySdk()
    let receivedUpdate = false
    const apply = ({ safeArea, deviceType, immersive }: ToyContainerState) => {
      if (!safeArea) return
      for (const edge of safeAreaEdges) {
        const inset = safeArea[edge]
        root.style.setProperty(`--bilitoy-safe-${edge}`, `${Number.isFinite(inset) ? Math.max(0, inset) : 0}px`)
      }
      const mobile = deviceType !== 'desktop'
      root.toggleAttribute('data-bilitoy-mobile', mobile)
      root.toggleAttribute('data-bilitoy-capsule', mobile && immersive !== false)
    }

    try {
      sdk?.onContainerChange?.((state) => {
        receivedUpdate = true
        apply(state)
      })
    } catch { /* Web 端和旧版 App 继续使用 CSS 安全区。 */ }

    try {
      const state = await sdk?.getContainerState?.()
      if (state && !receivedUpdate) apply(state)
    } catch { /* 容器读取失败时保留 CSS 安全区。 */ }
  }

  if (toySdk() || document.readyState === 'complete') void connect()
  else window.addEventListener('load', () => void connect(), { once: true })
}

export async function shareBiliToyRoom(roomCode: string): Promise<boolean> {
  const toy = toySdk()
  if (!isBiliToy || !toy?.share) return false
  try {
    await toy.share({ path: roomInvitePath(roomCode) })
    return true
  } catch {
    return false
  }
}

export async function getBiliToyRoomInviteLink(roomCode: string): Promise<string> {
  const toy = toySdk()
  if (!isBiliToy || !toy?.getQrCode) return ''
  try {
    const { url } = await toy.getQrCode({ path: roomInvitePath(roomCode) })
    const link = officialToyInvite(url)
    return link && inviteRoomCode(link.search) === roomCode ? link.href : ''
  } catch {
    return ''
  }
}
