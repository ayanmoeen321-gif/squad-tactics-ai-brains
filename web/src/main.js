import Phaser from 'phaser'
import './style.css'
import { SPRITE, SWORD, ROLE, sprite, unitIcon, openHowTo } from './howto.js'

const CELL = 48
const FLOOR = { '.': 0x1f2533, '#': 0x4b556d, 'C': 0x2f6a4c, 'L': 0xc4552b }
const FLOOR_B = 0x232a3a
const HERO = 0x4aa3df
const MON = 0xe4604f
const GOLD = 0xf2c14e
const FONT = 'Segoe UI, system-ui, -apple-system, Arial, sans-serif'
const level = Number(new URLSearchParams(location.search).get('level') || 1)
const seed = Number(new URLSearchParams(location.search).get('seed') || 0)
const brain = new URLSearchParams(location.search).get('brain') || 'scripted'

let S = null
let selected = null
let mode = null
let scene = null
let lavaG = null

const msg = document.createElement('div')
msg.className = 'msg'
const bar = document.createElement('div')
bar.className = 'bar'

async function api(path, body) {
  const r = await fetch('/api' + path, {
    method: path === '/state' ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : '{}',
  })
  const j = await r.json()
  if (!r.ok) throw new Error(j.detail || 'error')
  return j
}

async function act(path, body) {
  try {
    const before = S ? S.round : 1; const j = await api(path, body)
    S = j.state || j; if (path === '/new') { logLines.length = 0; logDiv.innerHTML = ''; for (const k in tutDone) delete tutDone[k] } else { tutDone[path] = true }; if (j.events) logEvents(j.events, path, before)
    msg.textContent = ''
  } catch (e) {
    msg.textContent = e.message
  }
  mode = null
  redraw()
}

const brainDiv = document.createElement('div')
brainDiv.className = 'brain'
brainDiv.style.display = 'none'
let hoverId = null
let showArrows = false
let resultHidden = false
const resultDiv = document.createElement('div')
resultDiv.style.cssText = 'position:absolute;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,0.6);z-index:10'
document.body.appendChild(resultDiv)

function placeResult() {
  const cv = document.querySelector('canvas')
  if (!cv) return
  const r = cv.getBoundingClientRect()
  resultDiv.style.left = (r.left + window.scrollX) + 'px'
  resultDiv.style.top = (r.top + window.scrollY) + 'px'
  resultDiv.style.width = r.width + 'px'
  resultDiv.style.height = r.height + 'px'
}

function showResult() {
  if (resultHidden || resultDiv.style.display === 'flex') return
  const cv = document.querySelector('canvas')
  if (!cv) return
  placeResult()
  const win = S.result === 'win'
  const alive = S.units.filter((u) => u.side === 'hero' && u.alive)
  const left = S.units.filter((u) => u.side === 'monster' && u.alive)
  const why = win ? 'All monsters are dead.' : (alive.length === 0 ? 'All your heroes are dead.' : 'The 30 rounds ran out with monsters still alive.')
  const box = document.createElement('div')
  box.className = 'result-box ' + (win ? 'win' : 'lose')
  box.innerHTML = '<div class="result-title">' + (win ? 'Victory!' : 'Defeat') + '</div>' +
    why + '<br>Ended in round ' + Math.min(S.round, 30) + '<br>Heroes alive: ' +
    (alive.map((h) => h.label + ' ' + h.hp + '/' + h.max_hp).join(', ') || 'none') +
    '<br>Monsters left: ' + left.length + '<br>'
  const mk = (label, fn) => {
    const b = document.createElement('button')
    b.textContent = label
    b.className = 'btn'
    b.style.margin = '12px 6px 0 6px'
    b.onclick = fn
    box.appendChild(b)
  }
  mk('Play again', () => { selected = null; act('/new', { level, seed, brain }) })
  if (win && level < 3) mk('Next level', () => { location.href = '/?level=' + (level + 1) + '&brain=' + brain })
  mk('View board', () => { resultHidden = true; resultDiv.style.display = 'none' })
  mk('Menu', () => { location.href = '/' })
  resultDiv.innerHTML = ''
  resultDiv.appendChild(box)
  resultDiv.style.display = 'flex'
}

