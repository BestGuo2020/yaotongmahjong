type ClipboardFeature = 'clipboard-read' | 'clipboard-write'
type ClipboardPolicy = { allowsFeature(feature: ClipboardFeature): boolean }

export function clipboardFor(feature: ClipboardFeature): Clipboard | undefined {
  if (typeof document === 'undefined') return undefined
  const host = document as Document & { permissionsPolicy?: ClipboardPolicy; featurePolicy?: ClipboardPolicy }
  const policy = host.permissionsPolicy ?? host.featurePolicy
  if (policy?.allowsFeature(feature) === false) return undefined

  const clipboard = navigator.clipboard
  const method = feature === 'clipboard-read' ? clipboard?.readText : clipboard?.writeText
  return typeof method === 'function' ? clipboard : undefined
}

export async function copyClipboardText(text: string): Promise<boolean> {
  const clipboard = clipboardFor('clipboard-write')
  if (clipboard) {
    try {
      await clipboard.writeText(text)
      return true
    } catch { /* Try the browser's selection copy while the click is still active. */ }
  }

  if (typeof document === 'undefined' || !document.body || typeof document.execCommand !== 'function') return false
  const previousFocus = document.activeElement
  const field = document.createElement('textarea')
  field.value = text
  field.readOnly = true
  field.tabIndex = -1
  field.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;'
  document.body.append(field)
  try {
    field.focus({ preventScroll: true })
    field.select()
    field.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true })
  }
}
