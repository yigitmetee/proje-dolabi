(() => {
  // Eklenti ikonuna veya kısayola tekrar basıldığında mevcut pencereyi aç/kapat
  if (typeof window.__miniTetrisToggle === "function") {
    window.__miniTetrisToggle();
    return;
  }

  // --- Ortak Sabitler ---
  const MIN_WIDTH = 232;
  const MAX_WIDTH = 420;

  // 5 eşit aralıklı şeffaflık seviyesi:
  // bg: arka plan (%100 -> %12, -%22 aralık)
  // fg: bloklar, yılan, yem, tuğla, top (%100 -> %76, -%6 aralık)
  // ui: üst bar ve skor yazıları (%100 -> %80, -%5 aralık)
  const OPACITY_LEVELS = [
    { bg: 1.00, fg: 1.00, ui: 1.00 },
    { bg: 0.78, fg: 0.94, ui: 0.95 },
    { bg: 0.56, fg: 0.88, ui: 0.90 },
    { bg: 0.34, fg: 0.82, ui: 0.85 },
    { bg: 0.12, fg: 0.76, ui: 0.80 }
  ];

  // --- Tetris Sabitleri ---
  const T_COLS = 10;
  const T_ROWS = 20;
  const FIXED_DROP_INTERVAL = 420; // Sabit düşüş hızı (ms)
  const SOFT_DROP_INTERVAL = 45;   // Aşağı tuşuna basılı tutunca hız (ms)
  const DAS_DELAY = 135;           // Seri kayma başlama gecikmesi (ms)
  const ARR_INTERVAL = 35;         // Seri kayma hızı (ms)
  const LOCK_DELAY = 280;          // Zemin kilitlenme gecikmesi (ms)
  const MAX_LOCK_RESETS = 4;       // Zemin müdahale sınırı

  // --- Snake Sabitleri ---
  const S_GRID = 16;
  const SNAKE_STEP_INTERVAL = 115; // Sabit yılan hızı (ms)
  const SNAKE_GRACE_MS = 85;       // Çarpma öncesi son an dönüş payı (ms)

  // --- Breakout Sabitleri (Sanal koordinat: 240 x 300) ---
  const B_W = 240;
  const B_H = 300;
  const B_ASPECT = B_H / B_W;      // 1.25
  const B_COLS = 8;
  const B_BRICK_W = 27;
  const B_BRICK_H = 12;
  const B_BRICK_GAP = 2;
  const B_OFFSET_X = (B_W - (B_COLS * B_BRICK_W + (B_COLS - 1) * B_BRICK_GAP)) / 2;
  const B_OFFSET_Y = 24;
  const B_PADDLE_W = 54;
  const B_PADDLE_H = 7;
  const B_PADDLE_Y = B_H - 22;
  const B_PADDLE_SPEED = 270;      // Sanal px/sn
  const B_BALL_R = 4.2;
  const B_BALL_SPEED = 195;        // Sabit optimum top hızı (sanal px/sn)
  const B_MAX_LIVES = 3;

  const COLORS = {
    I: "#00e5ff",
    O: "#ffd600",
    T: "#b84dff",
    S: "#00e676",
    Z: "#ff3d57",
    J: "#2979ff",
    L: "#ff9100"
  };

  const B_ROW_COLORS = [
    COLORS.Z,
    COLORS.L,
    COLORS.O,
    COLORS.S,
    COLORS.I,
    COLORS.J,
    COLORS.T
  ];

  // Breakout bölüm desenleri (0: boş, 1: normal tuğla, 2: 2 vuruşlu tuğla)
  const BREAKOUT_STAGES = [
    // 1. Klasik Duvar
    [
      [2, 2, 2, 2, 2, 2, 2, 2],
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1]
    ],
    // 2. Piramit
    [
      [0, 0, 0, 2, 2, 0, 0, 0],
      [0, 0, 1, 1, 1, 1, 0, 0],
      [0, 1, 1, 2, 2, 1, 1, 0],
      [1, 1, 1, 1, 1, 1, 1, 1],
      [1, 2, 1, 1, 1, 1, 2, 1]
    ],
    // 3. Dama
    [
      [2, 0, 2, 0, 2, 0, 2, 0],
      [0, 1, 0, 1, 0, 1, 0, 1],
      [1, 0, 2, 0, 2, 0, 1, 0],
      [0, 1, 0, 1, 0, 1, 0, 1],
      [1, 0, 1, 0, 1, 0, 1, 0],
      [0, 2, 0, 1, 1, 0, 2, 0]
    ],
    // 4. İki Kule (Ortadan üst cebe giriş)
    [
      [2, 2, 2, 0, 0, 2, 2, 2],
      [1, 1, 1, 0, 0, 1, 1, 1],
      [1, 2, 1, 0, 0, 1, 2, 1],
      [1, 1, 1, 0, 0, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1],
      [2, 1, 1, 0, 0, 1, 1, 2]
    ],
    // 5. Elmas
    [
      [0, 0, 0, 1, 1, 0, 0, 0],
      [0, 0, 1, 2, 2, 1, 0, 0],
      [0, 1, 2, 1, 1, 2, 1, 0],
      [1, 1, 1, 2, 2, 1, 1, 1],
      [0, 1, 1, 1, 1, 1, 1, 0],
      [0, 0, 1, 1, 1, 1, 0, 0]
    ],
    // 6. Kale
    [
      [2, 2, 2, 2, 2, 2, 2, 2],
      [2, 0, 0, 0, 0, 0, 0, 2],
      [2, 0, 1, 2, 2, 1, 0, 2],
      [2, 0, 1, 1, 1, 1, 0, 2],
      [1, 1, 1, 0, 0, 1, 1, 1],
      [1, 1, 1, 1, 1, 1, 1, 1]
    ]
  ];

  const SHAPES = {
    I: [
      [0, 0, 0, 0],
      [1, 1, 1, 1],
      [0, 0, 0, 0],
      [0, 0, 0, 0]
    ],
    O: [
      [1, 1],
      [1, 1]
    ],
    T: [
      [0, 1, 0],
      [1, 1, 1],
      [0, 0, 0]
    ],
    S: [
      [0, 1, 1],
      [1, 1, 0],
      [0, 0, 0]
    ],
    Z: [
      [1, 1, 0],
      [0, 1, 1],
      [0, 0, 0]
    ],
    J: [
      [1, 0, 0],
      [1, 1, 1],
      [0, 0, 0]
    ],
    L: [
      [0, 0, 1],
      [1, 1, 1],
      [0, 0, 0]
    ]
  };

  // --- Host ve Shadow DOM ---
  const host = document.createElement("div");
  host.id = "mini-tetris-ext-host";
  host.style.cssText = "position:fixed;top:0;left:0;z-index:2147483647;pointer-events:none;";
  const shadow = host.attachShadow({ mode: "open" });

  const style = document.createElement("style");
  style.textContent = `
    * {
      box-sizing: border-box;
      user-select: none;
      -webkit-user-select: none;
    }
    .hidden {
      display: none !important;
    }
    .panel {
      --bg-alpha: 1;
      --ui-alpha: 1;
      --border-alpha: 1;
      position: fixed;
      display: flex;
      flex-direction: column;
      background: transparent;
      color: #e4e4e7;
      border: 1px solid rgba(52, 52, 60, var(--border-alpha));
      border-radius: 6px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, calc(var(--bg-alpha) * 0.55));
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      pointer-events: auto;
      overflow: hidden;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }
    .panel.focused {
      border-color: rgba(110, 110, 122, var(--border-alpha));
    }
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 6px 8px;
      background: rgba(24, 24, 27, var(--bg-alpha));
      border-bottom: 1px solid rgba(50, 50, 58, calc(var(--bg-alpha) * 0.8 + 0.12));
      cursor: grab;
      gap: 6px;
      transition: background 0.15s ease;
    }
    .topbar:active {
      cursor: grabbing;
    }
    .left-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      opacity: var(--ui-alpha);
    }
    .dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #3f3f46;
      flex-shrink: 0;
      transition: background 0.15s ease;
    }
    .panel.focused .dot {
      background: #00e676;
    }
    .mode-tabs {
      display: flex;
      align-items: center;
      background: rgba(17, 17, 20, calc(var(--bg-alpha) * 0.82 + 0.15));
      border: 1px solid rgba(64, 64, 74, calc(var(--bg-alpha) * 0.6 + 0.2));
      border-radius: 4px;
      padding: 2px;
      gap: 2px;
    }
    .tab-btn {
      background: transparent;
      border: none;
      color: #a1a1aa;
      font-family: inherit;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.05em;
      padding: 3px 5.5px;
      border-radius: 3px;
      cursor: pointer;
      line-height: 1.2;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.7);
      transition: background 0.12s ease, color 0.12s ease;
    }
    .tab-btn:hover {
      color: #e4e4e7;
    }
    .tab-btn.active {
      background: rgba(54, 54, 64, calc(var(--bg-alpha) * 0.65 + 0.35));
      color: #f4f4f5;
    }
    .actions {
      display: flex;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
      opacity: var(--ui-alpha);
    }
    .btn {
      background: transparent;
      border: none;
      color: #b4b4bf;
      width: 22px;
      height: 22px;
      border-radius: 4px;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      line-height: 1;
      padding: 0;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.75);
    }
    .btn:hover {
      background: rgba(63, 63, 74, 0.65);
      color: #f4f4f5;
    }
    .hud {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 11px;
      background: rgba(20, 20, 23, var(--bg-alpha));
      border-bottom: 1px solid rgba(50, 50, 58, calc(var(--bg-alpha) * 0.8 + 0.12));
      gap: 12px;
      transition: background 0.15s ease;
    }
    .stats {
      display: flex;
      align-items: center;
      gap: 22px;
      min-width: 0;
      flex: 1;
      opacity: var(--ui-alpha);
    }
    .stat {
      display: flex;
      flex-direction: column;
      gap: 3px;
      min-width: 0;
    }
    .label {
      font-size: 9.5px;
      font-weight: 600;
      letter-spacing: 0.08em;
      color: #a1a1aa;
      white-space: nowrap;
      text-shadow: 0 1px 2px rgba(0, 0, 0, 0.8);
    }
    .val {
      font-size: 15px;
      font-weight: 700;
      color: #f4f4f5;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      line-height: 1.15;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
    }
    .meta-wrap {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
      flex-shrink: 0;
      opacity: var(--ui-alpha);
    }
    .next-canvas {
      display: block;
      width: 46px;
      height: 28px;
    }
    .meta-val {
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      font-size: 15px;
      font-weight: 700;
      color: #00e676;
      font-variant-numeric: tabular-nums;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.85);
    }
    .lives-dots {
      height: 28px;
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 5px;
    }
    .life-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #00e5ff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.75);
      transition: background 0.15s ease, opacity 0.15s ease;
    }
    .life-dot.lost {
      background: #3f3f46;
      opacity: 0.45;
    }
    .board-wrap {
      position: relative;
      padding: 6px;
      background: rgba(14, 14, 16, var(--bg-alpha));
      display: flex;
      justify-content: center;
      align-items: center;
      transition: background 0.15s ease;
    }
    .board-canvas {
      display: block;
      background: transparent;
      border: 1px solid rgba(255, 255, 255, calc(0.14 + var(--bg-alpha) * 0.06));
      border-radius: 2px;
    }
    .start-hint {
      position: absolute;
      bottom: 14px;
      left: 50%;
      transform: translateX(-50%);
      background: rgba(18, 18, 20, 0.86);
      border: 1px solid #32323a;
      color: #d4d4d8;
      font-size: 10.5px;
      letter-spacing: 0.05em;
      padding: 4px 10px;
      border-radius: 4px;
      white-space: nowrap;
      pointer-events: none;
    }
    .overlay {
      position: absolute;
      inset: 6px;
      background: rgba(14, 14, 16, calc(0.54 + var(--bg-alpha) * 0.28));
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 7px;
      text-align: center;
      cursor: pointer;
      padding: 12px;
    }
    .overlay-title {
      font-size: 14px;
      font-weight: 700;
      letter-spacing: 0.14em;
      color: #f4f4f5;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
    }
    .overlay-sub {
      font-size: 11px;
      color: #d4d4d8;
      line-height: 1.45;
      text-shadow: 0 1px 3px rgba(0, 0, 0, 0.9);
    }
    .badge {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.1em;
      color: #ffd600;
      border: 1px solid rgba(255, 214, 0, 0.55);
      background: rgba(18, 18, 20, 0.5);
      padding: 2px 7px;
      border-radius: 3px;
    }
    .resize-handle {
      position: absolute;
      right: 0;
      bottom: 0;
      width: 15px;
      height: 15px;
      cursor: nwse-resize;
      display: flex;
      align-items: flex-end;
      justify-content: flex-end;
      padding: 3px;
      opacity: var(--ui-alpha);
    }
    .resize-handle::after {
      content: "";
      width: 7px;
      height: 7px;
      border-right: 1.5px solid #71717a;
      border-bottom: 1.5px solid #71717a;
    }
    .resize-handle:hover::after {
      border-color: #d4d4d8;
    }
  `;

  const panel = document.createElement("div");
  panel.className = "panel focused";
  panel.innerHTML = `
    <div class="topbar" id="dragBar">
      <div class="left-bar">
        <span class="dot"></span>
        <div class="mode-tabs">
          <button class="tab-btn" id="tabTetris" title="Tetris">TET</button>
          <button class="tab-btn" id="tabSnake" title="Snake">SNK</button>
          <button class="tab-btn" id="tabBreakout" title="Breakout">BRK</button>
        </div>
      </div>
      <div class="actions">
        <button class="btn" id="btnOpacity" title="Şeffaflık (1/5)">◐</button>
        <button class="btn" id="btnPause" title="Duraklat (P)">⏸</button>
        <button class="btn" id="btnRestart" title="Yeniden Başlat">↺</button>
        <button class="btn" id="btnClose" title="Kapat (Alt+Shift+G)">×</button>
      </div>
    </div>
    <div class="hud">
      <div class="stats" id="statsRow">
        <div class="stat">
          <span class="label">SKOR</span>
          <span class="val" id="scoreVal">0</span>
        </div>
        <div class="stat">
          <span class="label">REKOR</span>
          <span class="val" id="bestVal">0</span>
        </div>
      </div>
      <div class="meta-wrap" id="tetrisMeta">
        <span class="label">SONRAKİ</span>
        <canvas class="next-canvas" id="nextCanvas"></canvas>
      </div>
      <div class="meta-wrap hidden" id="snakeMeta">
        <span class="label">BOY</span>
        <span class="meta-val" id="snakeLenVal">3</span>
      </div>
      <div class="meta-wrap hidden" id="breakoutMeta">
        <span class="label" id="breakoutStageLabel">BÖLÜM 1</span>
        <div class="lives-dots" id="breakoutLives">
          <span class="life-dot"></span>
          <span class="life-dot"></span>
          <span class="life-dot"></span>
        </div>
      </div>
    </div>
    <div class="board-wrap">
      <canvas class="board-canvas" id="boardCanvas"></canvas>
      <div class="start-hint hidden" id="startHint">Yön tuşuyla başla</div>
      <div class="overlay hidden" id="statusOverlay">
        <div class="overlay-title" id="overlayTitle">DURAKLATILDI</div>
        <div class="badge hidden" id="recordBadge">YENİ REKOR</div>
        <div class="overlay-sub" id="overlaySub">Devam etmek için tıkla</div>
      </div>
      <div class="resize-handle" id="resizeHandle" title="Boyutlandır"></div>
    </div>
  `;

  shadow.appendChild(style);
  shadow.appendChild(panel);

  const dragBar = shadow.getElementById("dragBar");
  const tabTetris = shadow.getElementById("tabTetris");
  const tabSnake = shadow.getElementById("tabSnake");
  const tabBreakout = shadow.getElementById("tabBreakout");
  const btnOpacity = shadow.getElementById("btnOpacity");
  const btnPause = shadow.getElementById("btnPause");
  const btnRestart = shadow.getElementById("btnRestart");
  const btnClose = shadow.getElementById("btnClose");
  const statsRow = shadow.getElementById("statsRow");
  const scoreEl = shadow.getElementById("scoreVal");
  const bestEl = shadow.getElementById("bestVal");
  const tetrisMeta = shadow.getElementById("tetrisMeta");
  const nextCanvas = shadow.getElementById("nextCanvas");
  const snakeMeta = shadow.getElementById("snakeMeta");
  const snakeLenEl = shadow.getElementById("snakeLenVal");
  const breakoutMeta = shadow.getElementById("breakoutMeta");
  const breakoutStageLabel = shadow.getElementById("breakoutStageLabel");
  const breakoutLivesEl = shadow.getElementById("breakoutLives");
  const boardCanvas = shadow.getElementById("boardCanvas");
  const startHint = shadow.getElementById("startHint");
  const statusOverlay = shadow.getElementById("statusOverlay");
  const overlayTitle = shadow.getElementById("overlayTitle");
  const overlaySub = shadow.getElementById("overlaySub");
  const recordBadge = shadow.getElementById("recordBadge");
  const resizeHandle = shadow.getElementById("resizeHandle");

  const ctx = boardCanvas.getContext("2d");
  const nextCtx = nextCanvas.getContext("2d");

  // --- Ortak Durum ---
  let ui = {
    x: Math.max(16, window.innerWidth - 256),
    y: 72,
    width: 240,
    opacityIdx: 0,
    mode: "breakout"
  };

  let isVisible = true;
  let isFocused = true;
  let rafId = null;
  let lastTime = 0;

  // --- Tetris Durumu ---
  const tetris = {
    board: [],
    bag: [],
    current: null,
    nextType: null,
    score: 0,
    highScore: 0,
    isPaused: false,
    isGameOver: false,
    isNewRecord: false,
    dropAcc: 0,
    lockAcc: 0,
    lockResets: 0,
    lowestY: 0,
    softDropKeys: new Set(),
    heldDirs: [],
    dasAcc: 0,
    arrAcc: 0
  };

  // --- Snake Durumu ---
  const snake = {
    body: [],
    dir: { x: 1, y: 0 },
    inputQueue: [],
    food: null,
    score: 0,
    highScore: 0,
    isPaused: false,
    isGameOver: false,
    isWon: false,
    isNewRecord: false,
    waitingStart: true,
    stepAcc: 0,
    graceAcc: 0,
    graceActive: false
  };

  // --- Breakout Durumu ---
  const breakout = {
    bricks: [],
    paddleX: (B_W - B_PADDLE_W) / 2,
    ball: { x: B_W / 2, y: B_PADDLE_Y - B_BALL_R - 1, vx: 0, vy: 0 },
    trail: [],
    stage: 1,
    lives: B_MAX_LIVES,
    score: 0,
    highScore: 0,
    isPaused: false,
    isGameOver: false,
    isNewRecord: false,
    waitingLaunch: true,
    heldDirs: []
  };

  // --- Storage Yardımcıları (Bağlam kopmasına karşı korumalı) ---
  function saveSettings() {
    try {
      if (chrome?.runtime?.id && chrome?.storage?.local) {
        chrome.storage.local.set({ miniTetrisUI: ui });
      }
    } catch {}
  }

  function saveHighScore(mode, val) {
    try {
      if (!chrome?.runtime?.id || !chrome?.storage?.local) return;
      if (mode === "tetris") {
        chrome.storage.local.set({ miniTetrisBest: val });
      } else if (mode === "snake") {
        chrome.storage.local.set({ miniSnakeBest: val });
      } else {
        chrome.storage.local.set({ miniBreakoutBest: val });
      }
    } catch {}
  }

  function loadStoredData() {
    try {
      if (!chrome?.runtime?.id || !chrome?.storage?.local) {
        syncModeUI();
        applyLayout();
        return;
      }
      chrome.storage.local.get(
        ["miniTetrisUI", "miniTetrisBest", "miniSnakeBest", "miniBreakoutBest"],
        (res) => {
          if (typeof res.miniTetrisBest === "number") {
            tetris.highScore = res.miniTetrisBest;
          }
          if (typeof res.miniSnakeBest === "number") {
            snake.highScore = res.miniSnakeBest;
          }
          if (typeof res.miniBreakoutBest === "number") {
            breakout.highScore = res.miniBreakoutBest;
          }
          if (res.miniTetrisUI) {
            const validModes = ["tetris", "snake", "breakout"];
            const savedMode = validModes.includes(res.miniTetrisUI.mode)
              ? res.miniTetrisUI.mode
              : "breakout";
            ui = { ...ui, ...res.miniTetrisUI, mode: savedMode };
            ui.opacityIdx = Number.isInteger(ui.opacityIdx)
              ? ((ui.opacityIdx % OPACITY_LEVELS.length) + OPACITY_LEVELS.length) % OPACITY_LEVELS.length
              : 0;
          }
          syncModeUI();
          clampPosition();
          applyLayout();
        }
      );
    } catch {
      syncModeUI();
      applyLayout();
    }
  }

  // --- Ortak Yardımcılar ---
  function getOpacityLevel() {
    const idx =
      ((ui.opacityIdx % OPACITY_LEVELS.length) + OPACITY_LEVELS.length) %
      OPACITY_LEVELS.length;
    return OPACITY_LEVELS[idx];
  }

  function getActiveGame() {
    if (ui.mode === "tetris") return tetris;
    if (ui.mode === "snake") return snake;
    return breakout;
  }

  function isGameWaitingToStart(mode) {
    if (mode === "snake") return snake.waitingStart;
    if (mode === "breakout") return breakout.waitingLaunch;
    return false;
  }

  function clearAllHeldInputs() {
    tetris.heldDirs = [];
    tetris.softDropKeys.clear();
    tetris.dasAcc = 0;
    tetris.arrAcc = 0;
    breakout.heldDirs = [];
  }

  function getBoardAspect(mode) {
    if (mode === "tetris") return 2;
    if (mode === "breakout") return B_ASPECT;
    return 1;
  }

  function syncHud() {
    const game = getActiveGame();
    scoreEl.textContent = game.score;
    bestEl.textContent = game.highScore;
    snakeLenEl.textContent = snake.body.length;
    breakoutStageLabel.textContent = `BÖLÜM ${breakout.stage}`;

    const dots = breakoutLivesEl.children;
    for (let i = 0; i < dots.length; i++) {
      dots[i].classList.toggle("lost", i >= breakout.lives);
    }

    updateScoreTypography();
  }

  function syncModeUI() {
    tabTetris.classList.toggle("active", ui.mode === "tetris");
    tabSnake.classList.toggle("active", ui.mode === "snake");
    tabBreakout.classList.toggle("active", ui.mode === "breakout");

    tetrisMeta.classList.toggle("hidden", ui.mode !== "tetris");
    snakeMeta.classList.toggle("hidden", ui.mode !== "snake");
    breakoutMeta.classList.toggle("hidden", ui.mode !== "breakout");

    syncHud();
    updateOverlay();
  }

  function updateScoreTypography() {
    const game = getActiveGame();
    const totalDigits = String(game.score).length + String(game.highScore).length;
    const availWidth = Math.max(100, ui.width - 88);
    const gap = ui.width >= 245 ? 24 : totalDigits >= 12 ? 14 : 20;
    statsRow.style.gap = `${gap}px`;

    const maxFont = (availWidth - gap) / Math.max(8, totalDigits) / 0.63;
    const fontSize = Math.max(10.5, Math.min(15, Math.floor(maxFont * 2) / 2));
    scoreEl.style.fontSize = `${fontSize}px`;
    bestEl.style.fontSize = `${fontSize}px`;
  }

  function clampPosition() {
    ui.width = Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, ui.width));
    const boardW = ui.width - 14;
    const boardH = Math.round(boardW * getBoardAspect(ui.mode));
    const estHeight = boardH + 108;
    const maxX = Math.max(0, window.innerWidth - ui.width);
    const maxY = Math.max(0, window.innerHeight - Math.min(estHeight, window.innerHeight - 20));
    ui.x = Math.min(Math.max(0, ui.x), maxX);
    ui.y = Math.min(Math.max(0, ui.y), maxY);
  }

  function applyLayout() {
    const level = getOpacityLevel();
    const borderAlpha = +(0.28 + level.bg * 0.72).toFixed(2);

    panel.style.left = `${Math.round(ui.x)}px`;
    panel.style.top = `${Math.round(ui.y)}px`;
    panel.style.width = `${Math.round(ui.width)}px`;
    panel.style.setProperty("--bg-alpha", String(level.bg));
    panel.style.setProperty("--ui-alpha", String(level.ui));
    panel.style.setProperty("--border-alpha", String(borderAlpha));

    btnOpacity.title = `Şeffaflık ${ui.opacityIdx + 1}/${OPACITY_LEVELS.length} (Arka Plan %${Math.round(level.bg * 100)} · Oyun %${Math.round(level.fg * 100)})`;

    const boardWidth = Math.max(120, Math.round(ui.width - 14));
    const boardHeight = Math.round(boardWidth * getBoardAspect(ui.mode));
    const dpr = window.devicePixelRatio || 1;

    boardCanvas.style.width = `${boardWidth}px`;
    boardCanvas.style.height = `${boardHeight}px`;
    boardCanvas.width = Math.round(boardWidth * dpr);
    boardCanvas.height = Math.round(boardHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    nextCanvas.width = Math.round(46 * dpr);
    nextCanvas.height = Math.round(28 * dpr);
    nextCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    updateScoreTypography();
    render();
    if (ui.mode === "tetris") renderTetrisNext();
  }

  function drawBlock(context, x, y, size, color, alpha = 1) {
    const pad = Math.min(0.55, Math.max(0.3, size * 0.02));
    context.save();
    context.globalAlpha = alpha;
    context.fillStyle = color;
    context.fillRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
    context.restore();
  }

  function drawGrid(w, h, cols, rows, bgAlpha) {
    const cellW = w / cols;
    const cellH = h / rows;
    const gridAlpha = +(0.02 + bgAlpha * 0.025).toFixed(3);
    ctx.strokeStyle = `rgba(255, 255, 255, ${gridAlpha})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let c = 1; c < cols; c++) {
      const x = Math.round(c * cellW) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let r = 1; r < rows; r++) {
      const y = Math.round(r * cellH) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }

  // ==========================================================
  // TETRIS MOTORU
  // ==========================================================
  function getTetrisDir() {
    return tetris.heldDirs.length > 0
      ? tetris.heldDirs[tetris.heldDirs.length - 1].dir
      : 0;
  }

  function refillTetrisBag() {
    const types = Object.keys(SHAPES);
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }
    tetris.bag.push(...types);
  }

  function pullTetrisType() {
    if (tetris.bag.length === 0) refillTetrisBag();
    return tetris.bag.pop();
  }

  function cloneMatrix(m) {
    return m.map((row) => [...row]);
  }

  function rotateCW(matrix) {
    const n = matrix.length;
    const res = Array.from({ length: n }, () => Array(n).fill(0));
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        res[c][n - 1 - r] = matrix[r][c];
      }
    }
    return res;
  }

  function tetrisCollides(matrix, px, py) {
    for (let r = 0; r < matrix.length; r++) {
      for (let c = 0; c < matrix[r].length; c++) {
        if (!matrix[r][c]) continue;
        const nx = px + c;
        const ny = py + r;
        if (nx < 0 || nx >= T_COLS || ny >= T_ROWS) return true;
        if (ny >= 0 && tetris.board[ny][nx]) return true;
      }
    }
    return false;
  }

  function isTetrisGrounded() {
    return tetris.current
      ? tetrisCollides(tetris.current.matrix, tetris.current.x, tetris.current.y + 1)
      : false;
  }

  function refreshTetrisLockDelay(wasGrounded) {
    if (!wasGrounded) return;
    if (tetris.lockResets < MAX_LOCK_RESETS) {
      tetris.lockAcc = 0;
      tetris.lockResets++;
    } else if (!isTetrisGrounded()) {
      tetris.lockAcc = 0;
    }
  }

  function addTetrisScore(pts) {
    tetris.score += pts;
    if (tetris.score > tetris.highScore) {
      tetris.highScore = tetris.score;
      tetris.isNewRecord = true;
      saveHighScore("tetris", tetris.highScore);
    }
    if (ui.mode === "tetris") syncHud();
  }

  function spawnTetrisPiece() {
    const type = tetris.nextType || pullTetrisType();
    tetris.nextType = pullTetrisType();
    const matrix = cloneMatrix(SHAPES[type]);
    const x = Math.floor((T_COLS - matrix[0].length) / 2);
    const y = type === "I" ? -1 : 0;

    tetris.current = { type, matrix, x, y };
    tetris.lowestY = y;
    tetris.lockAcc = 0;
    tetris.lockResets = 0;
    tetris.dropAcc = 0;

    if (ui.mode === "tetris") renderTetrisNext();

    if (tetrisCollides(tetris.current.matrix, tetris.current.x, tetris.current.y)) {
      tetris.isGameOver = true;
      clearAllHeldInputs();
      if (ui.mode === "tetris") updateOverlay();
    }
  }

  function lockTetrisPiece() {
    const cur = tetris.current;
    for (let r = 0; r < cur.matrix.length; r++) {
      for (let c = 0; c < cur.matrix[r].length; c++) {
        if (!cur.matrix[r][c]) continue;
        const ny = cur.y + r;
        const nx = cur.x + c;
        if (ny >= 0 && ny < T_ROWS && nx >= 0 && nx < T_COLS) {
          tetris.board[ny][nx] = cur.type;
        }
      }
    }

    let cleared = 0;
    for (let r = T_ROWS - 1; r >= 0; r--) {
      if (tetris.board[r].every((cell) => cell !== null)) {
        tetris.board.splice(r, 1);
        tetris.board.unshift(Array(T_COLS).fill(null));
        cleared++;
        r++;
      }
    }

    if (cleared > 0) {
      const lineScores = [0, 100, 300, 500, 800];
      addTetrisScore(lineScores[cleared]);
    }

    spawnTetrisPiece();
  }

  function moveTetris(dx, dy) {
    if (!tetris.current || tetris.isPaused || tetris.isGameOver) return false;
    const wasGrounded = dx !== 0 && isTetrisGrounded();
    if (!tetrisCollides(tetris.current.matrix, tetris.current.x + dx, tetris.current.y + dy)) {
      tetris.current.x += dx;
      tetris.current.y += dy;
      if (dy > 0 && tetris.current.y > tetris.lowestY) {
        tetris.lowestY = tetris.current.y;
        tetris.lockAcc = 0;
        tetris.lockResets = 0;
      } else if (dx !== 0) {
        refreshTetrisLockDelay(wasGrounded);
      }
      return true;
    }
    return false;
  }

  function rotateTetris() {
    if (!tetris.current || tetris.isPaused || tetris.isGameOver) return;
    const wasGrounded = isTetrisGrounded();
    const rotated = rotateCW(tetris.current.matrix);
    const kicks = [
      [0, 0],
      [-1, 0],
      [1, 0],
      [-2, 0],
      [2, 0],
      [0, -1]
    ];
    for (const [kx, ky] of kicks) {
      if (!tetrisCollides(rotated, tetris.current.x + kx, tetris.current.y + ky)) {
        tetris.current.matrix = rotated;
        tetris.current.x += kx;
        tetris.current.y += ky;
        refreshTetrisLockDelay(wasGrounded);
        return;
      }
    }
  }

  function hardDropTetris() {
    if (!tetris.current || tetris.isPaused || tetris.isGameOver) return;
    let dist = 0;
    while (!tetrisCollides(tetris.current.matrix, tetris.current.x, tetris.current.y + 1)) {
      tetris.current.y++;
      dist++;
    }
    if (dist > 0) addTetrisScore(dist * 2);
    lockTetrisPiece();
  }

  function getTetrisGhostY() {
    let gy = tetris.current.y;
    while (!tetrisCollides(tetris.current.matrix, tetris.current.x, gy + 1)) {
      gy++;
    }
    return gy;
  }

  function resetTetris() {
    tetris.board = Array.from({ length: T_ROWS }, () => Array(T_COLS).fill(null));
    tetris.bag = [];
    clearAllHeldInputs();
    tetris.score = 0;
    tetris.isPaused = false;
    tetris.isGameOver = false;
    tetris.isNewRecord = false;
    tetris.nextType = pullTetrisType();
    spawnTetrisPiece();
    lastTime = performance.now();
    if (ui.mode === "tetris") {
      syncHud();
      updateOverlay();
      render();
    }
  }

  function updateTetris(dt) {
    if (tetris.isPaused || tetris.isGameOver) return;

    const dir = getTetrisDir();
    if (dir !== 0) {
      if (tetris.dasAcc < DAS_DELAY) {
        tetris.dasAcc += dt;
        if (tetris.dasAcc >= DAS_DELAY) {
          tetris.arrAcc += tetris.dasAcc - DAS_DELAY;
          tetris.dasAcc = DAS_DELAY;
        }
      } else {
        tetris.arrAcc += dt;
      }

      while (tetris.arrAcc >= ARR_INTERVAL) {
        tetris.arrAcc -= ARR_INTERVAL;
        if (!moveTetris(dir, 0)) {
          tetris.arrAcc = 0;
          break;
        }
      }
    }

    if (isTetrisGrounded()) {
      tetris.dropAcc = 0;
      tetris.lockAcc += dt;
      if (tetris.lockAcc >= LOCK_DELAY) {
        lockTetrisPiece();
      }
    } else {
      tetris.lockAcc = 0;
      tetris.dropAcc += dt;
      const soft = tetris.softDropKeys.size > 0;
      const interval = soft
        ? Math.min(SOFT_DROP_INTERVAL, FIXED_DROP_INTERVAL)
        : FIXED_DROP_INTERVAL;

      while (tetris.dropAcc >= interval) {
        tetris.dropAcc -= interval;
        if (moveTetris(0, 1)) {
          if (soft) addTetrisScore(1);
          if (isTetrisGrounded()) {
            tetris.dropAcc = 0;
            break;
          }
        } else {
          tetris.dropAcc = 0;
          break;
        }
      }
    }

    renderTetris();
  }

  function renderTetris() {
    const w = parseFloat(boardCanvas.style.width) || 226;
    const h = parseFloat(boardCanvas.style.height) || 452;
    const cell = w / T_COLS;
    const { bg: bgAlpha, fg: fgAlpha } = getOpacityLevel();

    ctx.clearRect(0, 0, w, h);
    drawGrid(w, h, T_COLS, T_ROWS, bgAlpha);

    for (let r = 0; r < T_ROWS; r++) {
      for (let c = 0; c < T_COLS; c++) {
        if (tetris.board[r][c]) {
          drawBlock(ctx, c * cell, r * cell, cell, COLORS[tetris.board[r][c]], fgAlpha);
        }
      }
    }

    if (!tetris.current) return;

    const gy = getTetrisGhostY();
    const color = COLORS[tetris.current.type];
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    for (let r = 0; r < tetris.current.matrix.length; r++) {
      for (let c = 0; c < tetris.current.matrix[r].length; c++) {
        if (!tetris.current.matrix[r][c]) continue;
        const drawY = gy + r;
        if (drawY < 0) continue;
        const pad = Math.min(0.65, Math.max(0.35, cell * 0.022));
        ctx.save();
        ctx.globalAlpha = 0.42 * fgAlpha;
        ctx.strokeRect(
          (tetris.current.x + c) * cell + pad + 0.5,
          drawY * cell + pad + 0.5,
          cell - pad * 2 - 1,
          cell - pad * 2 - 1
        );
        ctx.restore();
      }
    }

    for (let r = 0; r < tetris.current.matrix.length; r++) {
      for (let c = 0; c < tetris.current.matrix[r].length; c++) {
        if (!tetris.current.matrix[r][c]) continue;
        const drawY = tetris.current.y + r;
        if (drawY < 0) continue;
        drawBlock(ctx, (tetris.current.x + c) * cell, drawY * cell, cell, color, fgAlpha);
      }
    }
  }

  function renderTetrisNext() {
    nextCtx.clearRect(0, 0, 46, 28);
    if (!tetris.nextType) return;

    const { fg: fgAlpha } = getOpacityLevel();
    const m = SHAPES[tetris.nextType];
    let minR = 99, maxR = -1, minC = 99, maxC = -1;
    for (let r = 0; r < m.length; r++) {
      for (let c = 0; c < m[r].length; c++) {
        if (m[r][c]) {
          if (r < minR) minR = r;
          if (r > maxR) maxR = r;
          if (c < minC) minC = c;
          if (c > maxC) maxC = c;
        }
      }
    }

    const cols = maxC - minC + 1;
    const rows = maxR - minR + 1;
    const cell = Math.min(10, Math.floor(42 / cols), Math.floor(26 / rows));
    const offsetX = (46 - cols * cell) / 2;
    const offsetY = (28 - rows * cell) / 2;

    for (let r = minR; r <= maxR; r++) {
      for (let c = minC; c <= maxC; c++) {
        if (m[r][c]) {
          drawBlock(
            nextCtx,
            offsetX + (c - minC) * cell,
            offsetY + (r - minR) * cell,
            cell,
            COLORS[tetris.nextType],
            fgAlpha
          );
        }
      }
    }
  }

  // ==========================================================
  // SNAKE MOTORU
  // ==========================================================
  function spawnSnakeFood() {
    const occupied = new Set(snake.body.map((seg) => `${seg.x},${seg.y}`));
    const empty = [];
    for (let y = 0; y < S_GRID; y++) {
      for (let x = 0; x < S_GRID; x++) {
        if (!occupied.has(`${x},${y}`)) {
          empty.push({ x, y });
        }
      }
    }
    if (empty.length === 0) {
      snake.food = null;
      snake.isWon = true;
      snake.isGameOver = true;
      if (ui.mode === "snake") updateOverlay();
      return;
    }
    snake.food = empty[Math.floor(Math.random() * empty.length)];
  }

  function resetSnake() {
    const mid = Math.floor(S_GRID / 2);
    snake.body = [
      { x: mid, y: mid },
      { x: mid - 1, y: mid },
      { x: mid - 2, y: mid }
    ];
    snake.dir = { x: 1, y: 0 };
    snake.inputQueue = [];
    snake.score = 0;
    snake.isPaused = false;
    snake.isGameOver = false;
    snake.isWon = false;
    snake.isNewRecord = false;
    snake.waitingStart = true;
    snake.stepAcc = 0;
    snake.graceAcc = 0;
    snake.graceActive = false;
    spawnSnakeFood();
    lastTime = performance.now();
    if (ui.mode === "snake") {
      syncHud();
      updateOverlay();
      render();
    }
  }

  function addSnakeScore(pts) {
    snake.score += pts;
    if (snake.score > snake.highScore) {
      snake.highScore = snake.score;
      snake.isNewRecord = true;
      saveHighScore("snake", snake.highScore);
    }
    if (ui.mode === "snake") syncHud();
  }

  function getSnakeCandidateDir() {
    return snake.inputQueue.length > 0 ? snake.inputQueue[0] : snake.dir;
  }

  function checkSnakeCollision(dir) {
    const head = snake.body[0];
    const nx = head.x + dir.x;
    const ny = head.y + dir.y;

    if (nx < 0 || nx >= S_GRID || ny < 0 || ny >= S_GRID) {
      return { fatal: true, nx, ny, willEat: false };
    }

    const willEat = Boolean(snake.food && nx === snake.food.x && ny === snake.food.y);
    const checkLen = willEat ? snake.body.length : snake.body.length - 1;
    for (let i = 0; i < checkLen; i++) {
      if (snake.body[i].x === nx && snake.body[i].y === ny) {
        return { fatal: true, nx, ny, willEat };
      }
    }

    return { fatal: false, nx, ny, willEat };
  }

  function executeSnakeStep(dir, check) {
    snake.dir = { x: dir.x, y: dir.y };
    if (snake.inputQueue.length > 0) {
      snake.inputQueue.shift();
    }

    snake.body.unshift({ x: check.nx, y: check.ny });
    if (check.willEat) {
      addSnakeScore(10);
      spawnSnakeFood();
    } else {
      snake.body.pop();
    }

    if (ui.mode === "snake") {
      snakeLenEl.textContent = snake.body.length;
    }
  }

  function queueSnakeDir(dx, dy) {
    if (snake.isPaused || snake.isGameOver) return;

    if (snake.waitingStart) {
      if (dx === -snake.dir.x && dy === -snake.dir.y) return;
      snake.waitingStart = false;
      snake.dir = { x: dx, y: dy };
      snake.inputQueue = [];
      snake.stepAcc = 0;
      snake.graceAcc = 0;
      snake.graceActive = false;

      const check = checkSnakeCollision(snake.dir);
      if (!check.fatal) {
        executeSnakeStep(snake.dir, check);
      }
      updateOverlay();
      renderSnake();
      return;
    }

    if (snake.graceActive) {
      const isSame = dx === snake.dir.x && dy === snake.dir.y;
      const isReverse = dx === -snake.dir.x && dy === -snake.dir.y;
      if (!isSame && !isReverse) {
        snake.inputQueue = [{ x: dx, y: dy }];
      }
      return;
    }

    const base =
      snake.inputQueue.length > 0
        ? snake.inputQueue[snake.inputQueue.length - 1]
        : snake.dir;
    if (dx === base.x && dy === base.y) return;
    if (dx === -base.x && dy === -base.y) return;
    if (snake.inputQueue.length < 2) {
      snake.inputQueue.push({ x: dx, y: dy });
    }
  }

  function updateSnake(dt) {
    if (snake.waitingStart || snake.isPaused || snake.isGameOver) return;

    if (snake.graceActive) {
      const candDir = getSnakeCandidateDir();
      const check = checkSnakeCollision(candDir);
      if (!check.fatal) {
        executeSnakeStep(candDir, check);
        snake.graceActive = false;
        snake.graceAcc = 0;
        snake.stepAcc = 0;
      } else {
        snake.graceAcc += dt;
        if (snake.graceAcc >= SNAKE_GRACE_MS) {
          snake.graceActive = false;
          snake.isGameOver = true;
          updateOverlay();
        }
      }
      renderSnake();
      return;
    }

    snake.stepAcc += dt;
    while (snake.stepAcc >= SNAKE_STEP_INTERVAL) {
      const candDir = getSnakeCandidateDir();
      const check = checkSnakeCollision(candDir);

      if (check.fatal) {
        snake.stepAcc = SNAKE_STEP_INTERVAL;
        snake.graceActive = true;
        snake.graceAcc = 0;
        break;
      }

      snake.stepAcc -= SNAKE_STEP_INTERVAL;
      executeSnakeStep(candDir, check);
      if (snake.isGameOver) break;
    }

    renderSnake();
  }

  function getSnakeSegmentColor(index, total) {
    if (index === 0) return "#00e676";
    const t = total > 1 ? index / (total - 1) : 0;
    const g = Math.round(224 - t * 34);
    const b = Math.round(118 + t * 56);
    return `rgb(0, ${g}, ${b})`;
  }

  function renderSnake() {
    const w = parseFloat(boardCanvas.style.width) || 226;
    const h = parseFloat(boardCanvas.style.height) || 226;
    const cell = w / S_GRID;
    const { bg: bgAlpha, fg: fgAlpha } = getOpacityLevel();

    ctx.clearRect(0, 0, w, h);
    drawGrid(w, h, S_GRID, S_GRID, bgAlpha);

    if (snake.food) {
      drawBlock(ctx, snake.food.x * cell, snake.food.y * cell, cell, COLORS.Z, fgAlpha);
    }

    const len = snake.body.length;
    for (let i = len - 1; i >= 0; i--) {
      const seg = snake.body[i];
      drawBlock(
        ctx,
        seg.x * cell,
        seg.y * cell,
        cell,
        getSnakeSegmentColor(i, len),
        fgAlpha
      );
    }

    if (len > 0) {
      const head = snake.body[0];
      const hx = head.x * cell;
      const hy = head.y * cell;
      const eye = Math.max(1.8, cell * 0.17);
      let e1x, e1y, e2x, e2y;

      if (snake.dir.x === 1) {
        e1x = hx + cell * 0.66;
        e2x = hx + cell * 0.66;
        e1y = hy + cell * 0.24;
        e2y = hy + cell * 0.60;
      } else if (snake.dir.x === -1) {
        e1x = hx + cell * 0.18;
        e2x = hx + cell * 0.18;
        e1y = hy + cell * 0.24;
        e2y = hy + cell * 0.60;
      } else if (snake.dir.y === -1) {
        e1x = hx + cell * 0.24;
        e2x = hx + cell * 0.60;
        e1y = hy + cell * 0.18;
        e2y = hy + cell * 0.18;
      } else {
        e1x = hx + cell * 0.24;
        e2x = hx + cell * 0.60;
        e1y = hy + cell * 0.66;
        e2y = hy + cell * 0.66;
      }

      ctx.save();
      ctx.globalAlpha = fgAlpha;
      ctx.fillStyle = "#111114";
      ctx.fillRect(e1x, e1y, eye, eye);
      ctx.fillRect(e2x, e2y, eye, eye);
      ctx.restore();
    }
  }

  // ==========================================================
  // BREAKOUT MOTORU (Bölüm Bölüm)
  // ==========================================================
  function getBreakoutDir() {
    return breakout.heldDirs.length > 0
      ? breakout.heldDirs[breakout.heldDirs.length - 1].dir
      : 0;
  }

  function addBreakoutScore(pts) {
    breakout.score += pts;
    if (breakout.score > breakout.highScore) {
      breakout.highScore = breakout.score;
      breakout.isNewRecord = true;
      saveHighScore("breakout", breakout.highScore);
    }
    if (ui.mode === "breakout") syncHud();
  }

  function normalizeBallVelocity() {
    let { vx, vy } = breakout.ball;
    const mag = Math.hypot(vx, vy) || 1;
    vx = (vx / mag) * B_BALL_SPEED;
    vy = (vy / mag) * B_BALL_SPEED;

    // Topun yatayda sonsuza kadar sıkışmasını engelle
    const minVy = B_BALL_SPEED * 0.28;
    if (Math.abs(vy) < minVy) {
      const signY = vy < 0 ? -1 : 1;
      const signX = vx < 0 ? -1 : 1;
      vy = signY * minVy;
      vx = signX * Math.sqrt(Math.max(1, B_BALL_SPEED * B_BALL_SPEED - vy * vy));
    }

    breakout.ball.vx = vx;
    breakout.ball.vy = vy;
  }

  function parkBreakoutBall() {
    breakout.waitingLaunch = true;
    breakout.trail = [];
    breakout.ball.x = breakout.paddleX + B_PADDLE_W / 2;
    breakout.ball.y = B_PADDLE_Y - B_BALL_R - 1;
    breakout.ball.vx = 0;
    breakout.ball.vy = 0;
  }

  function loadBreakoutStage(stageNum) {
    breakout.stage = stageNum;
    const layout = BREAKOUT_STAGES[(stageNum - 1) % BREAKOUT_STAGES.length];
    const colorShift = (stageNum - 1) % B_ROW_COLORS.length;
    breakout.bricks = [];

    for (let r = 0; r < layout.length; r++) {
      const rowColor = B_ROW_COLORS[(r + colorShift) % B_ROW_COLORS.length];
      for (let c = 0; c < layout[r].length; c++) {
        const hp = layout[r][c];
        if (!hp) continue;
        breakout.bricks.push({
          x: B_OFFSET_X + c * (B_BRICK_W + B_BRICK_GAP),
          y: B_OFFSET_Y + r * (B_BRICK_H + B_BRICK_GAP),
          w: B_BRICK_W,
          h: B_BRICK_H,
          hp,
          maxHp: hp,
          color: rowColor
        });
      }
    }

    breakout.paddleX = (B_W - B_PADDLE_W) / 2;
    parkBreakoutBall();
    if (ui.mode === "breakout") {
      syncHud();
      updateOverlay();
    }
  }

  function launchBreakoutBall() {
    if (!breakout.waitingLaunch || breakout.isPaused || breakout.isGameOver) return;
    breakout.waitingLaunch = false;
    const dir = getBreakoutDir();
    // Hareket yönüne hafif açılı, nötrse rastgele sağ/sol hafif açılı fırlat
    const angle =
      dir !== 0
        ? dir * 0.42
        : (Math.random() < 0.5 ? -1 : 1) * (0.28 + Math.random() * 0.16);
    breakout.ball.vx = Math.sin(angle) * B_BALL_SPEED;
    breakout.ball.vy = -Math.cos(angle) * B_BALL_SPEED;
    normalizeBallVelocity();
    updateOverlay();
  }

  function resetBreakout() {
    breakout.heldDirs = [];
    breakout.score = 0;
    breakout.lives = B_MAX_LIVES;
    breakout.isPaused = false;
    breakout.isGameOver = false;
    breakout.isNewRecord = false;
    loadBreakoutStage(1);
    lastTime = performance.now();
    if (ui.mode === "breakout") {
      syncHud();
      updateOverlay();
      render();
    }
  }

  function updateBreakout(dt) {
    if (breakout.isPaused || breakout.isGameOver) return;

    const dtSec = dt / 1000;
    const dir = getBreakoutDir();

    // Çubuk hareketi (top beklerken de konumlanabilirsin)
    if (dir !== 0) {
      breakout.paddleX += dir * B_PADDLE_SPEED * dtSec;
      breakout.paddleX = Math.max(4, Math.min(B_W - B_PADDLE_W - 4, breakout.paddleX));
    }

    if (breakout.waitingLaunch) {
      breakout.ball.x = breakout.paddleX + B_PADDLE_W / 2;
      breakout.ball.y = B_PADDLE_Y - B_BALL_R - 1;
      renderBreakout();
      return;
    }

    // Kısa hareket izi
    breakout.trail.push({ x: breakout.ball.x, y: breakout.ball.y });
    if (breakout.trail.length > 4) breakout.trail.shift();

    // Tünelleme önleyen alt adımlı (sub-stepped) fizik
    const dist = Math.hypot(breakout.ball.vx, breakout.ball.vy) * dtSec;
    const steps = Math.max(1, Math.ceil(dist / 2.2));
    const stepDt = dtSec / steps;

    for (let s = 0; s < steps; s++) {
      const b = breakout.ball;
      b.x += b.vx * stepDt;
      b.y += b.vy * stepDt;

      // Sol ve sağ duvarlar
      if (b.x - B_BALL_R <= 0) {
        b.x = B_BALL_R;
        b.vx = Math.abs(b.vx);
      } else if (b.x + B_BALL_R >= B_W) {
        b.x = B_W - B_BALL_R;
        b.vx = -Math.abs(b.vx);
      }

      // Üst duvar
      if (b.y - B_BALL_R <= 0) {
        b.y = B_BALL_R;
        b.vy = Math.abs(b.vy);
      }

      // Çubuk (Paddle) çarpışması — yalnızca top aşağı inerken
      if (
        b.vy > 0 &&
        b.y + B_BALL_R >= B_PADDLE_Y &&
        b.y - B_BALL_R <= B_PADDLE_Y + B_PADDLE_H &&
        b.x + B_BALL_R >= breakout.paddleX &&
        b.x - B_BALL_R <= breakout.paddleX + B_PADDLE_W
      ) {
        b.y = B_PADDLE_Y - B_BALL_R - 0.1;
        const center = breakout.paddleX + B_PADDLE_W / 2;
        const rel = Math.max(-1, Math.min(1, (b.x - center) / (B_PADDLE_W / 2)));
        const maxAngle = (60 * Math.PI) / 180;
        const bounceAngle = rel * maxAngle;
        b.vx = Math.sin(bounceAngle) * B_BALL_SPEED;
        b.vy = -Math.cos(bounceAngle) * B_BALL_SPEED;
        normalizeBallVelocity();
        continue;
      }

      // Tuğla çarpışması (her alt adımda en yakın tek çarpışma çözülür)
      let hitIdx = -1;
      let bestDistSq = Infinity;
      let hitClosestX = 0;
      let hitClosestY = 0;

      for (let i = 0; i < breakout.bricks.length; i++) {
        const br = breakout.bricks[i];
        const cx = Math.max(br.x, Math.min(b.x, br.x + br.w));
        const cy = Math.max(br.y, Math.min(b.y, br.y + br.h));
        const dx = b.x - cx;
        const dy = b.y - cy;
        const dSq = dx * dx + dy * dy;
        if (dSq <= B_BALL_R * B_BALL_R && dSq < bestDistSq) {
          bestDistSq = dSq;
          hitIdx = i;
          hitClosestX = cx;
          hitClosestY = cy;
        }
      }

      if (hitIdx !== -1) {
        const br = breakout.bricks[hitIdx];
        const dx = b.x - hitClosestX;
        const dy = b.y - hitClosestY;

        if (Math.abs(dx) > Math.abs(dy)) {
          b.vx = dx >= 0 ? Math.abs(b.vx) : -Math.abs(b.vx);
          b.x = dx >= 0 ? br.x + br.w + B_BALL_R + 0.1 : br.x - B_BALL_R - 0.1;
        } else {
          b.vy = dy >= 0 ? Math.abs(b.vy) : -Math.abs(b.vy);
          b.y = dy >= 0 ? br.y + br.h + B_BALL_R + 0.1 : br.y - B_BALL_R - 0.1;
        }

        normalizeBallVelocity();
        br.hp -= 1;

        if (br.hp <= 0) {
          breakout.bricks.splice(hitIdx, 1);
          addBreakoutScore(br.maxHp === 2 ? 25 : 15);
        } else {
          addBreakoutScore(10);
        }

        // Tüm tuğlalar bittiyse sonraki bölüme geç
        if (breakout.bricks.length === 0) {
          addBreakoutScore(100);
          loadBreakoutStage(breakout.stage + 1);
          break;
        }
      }

      // Top aşağı düştüyse can kaybı
      if (b.y - B_BALL_R > B_H) {
        breakout.lives -= 1;
        if (breakout.lives <= 0) {
          breakout.lives = 0;
          breakout.isGameOver = true;
          breakout.heldDirs = [];
          syncHud();
          updateOverlay();
        } else {
          parkBreakoutBall();
          syncHud();
          updateOverlay();
        }
        break;
      }
    }

    renderBreakout();
  }

  function renderBreakout() {
    const w = parseFloat(boardCanvas.style.width) || 226;
    const h = parseFloat(boardCanvas.style.height) || Math.round(226 * B_ASPECT);
    const sx = w / B_W;
    const sy = h / B_H;
    const { bg: bgAlpha, fg: fgAlpha } = getOpacityLevel();

    ctx.clearRect(0, 0, w, h);
    drawGrid(w, h, 8, 10, bgAlpha);

    // Tuğlalar
    for (let i = 0; i < breakout.bricks.length; i++) {
      const br = breakout.bricks[i];
      const rx = br.x * sx;
      const ry = br.y * sy;
      const rw = br.w * sx;
      const rh = br.h * sy;

      ctx.save();
      ctx.globalAlpha = fgAlpha;
      ctx.fillStyle = br.color;
      ctx.fillRect(rx, ry, rw, rh);

      // 2 vuruşlu dayanıklı tuğla göstergesi (minimal iç vurgu)
      if (br.hp >= 2) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
        ctx.lineWidth = Math.max(1, sx * 1.1);
        const inset = Math.max(1.5, sx * 1.8);
        ctx.strokeRect(
          rx + inset,
          ry + inset,
          Math.max(1, rw - inset * 2),
          Math.max(1, rh - inset * 2)
        );
      }
      ctx.restore();
    }

    // Çubuk (Paddle)
    const px = breakout.paddleX * sx;
    const py = B_PADDLE_Y * sy;
    const pw = B_PADDLE_W * sx;
    const ph = B_PADDLE_H * sy;
    const capW = Math.max(3, pw * 0.14);

    ctx.save();
    ctx.globalAlpha = fgAlpha;
    ctx.fillStyle = "#e4e4e7";
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = COLORS.I;
    ctx.fillRect(px, py, capW, ph);
    ctx.fillRect(px + pw - capW, py, capW, ph);
    ctx.restore();

    // Topun kısa hareket izi
    for (let i = 0; i < breakout.trail.length; i++) {
      const pt = breakout.trail[i];
      const ratio = (i + 1) / (breakout.trail.length + 1);
      ctx.save();
      ctx.globalAlpha = fgAlpha * ratio * 0.28;
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(pt.x * sx, pt.y * sy, B_BALL_R * sx * (0.65 + ratio * 0.25), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Top
    ctx.save();
    ctx.globalAlpha = fgAlpha;
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(breakout.ball.x * sx, breakout.ball.y * sy, B_BALL_R * sx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function render() {
    if (ui.mode === "tetris") {
      renderTetris();
    } else if (ui.mode === "snake") {
      renderSnake();
    } else {
      renderBreakout();
    }
  }

  // ==========================================================
  // DURUM KATMANI, ODAK VE MOD GEÇİŞİ
  // ==========================================================
  function updateOverlay() {
    const game = getActiveGame();
    const waiting = !game.isGameOver && isGameWaitingToStart(ui.mode);

    btnPause.textContent = game.isPaused ? "▶" : "⏸";

    if (waiting && isFocused && !game.isPaused) {
      startHint.textContent =
        ui.mode === "snake"
          ? "Yön tuşuyla başla"
          : `Bölüm ${breakout.stage} · Space ile bırak`;
      startHint.classList.remove("hidden");
    } else {
      startHint.classList.add("hidden");
    }

    if (game.isGameOver) {
      overlayTitle.textContent =
        ui.mode === "snake" && snake.isWon ? "TAMAMLANDI" : "OYUN BİTTİ";
      overlaySub.textContent = `Skor: ${game.score} · Yeniden için tıkla`;
      recordBadge.classList.toggle("hidden", !game.isNewRecord);
      statusOverlay.classList.remove("hidden");
    } else if (game.isPaused) {
      overlayTitle.textContent = "DURAKLATILDI";
      overlaySub.textContent = isFocused
        ? "Devam için P veya tıkla"
        : "Oynamak için pencereye tıkla";
      recordBadge.classList.add("hidden");
      statusOverlay.classList.remove("hidden");
    } else if (!isFocused && waiting) {
      overlayTitle.textContent = ui.mode === "snake" ? "SNAKE" : "BREAKOUT";
      overlaySub.textContent = "Oynamak için pencereye tıkla";
      recordBadge.classList.add("hidden");
      statusOverlay.classList.remove("hidden");
    } else {
      statusOverlay.classList.add("hidden");
    }
  }

  function setFocus(state) {
    isFocused = state;
    panel.classList.toggle("focused", state);
    if (!state) {
      clearAllHeldInputs();
      const game = getActiveGame();
      if (!game.isGameOver && !game.isPaused && !isGameWaitingToStart(ui.mode)) {
        game.isPaused = true;
      }
    }
    updateOverlay();
  }

  function switchMode(newMode) {
    if (ui.mode === newMode) return;
    clearAllHeldInputs();

    const prev = getActiveGame();
    if (!prev.isGameOver && !prev.isPaused && !isGameWaitingToStart(ui.mode)) {
      prev.isPaused = true;
    }

    ui.mode = newMode;
    saveSettings();
    syncModeUI();
    clampPosition();
    applyLayout();
    setFocus(true);
    lastTime = performance.now();
  }

  function resetActiveGame() {
    if (ui.mode === "tetris") {
      resetTetris();
    } else if (ui.mode === "snake") {
      resetSnake();
    } else {
      resetBreakout();
    }
  }

  function togglePauseActive() {
    const game = getActiveGame();
    if (game.isGameOver || isGameWaitingToStart(ui.mode)) return;

    game.isPaused = !game.isPaused;
    if (game.isPaused) {
      clearAllHeldInputs();
    } else {
      lastTime = performance.now();
    }
    updateOverlay();
  }

  // --- Ana Döngü ---
  function loop(now) {
    if (!isVisible) {
      rafId = null;
      return;
    }

    const dt = Math.min(100, now - lastTime);
    lastTime = now;

    if (ui.mode === "tetris") {
      updateTetris(dt);
    } else if (ui.mode === "snake") {
      updateSnake(dt);
    } else {
      updateBreakout(dt);
    }

    rafId = requestAnimationFrame(loop);
  }

  function startLoop() {
    if (rafId === null) {
      lastTime = performance.now();
      rafId = requestAnimationFrame(loop);
    }
  }

  // --- Sürükleme (Drag) ---
  let dragState = null;
  dragBar.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button")) return;
    setFocus(true);
    dragBar.setPointerCapture(e.pointerId);
    dragState = {
      startX: e.clientX,
      startY: e.clientY,
      origX: ui.x,
      origY: ui.y
    };
  });

  dragBar.addEventListener("pointermove", (e) => {
    if (!dragState) return;
    ui.x = dragState.origX + (e.clientX - dragState.startX);
    ui.y = dragState.origY + (e.clientY - dragState.startY);
    clampPosition();
    panel.style.left = `${Math.round(ui.x)}px`;
    panel.style.top = `${Math.round(ui.y)}px`;
  });

  dragBar.addEventListener("pointerup", (e) => {
    if (!dragState) return;
    dragBar.releasePointerCapture(e.pointerId);
    dragState = null;
    saveSettings();
  });

  // --- Boyutlandırma (Resize) ---
  let resizeState = null;
  resizeHandle.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    setFocus(true);
    resizeHandle.setPointerCapture(e.pointerId);
    resizeState = {
      startX: e.clientX,
      startY: e.clientY,
      origWidth: ui.width
    };
  });

  resizeHandle.addEventListener("pointermove", (e) => {
    if (!resizeState) return;
    const dx = e.clientX - resizeState.startX;
    const dy = e.clientY - resizeState.startY;
    const aspect = getBoardAspect(ui.mode);
    const delta = Math.max(dx, dy / aspect);
    ui.width = resizeState.origWidth + delta;
    clampPosition();
    applyLayout();
  });

  resizeHandle.addEventListener("pointerup", (e) => {
    if (!resizeState) return;
    resizeHandle.releasePointerCapture(e.pointerId);
    resizeState = null;
    saveSettings();
  });

  // --- Butonlar ve Tıklama ---
  panel.addEventListener("pointerdown", () => {
    if (!isFocused) setFocus(true);
  });

  boardCanvas.addEventListener("click", () => {
    if (ui.mode === "breakout" && breakout.waitingLaunch && !breakout.isPaused && !breakout.isGameOver) {
      launchBreakoutBall();
    }
  });

  tabTetris.addEventListener("click", () => switchMode("tetris"));
  tabSnake.addEventListener("click", () => switchMode("snake"));
  tabBreakout.addEventListener("click", () => switchMode("breakout"));

  statusOverlay.addEventListener("click", () => {
    setFocus(true);
    const game = getActiveGame();
    if (game.isGameOver) {
      resetActiveGame();
    } else if (game.isPaused) {
      game.isPaused = false;
      lastTime = performance.now();
      updateOverlay();
    }
  });

  btnOpacity.addEventListener("click", () => {
    ui.opacityIdx = (ui.opacityIdx + 1) % OPACITY_LEVELS.length;
    applyLayout();
    saveSettings();
  });

  btnPause.addEventListener("click", () => {
    togglePauseActive();
  });

  btnRestart.addEventListener("click", () => {
    setFocus(true);
    resetActiveGame();
  });

  btnClose.addEventListener("click", () => {
    toggleVisibility(false);
  });

  // Dışarı tıklayınca klavye kontrolünü siteye geri bırak
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!isVisible) return;
      const clickedInside = e.composedPath().includes(host);
      if (!clickedInside && isFocused) {
        setFocus(false);
      }
    },
    true
  );

  // --- Klavye Kontrolleri ---
  const GAME_KEYS = new Set([
    "ArrowLeft",
    "ArrowRight",
    "ArrowDown",
    "ArrowUp",
    "Space",
    "KeyA",
    "KeyD",
    "KeyS",
    "KeyW",
    "KeyP",
    "KeyR"
  ]);

  window.addEventListener(
    "keydown",
    (e) => {
      if (!isVisible || !isFocused) return;
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      if (!GAME_KEYS.has(e.code)) return;

      e.preventDefault();
      e.stopImmediatePropagation();

      if (e.repeat) return;

      const game = getActiveGame();

      if (e.code === "KeyP") {
        togglePauseActive();
        return;
      }

      if (e.code === "KeyR" && game.isGameOver) {
        resetActiveGame();
        return;
      }

      if (game.isPaused || game.isGameOver) {
        if (e.code === "Space") {
          if (game.isGameOver) {
            resetActiveGame();
          } else {
            game.isPaused = false;
            lastTime = performance.now();
            updateOverlay();
          }
        }
        return;
      }

      if (ui.mode === "tetris") {
        switch (e.code) {
          case "ArrowLeft":
          case "KeyA":
            if (!tetris.heldDirs.some((item) => item.code === e.code)) {
              tetris.heldDirs.push({ code: e.code, dir: -1 });
              tetris.dasAcc = 0;
              tetris.arrAcc = 0;
              moveTetris(-1, 0);
            }
            break;
          case "ArrowRight":
          case "KeyD":
            if (!tetris.heldDirs.some((item) => item.code === e.code)) {
              tetris.heldDirs.push({ code: e.code, dir: 1 });
              tetris.dasAcc = 0;
              tetris.arrAcc = 0;
              moveTetris(1, 0);
            }
            break;
          case "ArrowDown":
          case "KeyS":
            if (!tetris.softDropKeys.has(e.code)) {
              tetris.softDropKeys.add(e.code);
              if (moveTetris(0, 1)) {
                addTetrisScore(1);
                tetris.dropAcc = 0;
              }
            }
            break;
          case "ArrowUp":
          case "KeyW":
            rotateTetris();
            break;
          case "Space":
            hardDropTetris();
            break;
        }
        renderTetris();
      } else if (ui.mode === "snake") {
        switch (e.code) {
          case "ArrowLeft":
          case "KeyA":
            queueSnakeDir(-1, 0);
            break;
          case "ArrowRight":
          case "KeyD":
            queueSnakeDir(1, 0);
            break;
          case "ArrowUp":
          case "KeyW":
            queueSnakeDir(0, -1);
            break;
          case "ArrowDown":
          case "KeyS":
            queueSnakeDir(0, 1);
            break;
        }
      } else {
        switch (e.code) {
          case "ArrowLeft":
          case "KeyA":
            if (!breakout.heldDirs.some((item) => item.code === e.code)) {
              breakout.heldDirs.push({ code: e.code, dir: -1 });
            }
            break;
          case "ArrowRight":
          case "KeyD":
            if (!breakout.heldDirs.some((item) => item.code === e.code)) {
              breakout.heldDirs.push({ code: e.code, dir: 1 });
            }
            break;
          case "Space":
          case "ArrowUp":
          case "KeyW":
            launchBreakoutBall();
            break;
        }
      }
    },
    true
  );

  window.addEventListener(
    "keyup",
    (e) => {
      if (e.code === "ArrowDown" || e.code === "KeyS") {
        tetris.softDropKeys.delete(e.code);
      }

      const prevTetrisDir = getTetrisDir();
      const tIdx = tetris.heldDirs.findIndex((item) => item.code === e.code);
      if (tIdx !== -1) {
        tetris.heldDirs.splice(tIdx, 1);
        const nextDir = getTetrisDir();
        if (nextDir === 0) {
          tetris.dasAcc = 0;
          tetris.arrAcc = 0;
        } else if (nextDir !== prevTetrisDir) {
          tetris.dasAcc = 0;
          tetris.arrAcc = 0;
          if (
            isVisible &&
            isFocused &&
            ui.mode === "tetris" &&
            !tetris.isPaused &&
            !tetris.isGameOver
          ) {
            moveTetris(nextDir, 0);
            renderTetris();
          }
        }
      }

      const bIdx = breakout.heldDirs.findIndex((item) => item.code === e.code);
      if (bIdx !== -1) {
        breakout.heldDirs.splice(bIdx, 1);
      }

      if (isVisible && isFocused && !e.altKey && !e.ctrlKey && !e.metaKey && GAME_KEYS.has(e.code)) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener("blur", () => {
    clearAllHeldInputs();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      clearAllHeldInputs();
    }
  });

  // Tam ekran geçişlerinde (örn. YouTube fullscreen) üstte kal
  function attachToContainer() {
    const target = document.fullscreenElement || document.documentElement;
    if (host.parentNode !== target) {
      target.appendChild(host);
    }
  }

  document.addEventListener("fullscreenchange", () => {
    if (isVisible) {
      attachToContainer();
      clampPosition();
      applyLayout();
    }
  });

  window.addEventListener("resize", () => {
    if (isVisible) {
      clampPosition();
      applyLayout();
    }
  });

  // Aç / Kapat Fonksiyonu
  function toggleVisibility(force) {
    isVisible = typeof force === "boolean" ? force : !isVisible;
    if (isVisible) {
      attachToContainer();
      host.style.display = "block";
      clampPosition();
      applyLayout();
      setFocus(true);
      startLoop();
    } else {
      const game = getActiveGame();
      if (!game.isGameOver && !isGameWaitingToStart(ui.mode)) {
        game.isPaused = true;
      }
      isFocused = false;
      clearAllHeldInputs();
      host.style.display = "none";
      updateOverlay();
    }
  }

  window.__miniTetrisToggle = () => toggleVisibility();

  // Başlat
  attachToContainer();
  resetTetris();
  resetSnake();
  resetBreakout();
  loadStoredData();
  startLoop();
})();