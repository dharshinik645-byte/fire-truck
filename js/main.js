import { SoundManager } from './audio.js';
import { Camera, LOGICAL_WIDTH, LOGICAL_HEIGHT } from './camera.js';
import { SceneManager } from './scene.js';
import { Renderer } from './renderer.js';
import { Game } from './game.js';

const canvas = document.getElementById('gameCanvas');
const canvasStage = document.querySelector('.canvas-stage');
const overlayStart = document.getElementById('overlayStart');
const overlayPause = document.getElementById('overlayPause');
const overlayLevelComplete = document.getElementById('overlayLevelComplete');
const overlayVictory = document.getElementById('overlayVictory');
const overlayGameOver = document.getElementById('overlayGameOver');

const btnStart = document.getElementById('btnStart');
const btnResume = document.getElementById('btnResume');
const btnRestartPause = document.getElementById('btnRestartPause');
const btnNextLevel = document.getElementById('btnNextLevel');
const btnPlayAgainWin = document.getElementById('btnPlayAgainWin');
const btnRestart = document.getElementById('btnRestart');
const btnMenuPause = document.getElementById('btnMenuPause');
const btnMenuLevel = document.getElementById('btnMenuLevel');
const btnMenuWin = document.getElementById('btnMenuWin');
const btnMenuGameOver = document.getElementById('btnMenuGameOver');
const btnPause = document.getElementById('btnPause');
const btnSiren = document.getElementById('btnSiren');

const finalScore = document.getElementById('finalScore');
const finalFires = document.getElementById('finalFires');
const finalBest = document.getElementById('finalBest');

const touchLeft = document.getElementById('touchLeft');
const touchRight = document.getElementById('touchRight');
const touchSpray = document.getElementById('touchSpray');

const audio = new SoundManager();
const camera = new Camera(LOGICAL_WIDTH, LOGICAL_HEIGHT);
const renderer = new Renderer(canvas, camera);
const sceneManager = new SceneManager({
  overlays: {
    start: overlayStart,
    paused: overlayPause,
    levelcomplete: overlayLevelComplete,
    victory: overlayVictory,
    gameover: overlayGameOver,
  },
  btnPause,
  finalScore,
  finalFires,
  finalBest,
  audio,
});

const game = new Game(canvas, audio, {
  onStateChange: (status) => sceneManager.setScene(status),
  onLevelComplete: (stats) => sceneManager.setScene('levelcomplete', stats),
  onVictory: (stats) => sceneManager.setScene('victory', stats),
  onGameOver: (stats) => sceneManager.setScene('gameover', stats),
});

function handleStart() {
  audio.unlock();
  game.start();
}

function handleRestartLevel() {
  audio.unlock();
  game.restartCurrentLevel();
}

function handleMuteToggle() {
  const muted = audio.toggleMute();
  btnSiren.textContent = muted ? '🔇 Sound: OFF' : '🔊 Sound: ON';
  if (!muted && game.status === 'playing') {
    audio.startSiren();
  }
}

btnStart.addEventListener('click', handleStart);
btnRestart.addEventListener('click', handleRestartLevel);
btnPlayAgainWin.addEventListener('click', handleRestartLevel);
btnRestartPause.addEventListener('click', handleRestartLevel);
btnNextLevel.addEventListener('click', () => {
  audio.unlock();
  game.continueToNextLevel();
});
btnResume.addEventListener('click', () => game.togglePause());
btnPause.addEventListener('click', () => game.togglePause());
btnSiren.addEventListener('click', handleMuteToggle);

for (const menuBtn of [btnMenuPause, btnMenuLevel, btnMenuWin, btnMenuGameOver]) {
  menuBtn.addEventListener('click', () => game.returnToMenu());
}

window.addEventListener('keydown', (e) => {
  if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
    e.preventDefault();
    game.input.left = true;
  }
  if (e.code === 'ArrowRight' || e.code === 'KeyD') {
    e.preventDefault();
    game.input.right = true;
  }
  if (e.code === 'ArrowUp' || e.code === 'KeyW') {
    e.preventDefault();
    game.input.up = true;
  }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') {
    e.preventDefault();
    game.input.down = true;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    game.input.spray = true;
    if (game.status === 'start') handleStart();
  }
  if (e.code === 'KeyE') {
    e.preventDefault();
    if (!e.repeat) {
      game.activateNearestSwitch();
    }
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

window.addEventListener('blur', () => {
  game.input.left = false;
  game.input.right = false;
  game.input.up = false;
  game.input.down = false;
  game.input.spray = false;
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.status === 'playing') {
    game.togglePause();
  }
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

function resizeCanvas() {
  const aspectRatio = LOGICAL_WIDTH / LOGICAL_HEIGHT;
  const maxWidth = canvasStage.clientWidth;
  const maxHeight = canvasStage.clientHeight;
  if (maxWidth <= 0 || maxHeight <= 0) return;

  let displayWidth = maxWidth;
  let displayHeight = displayWidth / aspectRatio;

  if (displayHeight > maxHeight) {
    displayHeight = maxHeight;
    displayWidth = displayHeight * aspectRatio;
  }

  canvas.style.width = `${Math.floor(displayWidth)}px`;
  canvas.style.height = `${Math.floor(displayHeight)}px`;

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(LOGICAL_WIDTH * dpr);
  canvas.height = Math.round(LOGICAL_HEIGHT * dpr);
  renderer.setPixelRatio(dpr);
}

window.addEventListener('resize', resizeCanvas);

let lastTime = performance.now();
let rafId = null;

function gameLoop(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  game.update(dt);
  renderer.render(game);
  rafId = requestAnimationFrame(gameLoop);
}

function startLoop() {
  if (rafId !== null) return;
  lastTime = performance.now();
  rafId = requestAnimationFrame(gameLoop);
}

renderer.loadAssets().then(() => {
  resizeCanvas();
  sceneManager.setScene('start');
  startLoop();
});
