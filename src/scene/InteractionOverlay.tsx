import { useEffect, useMemo } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { Mesh, MeshStandardMaterial, PlaneGeometry, Vector3, type Scene } from 'three'
import { focusGuides, focusTrace, useDev } from '../game/dev'
import { runtime } from '../game/state'
import { groundHeight } from './Props'

const GOLD = '#ffbf49'
const MINT = '#9ce0bf'
const CORAL = '#ff9e87'
const INK = '#21161c'

/** Keep the gold line continuous. The brackets and arrowhead use the same
 * screen pixel grid, even when the camera turns between compass directions. */
function drawTargetGuide(ctx: CanvasRenderingContext2D, px: number, py: number, x: number, y: number, dpr: number) {
  const length = Math.hypot(x - px, y - py)
  const unit = Math.max(1, Math.round(Math.min(2, length / 20) * dpr)) / dpr
  const cream = '#fff1a5'
  const light = '#fffbe0'
  const block = (cx: number, cy: number, width: number, height: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(Math.round((cx - width * unit / 2) * dpr) / dpr,
      Math.round((cy - height * unit / 2) * dpr) / dpr, width * unit, height * unit)
  }

  // Leave the centre of the selected tile open so the sprite stays visible.
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const bx = x + sx * 9.5 * unit
      const by = y + sy * 5.5 * unit
      const color = sy < 0 ? cream : GOLD
      block(bx - sx * 1.5 * unit, by, 6, 3, INK)
      block(bx, by - sy * unit, 3, 5, INK)
      block(bx - sx * 1.5 * unit, by, 4, 1, color)
      block(bx, by - sy * unit, 1, 3, color)
      block(bx, by, 1, 1, light)
    }
  }
  if (length < 1) return

  ctx.beginPath()
  ctx.moveTo(px, py)
  ctx.lineTo(x, y)
  ctx.strokeStyle = INK
  ctx.lineWidth = 3 * unit
  ctx.stroke()
  ctx.strokeStyle = '#fa9728'
  ctx.lineWidth = 1.8 * unit
  ctx.stroke()
  ctx.strokeStyle = cream
  ctx.lineWidth = unit
  ctx.stroke()

  block(px, py, 3, 5, INK)
  block(px, py, 5, 3, INK)
  block(px, py, 3, 1, GOLD)
  block(px, py, 1, 3, GOLD)
  block(px, py, 1, 1, light)
  if (length < 8 * unit) return

  // Project the two wings onto the pixel grid. Draw their outline first.
  const dx = (x - px) / length
  const dy = (y - py) / length
  for (const outline of [true, false]) {
    const size = outline ? 4 : 2
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 4; i++) {
        const ax = Math.round(i * (dx - side * dy * 0.8))
        const ay = Math.round(i * (dy + side * dx * 0.8))
        const color = i < 2 ? light : side < 0 ? cream : GOLD
        block(x - ax * unit, y - ay * unit, size, size, outline ? INK : color)
      }
    }
  }
}

/** Cut only the ground circles out behind each visible character. Project the
 * sprite's axes and use the alpha of its current pose, including walking frames. */
function maskCharacters(ctx: CanvasRenderingContext2D, scene: Scene, screen: (point: Vector3) => Vector3) {
  const point = new Vector3()
  scene.traverseVisible((mesh) => {
    if (!mesh.parent?.name.startsWith('world-character-') || !(mesh instanceof Mesh)
      || !(mesh.material instanceof MeshStandardMaterial) || !(mesh.geometry instanceof PlaneGeometry)) return
    const map = mesh.material.map
    if (!map || !(map.image instanceof HTMLCanvasElement)) return
    const { width, height } = mesh.geometry.parameters
    mesh.updateWorldMatrix(true, false)
    const at = (x: number, y: number) => screen(point.set(x, y, 0).applyMatrix4(mesh.matrixWorld))
    const { x: tx, y: ty, z: top } = at(0, height)
    const { x: bx, y: by, z: bottom } = at(0, 0)
    if (Math.abs(top) > 1 || Math.abs(bottom) > 1) return
    const { x: lx, y: ly } = at(-width / 2, height / 2)
    const { x: rx, y: ry } = at(width / 2, height / 2)
    const sheet = map.image
    const sx = Math.round(sheet.width * map.offset.x)
    const sy = Math.round(sheet.height * (1 - map.offset.y - map.repeat.y))
    ctx.save()
    ctx.globalCompositeOperation = 'destination-out'
    ctx.transform(rx - lx, ry - ly, bx - tx, by - ty, tx, ty)
    ctx.drawImage(sheet, sx, sy, sheet.width * map.repeat.x, sheet.height * map.repeat.y, -0.5, 0, 1, 1)
    ctx.restore()
  })
}

