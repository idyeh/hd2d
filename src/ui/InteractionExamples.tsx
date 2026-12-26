import { useEffect, useRef, type RefObject } from 'react'
import { useDev } from '../game/dev'
import { EXAMPLES, type Position } from '../game/inspection'
import { runtime, useGame } from '../game/state'
import { getBody, placeBody } from '../game/world/collision'
import type { Dir } from '../game/world/layout'

const COTTAGE: Position[] = [
  { x: 104.5, z: 101.7, facing: 'up' },
  { x: 104.5, z: 101.7, facing: 'down' },
  { x: 102.9, z: 102.45, facing: 'up' },
  { x: 105, z: 106.15, facing: 'up' },
]
const MILL: Position[] = [
  { x: 15.5, z: 14.4, facing: 'up' },
  { x: 15.5, z: 14.4, facing: 'down' },
  { x: 6, z: 6.95, facing: 'up' },
  { x: 2.8, z: 8, facing: 'right' },
]
const DIRECTIONS: Dir[] = ['left', 'up', 'down', 'right']

// Place the real player using the same collision handling as the other developer
// teleports. No synthetic interact key, story stage, dialogue, or inventory changes.
function place({ x, z, facing }: Position) {
  const body = getBody('player')
  if (!body) return
  placeBody(body, x, z)
  runtime.forceFacing = facing
  runtime.cameraCut = true
  const dev = useDev.getState()
  if (dev.paused) dev.step()
}

export function InteractionExamples({ origin, t }: { origin: RefObject<Position | null>; t: (en: string, zh: string) => string }) {
  const choices = useRef<HTMLDivElement>(null)
  // Reveal both rows when opening on a short screen. Leave subsequent scrolling to the player.
  useEffect(() => { choices.current?.scrollIntoView({ block: 'nearest' }) }, [])
  const game = useGame.getState()
  const cottage = game.area === 'cottage'
  const mill = game.sceneId === 'riversidemill'
  const samples = cottage ? COTTAGE : mill ? MILL : EXAMPLES
  const labels = cottage
    ? [t('Cupboard', '橱柜'), t('Turn away', '背对橱柜'), t('Sleepy cat', '瞌睡猫'), t('Out of reach', '范围之外')]
    : mill
      ? [t('Mill door', '磨坊大门'), t('Turn around', '转身'), t('Storehouse', '仓库'), t('Out of reach', '范围之外')]
      : [t('Two targets', '双目标'), t('Turn right', '原地转向'), t('Angle wins', '朝向优先'), t('Out of reach', '范围之外')]
  const disabled = !game.ready || !!game.dialogue || game.inventoryOpen || game.menuOpen || !!game.destination || !!game.areaTarget
  const player = runtime.player
  const jump = (position: Position) => {
    origin.current ??= { x: player.x, z: player.z, facing: player.facing }
    place(position)
  }
  return (
    <fieldset className="inspect-examples" disabled={disabled}>
      <div className="inspect-subhead">
        <h3>{cottage ? t('Cottage', '小屋') : mill ? t('Riverside Mill', '河畔磨坊') : t('Elmbrook', '榆溪村')}</h3>
        <button disabled={!origin.current} onClick={() => {
          if (origin.current) place(origin.current)
          origin.current = null
        }}>{t('Return to start', '回到原位')}</button>
      </div>
      <div className="dev-row inspect-choices" ref={choices}>
        {samples.map((sample, i) => {
          const active = Math.hypot(sample.x - player.x, sample.z - player.z) < 0.025 && sample.facing === player.facing
          return (
            <button key={i} className={active ? 'dev-btn on' : 'dev-btn'} onClick={() => jump(sample)} aria-pressed={active}>
              {labels[i]}
            </button>
          )
        })}
      </div>
      <div className="inspect-turn">
        <span>{t('Turn in place', '调整朝向')}</span>
        {DIRECTIONS.map((facing, i) => (
          <button key={facing} className={player.facing === facing ? 'dev-btn on' : 'dev-btn'} aria-pressed={player.facing === facing}
            aria-label={t(`Face ${facing}`, ['向左', '向上', '向下', '向右'][i])}
            onClick={() => jump({ ...player, facing })}>
            {['←', '↑', '↓', '→'][i]}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
