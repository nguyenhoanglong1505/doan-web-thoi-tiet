export function placeNameError(value, required = false) {
  const text = String(value ?? '').trim()
  if (!text) return required ? 'required' : ''
  return /^(?:\p{L}\p{M}*| )+$/u.test(text) ? '' : 'letters'
}