const logLines = []
const logDiv = document.createElement('div')
logDiv.className = 'panel log'

function who(id) {
  const u = S.units.find((v) => v.id === id)
  const side = (id === 'tank' || id === 'archer' || id === 'healer') ? 'hero' : 'monster'
  return { label: u ? u.label : String(id), side }
}

function logEvents(events, path, round) {
  if (path === '/end_turn') logLines.push({ k: 'ribbon', r: round })
  events.forEach((e) => {
    if (e.type === 'attack' || e.type === 'piercing_shot') {
      logLines.push({ k: 'hit', r: round, a: who(e.attacker), t: who(e.target), dmg: e.damage, kill: !!e.killed, pierce: e.type === 'piercing_shot', taunted: !!e.taunted })
    } else if (e.type === 'heal') {
      logLines.push({ k: 'heal', r: round, a: who(e.healer), t: who(e.target), amt: e.restored })
    } else if (e.type === 'lava') {
      logLines.push({ k: 'lava', r: round, t: who(e.target), dmg: e.damage, kill: !!e.killed })
    } else if (e.type === 'taunt') {
      logLines.push({ k: 'taunt', r: round, a: who(e.unit), n: e.affected ? e.affected.length : 0 })
    } else if (e.type !== 'move') {
      logLines.push({ k: 'plain', r: round, text: String(e.type) })
    }
  })
  if (logLines.length > 150) logLines.splice(0, logLines.length - 150)
  renderLog()
}

function nameHtml(w) { return '<span class="nm ' + w.side + '">' + w.label + '</span>' }

function rowHtml(e, fresh) {
  const f = fresh ? ' fresh' : ''
  if (e.k === 'ribbon') return '<div class="ribbon' + f + '">Monsters strike</div>'
  let h = '<div class="lrow' + f + '">'
  if (e.k === 'hit') {
    h += unitIcon(e.a.side, e.a.label) + nameHtml(e.a) + '<span class="sword">' + sprite(SWORD, 1.5) + '</span>' + unitIcon(e.t.side, e.t.label) + nameHtml(e.t) +
      '<span class="dmg">-' + e.dmg + '</span>'
    if (e.pierce) h += '<span class="tag">pierce</span>'
    if (e.taunted) h += '<span class="tag">taunted</span>'
    if (e.kill) h += '<span class="tag kill">defeated</span>'
  } else if (e.k === 'heal') {
    h += unitIcon(e.a.side, e.a.label) + nameHtml(e.a) + '<span class="sword">' + sprite(113, 1.5) + '</span>' + unitIcon(e.t.side, e.t.label) + nameHtml(e.t) +
      '<span class="heal">+' + e.amt + '</span>'
  } else if (e.k === 'lava') {
    h += unitIcon(e.t.side, e.t.label) + nameHtml(e.t) + '<span class="tag lava">lava</span><span class="dmg">-' + e.dmg + '</span>'
    if (e.kill) h += '<span class="tag kill">defeated</span>'
  } else if (e.k === 'taunt') {
    h += unitIcon(e.a.side, e.a.label) + nameHtml(e.a) + '<span class="tag">Taunt</span><span class="plain">' + e.n + ' monster(s)</span>'
  } else {
    h += '<span class="plain">' + e.text + '</span>'
  }
  return h + '</div>'
}

function renderLog() {
  const groups = []
  logLines.forEach((e, i) => {
    let g = groups[groups.length - 1]
    if (!g || g.r !== e.r) { g = { r: e.r, items: [] }; groups.push(g) }
    g.items.push([e, i])
  })
  const shown = groups.slice(-3).reverse()
  const folded = groups.length - shown.length
  const lastIdx = logLines.length - 1
  let h = '<div class="log-head">Battle log</div>'
  shown.forEach((g, gi) => {
    h += '<div class="lgroup old' + gi + '"><div class="round">Round ' + g.r + '</div>' +
      g.items.map(([e, i]) => rowHtml(e, i === lastIdx)).join('') + '</div>'
  })
  if (folded > 0) h += '<div class="log-fold">+ ' + folded + ' earlier round(s)</div>'
  logDiv.innerHTML = h
}

