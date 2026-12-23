import { SoundManager } from './audio.js';
import { Renderer } from './renderer.js';
import { Game } from './game.js';

const canvas = document.getElementById('gameCanvas');
const overlayStart = document.getElementById('overlayStart');
const overlayPause = document.getElementById('overlayPause');
const overlayGameOver = document.getElementById('overlayGameOver');

const btnStart = document.getElementById('btnStart');
const btnResume = document.getElementById('btnResume');
const btnRestartPause = document.getElementById('btnRestartPause');
const btnRestart = document.getElementById('btnRestart');
const btnPause = document.getElementById('btnPause');
const btnSiren = document.getElementById('btnSiren');

const finalScore = document.getElementById('finalScore');
const finalFires = document.getElementById('finalFires');
const finalBest = document.getElementById('finalBest');

const touchLeft = document.getElementById('touchLeft');
const touchRight = document.getElementById('touchRight');
const touchSpray = document.getElementById('touchSpray');

const audio = new SoundManager();
const renderer = new Renderer(canvas);

function syncOverlays(status) {
  overlayStart.classList.toggle('active', status === 'start');
  overlayPause.classList.toggle('active', status === 'paused');
  overlayGameOver.classList.toggle('active', status === 'gameover');
  btnPause.textContent = status === 'paused' ? '▶ Resume' : '⏸ Pause';
}

const game = new Game(canvas, audio, {
  onStateChange: syncOverlays,
  onGameOver: ({ score, fires, best }) => {
    finalScore.textContent = score;
    finalFires.textContent = fires;
    finalBest.textContent = best;
    syncOverlays('gameover');
  },
});

function handleStart() {
  audio.unlock();
  game.start();
}

function handleMuteToggle() {
  const muted = audio.toggleMute();
  btnSiren.textContent = muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
  if (!muted && game.status === 'playing') {
    audio.startSiren();
  }
}

btnStart.addEventListener('click', handleStart);
btnRestart.addEventListener('click', handleStart);
btnRestartPause.addEventListener('click', handleStart);
btnResume.addEventListener('click', () => game.togglePause());
btnPause.addEventListener('click', () => game.togglePause());
btnSiren.addEventListener('click', handleMuteToggle);

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.input.left = true;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.input.right = true;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') game.input.up = true;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') game.input.down = true;
  if (e.code === 'Space') {
    e.preventDefault();
    game.input.spray = true;
    if (game.status === 'start') handleStart();
  }
  if (e.code === 'KeyP' || e.code === 'Escape') {
    game.togglePause();
  }
  if (e.code === 'KeyM') {
    handleMuteToggle();
  }
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') game.input.left = false;
  if (e.code === 'ArrowRight' || e.code === 'KeyD') game.input.right = false;
  if (e.code === 'ArrowUp' || e.code === 'KeyW') game.input.up = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') game.input.down = false;
  if (e.code === 'Space') game.input.spray = false;
});

function bindHoldButton(el, key) {
  const down = (e) => {
    e.preventDefault();
    audio.unlock();
    game.input[key] = true;
  };
  const up = (e) => {
    e.preventDefault();
    game.input[key] = false;
  };
  el.addEventListener('pointerdown', down);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointerleave', up);
  el.addEventListener('pointercancel', up);
}

bindHoldButton(touchLeft, 'left');
bindHoldButton(touchRight, 'right');
bindHoldButton(touchSpray, 'spray');

let lastTime = performance.now();
function loop(now) {
  const dt = (now - lastTime) / 1000;
  lastTime = now;

  game.update(dt);
  renderer.render(game);
  requestAnimationFrame(loop);
}

renderer.loadAssets().then(() => {
  syncOverlays('start');
  requestAnimationFrame(loop);
});
