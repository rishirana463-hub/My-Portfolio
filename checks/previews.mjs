import { mkdir } from 'node:fs/promises'
import sharp from 'sharp'
import { tracks } from '../src/data.js'

// Regenerate after replacing a capture. Keep the originals for the zoom viewer.
const dir = 'public/projects'
await mkdir(dir + '/previews', { recursive: true })
for (const track of tracks) {
  for (const [, file, w, h] of track.pictures) {
    // Maximum CSS width at 3x density, including the portrait gallery tabs.
    const width = 3 * (h > w ? 48 : 150)
    const name = file.replace(/\.\w+$/, '.webp')
    await sharp(dir + '/' + file)
      .resize({ width, withoutEnlargement: true })
      .webp({ quality: 96, smartSubsample: true, effort: 6 })
      .toFile(dir + '/previews/' + name)
  }
}
