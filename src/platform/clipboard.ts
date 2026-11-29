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