function button(label, fn, cls, parent) {
  const b = document.createElement('button')
  b.textContent = label
  b.className = 'btn' + (cls ? ' ' + cls : '')
  b.onclick = fn
  ;(parent || bar).appendChild(b)
  return b
}

// small "are you sure" pop-up (same look as the How to play pop-up)
function confirmBox(text, yesLabel, onYes) {
  const el = document.createElement('div')
  el.className = 'modal'
  el.innerHTML = '<div class="modal-box confirm" role="dialog"><div class="confirm-text"></div><div class="confirm-btns"></div></div>'
  el.querySelector('.confirm-text').textContent = text
  const btns = el.querySelector('.confirm-btns')
  const close = () => { document.removeEventListener('keydown', onKey); el.classList.remove('show'); setTimeout(() => el.remove(), 160) }
  const onKey = (e) => { if (e.key === 'Escape') close() }
  button('Keep playing', close, 'quiet', btns)
  button(yesLabel, () => { close(); onYes() }, 'primary', btns)
  el.addEventListener('mousedown', (e) => { if (e.target === el) close() })
  document.addEventListener('keydown', onKey)
  document.body.appendChild(el)
  requestAnimationFrame(() => el.classList.add('show'))
}

// Menu and Restart ask first while a game is running
function leave(fn, text, yes) {
  if (!S || S.result) return fn()
  confirmBox(text, yes, fn)
}

const SKILL_NAME = { tank: 'Taunt', archer: 'Piercing Shot', healer: 'Heal' }

// buttons under the board: what you do this turn
const btnWait = button('Wait', () => selected && act('/wait', { hero: selected }))
const btnUndo = button('Undo move', () => selected && act('/undo', { hero: selected }))
const btnSkill = button('Skill', () => {
  if (!selected) return
  if (selected === 'tank') act('/taunt', { hero: 'tank' })
  else if (selected === 'archer') { mode = 'shot'; msg.textContent = 'Piercing Shot: click a direction' }
  else if (selected === 'healer' && S.heroes.healer.can_heal.length === 0) { msg.textContent = 'No hurt hero in range to heal.' }
  else if (selected === 'healer') { mode = 'heal'; msg.textContent = 'Heal: click a hurt hero' }
})
const btnEnd = button('End turn', () => { selected = null; act('/end_turn') }, 'primary big-end')

// grey out buttons that cannot be used now, and refresh the round pill and the unit card
function updateUi() {
  roundPill.textContent = 'Round ' + Math.min(S.round, 30) + ' / 30'
  const over = !!S.result
  const info = selected ? S.heroes[selected] : null
  const u = selected ? S.units.find((v) => v.id === selected) : null
  const acted = !!(info && info.acted === true)
  btnWait.disabled = over || !info || acted
  btnUndo.disabled = over || !info || acted || info.moved === false
  let off = over || !info || acted
  let label = 'Skill'
  if (info) {
    label = SKILL_NAME[selected] || 'Skill'
    if (u && u.cooldown > 0) { label += ' (' + u.cooldown + ')'; off = true }
    else if (selected === 'healer' && info.can_heal && info.can_heal.length === 0) off = true
  }
  btnSkill.textContent = label
  btnSkill.disabled = off
  btnEnd.disabled = over
  refreshCard()
}

const card = document.createElement('div')
card.className = 'panel card'
let hoverUid = null
const HINT = '<div class="uc-hint">Hover a unit to see its stats.<br>Click a hero to select it.</div>'

