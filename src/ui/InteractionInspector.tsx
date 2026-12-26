import { useEffect, useRef, useState } from 'react'
import { focusGuides, focusTrace, useDev } from '../game/dev'
import { orderedChecks, previewFocus, type Position } from '../game/inspection'
import { FACING_WEIGHT, MIN_FACING, type FocusCheck, type Interactable } from '../game/interactions'
import { runtime, useGame } from '../game/state'
import { itemIconUrl } from '../gfx/itemIcons'
import { InspectorPortrait } from './InspectorPortrait'
import { InteractionExamples } from './InteractionExamples'
import './interaction.css'

type View = 'focus' | 'compare' | 'examples' | 'mini'
type Translate = (english: string, chinese: string) => string

const NAMES: Record<string, string> = {
  'Elder Rowan': '村长罗文', 'Old Well': '老井', Mira: '米拉', Brann: '布兰', Signpost: '路牌',
  'Kitchen Cupboard': '厨房橱柜', 'Old Chest': '旧木箱', 'Flour Sacks': '面粉袋', Bookshelf: '书架',
  'Sleepy Cat': '瞌睡猫', 'Mill Door': '磨坊大门', 'Storehouse Door': '仓库大门',
  'Gloam Moth': '暮光蛾', 'The Last Lantern': '最后一盏灯',
}
const nameOf = (target: Interactable, t: Translate) => t(target.name, NAMES[target.name] ?? target.name)

function explain(rows: FocusCheck[], t: Translate, compare: boolean) {
  const best = rows[0]
  if (!best) return t('Waiting for the next frame', '等待下一帧判定')
  if (best.reason === 'range') {
    const gap = best.distance - best.target.reach
    const name = nameOf(best.target, t)
    const d = gap < 0.01 ? '<0.01' : gap.toFixed(2)
    return t(`${name} is ${d} out of reach`, `距${name}的交互范围还差 ${d}`)
  }
  if (best.reason === 'facing') {
    const name = nameOf(best.target, t)
    return t(`Turn towards ${name}`, `转向${name}即可交互`)
  }
  // Reaches differ. A farther object can still be in range even if a nearer one isn't.
  const next = rows.find((row) => row !== best && row.reason !== 'range')
  if (!next) return t('Only target in reach', '范围内只有这一个目标')
  const other = nameOf(next.target, t)
  if (next.reason === 'facing') return t(`${other} is outside your view`, `${other}不在朝向范围内`)
  if (next.reason === 'tie') return t('Equal score, registered first', '评分相同，先注册的目标优先')
  if (compare && next.score !== null && best.score !== null) {
    const gap = next.score - best.score
    const by = gap < 0.01 ? '<0.01' : gap.toFixed(2)
    return t(`${by} ahead of ${other}`, `比${other}的评分低 ${by}`)
  }
  if (best.distance > next.distance) return t(`Farther than ${other}, but better aligned`, `比${other}远，但朝向更准`)
  if (best.distance === next.distance) return t('Same distance, better angle', '距离相同，朝向更准')
  if (best.facing > next.facing) return t(`Closer and better aligned than ${other}`, `比${other}更近，朝向也更准`)
  return t(`Closer than ${other}`, `比${other}更近`)
}

/** Top-down angular test, independent of camera pitch and target distance. */
function FacingDiagram({ check, min, t }: { check: FocusCheck; min: number; t: Translate }) {
  const { fx, fz } = focusTrace
  const { pos } = check.target
  const { x, z } = runtime.player
  const half = Math.acos(min)
  const side = 35 * Math.sin(half)
  const forward = -35 * min
  const heading = Math.atan2(fx, -fz)
  const angle = check.distance > 1e-3 ? Math.atan2(pos.x - x, z - pos.z) : heading
  const accepted = check.facing >= min
  const deg = (radians: number) => radians * 180 / Math.PI
  const target = nameOf(check.target, t)
  return (
    <figure className="inspect-compass">
      <svg viewBox="-40 -40 80 80" role="img" aria-label={t(`Facing test for ${target}`, `${target}的朝向判定`)}>
        <circle r="35" stroke="var(--rule)" fill="var(--panel)" />
        <g transform={`rotate(${deg(heading)})`}>
          <path d="M-35 0H35M0 35V-35" stroke="var(--rule)" strokeDasharray="2 3" />
          <g fill="var(--wash)" stroke="var(--gold)" strokeWidth="0.8">
            {min === -1 ? <circle r="35" /> :
              <path d={`M0 0L${-side} ${forward}A35 35 0 ${min < 0 ? 1 : 0} 1 ${side} ${forward}Z`} />}
          </g>
          <path d="M0 0V-34M-3-30L0-35L3-30" stroke="var(--gold)" fill="none" strokeWidth="1.5" />
        </g>
        <g transform={`rotate(${deg(angle)})`} color={accepted ? 'var(--ink)' : '#ff9e87'}>
          <path d="M0 0V-26" stroke="currentColor" strokeWidth="1.5" />
          <circle cy="-26" r="3" fill="currentColor" stroke="#15121b" />
        </g>
        <circle r="3" fill="var(--ink)" />
      </svg>
      <figcaption>{target} · {Math.round(deg(Math.acos(Math.max(-1, Math.min(1, check.facing)))))}°</figcaption>
    </figure>
  )
}

