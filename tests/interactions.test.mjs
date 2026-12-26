// Exercise the real focus pass without loading the browser's story, world or audio.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import ts from 'typescript'

function compile(file) {
  const source = readFileSync(new URL(file, import.meta.url), 'utf8')
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  })
  return new Function('require', 'exports', outputText)
}

const interactions = compile('../src/game/interactions.ts')
const inspection = compile('../src/game/inspection.ts')

function harness() {
  const exports = {}
  const imports = { './world/layout': {}, './script': {}, './story': {} }
  interactions((id) => imports[id], exports)
  inspection((id) => imports[id], exports)
  const trace = { checks: [] }
  const add = (id, x, z, reach = 1, area) => {
    const target = { id, name: id, kind: 'talk', pos: { x, z }, reach, area, iconHeight: 2 }
    exports.registerInteractable(target)
    return target
  }
  const focus = (fx = 1, fz = 0) => {
    const result = exports.findFocus(0, 0, fx, fz, trace)
    assert.equal(result, exports.findFocus(0, 0, fx, fz), 'inspecting must not change the winner')
    assert.equal(trace.checks.find((c) => c.reason === 'selected')?.target ?? null, result)
    return result
  }
  return { ...exports, add, focus, trace }
}

test('the reach and facing thresholds are inclusive, and range is checked first', () => {
  const { add, focus, trace } = harness()
  const edge = add('edge', 1, 0)
  add('far', -1.001, 0)
  add('behind', -0.8, 0)
  assert.equal(focus(0.2, Math.sqrt(0.96)), edge)
  assert.deepEqual(trace.checks.map((c) => [c.reason, c.score]), [['selected', 0.9], ['range', null], ['facing', null]])
  assert.equal(trace.checks[1].facing, -0.2)
  assert.equal(focus(0.199, Math.sqrt(1 - 0.199 ** 2)), null)
  assert.equal(trace.checks[0].reason, 'facing')
})

test('a better angle can beat a closer target, and the first entry wins equal scores', () => {
  const { add, focus, trace } = harness()
  add('near', 0.48, 0.64)
  const ahead = add('ahead', 0.9, 0)
  add('later', 0.9, 0)
  assert.equal(focus(), ahead)
  assert.deepEqual(trace.checks.map((c) => c.reason), ['higher', 'selected', 'tie'])
  assert.equal(trace.checks[0].distance, 0.8)
  assert.equal(trace.checks[1].score, 0.4)
})

test('coincident targets are safe and subsequent checks follow movement and the active area', () => {
  const { add, focus, trace, setInteractionArea, unregisterInteractable } = harness()
  const npc = add('npc', 0, 0)
  const chest = add('chest', 0, -1, 1, 'cottage')
  assert.equal(focus(), npc)
  assert.equal(trace.checks[0].facing, 1)
  assert.equal(trace.checks[0].score, -0.5)
  npc.pos.x = 2
  assert.equal(focus(), null)
  assert.equal(trace.checks[0].distance, 2)
  setInteractionArea('cottage')
  assert.equal(focus(0, -1), chest)
  assert.deepEqual([trace.fx, trace.fz], [0, -1])
  assert.deepEqual(trace.checks.map((c) => c.target), [chest])
  unregisterInteractable(chest)
  assert.equal(focus(), null)
  assert.deepEqual(trace.checks, [])
})

test('the well examples exercise the real choice, direction, angle bonus and range gates', () => {
  const { add, EXAMPLES, findFocus, trace, previewFocus, MIN_FACING, FACING_WEIGHT } = harness()
  add('well', 12, 11.5, 1.45)
  add('rowan', 10.35, 11.6, 1.3)
  const directions = { up: [0, -1], right: [1, 0], down: [0, 1], left: [-1, 0] }
  const choices = EXAMPLES.map(({ x, z, facing }) => {
    const result = findFocus(x, z, ...directions[facing], trace)
    const preview = previewFocus(trace.checks, MIN_FACING, FACING_WEIGHT)
    assert.equal(preview?.target ?? null, result)
    return [result?.id ?? null, ...trace.checks.map((c) => c.reason)]
  })
  assert.deepEqual(choices, [
    ['rowan', 'higher', 'selected'],
    ['well', 'selected', 'facing'],
    ['well', 'selected', 'higher'],
    [null, 'range', 'range'],
  ])
})

test('adjusting preview rules never changes the game or the registration order', () => {
  const { add, orderedChecks, previewFocus, focus, trace } = harness()
  const near = add('near', 0.48, 0.64)
  const ahead = add('ahead', 0.9, 0)
  add('later', 0.9, 0)
  add('far', 1.01, 0)
  assert.equal(focus(), ahead)
  const snapshot = structuredClone(trace.checks)
  assert.equal(orderedChecks(trace.checks)[0].target, ahead)
  assert.equal(previewFocus(trace.checks, 0.2, 0).target, near)
  assert.equal(previewFocus(trace.checks, 0.9, 0).target, ahead)
  assert.equal(previewFocus(trace.checks, 0.2, 1.5).target, ahead)
  assert.deepEqual(trace.checks, snapshot)
  assert.equal(focus(-1), null)
  assert.equal(previewFocus(trace.checks, 0.2, 0), null)
  assert.equal(previewFocus(trace.checks, -1, 0).target, near)
  assert.equal(previewFocus([], -1, 0), null)
})