function cardHtml(u) {
  const role = ROLE[u.side + ':' + u.label[0]] || ''
  const ratio = Math.max(0, Math.min(1, u.hp / u.max_hp))
  const hpCls = ratio > 0.5 ? 'ok' : (ratio > 0.25 ? 'mid' : 'low')
  let h = '<div class="ucard ' + u.side + '"><div class="uc-top">' + unitIcon(u.side, u.label, 3) +
    '<div><div class="uc-name nm ' + u.side + '">' + u.label + '<span class="uc-side">' + u.side + '</span></div>' +
    (role ? '<div class="uc-role">' + role + '</div>' : '') + '</div></div>' +
    '<div class="uc-hp"><b>HP ' + u.hp + '/' + u.max_hp + '</b><div class="hpbar"><i class="' + hpCls + '" style="width:' + Math.round(ratio * 100) + '%"></i></div></div>' +
    '<div class="uc-stats"><span class="chip">Move <b>' + u.move + '</b></span><span class="chip">Range <b>' + u.range + '</b></span><span class="chip">Damage <b>' + u.damage + '</b></span></div>'
  if (u.skill) h += '<div class="uc-line"><b>Skill:</b> ' + u.skill + (u.cooldown > 0 ? ' (ready in ' + u.cooldown + ' rounds)' : ' (ready)') + '</div>'
  const p = S.plans.find((q) => q.monster === u.id)
  if (p) {
    const tg = p.target ? S.units.find((v) => v.id === p.target) : null
    const stay = p.dest[0] === u.pos[0] && p.dest[1] === u.pos[1]
    h += '<div class="uc-line"><b>Plan:</b> ' + p.kind + (tg ? ' ' + tg.label : '') + (stay ? ' (stays where it is)' : ' (moves to the marked square)') + '</div>'
  }
  return h + '</div>'
}

// shows the hovered unit, else the selected hero, else a hint
function refreshCard() {
  const id = hoverUid || selected
  const u = id && S ? S.units.find((v) => v.id === id && v.alive) : null
  card.innerHTML = u ? cardHtml(u) : HINT
}

function onHover(x, y) {
  if (!S) return
  const u = unitAt(Math.floor(y / CELL), Math.floor(x / CELL))
  const hid = u && u.side === 'monster' ? u.id : null
  hoverUid = u ? u.id : null
  if (hid !== hoverId) { hoverId = hid; redraw() } else refreshCard()
}

function unitAt(r, c) {
  return S.units.find((u) => u.alive && u.pos[0] === r && u.pos[1] === c)
}

function onClick(x, y) {
  if (!S || S.result) return
  const r = Math.floor(y / CELL)
  const c = Math.floor(x / CELL)
  if (r < 0 || c < 0 || r > 11 || c > 11) return
  const info = selected ? S.heroes[selected] : null
  const u = unitAt(r, c)
  if (mode === 'shot' && selected) {
    const a = S.units.find((v) => v.id === selected).pos
    const dr = r - a[0], dc = c - a[1]
    const dir = Math.abs(dr) >= Math.abs(dc) ? (dr < 0 ? 'up' : 'down') : (dc < 0 ? 'left' : 'right')
    return act('/piercing_shot', { hero: selected, direction: dir })
  }
  if (mode === 'heal' && selected) {
    if (u && u.side === 'hero') return act('/heal', { hero: selected, target: u.id })
    mode = null; msg.textContent = ''
    return redraw()
  }
  if (u && u.side === 'hero') { selected = u.id; msg.textContent = ''; return redraw() }
  if (u && u.side === 'monster' && info && info.can_attack.includes(u.id)) {
    return act('/attack', { hero: selected, target: u.id })
  }
  if (info && info.reachable.some((t) => t[0] === r && t[1] === c)) {
    return act('/move', { hero: selected, to: [r, c] })
  }
  selected = null
  msg.textContent = ''
  redraw()
}

function mid(p) { return [p[1] * CELL + CELL / 2, p[0] * CELL + CELL / 2] }

const tutorial = new URLSearchParams(location.search).get('tutorial') === '1'
const tutDiv = document.createElement('div')
tutDiv.className = 'tut'
tutDiv.style.display = tutorial ? 'block' : 'none'

const tipsDiv = document.createElement('div')
tipsDiv.className = 'tips'
tipsDiv.style.display = 'none'

const tutDone = {}