function RulePreview({ t, current }: { t: Translate; current: FocusCheck }) {
  const [min, setMin] = useState(MIN_FACING)
  const [weight, setWeight] = useState(FACING_WEIGHT)
  const live = focusTrace.checks.find((c) => c.reason === 'selected')
  const preview = previewFocus(focusTrace.checks, min, weight)
  const empty = t('No focus', '无目标')
  return (
    <details className="inspect-rules" onToggle={(event) => {
      const section = event.currentTarget
      if (section.open) section.scrollIntoView({ block: 'end' })
    }}>
      <summary onKeyDown={(event) => {
        // Let the disclosure handle its own keys without also talking to an NPC.
        if (event.code === 'Enter' || event.code === 'Space') event.stopPropagation()
      }}>{t('Try different rules', '试调判定参数')}</summary>
      <div className="inspect-experiment">
        <FacingDiagram check={current} min={min} t={t} />
        <div>
          <label>
            {t('Minimum dot', '点积下限')} <output>{min.toFixed(2)}</output>
            <input className="dev-slider" type="range" min="-1" max="1" step="0.05" value={min}
              onChange={(e) => setMin(e.currentTarget.valueAsNumber)} />
          </label>
          <label>
            {t('Facing weight', '朝向权重')} <output>{weight.toFixed(2)}</output>
            <input className="dev-slider" type="range" min="0" max="1.5" step="0.05" value={weight}
              onChange={(e) => setWeight(e.currentTarget.valueAsNumber)} />
          </label>
        </div>
      </div>
      <div className="inspect-outcomes">
        <span>{t('In game', '实际')}</span>
        <strong>{live ? nameOf(live.target, t) : empty}</strong>
        <small>{live?.score?.toFixed(2) ?? '—'}</small>
        <span>{t('Preview only', '仅预览')}</span>
        <b>{preview ? nameOf(preview.target, t) : empty}</b>
        <small>{preview?.score.toFixed(2) ?? '—'}</small>
        <button onClick={() => { setMin(MIN_FACING); setWeight(FACING_WEIGHT) }}>{t('Reset', '重置')}</button>
      </div>
    </details>
  )
}

function Compare({ rows, t }: { rows: FocusCheck[]; t: Translate }) {
  const [all, setAll] = useState(false)
  const [pinned, setPinned] = useState<string | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const current = rows.find((c) => c.target.id === (hovered ?? pinned)) ?? rows[0]
  const id = current?.target.id
  useEffect(() => {
    focusGuides.targetId = id ?? null
    focusGuides.all = all
    return () => {
      focusGuides.targetId = null
      focusGuides.all = false
    }
  }, [id, all])
  const reasons = {
    selected: t('Lowest score', '最低分'),
    higher: t('Higher score', '评分较高'),
    tie: t('Tied, later entry', '同分，注册较晚'),
    range: t('Out of reach', '距离过远'),
    facing: t('Outside view', '朝向不符'),
  }
  return (
    <section className="inspect-compare">
      <div className="inspect-subhead">
        <h3>{t('Candidates', '候选目标')} · {rows.length}</h3>
        <label className="toggle">
          <input type="checkbox" checked={all} onChange={() => setAll(!all)} />
          {t('All ranges', '全部范围')}
        </label>
      </div>
      <div className="inspect-columns">
        <span>{t('Target', '目标')}</span><span>{t('Dist / reach', '距离 / 范围')}</span>
        <span>{t('Dot', '点积')}</span><span>{t('Score', '评分')}</span>
      </div>
      {rows.map(({ target, distance, facing, score, reason }) => (
        <button key={target.id} className="inspect-row" data-reason={reason} data-active={target.id === id}
          title={target.id} aria-pressed={pinned === target.id}
          onPointerEnter={(e) => { if (e.pointerType === 'mouse') setHovered(target.id) }}
          onPointerLeave={() => setHovered(null)}
          onClick={() => setPinned(pinned === target.id ? null : target.id)}>
          <span>{nameOf(target, t)}<small>{reasons[reason]}</small></span>
          <span title={String(distance)}>{distance.toFixed(2)}/{target.reach.toFixed(2)}</span>
          <span title={String(facing)}>{facing.toFixed(2)}</span>
          <span title={score?.toString()}>{score?.toFixed(2) ?? '—'}</span>
        </button>
      ))}
      <p className="inspect-formula">
        {t('Dot', '点积')} ≥ {MIN_FACING.toFixed(2)} · {t('Score = dist', '评分 = 距离')} − {FACING_WEIGHT} × {t('dot', '点积')}
      </p>
      {current && <RulePreview current={current} t={t} />}
    </section>
  )
}

