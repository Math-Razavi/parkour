import * as THREE from 'three';
import gsap from 'gsap';
import { GAME_STATES, GameStateMachine } from './GameState.js';
import { AssetManager } from './AssetManager.js';
import { SceneManager } from './SceneManager.js';
import { CameraManager } from './CameraManager.js';
import { GameRenderer } from './Renderer.js';
import { PhysicsWorld } from '../physics/PhysicsWorld.js';
import { CollisionManager } from '../physics/CollisionManager.js';
import { QuestionGenerator } from '../mathematics/QuestionGenerator.js';
import { AnswerValidator } from '../mathematics/AnswerValidator.js';
import { SaveManager } from '../systems/SaveManager.js';
import { ScoreManager } from '../systems/ScoreManager.js';
import { HealthManager } from '../systems/HealthManager.js';
import { AudioManager } from '../systems/AudioManager.js';
import { Environment } from '../world/Environment.js';
import { LevelGenerator } from '../world/LevelGenerator.js';
import { ParticleSystem } from '../world/ParticleSystem.js';
import { LeafSystem } from '../world/LeafSystem.js';
import { TriangleVisualizer } from '../world/TriangleVisualizer.js';
import { Player } from '../player/Player.js';
import { PlayerAnimation } from '../player/PlayerAnimation.js';
import { JumpController } from '../player/JumpController.js';
import { PlayerController } from '../player/PlayerController.js';
import { MainMenu } from '../ui/MainMenu.js';
import { GameHUD } from '../ui/GameHUD.js';
import { QuestionPanel } from '../ui/QuestionPanel.js';
import { GameOver } from '../ui/GameOver.js';
import { SettingsModal } from '../ui/Settings.js';
import { toPersianDigits } from '../mathematics/PythagoreanEngine.js';

export class Game {
  constructor() {
    this.canvas = document.getElementById('game-canvas');
    this.labelsLayer = document.getElementById('world-labels-layer');
    this.uiRoot = document.getElementById('ui-root');
    this.rotateOverlay = document.getElementById('rotate-overlay');
    this.dismissRotateBtn = document.getElementById('dismiss-rotate-btn');

    this.stateMachine = new GameStateMachine(GAME_STATES.MENU);
    this.saveManager = new SaveManager();
    this.audio = new AudioManager(this.saveManager);
    this.scoreManager = new ScoreManager(this.saveManager);
    this.healthManager = new HealthManager(3);
    this.questionGenerator = new QuestionGenerator();
    this.answerValidator = new AnswerValidator();

    this.sceneManager = new SceneManager();
    this.cameraManager = new CameraManager(this.canvas);
    this.renderer = new GameRenderer(this.canvas, this.sceneManager.scene, this.cameraManager.camera);
    this.assets = new AssetManager(this.renderer.getMaxAnisotropy());
    this.sceneManager.initEnvironmentIBL(this.renderer.renderer);

    this.physics = new PhysicsWorld();
    this.collisions = new CollisionManager();
    this.environment = new Environment(this.sceneManager.scene, this.assets);
    this.particles = new ParticleSystem(this.sceneManager.scene);
    this.leaves = new LeafSystem(this.sceneManager.scene);
    this.triangleViz = new TriangleVisualizer(this.sceneManager.scene, this.labelsLayer);
    this.levelGen = new LevelGenerator(
      this.sceneManager.scene,
      this.physics,
      this.assets,
      this.questionGenerator,
      this.environment
    );

    this.player = new Player(this.sceneManager.scene, this.assets.textures.contactShadow);
    this.playerAnim = new PlayerAnimation(this.player);
    this.jumpController = new JumpController();
    this.playerController = new PlayerController(
      this.physics,
      this.player,
      this.playerAnim,
      this.jumpController,
      this.particles,
      this.audio
    );

    this.currentSegmentIndex = 0;
    this.runSubPhase = 'RUNWAY'; // 'RUNWAY' | 'BRIDGE'
    this.pendingValidation = null;
    this.stateTimer = 0;
    this.rotateDismissed = false;
    this.isSpaceHeld = false;

    this.#initUI();
    this.#applySettings(this.saveManager.getSettings());
    this.#setupInitialShowcase();
    this.#bindEvents();

    this.timer = new THREE.Timer();
    this.timer.connect(document);
    this.renderer.compileScene().catch(() => {});
    this.rafId = requestAnimationFrame(this.#loop);
  }

  #initUI() {
    this.settingsModal = new SettingsModal(this.uiRoot, {
      saveManager: this.saveManager,
      audio: this.audio,
      onSettingsChanged: (settings) => this.#applySettings(settings),
      onClose: () => {},
    });

    this.mainMenu = new MainMenu(this.uiRoot, {
      saveManager: this.saveManager,
      audio: this.audio,
      onStart: () => this.startNewGame(),
      onOpenSettings: () => this.settingsModal.show(),
    });

    this.hud = new GameHUD(this.uiRoot, {
      audio: this.audio,
      onPause: () => this.pauseGame(),
      onResume: () => this.resumeGame(),
      onRestart: () => this.startNewGame(),
      onOpenSettings: () => this.settingsModal.show(),
      onQuitToMenu: () => this.returnToMenu(),
      onToggleSound: () => this.toggleSound(),
    });

    this.questionPanel = new QuestionPanel(this.uiRoot, {
      validator: this.answerValidator,
      audio: this.audio,
      onValueChange: (val) => {
        this.triangleViz.updateGuessPreview(val);
      },
      onJumpSubmit: (raw) => this.#handleJumpSubmit(raw),
    });

    this.gameOverUI = new GameOver(this.uiRoot, {
      audio: this.audio,
      onRetry: () => this.startNewGame(),
      onMenu: () => this.returnToMenu(),
    });
  }

