const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const RPC = require('discord-rpc');
const { WebSocketServer } = require('ws');
require('dotenv').config();

const CLIENT_ID = process.env.DISCORD_CLIENT_ID || '1547222429691019314';
const PORT = Number(process.env.PORT || 3020);
const CONTROL_PORT = Number(process.env.CONTROL_PORT || 3021);
const DRY_RUN = process.env.DRY_RUN === '1';
const appDirectory = __dirname;

function loadI18n() {
  let language = 'en';
  try {
    const configPath = path.join(appDirectory, 'config.json');
    if (fs.existsSync(configPath)) {
      const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
      if (config.language) language = config.language;
    }
  } catch (error) {
    console.warn('Could not read config.json. Using English.', error.message);
  }

  for (const candidate of [language, 'en']) {
    try {
      return JSON.parse(fs.readFileSync(path.join(appDirectory, 'locales', `${candidate}.json`), 'utf8'));
    } catch {}
  }

  return {
    idleTitle: 'Idle on Chess.com', idleState: 'Waiting for a match...',
    playingVsBot: 'Playing vs Bot', playingAs: 'Playing as',
    yourTurn: 'Your turn to move', opponentTurn: "Opponent's turn",
    finished: 'Finished', watchGame: 'Watch Game', gameOver: 'Game Over',
    white: 'White', black: 'Black'
  };
}

const i18n = loadI18n();
let isRpcReady = DRY_RUN;
let rpc;
if (DRY_RUN) {
  rpc = {
    on() {},
    login: async () => {},
    setActivity(activity) { console.log('[DRY_RUN] Activity:', JSON.stringify(activity)); return Promise.resolve(); },
    clearActivity() { console.log('[DRY_RUN] Activity cleared'); return Promise.resolve(); },
    destroy: async () => {}
  };
  console.log('Discord RPC dry-run enabled. No Discord connection will be made.');
} else {
  rpc = new RPC.Client({ transport: 'ipc' });
  rpc.on('ready', () => {
    console.log('Connected to Discord RPC.');
    isRpcReady = true;
  });
  rpc.login({ clientId: CLIENT_ID }).catch((error) => {
    console.error('Discord RPC login failed. Start the Discord desktop app and check the client ID.', error.message);
  });
}

let matchStartTime = null;
let gameOverResetTimer = null;
let lastDiagnostic = '';
let activityPaused = false;
let latestGameState = { type: 'idle' };
function setIdleActivity() {
  if (!isRpcReady || activityPaused) return;
  matchStartTime = null;
  rpc.setActivity({
    details: i18n.idleTitle,
    state: i18n.idleState,
    largeImageKey: 'logo',
    largeImageText: 'Chess.com',
    instance: false
  }).catch(() => {});
}

function applyGameState(game) {
  if (game.type === 'idle') {
    matchStartTime = null;
    if (gameOverResetTimer) clearTimeout(gameOverResetTimer);
    gameOverResetTimer = null;
    setIdleActivity();
    return;
  }
  if (activityPaused || !isRpcReady) return;

  if (game.isGameOver) {
    matchStartTime = null;
    const activity = {
      details: `${i18n.finished}: ${game.opponent || 'Chess.com'}`,
      state: game.gameResult || i18n.gameOver,
      largeImageKey: 'logo',
      largeImageText: 'Chess.com',
      smallImageKey: game.opponentAvatar?.startsWith('http') ? game.opponentAvatar : undefined,
      smallImageText: game.opponent ? `Opponent: ${game.opponent}` : undefined,
      instance: false
    };
    rpc.setActivity(activity).catch((error) => console.error('Could not update Discord activity:', error.message));
    if (gameOverResetTimer) clearTimeout(gameOverResetTimer);
    gameOverResetTimer = setTimeout(() => {
      console.log('Match ended. Returning Discord activity to idle.');
      setIdleActivity();
      gameOverResetTimer = null;
    }, 15000);
    return;
  }

  if (gameOverResetTimer) {
    clearTimeout(gameOverResetTimer);
    gameOverResetTimer = null;
  }
  if (!matchStartTime) matchStartTime = Date.now();

  const opponentName = game.opponent || 'Opponent';
  const ratingText = game.myRating ? ` • ${game.myRating} Elo` : '';
  const details = game.isBot
    ? `${i18n.playingVsBot} (${opponentName})${ratingText}`
    : `${game.mode || i18n.liveMatch || 'Live Chess'}${ratingText} vs ${opponentName}`;
  const color = game.color === 'Black' ? (i18n.black || 'Black') : (i18n.white || 'White');
  const turn = game.isMyTurn ? i18n.yourTurn : i18n.opponentTurn;
  const activity = {
    details,
    state: `${turn}${game.myTime ? ` [${game.myTime}]` : ''} • ${i18n.playingAs} ${color}`,
    startTimestamp: matchStartTime,
    largeImageKey: 'logo',
    largeImageText: 'Chess.com',
    instance: false
  };
  if (game.opponentAvatar?.startsWith('http')) {
    activity.smallImageKey = game.opponentAvatar;
    activity.smallImageText = `Opponent: ${game.opponent || ''}`;
  }
  if (game.gameUrl?.includes('/game/live/')) {
    activity.buttons = [{ label: i18n.watchGame, url: game.gameUrl }];
  }
  rpc.setActivity(activity).catch((error) => console.error('Could not update Discord activity:', error.message));
}