export function InteractionInspector({ tools, showTools }: { tools: boolean; showTools: () => void }) {
  const [view, setView] = useState<View>('focus')
  const [chinese, setChinese] = useState(false)
  const t: Translate = (en, zh) => chinese ? zh : en
  const dev = useDev()
  const dialogue = useGame((s) => !!s.dialogue)
  const menu = useGame((s) => s.menuOpen || s.inventoryOpen)
  const area = useGame((s) => s.area)
  const scene = useGame((s) => s.sceneId)
  const origin = useRef<Position | null>(null)
  useEffect(() => { origin.current = null }, [area, scene])
  if (tools) return null
  const blocked = dialogue || menu
  const rows = blocked ? [] : orderedChecks(focusTrace.checks)
  const best = rows[0]
  const selected = best?.reason === 'selected' ? best : undefined
  const name = selected ? nameOf(selected.target, t) : blocked ? t('Suspended', '判定暂停') : t('No focus', '暂无目标')
  const direction = { up: t('Up', '向上'), right: t('Right', '向右'), down: t('Down', '向下'), left: t('Left', '向左') }
  const facing = runtime.player.facing
  const reason = blocked ? t('Close the dialogue or menu to resume', '关闭对话或菜单后恢复')
    : !best && dev.paused ? t('Step a frame (.) to inspect', '按句号键单步判定') : explain(rows, t, view === 'compare')
  const mini = view === 'mini'
  const toolsLabel = t('Developer tools', '开发者工具')
  const change = (next: View) => setView(view === next ? 'focus' : next)

  return (
    <aside className={`dev dev-inspector${mini ? ' is-mini' : ''}`} lang={chinese ? 'zh-CN' : 'en'} aria-label={t('Interaction inspector', '交互观察')}>
      <header>
        <h2>{mini ? name : <>
          <img className="pixel-icon" src={itemIconUrl('journal')} alt="" width={22} height={22} draggable={false} />
          {t('Field notes', '观察手册')}
        </>}</h2>
        {!mini && <>
          <button className="dev-btn inspect-lang" onClick={() => setChinese(!chinese)} aria-label={t('切换中文', 'English')}>{t('中', 'EN')}</button>
          <button className="close inspect-tools-btn" onClick={showTools} title={toolsLabel} aria-label={toolsLabel}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <path d="M0 2h4V1h3v1h9v2H7v1H4V4H0zM0 7h10V6h3v1h3v2h-3v1h-3V9H0zM0 12h5v-1h3v1h8v2H8v1H5v-1H0z" />
            </svg>
          </button>
        </>}
        <button className="close" onClick={() => change('mini')} aria-label={mini ? t('Expand', '展开') : t('Minimize', '收起')}>{mini ? '+' : '−'}</button>
        <button className="close" onClick={() => dev.toggle('open')} aria-label={t('Close developer tools', '关闭开发者工具')}>×</button>
      </header>
      {!mini && <>
        <div className="inspect-subject">
          <InspectorPortrait target={selected?.target} />
          <div>
            <div className="inspect-name">
              <strong>{name}</strong>
              <span data-dir={facing}><i aria-hidden />{direction[facing]}</span>
            </div>
            <p>{reason}</p>
          </div>
        </div>
        <nav className="dev-row" aria-label={t('Inspector views', '观察选项')}>
          <button className={view === 'compare' ? 'dev-btn on' : 'dev-btn'} aria-expanded={view === 'compare'} onClick={() => change('compare')}>
            {t('Compare', '对比')}
          </button>
          <button className={view === 'examples' ? 'dev-btn on' : 'dev-btn'} aria-expanded={view === 'examples'} onClick={() => change('examples')}>
            {t('Examples', '示例')}
          </button>
        </nav>
        {view === 'compare' && !blocked && <Compare key={scene + area} rows={rows} t={t} />}
        {view === 'examples' && <InteractionExamples origin={origin} t={t} />}
        {best && view === 'examples' && <dl className="inspect-values">
          <div>
            <dt>{t('Dist / reach', '距离 / 范围')}</dt>
            <dd>{best.distance.toFixed(2)}<small> / {best.target.reach.toFixed(2)}</small></dd>
          </div>
          <div><dt>{t('Facing dot', '朝向点积')}</dt><dd>{best.facing.toFixed(2)}</dd></div>
          <div><dt>{t('Score', '评分')}</dt><dd>{best.score?.toFixed(2) ?? '—'}</dd></div>
        </dl>}
      </>}
    </aside>
  )
}
