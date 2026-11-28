<script setup lang="ts">
import { ref } from 'vue'
import { requestBiliToyPlayerProfile, type BiliToyPlayerProfile } from '../../platform/bilitoy'
import { biliToyProfileError } from '../../platform/bilitoyProfile'

const props = defineProps<{
  roomId: string
  shared: boolean
  enabled: boolean
  syncing: boolean
  error: string
  setProfile: (roomId: string, profile: BiliToyPlayerProfile | null) => boolean
}>()
const requesting = ref(false)
const requestError = ref('')

async function toggle() {
  const room = props.roomId
  requestError.value = ''
  requesting.value = true
  try {
    const profile = props.shared ? null : await requestBiliToyPlayerProfile()
    if (room === props.roomId && !props.setProfile(room, profile)) {
      requestError.value = '房间暂未连接，请稍后重试'
    }
  } catch (error) {
    requestError.value = biliToyProfileError(error)
  } finally {
    requesting.value = false
  }
}
</script>

<template>
  <div class="room-profile-control">
    <button class="text-button" type="button" data-action-role="light" :aria-pressed="shared"
      :disabled="!enabled || requesting" @click.stop="toggle">
      {{ requesting ? '正在获取 B 站资料…' : syncing ? '正在同步…' : shared ? '停止向同桌展示' : '向同桌展示 B 站头像昵称' }}
    </button>
    <small>头像和昵称会经游戏服务器同步给当前房间的同桌玩家。</small>
    <small v-if="requestError || error" role="status">{{ requestError || error }}</small>
  </div>
</template>

<style scoped>
.room-profile-control { display: grid; gap: 3px; justify-items: start; min-width: 0; }
small { max-width: 210px; color: var(--theme-text-muted); font-size: 11px; }
</style>
