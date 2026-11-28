import './style.css'
import { SPRITE, sprite, openHowTo } from './howto.js'

// Set to false if the sprites face the wrong way on the title screen.
const FLIP_MONSTERS = true
const FLIP_HEROES = false

const root = document.getElementById('app')
root.className = 'scene'
root.innerHTML = `
  <div class="sc-floor"></div>
  <div class="sc-glow"></div>
  <div class="sc-embers" id="embers"></div>
  <div class="sc-main">
    <h1 class="sc-title">SQUAD TACTICS</h1>
    <div class="sc-sub"><span class="rule"></span><p>Lead 3 heroes against a team of monsters that plan together.</p><span class="rule"></span></div>
    <div class="sc-views">
      <div class="sc-view" id="v-title">
        <button class="btn big primary" id="b-play">Play</button>
        <button class="btn big" id="b-tut">Tutorial</button>
        <button class="btn big gold" id="b-how">How to play</button>
      </div>
      <div class="sc-view off-right" id="v-play">
        <div class="gsel" id="gsel">
          <input type="hidden" id="brain" value="scripted">
          <button class="gsel-btn" id="brain-btn" type="button" aria-haspopup="listbox" aria-expanded="false">
            <span class="gsel-ico"></span>
            <span class="gsel-text"><small class="gsel-cap">Monster brain</small><span><b class="gsel-name"></b><small class="gsel-desc"></small></span></span>
            <span class="gsel-caret">&#9662;</span>
          </button>
          <ul class="gsel-list" id="brain-list" role="listbox" hidden></ul>
        </div>
        <div id="levels" class="sc-levels"></div>
        <button class="btn quiet" id="b-back">&#9664; Back</button>
      </div>
    </div>
  </div>
  <div class="sc-stage" id="stage"></div>
  <div class="sc-credit">Unit sprites: Tiny Dungeon by Kenney (CC0), kenney.nl</div>
`

// ---- embers ----
const embers = document.getElementById('embers')
for (let i = 0; i < 26; i++) {
  const e = document.createElement('span')
  e.className = 'ember'
  e.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%')
  e.style.setProperty('--dx', (Math.random() * 120 - 60).toFixed(0) + 'px')
  e.style.setProperty('--d', (9 + Math.random() * 10).toFixed(1) + 's')
  e.style.setProperty('--delay', (-Math.random() * 18).toFixed(1) + 's')
  e.style.opacity = '0'
  embers.appendChild(e)
}

// ---- idle sprites: heroes left, monsters right, facing each other ----
const HEROES = [['Tank', 'hero:T'], ['Archer', 'hero:A'], ['Healer', 'hero:H']]
const MONSTERS = [['Goblin', 'monster:G'], ['Brute', 'monster:B'], ['Archer', 'monster:A'], ['Healer', 'monster:H']]
const stage = document.getElementById('stage')
function side(list, cls, flip) {
  const wrap = document.createElement('div')
  wrap.className = 'sc-side ' + cls
  list.forEach(([name, key], i) => {
    const u = document.createElement('div')
    u.className = 'sc-unit'
    u.style.setProperty('--bd', (-i * 0.37).toFixed(2) + 's')
    u.innerHTML = '<div class="sc-sprite' + (flip ? ' flip' : '') + '">' + sprite(SPRITE[key], 5) + '</div>' +
      '<div class="sc-shadow"></div><div class="nm ' + cls + '">' + name + '</div>'
    wrap.appendChild(u)
  })
  stage.appendChild(wrap)
}
side(HEROES, 'hero', FLIP_HEROES)
side(MONSTERS, 'monster', FLIP_MONSTERS)

