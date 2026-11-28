<script setup lang="ts">
import { useBiliToyProfile } from '../../platform/bilitoyProfile'

const { profile, pending, errorMessage, toggleProfile } = useBiliToyProfile()
</script>

<template>
  <div class="bilitoy-profile-control">
    <button class="text-button" type="button" data-action-role="light"
      title="头像昵称仅在本设备的牌桌显示"
      :aria-pressed="Boolean(profile)" :disabled="pending" @click.stop="toggleProfile">
      {{ pending ? '正在获取 B 站资料…' : profile ? '恢复默认头像昵称' : '使用 B 站头像昵称' }}
    </button>
    <small v-if="errorMessage" role="status">{{ errorMessage }}</small>
  </div>
</template>

<style scoped>
.bilitoy-profile-control { display: grid; gap: 3px; min-width: 0; justify-items: start; }
small { max-width: 180px; color: var(--theme-text-muted); font-size: 11px; }
</style>
