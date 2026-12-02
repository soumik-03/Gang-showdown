const { spawn } = require('child_process');
const http = require('http');
const fs = require('fs');
const path = require('path');

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const userDataDir = path.join(__dirname, '..', '.tmp_chrome_profile');
const targetUrl = process.argv[2] || ('file:///' + path.join(__dirname, '..', 'index.html').replace(/\\/g, '/'));
const port = 9333;

async function run() {
  console.log('Starting headless Chrome...');
  const chrome = spawn(chromePath, [
    '--headless=new',
    '--disable-gpu',
    '--allow-file-access-from-files',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    '--window-size=1280,720',
    targetUrl
  ]);

  chrome.on('error', err => console.error('Chrome spawn error:', err));

  // Wait for remote debugging port to become ready
  let wsUrl = null;
  for (let i = 0; i < 20; i++) {
    await new Promise(r => setTimeout(r, 500));
    try {
      const res = await new Promise((resolve, reject) => {
        http.get(`http://127.0.0.1:${port}/json/list`, res => {
          let data = '';
          res.on('data', chunk => data += chunk);
          res.on('end', () => resolve(data));
        }).on('error', reject);
      });
      const list = JSON.parse(res);
      if (list && list[0] && list[0].webSocketDebuggerUrl) {
        wsUrl = list[0].webSocketDebuggerUrl;
        break;
      }
    } catch (e) {}
  }

  if (!wsUrl) {
    console.error('Failed to get CDP WebSocket URL');
    chrome.kill();
    process.exit(1);
  }

  console.log('Connected to CDP at:', wsUrl);
  const ws = new WebSocket(wsUrl);

  let msgId = 1;
  const pending = new Map();

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = msgId++;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params }));
    });
  }

  const consoleLogs = [];
  const errors = [];

  ws.onmessage = event => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(msg.error);
      else resolve(msg.result);
    } else if (msg.method === 'Runtime.consoleAPICalled') {
      const text = msg.params.args.map(a => a.value || JSON.stringify(a)).join(' ');
      consoleLogs.push(`[${msg.params.type}] ${text}`);
      if (msg.params.type === 'error') errors.push(text);
    } else if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(msg.params.exceptionDetails.text + ' ' + (msg.params.exceptionDetails.exception?.description || ''));
    }
  };

  await new Promise(r => ws.onopen = r);
  console.log('WebSocket connection opened');

  await send('Runtime.enable');
  await send('Page.enable');

  // Helper to evaluate in page
  async function evalInPage(expr) {
    const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception?.description || ''));
    }
    return res.result?.value;
  }

  // Wait for gameInstance
  console.log('Waiting for gameInstance initialization...');
  let ready = false;
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 300));
    ready = await evalInPage('!!(window.gameInstance && window.gameInstance.scene3D)');
    if (ready) break;
  }
  if (!ready) {
    console.error('gameInstance failed to initialize');
    cleanup();
    process.exit(1);
  }

  console.log('Game initialized! Starting match...');
  // Start a match: Select Goku (P1) and Itachi (P2)
  await evalInPage(`
    window.gameInstance.p1Character = window.getCharacterById('goku');
    window.gameInstance.p2Character = window.getCharacterById('itachi');
    window.gameInstance.startFight();
  `);

  await new Promise(r => setTimeout(r, 600));

  // Check state is FIGHT
  const state = await evalInPage('window.gameInstance.state');
  console.log('Match state:', state);

  // Give P1 100 super meter and trigger super
  console.log('Giving P1 100 super meter and triggering Super...');
  await evalInPage(`
    window.gameInstance.p1.superMeter = 100;
    window.gameInstance.p1.triggerSuper();
  `);

  // Wait 250ms for charge closeup to establish
  await new Promise(r => setTimeout(r, 250));

  // Check cinematic state
  const cinematicStatus = await evalInPage(`
    ({
      superActive: window.gameInstance.superCinematic.active,
      managerActive: !!window.gameInstance.superManager.active,
      cameraZ: window.gameInstance.scene3D.camera.position.z,
      targetCameraZ: window.gameInstance.scene3D.targetCameraPos.z,
      targetCameraY: window.gameInstance.scene3D.targetCameraPos.y,
      targetCameraX: window.gameInstance.scene3D.targetCameraPos.x,
      targetLookAtY: window.gameInstance.scene3D.targetLookAt.y,
      p1X: window.gameInstance.p1.pos.x,
      p2X: window.gameInstance.p2.pos.x,
      p2VelX: window.gameInstance.p2.vel.x,
      p2IsBlocking: window.gameInstance.p2.isBlocking,
      p2State: window.gameInstance.p2.state,
      barsVisible: !document.getElementById('cinematicBars').classList.contains('hidden'),
      barsActive: document.getElementById('cinematicBars').classList.contains('active'),
      bannerVisible: !document.getElementById('superBanner').classList.contains('hidden')
    })
  `);

  console.log('Cinematic Status in Browser:', JSON.stringify(cinematicStatus, null, 2));

  // Capture screenshot of the dramatic close-up
  const screenshot = await send('Page.captureScreenshot', { format: 'png' });
  const shotPath = path.join(__dirname, '..', 'screenshot_ultimate_closeup.png');
  fs.writeFileSync(shotPath, Buffer.from(screenshot.data, 'base64'));
  console.log(`Saved dramatic close-up screenshot to: ${shotPath}`);

  // Test defender attempting to move during super
  await evalInPage(`
    window.inputController.p2.left = true;
    window.inputController.p2.punch = true;
    window.gameInstance.update();
  `);

  const defenderAfterInput = await evalInPage(`
    ({
      p2VelX: window.gameInstance.p2.vel.x,
      p2State: window.gameInstance.p2.state,
      p2PunchInput: window.inputController.p2.punch
    })
  `);
  console.log('Defender after attempted input during super:', JSON.stringify(defenderAfterInput, null, 2));

  // Verify assertions
  let passed = true;
  if (!cinematicStatus.superActive) { console.error('FAIL: superCinematic should be active'); passed = false; }
  if (cinematicStatus.targetCameraZ > 4.5) { console.error(`FAIL: targetCameraZ should be close-up < 4.5, got ${cinematicStatus.targetCameraZ}`); passed = false; }
  if (cinematicStatus.targetCameraY < 2.0) { console.error(`FAIL: targetCameraY should frame face (> 2.0), got ${cinematicStatus.targetCameraY}`); passed = false; }
  if (cinematicStatus.targetLookAtY < 2.0) { console.error(`FAIL: targetLookAtY should frame face (> 2.0), got ${cinematicStatus.targetLookAtY}`); passed = false; }
  if (Math.abs(cinematicStatus.targetCameraX - cinematicStatus.p1X) > 2.0) { console.error('FAIL: camera should frame P1'); passed = false; }
  if (defenderAfterInput.p2VelX !== 0) { console.error('FAIL: defender vel.x must be 0'); passed = false; }
  if (defenderAfterInput.p2PunchInput !== false) { console.error('FAIL: defender punch input should be cleared'); passed = false; }
  if (!cinematicStatus.barsActive) { console.error('FAIL: cinematic letterbox bars should be active'); passed = false; }

  console.log('\nConsole Errors count:', errors.length);
  if (errors.length > 0) {
    console.error('Errors:', errors);
    passed = false;
  }

  function cleanup() {
    try { ws.close(); } catch (e) {}
    try { chrome.kill(); } catch (e) {}
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }

  cleanup();

  if (passed) {
    console.log('\nAll browser cinematic and lockout tests PASSED successfully!');
    process.exit(0);
  } else {
    console.error('\nTests FAILED.');
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Unhandled script error:', err);
  process.exit(1);
});
