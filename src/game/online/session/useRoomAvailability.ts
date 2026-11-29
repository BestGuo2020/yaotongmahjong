import { onUnmounted, ref, watch, type Ref } from 'vue'
import type { GameMode } from '../../core/contracts/activeGamePort'
import type { RuleVariant } from '../../core/rules/ruleVariants'
import { materializeImages } from '../../core/presentation/imagePreload'
import { getRoomMeta, type RoomMeta } from '../api/roomApi'

export function useRoomAvailability(gameMode: Ref<GameMode>, roomId: Ref<string>, rulesetId?: RuleVariant) {
  const roomMeta = ref<RoomMeta | null>(null)
  let pollingTimer: number | null = null
  let refreshVersion = 0

  async function refresh() {
    const version = ++refreshVersion
    try {
      const meta = await getRoomMeta(rulesetId)
      if (version === refreshVersion) roomMeta.value = meta
    } catch {
      // 网络抖动时保留上一次容量，大厅不因辅助查询失败而报错。
    }
  }

  function stopPolling() {
    if (pollingTimer == null) return
    window.clearInterval(pollingTimer)
    pollingTimer = null
  }

  // 服务端提供的 LLM 人设头像（img/llm/<供应商>/llm-avatar-<风格>.png）随房间元数据物化：
  // 房主建房/开局后的空位大模型座位会用到它们；只进 HTTP 缓存的话，托管方 60s 新鲜期一过
  // 座位头像首次渲染仍要发一次 304 校验（实测单次 0.5~1.9s），所以这里也走 blob + 预热解码。
  watch(() => (roomMeta.value?.llmProviders ?? []).map((provider) => provider.avatar),
    (avatars) => { void materializeImages(avatars) }, { immediate: true })

  watch([gameMode, roomId], ([mode, currentRoom], [, previousRoom]) => {
    // 房间面板同样需要提供商列表：刷新或重进房间时，不能只依赖进入大厅时的旧元数据。
    if (mode === 'remote') {
      if (previousRoom && !currentRoom) roomMeta.value = null
      void refresh()
      if (pollingTimer == null) pollingTimer = window.setInterval(refresh, 5000)
    } else {
      refreshVersion += 1
      stopPolling()
    }
  }, { immediate: true })

  onUnmounted(() => {
    refreshVersion += 1
    stopPolling()
  })

  return { roomMeta, refresh }
}
