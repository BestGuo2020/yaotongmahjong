import { browserSessionToken, saveBrowserSession } from '../session/browserAuthSession'
import { isBiliToy } from '../../../platform/bilitoy'
import { bilitoyGuestToken, clearBiliToyGuestSession } from '../session/bilitoyGuestSession'

// 远程 REST 基础设施：统一服务地址、JSON 编解码与错误模型。
const PAGE_ORIGIN = typeof location !== 'undefined' ? location.origin : 'http://localhost'

// 两个正式站点共用这个后端，登录入口与已登记的回调必须落在同一个主机。
const DEFAULT_API_BASE = import.meta.env.PROD ? 'https://www.bestguo.top:58000' : PAGE_ORIGIN
export const API_BASE = import.meta.env.VITE_API_BASE || DEFAULT_API_BASE

export class RemoteApiError extends Error {
  code: string
  status: number

  constructor(code: string, status: number) {
    super(code)
    this.name = 'RemoteApiError'
    this.code = code
    this.status = status
  }
}

export const AUTH_REQUIRED_EVENT = 'wakudemo-auth-required'

export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers)
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  const roomRequest = /^\/api\/rooms(?:[/?]|$)/.test(path)
  if (isBiliToy && !roomRequest) throw new RemoteApiError('BILITOY_ROOM_ONLY', 403)
  const token = isBiliToy ? await bilitoyGuestToken(API_BASE).catch(() => {
    throw new RemoteApiError('BILITOY_SESSION_UNAVAILABLE', 503)
  }) : browserSessionToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: isBiliToy ? 'omit' : (init?.credentials ?? 'include'),
    headers,
  })
  if (!response.ok) {
    let code = `HTTP_${response.status}`
    try {
      const body = await response.json()
      if (body?.detail?.code) code = body.detail.code
    } catch {
      // 非 JSON 错误体，保留 HTTP 状态码。
    }
    if (isBiliToy && response.status === 401 && code === 'AUTH_REQUIRED' && token) {
      clearBiliToyGuestSession(token)
    } else if (!isBiliToy && response.status === 401 && code === 'AUTH_REQUIRED' && browserSessionToken() === token) {
      saveBrowserSession(null)
      // 联机接口要求登录：通知应用层引导登录。
      window.dispatchEvent(new CustomEvent(AUTH_REQUIRED_EVENT))
    }
    throw new RemoteApiError(code, response.status)
  }
  return response.json() as Promise<T>
}
