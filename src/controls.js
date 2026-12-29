export const control = {
  chapter: 0,
  cue: -1,
  hidden: false,
  mobile: false,
  progress: 0,
  paused: false,
  reduced: false,
  mx: 0,
  my: 0,
  steps: [0, 0, 0],
}
export const neighbor = { ...control, hidden: true }
const changes = new EventTarget()
export const publish = () => changes.dispatchEvent(new Event('change'))
export function subscribe(send) {
  changes.addEventListener('change', send)
  return () => changes.removeEventListener('change', send)
}
