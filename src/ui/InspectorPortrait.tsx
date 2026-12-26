import { FRAME_H, FRAME_W, LOOKS, buildCharacterSheet } from '../gfx/characterSprites'
import { getSpriteAtlas } from '../gfx/propSprites'
import type { Interactable } from '../game/interactions'

const portraits = new Map<string, string>()

// Reuse the same pixel art as the scene, including the actual NPC's first idle frame.
function portrait(target: Interactable) {
  const { id, kind } = target
  const key = id === 'lantern' ? target.name : id
  const cached = portraits.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  if (id === 'rowan' || id === 'mira' || id === 'brann') {
    const sheet = buildCharacterSheet(LOOKS[id])
    canvas.width = FRAME_W
    canvas.height = FRAME_H
    canvas.getContext('2d')!.drawImage(sheet.image as HTMLCanvasElement, 0, 0, FRAME_W, FRAME_H, 0, 0, FRAME_W, FRAME_H)
    sheet.dispose()
  } else {
    const atlas = getSpriteAtlas()
    const image = atlas.texture.image as HTMLCanvasElement
    const rect = atlas.rects[id === 'cottage-cat' ? 'cat' : id === 'signpost' ? 'signpost' : kind]
    canvas.width = rect.w
    canvas.height = rect.h
    const x = Math.round(rect.u * image.width)
    const y = Math.round((1 - rect.v - rect.sv) * image.height)
    canvas.getContext('2d')!.drawImage(image, x, y, rect.w, rect.h, 0, 0, rect.w, rect.h)
  }
  const url = canvas.toDataURL()
  portraits.set(key, url)
  return url
}

export function InspectorPortrait({ target }: { target?: Interactable }) {
  return (
    <span className="inspect-portrait" aria-hidden>
      {!target ? (
        <svg viewBox="0 0 40 40" fill="none" stroke="currentColor">
          <circle cx="20" cy="20" r="14" />
          <path d="M20 1v8M39 20h-8M20 39v-8M1 20h8" />
          <path d="m27 11-4 12-10 6 4-12z" fill="currentColor" />
        </svg>
      ) : target.id === 'well' ? (
        <svg viewBox="0 0 24 24" shapeRendering="crispEdges">
          <path fill="#291d24" d="M1 8h2V6h3V4h3V2h6v2h3v2h3v2h2v3h-3v4h2v6h-3v2H5v-2H2v-6h2v-4H1z" />
          <path fill="#bb7040" d="M3 8h2V6h3V4h8v2h3v2h2v2H3zM5 11h2v5H5zm12 0h2v5h-2z"/>
          <path fill="#ffcc70" d="M3 8h2V6h3V4h7v1H9v2H6v2H3zm4 0h9v1H7z" />
          <path fill="#edc579" d="M11 10h1v4h-1zM9 13h5v3H9z"/>
          <path fill="#80babf" d="M7 15h10v2H7z"/>
          <path fill="#b1a19a" d="M3 16h4v2H3zm5 1h7v2H8zm8-1h5v2h-5zM6 20h5v2H6zm6 0h6v2h-6z"/>
          <path fill="#f4deb2" d="M3 16h4v1H3zm5 1h7v1H8zm8-1h4v1h-4z"/>
        </svg>
      ) : <img src={portrait(target)} alt="" />}
    </span>
  )
}
