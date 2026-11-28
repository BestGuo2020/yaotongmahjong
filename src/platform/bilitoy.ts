export const isBiliToy = import.meta.env.MODE === 'bilitoy'

export function inviteRoomCode(search: string): string {
  const code = new URLSearchParams(search).get('room') ?? ''
  return /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code) ? code : ''
}

interface ToyShareSdk {
  share(options: { path: string }): Promise<void>
}

export async function shareBiliToyRoom(roomCode: string): Promise<boolean> {
  const toy = (window as Window & { toy?: ToyShareSdk }).toy
  if (!isBiliToy || !toy?.share) return false
  try {
    await toy.share({ path: `index.html?room=${encodeURIComponent(roomCode)}` })
    return true
  } catch {
    return false
  }
}
