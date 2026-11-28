import{i as e,n as t,r as n}from"./howto-CgqI21UQ.js";var r=!0,i=!1,a=document.getElementById(`app`);a.className=`scene`,a.innerHTML=`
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
`;var o=document.getElementById(`embers`);for(let e=0;e<26;e++){let e=document.createElement(`span`);e.className=`ember`,e.style.setProperty(`--x`,(Math.random()*100).toFixed(1)+`%`),e.style.setProperty(`--dx`,(Math.random()*120-60).toFixed(0)+`px`),e.style.setProperty(`--d`,(9+Math.random()*10).toFixed(1)+`s`),e.style.setProperty(`--delay`,(-Math.random()*18).toFixed(1)+`s`),e.style.opacity=`0`,o.appendChild(e)}var s=[[`Tank`,`hero:T`],[`Archer`,`hero:A`],[`Healer`,`hero:H`]],c=[[`Goblin`,`monster:G`],[`Brute`,`monster:B`],[`Archer`,`monster:A`],[`Healer`,`monster:H`]],l=document.getElementById(`stage`);function u(n,r,i){let a=document.createElement(`div`);a.className=`sc-side `+r,n.forEach(([n,o],s)=>{let c=document.createElement(`div`);c.className=`sc-unit`,c.style.setProperty(`--bd`,(-s*.37).toFixed(2)+`s`),c.innerHTML=`<div class="sc-sprite`+(i?` flip`:``)+`">`+e(t[o],5)+`</div><div class="sc-shadow"></div><div class="nm `+r+`">`+n+`</div>`,a.appendChild(c)}),l.appendChild(a)}u(s,`hero`,i),u(c,`monster`,r);var d=document.getElementById(`v-title`),f=document.getElementById(`v-play`);function p(e){d.classList.toggle(`off-left`,e),f.classList.toggle(`off-right`,!e),e||x(!1)}document.getElementById(`b-play`).onclick=()=>p(!0),document.getElementById(`b-back`).onclick=()=>p(!1),document.getElementById(`b-how`).onclick=()=>n(),document.getElementById(`b-tut`).onclick=()=>{location.href=`/?level=0&tutorial=1&brain=scripted`};var m=[{v:`scripted`,name:`Scripted`,desc:`Hand-made rules`,frame:101},{v:`random`,name:`Random`,desc:`Easy: picks any legal move`,frame:89},{v:`laya`,name:`Laya`,desc:`Trained model. Needs a GPU server`,frame:114}],h=document.getElementById(`gsel`),g=document.getElementById(`brain-btn`),_=document.getElementById(`brain-list`),v=document.getElementById(`brain`),y=0;m.forEach((t,n)=>{let r=document.createElement(`li`);r.setAttribute(`role`,`option`),r.innerHTML=`<span class="gsel-ico">`+e(t.frame,2)+`</span><span class="gsel-text"><b>`+t.name+`</b><small>`+t.desc+`</small></span><span class="gsel-check">&#10003;</span>`,r.onclick=()=>{y=n,b(),x(!1)},_.appendChild(r)});function b(){let t=m[y];g.querySelector(`.gsel-ico`).innerHTML=e(t.frame,2),g.querySelector(`.gsel-name`).textContent=t.name,g.querySelector(`.gsel-desc`).textContent=t.desc,v.value=t.v,_.querySelectorAll(`li`).forEach((e,t)=>e.classList.toggle(`on`,t===y))}function x(e){_.hidden=!e,g.setAttribute(`aria-expanded`,String(e))}g.onclick=()=>x(_.hidden),g.onkeydown=e=>{e.key===`ArrowDown`?(y=(y+1)%m.length,b(),e.preventDefault()):e.key===`ArrowUp`?(y=(y+m.length-1)%m.length,b(),e.preventDefault()):e.key===`Escape`&&x(!1)},document.addEventListener(`mousedown`,e=>{h.contains(e.target)||x(!1)}),b(),[{title:`Level 1: Open room`,total:5,tag:`Easy`,cls:`easy`,mons:[[`monster:G`,3],[`monster:B`,1],[`monster:A`,1]]},{title:`Level 2: Split room`,total:8,tag:`Medium`,cls:`medium`,mons:[[`monster:G`,3],[`monster:B`,2],[`monster:A`,2],[`monster:H`,1]]},{title:`Level 3: Two doors`,total:10,tag:`Hard`,cls:`hard`,mons:[[`monster:G`,4],[`monster:B`,2],[`monster:A`,3],[`monster:H`,1]]}].forEach((n,r)=>{let i=document.createElement(`button`);i.className=`lv-card `+n.cls,i.innerHTML=`<span class="lv-main"><span class="level-title">`+n.title+`</span><span class="level-desc">`+n.total+` monsters<span class="diff `+n.cls+`">`+n.tag+`</span></span></span><span class="lv-mons">`+n.mons.map(([n,r])=>`<span class="mchip">`+e(t[n],1.5)+`&times;`+r+`</span>`).join(``)+`</span>`,i.onclick=()=>{location.href=`/?level=`+(r+1)+`&brain=`+v.value},document.getElementById(`levels`).appendChild(i)});