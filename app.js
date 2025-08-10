// app.js - simplified Three-Choice Chess
// Uses chess.js (loaded from CDN in index.html)
// This script will create a Worker from a Blob that importScripts the stockfish.wasm CDN package.
// That avoids requiring stockfish.worker.js to be hosted on the same origin.

(async function(){
  if (typeof Chess === 'undefined') {
    document.getElementById('info').textContent = 'Missing chess.js (should be loaded from CDN).';
    return;
  }

  const STOCKFISH_CDN = 'https://cdn.jsdelivr.net/npm/stockfish.wasm@0.10.0/stockfish.js';
  const files = ['a','b','c','d','e','f','g','h'];
  const unicode = {'wK':'\u2654','wQ':'\u2655','wR':'\u2656','wB':'\u2657','wN':'\u2658','wP':'\u2659',
                   'bK':'\u265A','bQ':'\u265B','bR':'\u265C','bB':'\u265D','bN':'\u265E','bP':'\u265F'};

  const grid = document.getElementById('grid');
  const overlay = document.getElementById('overlay');
  const info = document.getElementById('info');
  const confirmBtn = document.getElementById('confirmPiece');
  const choicesDiv = document.getElementById('choices');
  const turnEl = document.getElementById('turn');
  const depthSel = document.getElementById('depth');
  const resetBtn = document.getElementById('resetBtn');

  let game = new Chess();
  let orientation = 'white';
  let selectedSquare = null;
  let currentLegalMoves = [];
  let currentChoices = [];

  // create worker from blob which will import the CDN stockfish.js
  let engine = null;
  let engineAvailable = false;
  let engineHandlers = [];
  function startEngineBlob() {
    try {
      const workerSrc = "importScripts('" + STOCKFISH_CDN + "');";
      const blob = new Blob([workerSrc], {type: 'application/javascript'});
      const url = URL.createObjectURL(blob);
      engine = new Worker(url);
      engine.onmessage = function(e) {
        const txt = e.data || '';
        if (engineHandlers.length) engineHandlers[0](txt);
      };
      // init
      engine.postMessage('uci');
      engine.postMessage('isready');
      engineAvailable = true;
      console.log('Engine worker (blob) started using', STOCKFISH_CDN);
    } catch (err) {
      console.warn('Engine blob start failed', err);
      engineAvailable = false;
      info.textContent = 'Engine failed to start. You may need to be online for the engine to download.';
    }
  }

  function evaluateFen(fen, depth=10, timeout=10000){
    return new Promise((resolve) => {
      if (!engineAvailable) return resolve({cp:0,mate:null});
      let last = null, done=false;
      const handler = function(txt){
        const mcp = String(txt).match(/score cp (-?\d+)/);
        const mm = String(txt).match(/score mate (-?\d+)/);
        if (mcp) last = {cp: parseInt(mcp[1],10), mate:null};
        if (mm) last = {cp: null, mate: parseInt(mm[1],10)};
        if (String(txt).indexOf('bestmove') !== -1) {
          if (!done){ done=true; engineHandlers.shift(); resolve(last || {cp:0,mate:null}); }
        }
      };
      engineHandlers.push(handler);
      try {
        engine.postMessage('ucinewgame');
        engine.postMessage('position fen ' + fen);
        engine.postMessage('go depth ' + depth);
      } catch(e){
        engineHandlers.shift();
        resolve({cp:0,mate:null});
      }
      setTimeout(()=>{ if(!done){ if(engineHandlers[0]===handler) engineHandlers.shift(); resolve(last||{cp:0,mate:null}); } }, timeout);
    });
  }

  function renderBoard(){
    grid.innerHTML = '';
    const ranks = orientation==='white' ? [8,7,6,5,4,3,2,1] : [1,2,3,4,5,6,7,8];
    const fileOrder = orientation==='white' ? files : files.slice().reverse();
    for (const r of ranks){
      for (const f of fileOrder){
        const sq = f + r;
        const el = document.createElement('div');
        const idx = files.indexOf(f);
        el.className = 'square ' + (((idx + r) % 2 === 0) ? 'dark' : 'light');
        el.dataset.square = sq;
        const p = game.get(sq);
        if (p){
          const id = (p.color === 'w' ? 'w' : 'b') + p.type.toUpperCase();
          const span = document.createElement('span');
          span.className = 'piece';
          span.textContent = unicode[id] || '?';
          el.appendChild(span);
        }
        el.addEventListener('click', onSquareClick);
        grid.appendChild(el);
      }
    }
    updateInfo();
    clearHighlights();
  }

  function updateInfo(){ turnEl.textContent = game.turn() === 'w' ? 'White' : 'Black'; }

  function clearHighlights(){
    document.querySelectorAll('.square').forEach(s => s.classList.remove('selected','legal','dot'));
    while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
    confirmBtn.style.display = 'none';
    choicesDiv.innerHTML = '';
    selectedSquare = null; currentLegalMoves = []; currentChoices = [];
  }

  function onSquareClick(e){
    const sq = e.currentTarget.dataset.square;
    const p = game.get(sq);
    if (!p || p.color !== game.turn()) {
      info.textContent = 'Select a legal piece of the player to move.';
      return;
    }
    document.querySelectorAll('.square').forEach(s => s.classList.remove('selected','legal','dot'));
    selectedSquare = sq; e.currentTarget.classList.add('selected');
    const legal = game.moves({square: sq, verbose:true}); currentLegalMoves = legal || [];
    currentLegalMoves.forEach(m => {
      const toEl = document.querySelector('.square[data-square="'+m.to+'"]');
      if (toEl) { toEl.classList.add('legal'); if (m.captured) toEl.classList.add('dot'); }
    });
    if (currentLegalMoves.length) { confirmBtn.style.display='inline-block'; info.textContent = 'Press Confirm Piece to get 3 anonymous choices.'; }
  }

  confirmBtn.addEventListener('click', async ()=>{
    if (!selectedSquare || !currentLegalMoves.length) return;
    info.textContent = 'Evaluating candidate moves — please wait.';
    choicesDiv.innerHTML = '';
    let legal = currentLegalMoves.slice();
    legal.sort((a,b)=>((b.captured?2:0)+(b.promotion?3:0))-((a.captured?2:0)+(a.promotion?3:0)));
    if (legal.length>8) legal = legal.slice(0,8);
    const depth = parseInt(depthSel.value,10)||10;
    const evals = [];
    for (const mv of legal){
      const clone = new Chess(game.fen());
      const mo = {from:mv.from,to:mv.to}; if (mv.promotion) mo.promotion = mv.promotion || 'q';
      clone.move(mo);
      const fen = clone.fen();
      const r = await evaluateFen(fen, depth);
      let cp = (r.cp === null && r.mate !== null) ? (r.mate>0?100000:-100000) : (r.cp||0);
      const scoreForPlayer = game.turn()==='w' ? cp : -cp;
      evals.push({move:mv, cp, mate:r.mate, scoreForPlayer});
    }
    evals.sort((a,b)=>b.scoreForPlayer - a.scoreForPlayer);
    const best = evals[0], worst = evals[evals.length-1], neutral = evals[Math.floor(evals.length/2)];
    const chosen=[]; const push=(x)=>{ if(x && !chosen.find(y=>y.move.from===x.move.from && y.move.to===x.move.to)) chosen.push(x);};
    push(best); push(neutral); push(worst);
    for (const e of evals){ if (chosen.length>=3) break; push(e); }
    const shuffled = chosen.slice(); for (let i=shuffled.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]]; }
    currentChoices = shuffled.map((c,i)=>({id:String.fromCharCode(65+i), move:c.move, eval:{cp:c.cp,mate:c.mate}}));
    // draw arrows and list
    drawArrows(currentChoices.map(ch=>({from:ch.move.from,to:ch.move.to,color:'#7ee7b8',label:ch.id,onClick:()=>playChoice(ch.id)})));
    choicesDiv.innerHTML='';
    currentChoices.forEach(ch=>{
      const div = document.createElement('div'); div.className='move-row';
      div.innerHTML = `<div style="font-weight:800">${ch.id} • ${ch.move.san||ch.move.from+ch.move.to}</div><button data-id="${ch.id}">Play ${ch.id}</button>`;
      choicesDiv.appendChild(div);
      div.querySelector('button').addEventListener('click',()=>playChoice(ch.id));
    });
    info.textContent = 'Three anonymous choices ready. Choose A/B/C.';
  });

  function playChoice(id){
    const ch = currentChoices.find(c=>c.id===id); if(!ch) return;
    game.move({from:ch.move.from,to:ch.move.to,promotion:ch.move.promotion||'q'});
    renderBoard();
    info.textContent = 'Played ' + id + ' (' + ch.move.san + ').';
    currentChoices = []; choicesDiv.innerHTML=''; selectedSquare = null; currentLegalMoves=[];
  }

  function drawArrows(arr){
    while (overlay.firstChild) overlay.removeChild(overlay.firstChild);
    if (!arr || !arr.length) return;
    const rect = document.getElementById('board').getBoundingClientRect();
    const size = Math.min(rect.width, rect.height);
    const square = size/8;
    function center(sq){ const file=sq[0], rank=parseInt(sq[1],10); const fi=files.indexOf(file);
      let xIndex=fi, yIndex=8-rank; if (orientation==='black'){ xIndex=7-fi; yIndex=7-yIndex; } return {x:(xIndex+0.5)*square, y:(yIndex+0.5)*square}; }
    arr.forEach((a,idx)=>{
      const f=center(a.from), t=center(a.to);
      const dx=t.x-f.x, dy=t.y-f.y, len=Math.sqrt(dx*dx+dy*dy)||1, ux=dx/len, uy=dy/len;
      const line = document.createElementNS('http://www.w3.org/2000/svg','line');
      line.setAttribute('x1',f.x); line.setAttribute('y1',f.y); line.setAttribute('x2',t.x-ux*(square*0.16)); line.setAttribute('y2',t.y-uy*(square*0.16));
      line.setAttribute('stroke',a.color); line.setAttribute('stroke-width',Math.max(4,square*0.06)); line.setAttribute('stroke-linecap','round');
      overlay.appendChild(line);
      const hx=t.x, hy=t.y;
      const s1x = hx-ux*(square*0.16)-uy*(square*0.07), s1y=hy-uy*(square*0.16)+ux*(square*0.07);
      const s2x = hx-ux*(square*0.16)+uy*(square*0.07), s2y=hy-uy*(square*0.16)-ux*(square*0.07);
      const poly = document.createElementNS('http://www.w3.org/2000/svg','polygon');
      poly.setAttribute('points', `${hx},${hy} ${s1x},${s1y} ${s2x},${s2y}`); poly.setAttribute('fill', a.color); overlay.appendChild(poly);
      const text = document.createElementNS('http://www.w3.org/2000/svg','text');
      text.setAttribute('x',(f.x+t.x)/2 + (idx*6)); text.setAttribute('y',(f.y+t.y)/2 - (idx*6)); text.setAttribute('fill','#eaf7ff');
      text.setAttribute('font-size', Math.max(10, square*0.08)); text.textContent = a.label; overlay.appendChild(text);
      const hit = document.createElementNS('http://www.w3.org/2000/svg','line');
      hit.setAttribute('x1',f.x); hit.setAttribute('y1',f.y); hit.setAttribute('x2',t.x); hit.setAttribute('y2',t.y);
      hit.setAttribute('stroke','transparent'); hit.setAttribute('stroke-width', Math.max(32, square*0.5)); hit.style.cursor='pointer';
      overlay.appendChild(hit);
      hit.addEventListener('click',(ev)=>{ ev.preventDefault(); ev.stopPropagation(); if(a.onClick) a.onClick(); });
    });
  }

  // boot
  startEngineBlob();
  renderBoard();
  resetBtn.addEventListener('click', ()=>{ game.reset(); renderBoard(); clearHighlights(); });

  // clear selection clicking outside
  document.body.addEventListener('click', (e) => {
    const bd = document.getElementById('board');
    if (!bd.contains(e.target)) { selectedSquare = null; clearHighlights(); }
  });
})();