import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import { useRoomAvailability } from './useRoomAvailability'
import { getRoomMeta, type RoomMeta } from '../api/roomApi'
import type { GameMode } from '../../core/contracts/activeGamePort'

vi.mock('../api/roomApi', () => ({ getRoomMeta: vi.fn() }))
vi.mock('../../core/presentation/imagePreload', () => ({ materializeImages: vi.fn() }))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

describe('useRoomAvailability', () => {
  it('直接恢复到房间以及房间切换后都会重新取得可选模型', async () => {
    const setInterval = vi.fn(() => 1)
    const clearInterval = vi.fn()
    vi.stubGlobal('window', { setInterval, clearInterval })
    vi.mocked(getRoomMeta).mockResolvedValue({
      active: 1, max: 20, llmAvailable: true, llmProviders: [],
    })

    const gameMode = ref<GameMode>('remote')
    const roomId = ref('ROOM01')
    const { roomMeta } = useRoomAvailability(gameMode, roomId, 'yaotong')
    await nextTick()
    expect(getRoomMeta).toHaveBeenCalledTimes(1)
    expect(getRoomMeta).toHaveBeenLastCalledWith('yaotong')
    expect(roomMeta.value?.llmAvailable).toBe(true)

    roomId.value = 'ROOM02'
    await nextTick()
    expect(getRoomMeta).toHaveBeenCalledTimes(2)
    expect(getRoomMeta).toHaveBeenLastCalledWith('yaotong')

    gameMode.value = 'local'
    await nextTick()
    expect(clearInterval).toHaveBeenCalledWith(1)
  })

  it('关房后刷新名额并忽略上一间房期间发出的旧响应', async () => {
    vi.stubGlobal('window', { setInterval: vi.fn(() => 1), clearInterval: vi.fn() })
    const occupied = { active: 1, max: 4, llmAvailable: false, llmProviders: [] }
    const empty = { ...occupied, active: 0 }
    let resolveOld!: (value: RoomMeta) => void
    vi.mocked(getRoomMeta).mockResolvedValueOnce(occupied)
      .mockImplementationOnce(() => new Promise(resolve => { resolveOld = resolve }))
      .mockResolvedValueOnce(empty)

    const gameMode = ref<GameMode>('remote')
    const roomId = ref('ABC234')
    const { roomMeta, refresh } = useRoomAvailability(gameMode, roomId, 'yaotong')
    await nextTick()
    expect(roomMeta.value?.active).toBe(1)

    const old = refresh()
    roomId.value = ''
    await nextTick()
    await nextTick()
    expect(roomMeta.value?.active).toBe(0)

    resolveOld(occupied)
    await old
    expect(roomMeta.value?.active).toBe(0)
  })
})
