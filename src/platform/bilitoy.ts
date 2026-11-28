export const isBiliToy = import.meta.env.MODE === 'bilitoy'

export function inviteRoomCode(search: string): string {
  const code = new URLSearchParams(search).get('room') ?? ''
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code) ? code : ''
}

const safeAreaEdges = ['top', 'right', 'bottom', 'left'] as const
type SafeArea = Record<typeof safeAreaEdges[number], number>

interface ToyContainerState {
  safeArea: SafeArea
  deviceType: 'phone' | 'tablet' | 'desktop' | 'unknown'
  immersive: boolean
}

interface ToySdk {
  share?(options: { path: string }): Promise<void>
  getContainerState?(): Promise<ToyContainerState>
  onContainerChange?(listener: (state: ToyContainerState) => void): () => void
}

function toySdk() {
  return (window as Window & { toy?: ToySdk }).toy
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
    await toy.share({ path: `index.html?room=${encodeURIComponent(roomCode)}` })
    return true
  } catch {
    return false
  }
}
