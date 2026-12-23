/**
 * Manages single-screen game scenes ('start', 'playing', 'paused', 'gameover')
 * and synchronizes UI overlays and scene-level audio state.
 */
export class SceneManager {
  constructor({ overlays, btnPause, finalScore, finalFires, finalBest, audio }) {
    this.overlays = overlays;
    this.btnPause = btnPause;
    this.finalScore = finalScore;
    this.finalFires = finalFires;
    this.finalBest = finalBest;
    this.audio = audio;
    this.currentScene = 'start';
  }

  setScene(sceneName, stats = null) {
    this.currentScene = sceneName;

    for (const [name, el] of Object.entries(this.overlays)) {
      el.classList.toggle('active', name === sceneName);
    }

    if (this.btnPause) {
      this.btnPause.textContent = sceneName === 'paused' ? '▶ Resume' : '⏸ Pause';
    }

    if (sceneName === 'levelcomplete' && stats) {
      const title = document.getElementById('levelCompleteTitle');
      const levelScore = document.getElementById('levelScore');
      const levelFires = document.getElementById('levelFires');
      const levelTimeLeft = document.getElementById('levelTimeLeft');
      const btnNextLevel = document.getElementById('btnNextLevel');

      if (title) title.textContent = `LEVEL ${stats.level} COMPLETE!`;
      if (levelScore) levelScore.textContent = stats.score;
      if (levelFires) levelFires.textContent = stats.fires;
      if (levelTimeLeft) levelTimeLeft.textContent = `${stats.timeLeft}s`;
      if (btnNextLevel) btnNextLevel.textContent = `CONTINUE TO LEVEL ${stats.nextLevel}`;
    }

    if (sceneName === 'victory' && stats) {
      const winScore = document.getElementById('winScore');
      const winFires = document.getElementById('winFires');
      const winBest = document.getElementById('winBest');
      if (winScore) winScore.textContent = stats.score;
      if (winFires) winFires.textContent = stats.fires;
      if (winBest) winBest.textContent = stats.best;
    }

    if (sceneName === 'gameover' && stats) {
      const badge = document.getElementById('gameOverBadge');
      if (badge && stats.reason) {
        badge.textContent = stats.reason;
      }
      this.finalScore.textContent = stats.score;
      this.finalFires.textContent = stats.fires;
      this.finalBest.textContent = stats.best;
    }

    if (sceneName === 'playing') {
      this.audio.startSiren();
    } else {
      this.audio.stopSiren();
    }
  }
}