  #applySettings(settings) {
    this.renderer.setQuality(settings.quality);
    const shadowSize = settings.quality === 'LOW' ? 512 : settings.quality === 'MEDIUM' ? 1024 : 2048;
    this.sceneManager.setShadowResolution(shadowSize);
    this.audio.applySettings(settings);
    this.#refreshHUD();
  }

  #bindEvents() {
    this._onResize = () => {
      this.renderer.resize(window.innerWidth, window.innerHeight);
      this.#checkOrientation();
    };
    window.addEventListener('resize', this._onResize);

    this._onKeyDown = (e) => {
      if (e.code === 'Space' || e.key === ' ' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        const s = this.stateMachine.state;
        if (s === GAME_STATES.RUNNING || s === GAME_STATES.APPROACHING_GAP || s === GAME_STATES.LANDING) {
          e.preventDefault();
          this.isSpaceHeld = true;
        }
      }

      if (e.key === 'Escape') {
        if (!this.settingsModal.el.classList.contains('hidden')) {
          this.settingsModal.hide();
          return;
        }
        const s = this.stateMachine.state;
        if (s === GAME_STATES.PAUSED) {
          this.resumeGame();
        } else if (
          s === GAME_STATES.RUNNING ||
          s === GAME_STATES.APPROACHING_GAP ||
          s === GAME_STATES.QUESTION
        ) {
          this.pauseGame();
        }
      }
    };
    this._onKeyUp = (e) => {
      if (e.code === 'Space' || e.key === ' ' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        this.isSpaceHeld = false;
      }
    };
    this._onWindowBlur = () => {
      this.isSpaceHeld = false;
      this.hud.showMoveControl(false);
    };
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onWindowBlur);

    this.dismissRotateBtn?.addEventListener('click', () => {
      this.rotateDismissed = true;
      this.rotateOverlay.classList.add('hidden');
    });

    this.#checkOrientation();
  }

  #checkOrientation() {
    if (!this.rotateOverlay) return;
    const isPortrait = window.innerHeight > window.innerWidth;
    const isNarrowMobile = Math.min(window.innerWidth, window.innerHeight) < 640;
    if (isPortrait && isNarrowMobile && !this.rotateDismissed) {
      this.rotateOverlay.classList.remove('hidden');
    } else {
      this.rotateOverlay.classList.add('hidden');
    }
  }

  #setupInitialShowcase() {
    this.playerController.despawn();
    this.levelGen.reset();
    this.physics.reset();
    this.questionGenerator.reset();
    this.levelGen.ensureAhead(0, 2, 0);

    const startPos = this.levelGen.getStartPosition();
    const startDir = this.levelGen.getStartForward();
    this.playerController.spawnAt(startPos, startDir);
    this.cameraManager.resetToBehind(startPos, startDir);
  }

  startNewGame() {
    this.audio.unlockAndStartAmbient();
    this.scoreManager.reset();
    this.healthManager.reset();
    this.questionGenerator.reset();
    this.collisions.resetFrameFlags();

    this.playerController.despawn();
    this.levelGen.reset();
    this.physics.reset();
    this.currentSegmentIndex = 0;
    this.runSubPhase = 'RUNWAY';
    this.pendingValidation = null;
    this.stateTimer = 0;

    this.levelGen.ensureAhead(0, 3, 0);
    const firstSeg = this.levelGen.getSegment(0);

    const startPos = this.levelGen.getStartPosition();
    const startDir = this.levelGen.getStartForward();
    this.playerController.spawnAt(startPos, startDir);
    this.playerController.setWaypoints(firstSeg.runwayWaypoints);
    this.cameraManager.resetToBehind(startPos, startDir);

    this.mainMenu.hide();
    this.gameOverUI.hide();
    this.questionPanel.setInteractivePaused(false);
    this.questionPanel.hide();
    this.triangleViz.hide();
    this.hud.hidePause();
    this.hud.hideFeedback();
    this.hud.show();
    this.hud.showMoveControl(true);
    this.isSpaceHeld = false;
    this.#refreshHUD();

    this.stateMachine.previousBeforePause = null;
    if (this.stateMachine.state !== GAME_STATES.RUNNING) {
      this.stateMachine.transition(GAME_STATES.RUNNING);
    }
  }

  pauseGame() {
    if (this.stateMachine.transition(GAME_STATES.PAUSED)) {
      this.isSpaceHeld = false;
      this.hud.showMoveControl(false);
      this.hud.showPause();
      this.questionPanel.setInteractivePaused(true);
      this.playerController.stopHorizontal();
    }
  }

  resumeGame() {
    if (this.stateMachine.resumeFromPause()) {
      this.hud.hidePause();
      this.questionPanel.setInteractivePaused(false);
      const s = this.stateMachine.state;
      this.hud.showMoveControl(s === GAME_STATES.RUNNING || s === GAME_STATES.APPROACHING_GAP);
    }
  }

  returnToMenu() {
    this.isSpaceHeld = false;
    this.hud.hide();
    this.questionPanel.setInteractivePaused(false);
    this.questionPanel.hide();
    this.triangleViz.hide();
    this.gameOverUI.hide();
    this.stateMachine.previousBeforePause = null;
    this.stateMachine.transition(GAME_STATES.MENU);
    this.#setupInitialShowcase();
    this.mainMenu.show('home');
  }

  toggleSound() {
    const cur = this.saveManager.getSettings();
    const updated = this.saveManager.updateSettings({ soundEnabled: !cur.soundEnabled });
    this.#applySettings(updated);
    if (updated.soundEnabled) this.audio.play('click');
  }

  #refreshHUD() {
    const scoreSnap = this.scoreManager.getSnapshot();
    const healthSnap = this.healthManager.getSnapshot();
    const settings = this.saveManager.getSettings();
    this.hud.update({
      ...scoreSnap,
      ...healthSnap,
      soundEnabled: settings.soundEnabled,
    });
  }

  #handleJumpSubmit(rawInput) {
    if (this.stateMachine.state !== GAME_STATES.QUESTION) return;
    const seg = this.levelGen.getSegment(this.currentSegmentIndex);
    if (!seg) return;

    const validation = this.answerValidator.validate(rawInput, seg.question);
    if (!validation.valid) {
      this.hud.showFeedback({
        type: 'error',
        title: validation.feedbackTitle,
        detail: validation.feedbackDetail,
      });
      return;
    }

    this.pendingValidation = validation;
    this.questionPanel.hide();
    this.triangleViz.hide();

    if (validation.isCorrect) {
      this.audio.play('correct');
    }

    this.stateMachine.transition(GAME_STATES.JUMPING);
    this.playerController.startJump(seg, validation.numericValue);
  }

  #triggerHurt(title, detail) {
    this.audio.play('wrong');
    this.audio.play('hurt');
    this.cameraManager.addShake(0.45, 0.35);
    this.scoreManager.recordFailure();

    const { isDead } = this.healthManager.loseHeart();
    this.#refreshHUD();

    this.hud.showFeedback({
      type: 'error',
      title,
      detail,
      duration: 4200,
    });

    this.playerAnim.play('Hurt', 0.08);
    this.stateTimer = isDead ? 0.95 : 1.05;
    this.pendingDeath = isDead;
    this.stateMachine.transition(GAME_STATES.HURT);
  }

  #loop = () => {
    this.rafId = requestAnimationFrame(this.#loop);
    this.timer.update();
    const dt = Math.min(this.timer.getDelta(), 0.05);

    this.#update(dt);
    this.renderer.render();
  };

  #update(dt) {
    const state = this.stateMachine.state;
    const seg = this.levelGen.getSegment(this.currentSegmentIndex);

    if (state === GAME_STATES.MENU) {
      this.playerAnim.update(dt);
      this.environment.update(dt, this.playerController.position);
      this.particles.update(dt);
      this.leaves.update(dt, this.playerController.position);
      this.sceneManager.updateSunTarget(this.playerController.position);
      this.cameraManager.update(dt, this.playerController.position, this.playerController.forward);
      return;
    }

    if (state === GAME_STATES.PAUSED || state === GAME_STATES.GAME_OVER) {
      this.environment.update(dt * 0.2, this.playerController.position);
      return;
    }

    // Step Rapier3D physics
    this.collisions.resetFrameFlags();
    this.physics.step(dt, this.collisions.handleCollisionEvent);

    if (state === GAME_STATES.RUNNING || state === GAME_STATES.APPROACHING_GAP) {
      this.hud.showMoveControl(true);
      const moving = this.isSpaceHeld || this.hud.isMovingHeld;
      if (moving) {
        const speedMult = Math.min(1.32, 1 + (this.scoreManager.level - 1) * 0.06);
        const runRes = this.playerController.updateRun(dt, speedMult);

        if (this.runSubPhase === 'BRIDGE') {
          if (runRes.reachedEnd) {
            this.currentSegmentIndex += 1;
            this.levelGen.ensureAhead(this.currentSegmentIndex, 3, this.scoreManager.jumps);
            const nextSeg = this.levelGen.getSegment(this.currentSegmentIndex);
            this.runSubPhase = 'RUNWAY';
            this.playerController.setWaypoints(nextSeg.runwayWaypoints);
          }
        } else if (seg) {
          if (state === GAME_STATES.RUNNING && runRes.remainingDistance <= 2.3) {
            this.stateMachine.transition(GAME_STATES.APPROACHING_GAP);
            this.triangleViz.showForGap(seg);
            this.triangleViz.update(0, this.cameraManager.camera);
          }

          if (runRes.reachedEnd) {
            this.isSpaceHeld = false;
            this.hud.showMoveControl(false);
            this.playerController.teleportTo(seg.takeoffPoint, seg.dir);
            this.playerAnim.play('Idle', 0.1);
            this.stateMachine.transition(GAME_STATES.QUESTION);
            this.triangleViz.showForGap(seg);
            this.triangleViz.update(0, this.cameraManager.camera);
            this.questionPanel.show(seg.question);
          }
        }
      } else {
        this.playerController.stopHorizontal();
        this.playerAnim.play('Idle', 0.14);
      }

      if (this.stateMachine.state === GAME_STATES.APPROACHING_GAP) {
        this.triangleViz.update(dt, this.cameraManager.camera);
      }
    } else if (state === GAME_STATES.QUESTION && seg) {
      this.playerController.stopHorizontal();
      this.triangleViz.update(dt, this.cameraManager.camera);
      const timedOut = this.questionPanel.updateTimer(dt);
      if (timedOut) {
        this.questionPanel.hide();
        this.triangleViz.hide();
        this.#triggerHurt(
          'زمان پاسخ به پایان رسید!',
          `مثلث را دوباره بررسی کن: ${toPersianDigits(seg.question.a)}² + ${toPersianDigits(seg.question.b)}² = c²`
        );
      }
    } else if (state === GAME_STATES.JUMPING && seg) {
      const jumpOutcome = this.playerController.updateJump(dt, seg, this.collisions.waterFallTriggered);
      if (jumpOutcome === 'LANDED') {
        const reward = this.scoreManager.recordSuccess(seg.question.level);
        this.#refreshHUD();

        if (seg.ringMesh) {
          gsap.fromTo(seg.ringMesh.scale, { x: 1, y: 1, z: 1 }, { x: 1.45, y: 1.45, z: 1.45, duration: 0.26, yoyo: true, repeat: 1 });
        }

        this.hud.showFeedback({
          type: 'success',
          title: `آفرین! پاسخ درست است (+${toPersianDigits(reward.pointsEarned)} امتیاز)`,
          detail: this.pendingValidation?.feedbackDetail || '',
          duration: 2400,
        });

        this.stateTimer = 0.28;
        this.stateMachine.transition(GAME_STATES.LANDING);
      } else if (jumpOutcome === 'FELL') {
        const v = this.pendingValidation;
        this.#triggerHurt(
          v?.feedbackTitle || 'پاسخ درست نیست!',
          v ? `${v.feedbackDetail} ${v.hint}` : ''
        );
      }
    } else if (state === GAME_STATES.LANDING && seg) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        this.runSubPhase = 'BRIDGE';
        this.playerController.setWaypoints(seg.postLandWaypoints);
        this.hud.showMoveControl(true);
        this.stateMachine.transition(GAME_STATES.RUNNING);
      }
    } else if (state === GAME_STATES.HURT && seg) {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        if (this.pendingDeath) {
          this.pendingDeath = false;
          this.audio.play('gameover');
          const snap = this.scoreManager.getSnapshot();
          const saved = this.saveManager.recordRun(snap);
          this.stateMachine.transition(GAME_STATES.GAME_OVER);
          this.gameOverUI.show({
            ...snap,
            highScore: saved.highScore,
            isNewRecord: saved.isNewRecord,
          });
        } else {
          this.playerController.teleportTo(seg.takeoffPoint, seg.dir);
          this.playerAnim.play('Idle', 0.1);
          this.stateMachine.transition(GAME_STATES.QUESTION);
          this.triangleViz.showForGap(seg);
          this.triangleViz.update(0, this.cameraManager.camera);
          this.questionPanel.show(seg.question);
        }
      }
    }

    this.playerAnim.update(dt);
    this.particles.update(dt);
    this.leaves.update(dt, this.playerController.position);
    this.environment.update(dt, this.playerController.position);
    this.sceneManager.updateSunTarget(this.playerController.position);

    const activeState = this.stateMachine.state;
    this.cameraManager.update(dt, this.playerController.position, this.playerController.forward, {
      inQuestion: activeState === GAME_STATES.QUESTION || activeState === GAME_STATES.APPROACHING_GAP,
      gapInfo: seg,
      occluders: this.levelGen.occluderMeshes,
    });
  }

  dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onWindowBlur);
    this.cameraManager.dispose();
    this.playerController.animation.dispose();
    this.player.dispose();
    this.particles.dispose();
    this.leaves.dispose();
    this.triangleViz.dispose();
    this.environment.dispose();
    this.sceneManager.dispose();
    this.assets.dispose();
    this.renderer.dispose();
    this.mainMenu.dispose();
    this.hud.dispose();
    this.questionPanel.dispose();
    this.gameOverUI.dispose();
    this.settingsModal.dispose();
  }
}