const server = new WebSocketServer({ host: '127.0.0.1', port: PORT, maxPayload: 64 * 1024 });
server.on('listening', () => console.log(`Chess.com bridge listening on 127.0.0.1:${PORT}`));
server.on('error', (error) => console.error('WebSocket server error:', error.message));

server.on('connection', (ws) => {
  console.log('Browser extension connected.');
  setIdleActivity();
  ws.on('message', (data) => {
    try {
      const game = JSON.parse(data.toString());
      const diagnostic = game.type === 'idle'
        ? 'No active Chess.com game detected.'
        : `Detected ${game.mode || 'game'}${game.myRating ? `, rating ${game.myRating}` : ', rating unavailable'}.`;
      if (diagnostic !== lastDiagnostic) {
        console.log(`[extension] ${diagnostic}`);
        lastDiagnostic = diagnostic;
      }
      latestGameState = game;
      applyGameState(game);
    } catch (error) {
      console.error('Ignoring invalid game-state message:', error.message);
    }
  });

  ws.on('close', () => {
    console.log('Browser extension disconnected.');
    latestGameState = { type: 'idle' };
    matchStartTime = null;
    if (gameOverResetTimer) clearTimeout(gameOverResetTimer);
    gameOverResetTimer = null;
    if (isRpcReady) rpc.clearActivity().catch(() => {});
  });
});

const controlServer = http.createServer((request, response) => {
  response.setHeader('Cache-Control', 'no-store');
  if (request.method === 'GET' && request.url === '/status') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ running: true, paused: activityPaused }));
    return;
  }
  if (request.method === 'POST' && request.url === '/pause') {
    activityPaused = true;
    matchStartTime = null;
    if (gameOverResetTimer) clearTimeout(gameOverResetTimer);
    gameOverResetTimer = null;
    if (isRpcReady) rpc.clearActivity().catch(() => {});
    console.log('Discord activity paused from the system tray.');
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ running: true, paused: true }));
    return;
  }
  if (request.method === 'POST' && request.url === '/resume') {
    activityPaused = false;
    console.log('Discord activity resumed from the system tray.');
    applyGameState(latestGameState);
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ running: true, paused: false }));
    return;
  }
  if (request.method === 'POST' && request.url === '/shutdown') {
    response.writeHead(202, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ stopping: true }));
    setTimeout(shutdown, 100);
    return;
  }
  response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ error: 'Not found' }));
});

controlServer.on('listening', () => console.log(`Tray control listening on 127.0.0.1:${CONTROL_PORT}`));
controlServer.on('error', (error) => console.error('Tray control server error:', error.message));
controlServer.listen(CONTROL_PORT, '127.0.0.1');

async function shutdown() {
  console.log('Stopping Chess.com bridge...');
  if (gameOverResetTimer) clearTimeout(gameOverResetTimer);
  server.close();
  controlServer.close();
  if (!DRY_RUN) await rpc.destroy().catch(() => {});
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