// ---- views ----
const vTitle = document.getElementById('v-title')
const vPlay = document.getElementById('v-play')
function showPlay(on) {
  vTitle.classList.toggle('off-left', on)
  vPlay.classList.toggle('off-right', !on)
  if (!on) openList(false)
}
document.getElementById('b-play').onclick = () => showPlay(true)
document.getElementById('b-back').onclick = () => showPlay(false)
document.getElementById('b-how').onclick = () => openHowTo()
document.getElementById('b-tut').onclick = () => { location.href = '/?level=0&tutorial=1&brain=scripted' }

// ---- monster brain: game-style dropdown (the value lives in the hidden input #brain) ----
const BRAINS = [
  { v: 'scripted', name: 'Scripted', desc: 'Hand-made rules', frame: 101 },
  { v: 'random', name: 'Random', desc: 'Easy: picks any legal move', frame: 89 },
  { v: 'laya', name: 'Laya', desc: 'Trained model. Needs a GPU server', frame: 114 },
]
const gsel = document.getElementById('gsel')
const gbtn = document.getElementById('brain-btn')
const glist = document.getElementById('brain-list')
const ginput = document.getElementById('brain')
let gi = 0

BRAINS.forEach((b, i) => {
  const li = document.createElement('li')
  li.setAttribute('role', 'option')
  li.innerHTML = '<span class="gsel-ico">' + sprite(b.frame, 2) + '</span>' +
    '<span class="gsel-text"><b>' + b.name + '</b><small>' + b.desc + '</small></span><span class="gsel-check">&#10003;</span>'
  li.onclick = () => { gi = i; paint(); openList(false) }
  glist.appendChild(li)
})

function paint() {
  const b = BRAINS[gi]
  gbtn.querySelector('.gsel-ico').innerHTML = sprite(b.frame, 2)
  gbtn.querySelector('.gsel-name').textContent = b.name
  gbtn.querySelector('.gsel-desc').textContent = b.desc
  ginput.value = b.v
  glist.querySelectorAll('li').forEach((li, i) => li.classList.toggle('on', i === gi))
}
function openList(on) {
  glist.hidden = !on
  gbtn.setAttribute('aria-expanded', String(on))
}
gbtn.onclick = () => openList(glist.hidden)
gbtn.onkeydown = (e) => {
  if (e.key === 'ArrowDown') { gi = (gi + 1) % BRAINS.length; paint(); e.preventDefault() }
  else if (e.key === 'ArrowUp') { gi = (gi + BRAINS.length - 1) % BRAINS.length; paint(); e.preventDefault() }
  else if (e.key === 'Escape') openList(false)
}
document.addEventListener('mousedown', (e) => { if (!gsel.contains(e.target)) openList(false) })
paint()

// ---- level cards ----
const levels = [
  { title: 'Level 1: Open room', total: 5, tag: 'Easy', cls: 'easy', mons: [['monster:G', 3], ['monster:B', 1], ['monster:A', 1]] },
  { title: 'Level 2: Split room', total: 8, tag: 'Medium', cls: 'medium', mons: [['monster:G', 3], ['monster:B', 2], ['monster:A', 2], ['monster:H', 1]] },
  { title: 'Level 3: Two doors', total: 10, tag: 'Hard', cls: 'hard', mons: [['monster:G', 4], ['monster:B', 2], ['monster:A', 3], ['monster:H', 1]] },
]

levels.forEach((lv, i) => {
  const b = document.createElement('button')
  b.className = 'lv-card ' + lv.cls
  b.innerHTML = '<span class="lv-main"><span class="level-title">' + lv.title + '</span>' +
    '<span class="level-desc">' + lv.total + ' monsters<span class="diff ' + lv.cls + '">' + lv.tag + '</span></span></span>' +
    '<span class="lv-mons">' + lv.mons.map(([k, n]) => '<span class="mchip">' + sprite(SPRITE[k], 1.5) + '&times;' + n + '</span>').join('') + '</span>'
  b.onclick = () => {
    location.href = '/?level=' + (i + 1) + '&brain=' + ginput.value
  }
  document.getElementById('levels').appendChild(b)
})
