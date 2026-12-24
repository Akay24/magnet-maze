import { addAmbientBackdrop, burstFX } from '../ui/GameFX';
import Phaser from 'phaser';
import { audioManager } from '../audio/AudioManager';
import { GAME_CONSTANTS, GameState, PALETTE, SCENES } from '../config/constants';
import { platformAdapter } from '../platform';
import { saveManager } from '../storage/SaveManager';
import { formatScore, getTextResolution } from '../utils/helpers';

export class GameScene extends Phaser.Scene {
  private state: GameState = 'PLAYING';
  private gfx!: Phaser.GameObjects.Graphics;
  private hudText!: Phaser.GameObjects.Text;
  private grid = 5;
  private iron = { r: 0, c: 0 }; private copper = { r: 4, c: 4 };
  private ironGoal = { r: 4, c: 0 }; private copperGoal = { r: 0, c: 4 };
  private moves = 0; private score = 0; private level = 1;
  constructor() { super(SCENES.GAME); }
  public create(): void {
    this.cameras.main.setBackgroundColor(PALETTE.bgDeep);
    addAmbientBackdrop(this, PALETTE.accent, 14);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => { if (this.state === 'PLAYING') burstFX(this, p.x, p.y, PALETTE.accent, 12); });
    this.state = 'PLAYING'; this.score = 0; this.level = 1;
    this.gfx = this.add.graphics();
    this.hudText = this.add.text(20, 18, '', { fontFamily: GAME_CONSTANTS.MONO_FAMILY, fontSize: '14px', fontStyle: 'bold', color: PALETTE.accentCss }).setResolution(getTextResolution()).setDepth(5);
    const pBtn = this.add.text(this.scale.width - 22, 22, '⏸', { fontSize: '22px', color: '#f8fafc' }).setOrigin(1, 0).setInteractive({ useHandCursor: true }).setDepth(5);
    pBtn.on('pointerdown', (_p: Phaser.Input.Pointer, _x: number, _y: number, e: Phaser.Types.Input.EventData) => { e.stopPropagation(); this.pauseGame(); });
    this.loadLevel();
    const onKey = (e: KeyboardEvent) => {
      if (this.state !== 'PLAYING') return;
      if (e.code === 'ArrowUp' || e.code === 'KeyW') this.tilt(-1, 0);
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.tilt(1, 0);
      else if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.tilt(0, -1);
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.tilt(0, 1);
      else if (e.code === 'Escape' || e.code === 'KeyP') this.pauseGame();
    };
    window.addEventListener('keydown', onKey); this.events.once('shutdown', () => window.removeEventListener('keydown', onKey));
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.state !== 'PLAYING') return;
      const dx = p.x - this.scale.width / 2; const dy = p.y - this.scale.height / 2;
      if (Math.abs(dx) > Math.abs(dy)) this.tilt(0, dx > 0 ? 1 : -1); else this.tilt(dy > 0 ? 1 : -1, 0);
    });
    platformAdapter.reportGameStart(); this.expose();
  }
  private loadLevel(): void {
    this.iron = { r: 0, c: 0 }; this.copper = { r: 4, c: 4 };
    this.ironGoal = { r: 4 - (this.level % 2), c: 0 }; this.copperGoal = { r: 0, c: 4 - (this.level % 2) };
    this.moves = 0; this.render();
  }
  private tilt(dr: number, dc: number): void {
    audioManager.unlock(); audioManager.playClick();
    this.iron.r = Phaser.Math.Clamp(this.iron.r + dr, 0, this.grid - 1);
    this.iron.c = Phaser.Math.Clamp(this.iron.c + dc, 0, this.grid - 1);
    // Copper reacts oppositely to magnet tilt!
    this.copper.r = Phaser.Math.Clamp(this.copper.r - dr, 0, this.grid - 1);
    this.copper.c = Phaser.Math.Clamp(this.copper.c - dc, 0, this.grid - 1);
    this.moves += 1;
    if (this.iron.r === this.ironGoal.r && this.iron.c === this.ironGoal.c && this.copper.r === this.copperGoal.r && this.copper.c === this.copperGoal.c) {
      this.score += Math.max(50, 200 - this.moves * 8); this.level += 1;
      if (this.level > 4) {
        this.state = 'GAME_OVER';
        const isNewBest = saveManager.recordRun(this.score, this.score, 0);
        platformAdapter.reportScore(this.score);
        this.scene.launch(SCENES.GAME_OVER, { score: this.score, bestScore: saveManager.getBestScore(), isNewBest, label: 'MAGNETS PARKED!' });
      } else this.time.delayedCall(250, () => this.loadLevel());
    }
    this.render(); this.expose();
  }
  public pauseGame(): void { if (this.state !== 'PLAYING') return; this.state = 'PAUSED'; this.scene.pause(); this.scene.launch(SCENES.PAUSE); this.expose(); }
  public resumeFromPause(): void { if (this.state !== 'PAUSED') return; this.state = 'PLAYING'; this.scene.resume(); this.expose(); }
  private render(): void {
    const { width, height } = this.scale;
    const cell = Math.min(68, Math.floor((Math.min(width, height) - 140) / this.grid));
    const gx = (width - cell * this.grid) / 2; const gy = (height - cell * this.grid) / 2 + 12;
    const g = this.gfx; g.clear(); 
    for (let r = 0; r < this.grid; r++) for (let c = 0; c < this.grid; c++) {
      g.fillStyle(PALETTE.panel, 1).fillRoundedRect(gx + c * cell + 3, gy + r * cell + 3, cell - 6, cell - 6, 8);
    }
    g.lineStyle(3, 0x60a5fa, 0.9).strokeCircle(gx + this.ironGoal.c * cell + cell / 2, gy + this.ironGoal.r * cell + cell / 2, cell * 0.34);
    g.lineStyle(3, 0xf97316, 0.9).strokeCircle(gx + this.copperGoal.c * cell + cell / 2, gy + this.copperGoal.r * cell + cell / 2, cell * 0.34);
    g.fillStyle(0x3b82f6, 1).fillCircle(gx + this.iron.c * cell + cell / 2, gy + this.iron.r * cell + cell / 2, cell * 0.28);
    g.fillStyle(0xf97316, 1).fillCircle(gx + this.copper.c * cell + cell / 2, gy + this.copper.r * cell + cell / 2, cell * 0.28);
    this.hudText.setText(`LVL ${this.level}/4 · ARROWS/TAP TO TILT · SCORE ${formatScore(this.score)}`);
  }
  private expose(): void { (window as unknown as Record<string, unknown>).__MAGNET_MAZE__ = { state: this.state, score: this.score, level: this.level }; }
}