function updateTut() {
  if (!tutorial || !S) return
  const left = S.units.filter((u) => u.alive && u.side === 'monster').length
  const hurt = S.units.some((u) => u.alive && u.side === 'hero' && u.hp < u.max_hp)
  let t
  if (S.result === 'win') t = "You won! You know the basics. Press Next level to try Level 1."
  else if (S.result) t = "You lost, and that is fine. Press Restart and try again."
  else if (!tutDone['/move'] && !selected) t = "Step 1: click your Tank (the blue T)."
  else if (!tutDone['/move']) t = "Step 2: light-blue squares show where the Tank can move. Click one toward the red goblins."
  else if (!tutDone['/end_turn']) t = "Step 3: a red number on a hero is the damage the goblins plan to do to it. A red outline marks a goblin that will attack. Faint squares show where goblins will walk; hover a goblin or press Arrows to see its arrow. They act AFTER you press End turn. Click End turn now."
  else if (!tutDone['/attack']) t = "Step 4: the goblins came to you. Click a hero, then click a goblin with a yellow outline to attack it."
  else if (!tutDone['/taunt'] && left >= 1) t = "Step 5: Taunt. Click the Tank, press Skill. Goblins near the Tank must attack it this turn. Then click End turn or use other heroes."
  else if (!tutDone['/piercing_shot'] && left >= 1) t = "Step 6: Piercing Shot. Click the Archer, press Skill, then click in the direction of the goblins. It hits every monster in that line. Works best when goblins line up."
  else if (!tutDone['/heal'] && left >= 1 && hurt) t = "Step 7: a hero is hurt. Click the Healer, press Skill, then click the hurt hero to heal 5 HP."
  else if (left >= 1) t = "Tips: orange squares are lava (3 damage if you end your turn on one). Green squares are cover (ranged hits do 1 less). Now defeat the goblins."
  else t = "Almost done. Finish the last goblin."
  tutDiv.textContent = t
}
function redraw() {
  if (S && S.brain_stats) { const b = S.brain_stats; brainDiv.style.display = 'block'; brainDiv.style.color = b.fallbacks > 0 ? '#ff8080' : '#9fd'; brainDiv.textContent = 'Laya: ' + b.decisions + ' decisions, ' + b.fallbacks + ' fell back to scripted, ' + b.avg_seconds + ' s average, ' + b.worst_seconds + ' s slowest' } else { brainDiv.style.display = 'none' }
  if (S && !S.result) { resultDiv.style.display = 'none'; resultHidden = false }
  if (!scene || !S) return
  updateTut()
  updateUi()
  scene.children.removeAll(true)
  const gt = scene.add.graphics()
  const hh = (r, c, k) => { const v = Math.sin(r * 12.9898 + c * 78.233 + k * 37.719) * 43758.5453; return v - Math.floor(v) }
  const lavaCells = []
  S.grid.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const tx = c * CELL + 1, ty = r * CELL + 1, W = CELL - 2
      const cx = c * CELL + CELL / 2, cy = r * CELL + CELL / 2
      if (ch === '#') {
        gt.fillStyle(0x2a3042, 1); gt.fillRoundedRect(tx, ty, W, W, 5)
        gt.fillStyle(0x58627c, 1); gt.fillRoundedRect(tx, ty, W, W - 4, 5)
        gt.fillStyle(0x3b4359, 1)
        gt.fillRect(tx + 1, ty + 14, W - 2, 2); gt.fillRect(tx + 1, ty + 28, W - 2, 2)
        gt.fillRect(tx + 23, ty + 2, 2, 12); gt.fillRect(tx + 12, ty + 16, 2, 12)
        gt.fillRect(tx + 34, ty + 16, 2, 12); gt.fillRect(tx + 23, ty + 30, 2, 12)
        gt.fillStyle(0xffffff, 0.16); gt.fillRoundedRect(tx + 2, ty + 2, W - 4, 4, 2)
        return
      }
      const base = (r + c) % 2 ? FLOOR_B : FLOOR['.']
      gt.fillStyle(ch === 'L' ? 0x7d2a10 : (ch === 'C' ? 0x24432f : base), 1)
      gt.fillRoundedRect(tx, ty, W, W, 5)
      if (ch === '.' && hh(r, c, 1) > 0.55) {
        gt.fillStyle(0xffffff, 0.05)
        gt.fillRect(tx + 6 + Math.floor(hh(r, c, 2) * 30), ty + 6 + Math.floor(hh(r, c, 3) * 30), 3, 2)
      }
      if (ch === 'C') {
        gt.fillStyle(0x000000, 0.25); gt.fillEllipse(cx, cy + 12, 34, 9)
        gt.fillStyle(0x2f7a4d, 1); gt.fillCircle(cx - 9, cy + 3, 10); gt.fillCircle(cx + 9, cy + 3, 10)
        gt.fillStyle(0x3d9460, 1); gt.fillCircle(cx, cy - 4, 12)
        gt.fillStyle(0xbfeccf, 0.22); gt.fillCircle(cx - 3, cy - 8, 5); gt.fillCircle(cx + 9, cy, 3)
      }
      if (ch === 'L') {
        lavaCells.push([r, c])
        gt.fillStyle(0xc4401a, 1); gt.fillRoundedRect(tx + 3, ty + 3, W - 6, W - 6, 8)
        gt.fillStyle(0xff7a2f, 0.9); gt.fillRoundedRect(tx + 8, ty + 8, W - 16, W - 16, 8)
      }
    })
  })
  lavaG = scene.add.graphics()
  lavaCells.forEach(([r, c]) => {
    const tx = c * CELL + 1, ty = r * CELL + 1, W = CELL - 2
    lavaG.fillStyle(0xffd27a, 0.55); lavaG.fillRoundedRect(tx + 14, ty + 14, W - 28, W - 28, 6)
    lavaG.fillStyle(0xfff0b0, 0.85); lavaG.fillCircle(tx + 10 + hh(r, c, 4) * 26, ty + 10 + hh(r, c, 5) * 26, 3)
  })
  const g = scene.add.graphics()
  const byId = Object.fromEntries(S.units.map((u) => [u.id, u]))
  const attackerIds = new Set()
  Object.values(S.heroes).forEach((hh) => (hh.attackers || []).forEach((id) => attackerIds.add(id)))
  S.plans.forEach((p, i) => {
    if (!byId[p.monster].alive) return
    const a = mid(byId[p.monster].pos)
    const b = mid(p.dest)
    const color = Phaser.Display.Color.HSVToRGB(0.1 + ((i * 0.17) % 0.75), 0.8, 1).color
    if (a[0] !== b[0] || a[1] !== b[1]) { g.fillStyle(color, 0.35); g.fillRect(p.dest[1] * CELL + 5, p.dest[0] * CELL + 5, CELL - 10, CELL - 10); g.lineStyle(3, color, 1); g.strokeRect(p.dest[1] * CELL + 5, p.dest[0] * CELL + 5, CELL - 10, CELL - 10); g.strokeRect(byId[p.monster].pos[1] * CELL + 3, byId[p.monster].pos[0] * CELL + 3, CELL - 6, CELL - 6) }
    if (attackerIds.has(p.monster)) { const mp = byId[p.monster].pos; g.lineStyle(3, 0xff3b3b, 1); g.strokeRoundedRect(mp[1] * CELL + 2, mp[0] * CELL + 2, CELL - 4, CELL - 4, 9) }
    if (!showArrows && hoverId !== p.monster) return
    g.lineStyle(3, color, 0.7)
    if (a[0] !== b[0] || a[1] !== b[1]) {
      g.lineBetween(a[0], a[1], b[0], b[1])
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0])
      const hx = (k) => b[0] - 12 * Math.cos(ang + k)
      const hy = (k) => b[1] - 12 * Math.sin(ang + k)
      g.fillStyle(color, 0.9)
      g.fillTriangle(b[0], b[1], hx(0.5), hy(0.5), hx(-0.5), hy(-0.5))
    }
    if (p.kind === 'attack' && p.target && byId[p.target] && byId[p.target].alive) {
      const t2 = mid(byId[p.target].pos)
      g.lineStyle(5, 0xff0000, 1)
      g.lineBetween(b[0], b[1], t2[0], t2[1])
      g.lineBetween(t2[0] - 8, t2[1] - 8, t2[0] + 8, t2[1] + 8)
      g.lineBetween(t2[0] - 8, t2[1] + 8, t2[0] + 8, t2[1] - 8)
    }
  })
  const info = selected ? S.heroes[selected] : null
  if (info) {
    g.fillStyle(0x7cc4ff, 0.34)
    info.reachable.forEach((t) => g.fillRoundedRect(t[1] * CELL + 3, t[0] * CELL + 3, CELL - 6, CELL - 6, 6))
  }
  S.units.filter((u) => u.alive).forEach((u) => {
    const [x, y] = mid(u.pos)
    const acted = u.side === 'hero' && S.heroes[u.id] && S.heroes[u.id].acted
    const hero = u.side === 'hero'
    const cy = y - 2
    const frame = SPRITE[u.side + ':' + u.label[0]]
    const useSprite = frame !== undefined && scene.textures.exists('units')
    const ug = scene.add.graphics()
    ug.setAlpha(acted ? 0.45 : 1)
    ug.fillStyle(0x000000, 0.35)
    if (hero) ug.fillCircle(x, cy + 2, 17); else ug.fillRoundedRect(x - 17, cy - 15, 34, 34, 8)
    ug.fillStyle(hero ? HERO : MON, useSprite ? 0.5 : 1)
    if (hero) ug.fillCircle(x, cy, 17); else ug.fillRoundedRect(x - 17, cy - 17, 34, 34, 8)
    if (useSprite) {
      ug.lineStyle(2, hero ? HERO : MON, 1)
      if (hero) ug.strokeCircle(x, cy, 17); else ug.strokeRoundedRect(x - 17, cy - 17, 34, 34, 8)
    }
    const ratio = Math.max(0, Math.min(1, u.hp / u.max_hp))
    ug.fillStyle(0x0b0e14, 0.9)
    ug.fillRoundedRect(x - 17, cy + 20, 34, 5, 2)
    ug.fillStyle(ratio > 0.5 ? 0x5fd38d : (ratio > 0.25 ? GOLD : 0xe4604f), 1)
    ug.fillRoundedRect(x - 17, cy + 20, Math.max(2, 34 * ratio), 5, 2)
    if (useSprite) {
      scene.add.image(x, cy - 1, 'units', frame).setScale(2).setAlpha(acted ? 0.5 : 1)
    } else {
      scene.add.text(x, cy, u.label[0], { fontFamily: FONT, fontSize: '20px', fontStyle: 'bold', color: '#fff' }).setOrigin(0.5)
    }
    const inc = u.side === 'hero' && S.heroes[u.id] ? S.heroes[u.id].incoming : 0
    if (inc > 0) {
      const dies = inc >= u.hp; const bx = dies ? x - 6 : x - 13; scene.add.rectangle(bx, y - 14, dies ? 32 : 18, dies ? 17 : 13, dies ? 0xff0000 : 0xaa0000).setStrokeStyle(dies ? 2 : 0, 0xffffff)
      scene.add.text(bx, y - 14, '-' + inc + (dies ? ' !' : ''), { fontSize: dies ? '13px' : '11px', color: '#fff', fontStyle: 'bold' }).setOrigin(0.5)
    }
    scene.add.text(x + 15, y - 16, String(u.hp), { fontFamily: FONT, fontSize: '11px', fontStyle: 'bold', color: '#fff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5)
    if (info && u.side === 'monster' && info.can_attack.includes(u.id)) {
      g.lineStyle(3, GOLD, 1)
      g.strokeRoundedRect(x - CELL / 2 + 3, y - CELL / 2 + 3, CELL - 6, CELL - 6, 9)
    }
    if (u.id === selected) {
      g.lineStyle(3, 0xffffff, 1)
      g.strokeRoundedRect(x - CELL / 2 + 3, y - CELL / 2 + 3, CELL - 6, CELL - 6, 9)
    }
  })
  if (S.result) {
    msg.textContent = S.result === 'win' ? 'YOU WIN!' : 'You lost.'; showResult()
  } else if (!msg.textContent) {
    msg.textContent = selected ? ((S.units.find((v) => v.id === selected) || {}).label || 'Hero') + ' selected. Move, then attack or use the skill.' : 'Click a hero to start your turn.'
  }
}

class Board extends Phaser.Scene {
  preload() {
    this.load.spritesheet('units', '/sprites/tilemap_packed.png', { frameWidth: 16, frameHeight: 16 })
  }
  update(time) {
    if (lavaG && lavaG.active) lavaG.setAlpha(0.55 + 0.45 * Math.sin(time / 420))
  }
  async create() {
    scene = this
    if (this.textures.exists('units')) this.textures.get('units').setFilter(Phaser.Textures.FilterMode.NEAREST)
    this.input.on('pointerdown', (p) => onClick(p.x, p.y))
    this.input.on('pointermove', (p) => onHover(p.x, p.y))
    await act('/new', { level, seed, brain })
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width: 12 * CELL,
  height: 12 * CELL,
  backgroundColor: '#12161f',
  parent: 'app',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: Board,
})
const LEVEL_NAMES = { 0: 'Tutorial', 1: 'Level 1: Open room', 2: 'Level 2: Split room', 3: 'Level 3: Two doors', 4: 'Level 4: Test map' }

const hud = document.createElement('div')
hud.className = 'hud'
hud.innerHTML = '<div class="hud-row"><div class="hud-level"></div><div class="hud-btns"></div></div>' +
  '<div class="hud-row hud-sub"><div class="hud-goal">Goal: kill all monsters before your heroes die. You have 30 rounds.</div>' +
  '<div class="legend-mini">' + unitIcon('hero', 'Tank', 1) + '<span>Heroes</span>' + unitIcon('monster', 'Goblin', 1) + '<span>Monsters</span></div></div>'
hud.querySelector('.hud-level').textContent = LEVEL_NAMES[level] || ('Level ' + level)
const hudBtns = hud.querySelector('.hud-btns')
button('Menu', () => leave(() => { location.href = '/' }, 'Leave this game? Your progress will be lost.', 'Leave'), 'quiet small', hudBtns)
button('Restart', () => leave(() => { selected = null; act('/new', { level, seed, brain }) }, 'Restart this level? Your progress will be lost.', 'Restart'), 'quiet small', hudBtns)
button('How to play', () => openHowTo(), 'gold small', hudBtns)

const roundPill = document.createElement('span')
roundPill.className = 'round-pill'
roundPill.textContent = 'Round 1 / 30'
const sw = document.createElement('label')
sw.className = 'switch'
sw.title = 'Show the planned path of every monster'
sw.innerHTML = '<input type="checkbox"><span class="track"></span><span class="sw-text">Arrows</span>'
sw.querySelector('input').onchange = (e) => { showArrows = e.target.checked; redraw() }
const statusRow = document.createElement('div')
statusRow.className = 'statusrow'
statusRow.appendChild(roundPill)
statusRow.appendChild(msg)
statusRow.appendChild(sw)

const layout = document.createElement('div')
layout.className = 'layout'
const boardCol = document.createElement('div')
boardCol.className = 'board-col'
const sideCol = document.createElement('div')
sideCol.className = 'side'
document.body.insertBefore(layout, document.body.firstChild)
boardCol.appendChild(document.getElementById('app'))
sideCol.appendChild(hud)
sideCol.appendChild(brainDiv)
sideCol.appendChild(tutDiv)
sideCol.appendChild(card)
sideCol.appendChild(logDiv)
sideCol.appendChild(statusRow)
sideCol.appendChild(bar)
layout.appendChild(boardCol)
layout.appendChild(sideCol)
window.addEventListener('resize', () => setTimeout(() => { if (resultDiv.style.display === 'flex') placeResult() }, 150))
