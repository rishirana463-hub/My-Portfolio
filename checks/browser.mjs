import { chromium } from 'playwright'
import { mkdir } from 'node:fs/promises'
await mkdir('proof', { recursive: true })
export const url = process.env.SITE || 'http://localhost:4184/'
export const launch = () =>
  chromium.launch({
    channel: 'chromium',
    args: ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'],
  })
export function options(width) {
  const small = width < 761
  return {
    viewport: { width, height: small ? 844 : 900 },
    deviceScaleFactor: 1,
    isMobile: small,
    hasTouch: small,
  }
}