/** Project ground coordinates after the camera moves. A separate canvas keeps the
 * markings sharp through depth of field, resolution changes and wireframe mode. */
export function InteractionOverlay() {
  const gl = useThree((s) => s.gl)
  const ctx = useMemo(() => document.createElement('canvas').getContext('2d')!, [])
  const point = useMemo(() => new Vector3(), [])

  useEffect(() => {
    const canvas = ctx.canvas
    canvas.className = 'interaction-overlay'
    canvas.setAttribute('aria-hidden', 'true')
    gl.domElement.after(canvas)
    return () => canvas.remove()
  }, [ctx, gl])

  useFrame(({ camera, size, scene }) => {
    const { width, height } = size
    const dpr = Math.min(window.devicePixelRatio, 2)
    const canvas = ctx.canvas
    if (canvas.width !== Math.round(width * dpr)) canvas.width = Math.round(width * dpr)
    if (canvas.height !== Math.round(height * dpr)) canvas.height = Math.round(height * dpr)
    ctx.resetTransform()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    const { checks } = focusTrace
    if (!checks.length) return
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)

    // OrbitControls can change the camera rotation before the renderer updates its view matrix.
    camera.updateWorldMatrix(true, false)
    const screen = (p: Vector3) => {
      p.project(camera)
      p.x = (1 + p.x) * width / 2
      p.y = (1 - p.y) * height / 2
      return p
    }
    const project = (x: number, z: number) => screen(point.set(x, groundHeight(x, z) + 0.04, z))
    ctx.imageSmoothingEnabled = false
    ctx.lineCap = ctx.lineJoin = 'round'
    const stroke = (color: string, weight: number) => {
      ctx.strokeStyle = INK
      ctx.lineWidth = weight + 2
      ctx.stroke()
      ctx.strokeStyle = color
      ctx.lineWidth = weight
      ctx.stroke()
    }

    // Compare can pin another radius without moving the actual target marker.
    // The collider view already draws all radii unless Compare overrides it.
    const focus = checks.find((c) => c.reason === 'selected')
    const rangeId = focusGuides.targetId ?? (useDev.getState().colliders ? null : focus?.target.id)
    for (const { target, reason, score } of checks) {
      const highlighted = target.id === rangeId
      if (!highlighted && !focusGuides.all) continue
      const { pos, reach } = target
      const color = reason === 'selected' ? GOLD : score === null ? CORAL : MINT
      ctx.save()
      ctx.globalAlpha = highlighted ? 0.9 : 0.56
      ctx.beginPath()
      let penDown = false
      for (let i = 0; i <= 64; i++) {
        const a = i * Math.PI / 32
        const p = project(pos.x + reach * Math.cos(a), pos.z + reach * Math.sin(a))
        if (p.z < -1 || p.z > 1) penDown = false
        else {
          if (penDown) ctx.lineTo(p.x, p.y)
          else ctx.moveTo(p.x, p.y)
          penDown = true
        }
      }
      stroke(color, highlighted ? 2 : 1.3)
      ctx.restore()
    }
    if (rangeId || focusGuides.all) maskCharacters(ctx, scene, screen)

    for (const { target, reason, score } of checks) {
      if (reason === 'selected' || (!focusGuides.all && target.id !== focusGuides.targetId)) continue
      const { x, y, z } = project(target.pos.x, target.pos.z)
      if (z < -1 || z > 1) continue
      ctx.beginPath()
      if (score === null) {
        ctx.moveTo(x - 4, y - 4)
        ctx.lineTo(x + 4, y + 4)
        ctx.moveTo(x + 4, y - 4)
        ctx.lineTo(x - 4, y + 4)
      } else ctx.arc(x, y, 4, 0, Math.PI * 2)
      stroke(score === null ? CORAL : MINT, 2)
    }

    if (!focus) return
    const { player } = runtime
    const { pos } = focus.target
    const { x: px, y: py, z: depth } = project(player.x, player.z)
    const { x, y, z } = project(pos.x, pos.z)
    if (depth < -1 || depth > 1 || z < -1 || z > 1) return
    drawTargetGuide(ctx, px, py, x, y, dpr)
  })

  return null
}
