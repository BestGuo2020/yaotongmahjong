import { ref, shallowRef } from 'vue'
import { isBiliToy, requestBiliToyPlayerProfile } from './bilitoy'

// 仅供本页面的座位展示，与房间身份、回放和存储分离。
const profile = shallowRef<Awaited<ReturnType<typeof requestBiliToyPlayerProfile>> | null>(null)
const pending = ref(false)
const errorMessage = ref('')

export function biliToyProfileError(error: unknown): string {
  const type = error && typeof error === 'object' && 'type' in error ? error.type
    : error instanceof Error ? error.message : undefined
  if (type === 'not_logged_in') return '登录 B 站后即可使用头像昵称'
  if (type === 'user_denied') return '已取消资料授权'
  if (type === 'unsupported') return '请在支持资料授权的 B 站页面中打开'
  return '暂时无法获取 B 站资料，请稍后重试'
}

async function toggleProfile() {
  if (!isBiliToy || pending.value) return
  errorMessage.value = ''
  if (profile.value) {
    profile.value = null
    return
  }

  pending.value = true
  try {
    profile.value = await requestBiliToyPlayerProfile()
  } catch (error) {
    errorMessage.value = biliToyProfileError(error)
  } finally {
    pending.value = false
  }
}

export function useBiliToyProfile() {
  return { profile, pending, errorMessage, toggleProfile }
}
