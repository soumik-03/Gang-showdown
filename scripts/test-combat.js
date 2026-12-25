// Fast, dependency-free combat smoke tests for the procedural controller.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

class Vector3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x=x; this.y=y; this.z=z; return this; }
  copy(vector) { this.x=vector.x; this.y=vector.y; this.z=vector.z; return this; }
  clone() { return new Vector3(this.x, this.y, this.z); }
  addScaledVector(vector, scale) { this.x += vector.x * scale; this.y += vector.y * scale; this.z += vector.z * scale; return this; }
  distanceTo(vector) { return Math.hypot(this.x - vector.x, this.y - vector.y, this.z - vector.z); }
  lerp(vector, alpha) { this.x += (vector.x - this.x) * alpha; this.y += (vector.y - this.y) * alpha; this.z += (vector.z - this.z) * alpha; return this; }
}
class Color { constructor(value) { this.value = value; } getHex() { return 0x55aaff; } set(v) { this.value = v; return this; } }
class Geometry { constructor(...args) { this.args = args; } dispose() {} }
class Material { constructor(options = {}) { Object.assign(this, options); this.color = new Color(options.color); } dispose() {} }
class Group {
  constructor() { this.children = []; this.position = new Vector3(); this.rotation = { x:0, y:0, z:0 }; this.scale = { x:1, y:1, z:1, set(x,y,z) { this.x=x; this.y=y; this.z=z; }, setScalar(v) { this.x=v; this.y=v; this.z=v; } }; this.userData = {}; }
  add(child) { this.children.push(child); }
  remove(child) { const idx = this.children.indexOf(child); if (idx !== -1) this.children.splice(idx, 1); }
  traverse(callback) { callback(this); this.children.forEach(callback); }
}
class Mesh extends Group { constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; } }
const effects = { hits: 0, blocks: 0, shake: 0, flames: 0 };
const scene = {
  scene: { add() {}, remove() {} }, projectiles3D: [], particles: [],
  remove() {},
  triggerShake() { effects.shake++; },
  spawn3DHitSparks() { effects.hits++; },
  spawnImpactFlash() { effects.hits++; },
  applyBlackFlames() { effects.flames++; },
  setSuperLighting() {}, updateSuperLighting() {}, disposeEffect() {}
};
let fakeNow = 0;
const window = {};
const context = {
  window, performance: { now: () => fakeNow }, THREE: {
    Vector3, Color, Group, Mesh, MeshBasicMaterial: Material, AdditiveBlending: 2, DoubleSide: 2,
    ConeGeometry: Geometry, CylinderGeometry: Geometry, SphereGeometry: Geometry, TorusGeometry: Geometry,
    PointLight: class PointLight { constructor(c, i, d) { this.color = new Color(c); this.intensity = i; this.distance = d; this.position = new Vector3(); } }
  },
  HumanoidFighter3D: class { constructor() { this.root = { position: { set() {} } }; } updateAnimation() {} destroy() {} },
  document: { getElementById() { return { classList: { add() {}, remove() {} }, set textContent(value) {}, setTimeout() {} }; } },
  setTimeout() {}, Math, console
};
vm.createContext(context);
const root = path.join(__dirname, '..');
vm.runInContext(fs.readFileSync(path.join(root, 'js/engine/fighter.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'js/engine/scene3d.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(root, 'js/engine/super-attacks.js'), 'utf8'), context);
const Fighter = window.Fighter3D;
const Manager = window.SuperAttackManager;
const Scene3D = window.GameScene3D;
function fighter(x, p1 = true) {
  return new Fighter(scene, { name: 'Test Fighter', superMove: { type: 'test' } }, x, p1);
}
function step(actor, opponent, count, delta = 0.05) {
  for (let i = 0; i < count; i++) actor.update(opponent, delta);
}

// Jump prep, single launch, aerial attack, and landing lockout.
{
  const a = fighter(0), b = fighter(1.1, false);
  a.jump(); assert.equal(a.state, 'jump_prepare'); assert.equal(a.isGrounded, true);
  step(a, b, 2); assert.equal(a.state, 'jump'); assert.equal(a.isGrounded, false);
  const y = a.pos.y; a.jump(); assert.equal(a.pos.y, y); // no double jump
  a.punch(); assert.equal(a.state, 'air_punch');
  step(a, b, 3); assert.equal(b.health < 220, true);
  a.pos.y = 0.01; a.vel.y = -1; a.state = 'jump'; a.stateTimer = 0;
  a.update(b, 0.05); assert.equal(a.state, 'landing_recovery');
  a.punch(); assert.equal(a.state, 'landing_recovery');
}

// Sweep lands a low trip only on a grounded target, with a distinct guarded response.
{
  const a = fighter(0), b = fighter(1.5, false);
  a.crouch(true); a.pendingMove = { moveType: 'sweep', name: 'Sweep', damage: 20, range: 2.45 };
  a.kick(); assert.equal(a.state, 'sweep'); step(a, b, 7);
  assert.equal(b.state, 'swept_fall'); assert.equal(b.health < 220, true);
  step(b, a, 24); assert.ok(['getup', 'idle'].includes(b.state), `expected recovery, got ${b.state}`);
  const c = fighter(1.5, false); c.pos.y = 0.7; c.isGrounded = false; c.state = 'jump';
  const before = c.health; a.state = 'sweep'; a.stateTimer = 0.4; a.actionTime = 0.3; a.hasHitOpponent = false;
  a.checkAttackCollision(c); assert.equal(c.health, before);
  const d = fighter(1.5, false); d.isBlocking = true;
  a.state = 'sweep'; a.actionTime = 0.3; a.hasHitOpponent = false;
  a.checkAttackCollision(d); assert.equal(d.state, 'low_block'); assert.equal(d.isGrounded, true);
}

// Super lifecycle drains meter once, releases through its handler, and recovers.
{
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game); let releases = 0;
  manager.register('test', { release() { releases++; } });
  const owner = { config: { superMove: { type: 'test', name: 'Test', cinematic: { charge: 0.1, flight: 0.1, recovery: 0.1 } } }, superMeter: 100, state: 'idle', actionTime: 0, vel: { x: 1 }, isDead: false };
  const target = { isDead: false };
  assert.equal(manager.start(owner, target), true); assert.equal(owner.superMeter, 0);
  manager.update(0.1); assert.equal(releases, 1);
  manager.update(0.2); assert.equal(manager.active, null); assert.equal(game.superCinematic.active, false);
  assert.equal(owner.state, 'super_recovery');
}

// Amaterasu applies one burn to an unguarded target and no burn through guard.
{
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game); const owner = fighter(0); owner.pos.x = 0;
  const target = fighter(3, false); target.pos.x = 3;
  manager.releaseAmaterasu({ owner, opponent: target, definition: { range: 8, damage: 24, tickDamage: 6, tickInterval: 0.5, duration: 2 } });
  assert.equal(target.health, 196); assert.equal(effects.flames, 1);
  const guarded = fighter(3, false); guarded.pos.x = 3; guarded.isBlocking = true;
  manager.releaseAmaterasu({ owner, opponent: guarded, definition: { range: 8, damage: 24, blockDamage: 8 } });
  assert.equal(guarded.health, 212); assert.equal(effects.flames, 1);
}

// Kamehameha charge is visible and releases a traveling, blockable three-layer beam.
{
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  const goku = new Fighter(scene, { name: 'Goku', superMove: { type:'kamehameha', name:'KAMEHAMEHA', damage:78, auraColor:'#278cff', width:1.35, range:20, duration:1.12, speed:18, blockable:true, cinematic:{ charge:0.1, flight:0.2, recovery:0.2 } } }, 0);
  const target = fighter(3, false); goku.superMeter=100;
  assert.equal(manager.start(goku,target),true);
  const chargeScale = manager.active.effect.scale.x;
  manager.update(0.05); assert.ok(manager.active.effect.scale.x > chargeScale);
  manager.update(0.05);
  const beam = scene.projectiles3D.at(-1);
  assert.equal(beam.damage,78); assert.equal(beam.blockable,true); assert.equal(beam.hitRadius,1.35);
  assert.equal(beam.mesh.children.length,3); assert.ok(beam.vel.x > 0);
  assert.equal(beam.mesh.position.x,goku.pos.x+goku.facing*0.75);
  assert.equal(beam.mesh.children[0].position.x,goku.facing*2.6);
  assert.equal(beam.collisionOffset.x,goku.facing*2.6);
  const beforeHit = target.health;
  Scene3D.prototype.updateProjectiles.call(scene,[goku,target],0.02);
  assert.equal(target.health,beforeHit-78); assert.equal(scene.projectiles3D.length,0);
  manager.update(0.4); assert.equal(manager.active,null); assert.equal(goku.state,'super_recovery');

  const blockedOwner = new Fighter(scene,{ name:'Goku', superMove:{ type:'kamehameha', damage:78, speed:18, duration:1.12, width:1.35, blockable:true } },0);
  const blockedTarget = fighter(3,false); blockedTarget.isBlocking=true;
  blockedOwner.executeSuperAttack(blockedTarget);
  Scene3D.prototype.updateProjectiles.call(scene,[blockedOwner,blockedTarget],0.02);
  assert.ok(blockedTarget.health < 220); assert.equal(blockedTarget.state,'block');
  assert.equal(scene.projectiles3D.length,0);
}

// Amaterasu glows Sharingan bright red during eye close-up (NO eye lasers), then erupts onto target.
{
  const game = { scene3D: scene, superCinematic: { active:false, fighter:null, timer:0 } };
  const manager = new Manager(game);
  const itachi = new Fighter(scene, { id:'itachi', name:'Itachi', superMove:{ type:'amaterasu', cinematic:{ charge:1, flight:0.8, recovery:0.5 } } }, 0);
  itachi.superMeter = 100;
  itachi.model.getEyeWorldPositions = () => ({
    center: new Vector3(0.22, 2.83, 0.35),
    left: new Vector3(0.14, 2.83, 0.38),
    right: new Vector3(0.3, 2.83, 0.32)
  });
  const target = fighter(4,false);
  assert.equal(manager.start(itachi,target),true);
  manager.update(0.45);
  const effect = manager.active.effect;
  assert.ok(effect);
  assert.equal(effect.userData.eye, undefined, 'Sharingan emblem must live inside Itachi eyes, not float outside');
  assert.equal(effect.userData.rayOuter, undefined, 'Amaterasu must NOT emit eye laser cylinders');
  assert.equal(effect.userData.rayOuter2, undefined, 'Amaterasu must NOT emit second eye laser cylinder');
  assert.equal(effect.userData.ring.material.opacity, 0, 'target combustion ring waits until release cut');

  // Camera cuts tightly to Itachi Sharingan eyes on charge, then cuts directly onto burning opponent on release
  const amaterasuCam = Object.create(Scene3D.prototype);
  amaterasuCam.camera = { position: { x:0, y:0, z:12, lerp(target, alpha) { this.x += (target.x-this.x)*alpha; this.y += (target.y-this.y)*alpha; this.z += (target.z-this.z)*alpha; } }, lookAt() {} };
  amaterasuCam.targetCameraPos = new Vector3();
  amaterasuCam.targetLookAt = new Vector3();
  amaterasuCam.cameraShake = 0; amaterasuCam.diyas = [];
  amaterasuCam.updateCamera(itachi.pos, target.pos, { active:true, phase:'charge', owner:itachi, opponent:target, elapsed:0.5, chargeTime:1.0 }, 0.05);
  assert.ok(amaterasuCam.targetCameraPos.z < 3.6, `expected tight Sharingan eye close-up z < 3.6, got ${amaterasuCam.targetCameraPos.z}`);
  assert.ok(amaterasuCam.targetLookAt.y > 2.6, `expected camera focused on Itachi eye height, got ${amaterasuCam.targetLookAt.y}`);

  manager.update(0.6); // triggers release
  assert.ok(effect.userData.ring.material.opacity > 0.5, 'target flame ring must erupt upon release');
  amaterasuCam.updateCamera(itachi.pos, target.pos, { active:true, phase:'release', owner:itachi, opponent:target, elapsed:1.1, chargeTime:1.0 }, 0.05);
  assert.ok(Math.abs(amaterasuCam.targetLookAt.x - target.pos.x) < 0.15, 'release camera must cut straight onto opponent burning in black flames');

  // setSuperLighting must anchor superLight near Itachi's eyes rather than waist (y=1.4)
  const lightScene = { superLight: { color: { set() {} }, position: new Vector3() }, superLightTargetIntensity: 0 };
  Scene3D.prototype.setSuperLighting.call(lightScene, '#d91b42', 1.8, itachi.pos, itachi);
  assert.ok(lightScene.superLight.position.y > 2.5, `expected superLight at eye height (> 2.5), got ${lightScene.superLight.position.y}`);
  manager.finish(true);
}

// Itachi summons crimson Susanoo for 5 seconds (~5s aura + extended giant fist punches).
{
  const itachi = new Fighter(scene, { id:'itachi', name:'Itachi' }, 0);
  const foe = fighter(2.4, false);
  itachi.punch(); // punch 1
  itachi.state = 'idle'; itachi.stateTimer = 0;
  itachi.punch(); // punch 2
  itachi.state = 'idle'; itachi.stateTimer = 0;
  const beforeHp = foe.health;
  itachi.punch(); // 3rd punch manifests Susanoo for 5.0 seconds!
  assert.ok(itachi.susanooTimer >= 4.9 && itachi.susanooTimer <= 5.0, `expected 5s Susanoo timer, got ${itachi.susanooTimer}`);
  itachi.update(foe, 0.16);
  itachi.update(foe, 0.02);
  assert.ok(foe.health < beforeHp, 'Susanoo extended punch reach (2.85) must connect at 2.4m');
  itachi.update(foe, 2.0);
  assert.ok(itachi.susanooTimer > 2.5, 'Susanoo must stay active cleanly for multi-second duration (~5s)');
  itachi.update(foe, 3.0);
  assert.equal(itachi.susanooTimer, 0, 'Susanoo expires cleanly after 5 seconds');
}

// Status effects tick over time, damage the victim, and are cleared on expiration.
{
  const vfx = Object.create(Scene3D.prototype);
  vfx.scene = { add() {}, remove() {} };
  vfx.statusEffects = [];
  let cleaned = 0; vfx.disposeEffect = () => cleaned++; vfx.spawn3DHitSparks = () => {};
  const target = fighter(2, false); const before = target.health;
  vfx.applyBlackFlames(target, { duration:1.1, interval:0.5, damage:6 });
  assert.ok(vfx.statusEffects[0].particles.length >= 6, 'black flames should spawn animated particles');
  vfx.updateStatusEffects([target],0.51); assert.equal(target.health,before-6);
  vfx.updateStatusEffects([target],0.51); assert.equal(target.health,before-12);
  vfx.updateStatusEffects([target],0.09); vfx.updateStatusEffects([target],0.01);
  assert.equal(vfx.statusEffects.length,0); assert.equal(cleaned,1);
}

// Cinematic dramatic close-up and opponent lockout during ultimate attack (Sansad Showdown style).
{
  const cameraScene = Object.create(Scene3D.prototype);
  cameraScene.camera = { position: { x:0, y:0, z:13.5, lerp(target, alpha) { this.x += (target.x-this.x)*alpha; this.y += (target.y-this.y)*alpha; this.z += (target.z-this.z)*alpha; } }, lookAt() {} };
  cameraScene.targetCameraPos = new Vector3();
  cameraScene.targetLookAt = new Vector3();
  cameraScene.cameraShake = 0; cameraScene.diyas = [];

  const attacker = fighter(-2.0, true);
  const defender = fighter(2.5, false);
  defender.vel.x = 2; defender.state = 'walk';

  // 1. Check dramatic face camera close-up on attacker during charge (fallback and joint-tracked)
  const chargeState = { active: true, phase: 'charge', owner: attacker, opponent: defender, elapsed: 0.3, chargeTime: 1.2 };
  cameraScene.updateCamera(attacker.pos, defender.pos, chargeState, 0.05);

  // Close-up distance in Z must frame face + full weapon (< 5.6), focused on upper body/face (> 2.1), NOT bottom/hips
  assert.ok(cameraScene.targetCameraPos.z < 5.6, `expected face+weapon closeup z < 5.6, got ${cameraScene.targetCameraPos.z}`);
  assert.ok(Math.abs(cameraScene.targetCameraPos.x - attacker.pos.x) < 2.2, 'camera should be framed in front of attacker');
  assert.ok(cameraScene.targetCameraPos.y > 2.1, `camera Y should target face/weapon height (> 2.1), got ${cameraScene.targetCameraPos.y}`);
  assert.ok(cameraScene.targetLookAt.y > 2.1, `lookAt should focus on character face/weapon (> 2.1), got ${cameraScene.targetLookAt.y}`);

  // Also verify head joint + weapon tracking blends face & weapon while keeping focus on upper body
  attacker.model.joints = {
    head: {
      updateWorldMatrix() {},
      localToWorld(vec) { return new Vector3(attacker.pos.x + 0.1, 2.82, 0.2 + vec.z); }
    }
  };
  cameraScene.updateCamera(attacker.pos, defender.pos, chargeState, 0.05);
  assert.ok(cameraScene.targetLookAt.y >= 2.4 && cameraScene.targetLookAt.y <= 2.85, `lookAt should frame head+weapon height, got ${cameraScene.targetLookAt.y}`);

  // 2. Check mid-arena framing during release (keeps attacker + attack visible)
  const releaseState = { active: true, phase: 'release', owner: attacker, opponent: defender, elapsed: 1.4, chargeTime: 1.2 };
  cameraScene.updateCamera(attacker.pos, defender.pos, releaseState, 0.05);
  const releaseZ = cameraScene.targetCameraPos.z;
  assert.ok(releaseZ >= 9.0 && releaseZ < 12.5, `release should frame arena attack cleanly, got ${releaseZ}`);

  // Normal gameplay framing
  cameraScene.updateCamera(attacker.pos, defender.pos, false, 0.05);
  assert.ok(cameraScene.targetCameraPos.z >= 10.5, 'normal camera should maintain full arena framing');

  // 3. Verify ONLY defender attacks are paused during an Ultimate (movement & gravity keep running, and caster has super armor)
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  attacker.superMeter = 100;
  defender.vel.x = 2.5; defender.state = 'punch_1'; defender.stateTimer = 0.25;
  assert.equal(manager.start(attacker, defender), true);

  // Defender's attacks must be paused/cancelled, while movement stays unlocked!
  assert.equal(defender.isAttackPausedBySuper, true, 'defender attacks must be paused during ultimate');
  assert.equal(defender.canAttack(), false, 'defender cannot attack while other fighter casts ultimate');
  assert.equal(defender.state, 'idle', 'in-progress defender attack must cancel to idle');
  assert.equal(defender.canMove(), true, 'defender movement must NOT be frozen across fight');
  assert.equal(defender.vel.x, 2.5, 'defender velocity should not be forcibly zeroed');

  // Normal hit attempt on caster during ultimate cannot cancel or stun the caster!
  const beforeHp = attacker.health;
  attacker.takeDamage(20, defender, false);
  assert.equal(attacker.health, beforeHp, 'normal hit must not interrupt active ultimate');
  assert.equal(attacker.state, 'super_charge', 'caster must remain in super_charge despite normal attack');

  manager.update(0.05);
  assert.equal(defender.canAttack(), false, 'manager update keeps defender attacks paused during ultimate');
  manager.finish(true);
  assert.equal(defender.isAttackPausedBySuper, false, 'defender attack pause clears cleanly when ultimate finishes');
  assert.equal(defender.canAttack(), true, 'defender can attack again right after ultimate finishes');

  // 4. Verify 1 HP opponent stays alive (deferred KO) while caster completes Kamehameha, then dies only when ultimate finishes
  const koLog = [];
  const koGame = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 }, onFighterKilled(loser) { koLog.push(loser); } };
  window.gameInstance = koGame;
  const koMgr = new Manager(koGame);
  const gokuFinisher = new Fighter(scene, {
    id: 'goku', name: 'Goku',
    superMove: { type: 'kamehameha', damage: 78, speed: 18, duration: 1.12, range: 20, blockable: true, reaction: 'solar_launch', cinematic: { charge: 0.2, flight: 0.3, recovery: 0.2 } }
  }, -2, true);
  const itachiOneHp = fighter(0.8, false);
  itachiOneHp.health = 1;
  gokuFinisher.superMeter = 100;
  assert.equal(koMgr.start(gokuFinisher, itachiOneHp), true);
  assert.equal(itachiOneHp.deferKOForSuper, true, '1 HP defender must have KO deferred during active ultimate');

  // Release Kamehameha beam and step so beam hits Itachi at 1 HP mid-ultimate
  koMgr.update(0.2); // releases beam
  Scene3D.prototype.updateProjectiles.call(scene, [gokuFinisher, itachiOneHp], 0.05);
  assert.equal(itachiOneHp.health, 0, 'Kamehameha hit drops opponent HP to 0');
  assert.equal(itachiOneHp.pendingSuperKO, true, 'lethal super hit flags pendingSuperKO instead of killing early');
  assert.equal(itachiOneHp.isDead, false, '1 HP opponent must NOT die before ultimate finishes');
  assert.equal(koLog.length, 0, 'KO announcement must NOT fire while Kamehameha is still executing');
  assert.ok(koMgr.active !== null, 'Goku ultimate must NOT be interrupted or cancelled by early KO');

  // Update partway through flight + recovery: still alive until total duration completes
  koMgr.update(0.25);
  itachiOneHp.update(gokuFinisher, 0.25);
  assert.equal(itachiOneHp.isDead, false, 'opponent must stay alive through flight phase until recovery finishes');
  assert.equal(koLog.length, 0, 'KO must wait until full ultimate finish');

  // Finish the remaining duration -> KO resolves cleanly right as Kamehameha ends
  koMgr.update(0.30);
  assert.equal(koMgr.active, null, 'ultimate should finish cleanly at full duration');
  assert.equal(itachiOneHp.isDead, true, 'opponent must die immediately after Kamehameha completes');
  assert.equal(koLog.length, 1, 'KO callback must trigger right when the ultimate completes');
  assert.equal(koLog[0], itachiOneHp);
  delete window.gameInstance;
}

// Inspector Clue Mega Blaster builds charge, fires 3-layer mega beam, and blasts opponent away.
{
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  const detective = new Fighter(scene, {
    id: 'detective',
    name: 'Inspector Clue',
    superMove: {
      type: 'mega_blaster', name: 'ANIME MEGA BLASTER', damage: 88, auraColor: '#ff47a3',
      width: 1.45, range: 22, duration: 1.05, speed: 22, blockable: true, reaction: 'mega_blast',
      cinematic: { charge: 0.1, flight: 0.2, recovery: 0.2 }
    }
  }, 0);
  const target = fighter(3, false);
  detective.superMeter = 100;
  assert.equal(manager.start(detective, target), true);
  assert.ok(manager.active.effect, 'mega blaster charge effect created');
  manager.update(0.05);
  manager.update(0.05);
  const blast = scene.projectiles3D.at(-1);
  assert.equal(blast.damage, 88);
  assert.equal(blast.reaction, 'mega_blast');
  assert.equal(blast.mesh.children.length, 3);
  const beforeHit = target.health;
  Scene3D.prototype.updateProjectiles.call(scene, [detective, target], 0.02);
  assert.equal(target.health, beforeHit - 88);
  assert.ok(target.vel.x > 10, `mega_blast should blast opponent away, got vel.x=${target.vel.x}`);
  assert.ok(target.vel.y > 5, `mega_blast should launch opponent airborne, got vel.y=${target.vel.y}`);
  assert.equal(target.isGrounded, false);
  assert.equal(target.state, 'knockdown');

  // Point-blank Mega Blaster shot (target standing 1.05m in front, closer than blaster muzzle at +1.5m) must still hit!
  detective.model.getBlasterMuzzleWorld = () => new Vector3(detective.pos.x + 1.5, 2.0, 0.6);
  const closeTarget = fighter(1.05, false);
  detective.executeSuperAttack(closeTarget);
  Scene3D.prototype.updateProjectiles.call(scene, [detective, closeTarget], 0.02);
  assert.equal(closeTarget.health, 220 - 88, 'point-blank Mega Blaster shot must still connect');
  assert.ok(closeTarget.vel.x > 10, 'point-blank shot must blast opponent away');
}

// Spamming punch chains punch_1 -> punch_2 -> punch_3 -> punch_1 and animates realistic swings & context-accurate hit reactions.
{
  const a = fighter(0), b = fighter(4, false);
  a.punch();
  assert.equal(a.state, 'punch_1');
  // Spam punch mid-swing (gets buffered)
  a.punch();
  assert.equal(a.bufferedAction, 'punch');
  // Step past punch_1 duration (0.28s) -> buffered punch must chain into punch_2 (dipping body hook)!
  step(a, b, 6, 0.05);
  assert.equal(a.state, 'punch_2', `expected punch_2 chain after punch_1, got ${a.state}`);
  // Buffer another punch during punch_2 -> must chain into punch_3 (step-in elbow finisher)!
  a.punch();
  step(a, b, 8, 0.05);
  assert.equal(a.state, 'punch_3', `expected punch_3 chain after punch_2, got ${a.state}`);
  // Buffer another punch during punch_3 -> cycles cleanly back to punch_1!
  a.punch();
  step(a, b, 9, 0.05);
  assert.equal(a.state, 'punch_1', `expected punch_1 after punch_3, got ${a.state}`);

  // Verify melee hit collisions assign distinct hitReactionTypes (hit_high, hit_body, hit_heavy)
  const victim = fighter(1.2, false);
  const attacker = fighter(0, true);
  attacker.punch();
  step(attacker, victim, 4, 0.05);
  assert.equal(victim.hitReactionType, 'hit_high', 'punch_1 should deal hit_high head snap');
  victim.state = 'idle'; victim.stateTimer = 0; attacker.hasHitOpponent = false;
  attacker.state = 'punch_2'; attacker.stateTimer = 0.25; attacker.actionTime = 0.14;
  step(attacker, victim, 2, 0.04);
  assert.equal(victim.hitReactionType, 'hit_body', 'punch_2 should deal hit_body waist crunch');
  victim.state = 'idle'; victim.stateTimer = 0; attacker.hasHitOpponent = false;
  attacker.state = 'punch_3'; attacker.stateTimer = 0.25; attacker.actionTime = 0.14;
  step(attacker, victim, 2, 0.04);
  assert.equal(victim.hitReactionType, 'hit_heavy', 'punch_3 elbow finisher should deal hit_heavy stagger');

  // Load model3d.js in an isolated context and check punch_1 joint angles vary over actionTime
  const modelCtx = {
    window: {},
    THREE: {
      Vector3, Color, Group, Mesh, MeshBasicMaterial: Material, MeshStandardMaterial: Material,
      ConeGeometry: Geometry, CylinderGeometry: Geometry, SphereGeometry: Geometry, BoxGeometry: Geometry,
      TorusGeometry: Geometry, RingGeometry: Geometry, CircleGeometry: Geometry, DoubleSide: 2, AdditiveBlending: 2,
      PointLight: class PointLight { constructor(c, i, d) { this.color = c; this.intensity = i; this.distance = d; this.position = new Vector3(); } }
    },
    Math, console
  };
  vm.createContext(modelCtx);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/engine/model3d.js'), 'utf8'), modelCtx);
  const ModelClass = modelCtx.window.HumanoidFighter3D;
  const mockModel = Object.create(ModelClass.prototype);
  mockModel.animTime = 0;
  mockModel.hitFlashTimer = 0;
  mockModel.modelGroup = new Group();
  mockModel.motionGroup = new Group();
  mockModel.pelvis = new Group();
  const mkJoint = () => ({ rotation: { x: 0, y: 0, z: 0 } });
  mockModel.joints = {
    torso: mkJoint(), neck: mkJoint(), head: mkJoint(),
    leftShoulder: mkJoint(), leftElbow: mkJoint(), rightShoulder: mkJoint(), rightElbow: mkJoint(),
    leftHip: mkJoint(), leftKnee: mkJoint(), rightHip: mkJoint(), rightKnee: mkJoint()
  };
  mockModel.head = new Group();
  mockModel.lerpRot = ModelClass.prototype.lerpRot;
  mockModel.flashHitMaterial = ModelClass.prototype.flashHitMaterial;
  mockModel.restoreMaterials = ModelClass.prototype.restoreMaterials;
  mockModel.meshParts = [];
  ModelClass.prototype.buildDizzyStars.call(mockModel);

  mockModel.updateAnimation('punch_1', 1, 0.02, 0.02);
  const windupShoulder = mockModel.joints.leftShoulder.rotation.x;
  mockModel.updateAnimation('punch_1', 1, 0.02, 0.14);
  const strikeShoulder = mockModel.joints.leftShoulder.rotation.x;
  mockModel.updateAnimation('punch_1', 1, 0.02, 0.27);
  const retractShoulder = mockModel.joints.leftShoulder.rotation.x;

  assert.ok(windupShoulder > strikeShoulder + 0.5, `expected strike to extend past windup (${windupShoulder} vs ${strikeShoulder})`);
  assert.ok(retractShoulder > strikeShoulder + 0.3, `expected retract to pull back from strike (${retractShoulder} vs ${strikeShoulder})`);

  // Verify context-accurate hit reactions & dizzy stars
  mockModel.joints.torso.rotation = { x: 0, y: 0, z: 0 };
  mockModel.joints.head.rotation = { x: 0, y: 0, z: 0 };
  mockModel.updateAnimation('hit', 1, 0.05, 0.08, null, 'hit_body');
  assert.ok(mockModel.joints.torso.rotation.x > 0.25, 'body blow must fold opponent forward at the waist');
  assert.ok(mockModel.joints.leftShoulder.rotation.z > 0.15, 'body blow must pull opponent arms inward clutching ribs');

  mockModel.joints.torso.rotation = { x: 0, y: 0, z: 0 };
  mockModel.joints.leftShoulder.rotation = { x: 0, y: 0, z: 0 };
  mockModel.updateAnimation('hit', 1, 0.05, 0.08, null, 'hit_heavy');
  assert.ok(mockModel.joints.torso.rotation.x < -0.25, 'heavy 3rd-hit stagger must arch opponent backward');
  assert.ok(mockModel.joints.leftShoulder.rotation.z < -0.25, 'heavy stagger must fling arms wide off-balance');

  mockModel.updateAnimation('knockdown', 1, 0.05, 0.2, null, 'hit_heavy', true);
  assert.equal(mockModel.dizzyStars.visible, true, 'KO knockdown should show circling dizzy stars');
  mockModel.updateAnimation('idle', 1, 0.05, 0, null, 'hit_high', false);
  assert.equal(mockModel.dizzyStars.visible, false, 'dizzy stars should hide when not KO');

  // Verify Goku's sideways Kamehameha pose: gold hair shift, coiled sideways torso during charge, horizontal thrust on release
  let hairHex = 0x191719;
  mockModel.charId = 'goku';
  mockModel.baseHairCol = 0x191719;
  mockModel.hairMat = { color: { setHex(v) { hairHex = v; } }, emissive: { setHex() {} }, emissiveIntensity: 0 };
  mockModel.joints.torso.rotation = { x: 0, y: 0, z: 0 };
  mockModel.joints.head.rotation = { x: 0, y: 0, z: 0 };
  mockModel.updateAnimation('super_charge', 1, 0.05, 0.2, 'kamehameha');
  assert.equal(hairHex, 0xffdf4d, 'Goku hair should glow Super Saiyan gold during ultimate charge');
  assert.ok(mockModel.joints.torso.rotation.y < -0.1, 'Goku torso should twist sideways away from target during charge');
  assert.ok(mockModel.joints.head.rotation.y > 0.1, 'Goku head should look sideways toward target during charge');
  mockModel.updateAnimation('super_attack', 1, 0.05, 0.1, 'kamehameha');
  assert.ok(mockModel.joints.leftShoulder.rotation.x < -1.1, 'Goku arms should thrust horizontally forward on Kamehameha release');
  mockModel.updateAnimation('idle', 1, 0.05, 0);
  assert.equal(hairHex, 0x191719, 'Goku hair should return to dark after ultimate');

  // Verify Itachi eyes transform to glowing Sharingan only during Amaterasu & superAura (feet ring) stays off
  mockModel.charId = 'itachi';
  mockModel.superAura = new Group();
  mockModel.auraLight = { position: new Vector3(), intensity: 1 };
  ModelClass.prototype.buildSharinganEyes.call(mockModel);
  assert.equal(mockModel.sharinganGroup.visible, false, 'Itachi Sharingan eyes should start hidden in resting state');
  mockModel.updateAnimation('super_charge', 1, 0.05, 0.3, 'amaterasu');
  assert.equal(mockModel.sharinganGroup.visible, true, 'Itachi eyes must transform to Sharingan during Amaterasu charge');
  assert.ok(mockModel.eyeLight.intensity > 2.5, 'Crimson eyeLight must shine from Itachi head during Amaterasu');
  assert.equal(mockModel.superAura.visible, false, 'Lower feet superAura must stay hidden so red light does not come from below');
  const eyes = ModelClass.prototype.getEyeWorldPositions.call(mockModel);
  assert.ok(eyes.center.y > 2.6, `expected fallback/real eye height > 2.6, got ${eyes.center.y}`);
  mockModel.updateAnimation('idle', 1, 0.05, 0);
  assert.equal(mockModel.sharinganGroup.visible, false, 'Itachi Sharingan should return to normal eyes in idle');
  assert.equal(mockModel.eyeLight.intensity, 0, 'Crimson eyeLight should turn off in idle');

  // Verify each character has a distinct animated intro pose and cannot walk away mid-intro
  for (const cid of ['detective', 'wizard', 'explorer', 'golem', 'goku', 'itachi']) {
    mockModel.charId = cid;
    mockModel.joints.rightShoulder.rotation = { x: 0, y: 0, z: 0 };
    mockModel.joints.leftShoulder.rotation = { x: 0, y: 0, z: 0 };
    mockModel.updateAnimation('intro', 1, 0.05, 0.25);
    const movedLimb = Math.abs(mockModel.joints.rightShoulder.rotation.x) + Math.abs(mockModel.joints.leftShoulder.rotation.x) + Math.abs(mockModel.joints.rightElbow.rotation.x);
    assert.ok(movedLimb > 0.2, `character ${cid} intro should strike an animated pose`);
  }
  const introFighter = fighter(0);
  introFighter.state = 'intro';
  assert.equal(introFighter.canMove(), false, 'fighters cannot walk during pre-fight intro');
  assert.equal(introFighter.canAttack(), false, 'fighters cannot attack during pre-fight intro');

  // Verify Goku's articulated GLB loader aligns pivots & pelvisRestOffset cleanly
  mockModel.pelvisRestOffset = 0.29;
  mockModel.pelvis.position = { y: 1.74 };
  mockModel.updateAnimation('idle', 1, 1.0, 0);
  assert.ok(mockModel.pelvis.position.y > 1.65, `expected pelvisRestOffset shift (> 1.65), got ${mockModel.pelvis.position.y}`);

  // Verify sculpted 5-finger hand articulation (fist, open palm, Itachi 2-finger shinobi seal)
  mockModel.handJoints = {};
  ModelClass.prototype.buildHand.call(mockModel, 1, new Material({ color: 0xf5c8a2 }));
  ModelClass.prototype.buildHand.call(mockModel, -1, new Material({ color: 0xf5c8a2 }));
  assert.equal(mockModel.handJoints.right.fingers.length, 4, 'right hand must have 4 articulated fingers + thumb');
  assert.ok(mockModel.handJoints.right.thumbProx, 'right hand must include articulated thumb');
  ModelClass.prototype.updateHandPose.call(mockModel, 1, 'fist', 1.0);
  assert.ok(mockModel.handJoints.right.fingers[0].prox.rotation.x > 1.0, 'fist pose must curl index finger inward');
  ModelClass.prototype.updateHandPose.call(mockModel, 1, 'open', 1.0);
  assert.ok(mockModel.handJoints.right.fingers[0].prox.rotation.x < 0.25, 'open pose must extend fingers');
  ModelClass.prototype.updateHandPose.call(mockModel, 1, 'seal', 1.0);
  assert.ok(mockModel.handJoints.right.fingers[0].prox.rotation.x < 0.2 && mockModel.handJoints.right.fingers[2].prox.rotation.x > 1.0, 'shinobi seal must extend index/middle while curling ring/pinky');
}

// Cyber Mage (cyber_popup), Compass Scout (gps_drop), and Pyre Titan (spicy_slam) unique Ultimates.
{
  // 1. Cyber Mage 404 Pop-Up Doomsday
  const game1 = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const m1 = new Manager(game1);
  const wizard = new Fighter(scene, {
    id: 'wizard', name: 'Cyber Mage',
    superMove: { type: 'cyber_popup', damage: 84, speed: 17, duration: 1.1, range: 20, blockable: true, reaction: 'cyber_glitch', cinematic: { charge: 0.1, flight: 0.2, recovery: 0.2 } }
  }, 0);
  const t1 = fighter(3, false); wizard.superMeter = 100;
  assert.equal(m1.start(wizard, t1), true);
  assert.ok(m1.active.effect, 'cyber popup hologram created');
  m1.update(0.1);
  const popProj = scene.projectiles3D.at(-1);
  assert.equal(popProj.reaction, 'cyber_glitch');
  assert.equal(popProj.mesh.children.length, 4);
  for (let s = 0; s < 6; s++) Scene3D.prototype.updateProjectiles.call(scene, [wizard, t1], 0.03);
  assert.equal(t1.health, 220 - 84);
  assert.equal(t1.state, 'knockdown');
  m1.finish(true);

  // 2. Compass Scout GPS Pin Drop
  const game2 = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const m2 = new Manager(game2);
  const explorer = new Fighter(scene, {
    id: 'explorer', name: 'Compass Scout',
    superMove: { type: 'gps_drop', damage: 84, blockDamage: 26, range: 14, blockable: true, reaction: 'gps_bounce', cinematic: { charge: 0.1, flight: 0.2, recovery: 0.2 } }
  }, 0);
  const t2 = fighter(3, false); explorer.superMeter = 100;
  assert.equal(m2.start(explorer, t2), true);
  assert.ok(m2.active.pinGroup, 'GPS map pin group created');
  m2.update(0.1);
  assert.equal(t2.health, 220 - 84);
  assert.ok(t2.vel.y > 8, 'GPS drop should bounce victim high');
  m2.finish(true);

  // 3. Pyre Titan Extra Mirchi Belly-Slam
  const game3 = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const m3 = new Manager(game3);
  const golem = new Fighter(scene, {
    id: 'golem', name: 'Pyre Titan',
    superMove: { type: 'spicy_slam', damage: 86, blockDamage: 28, range: 11, blockable: true, reaction: 'spicy_launch', cinematic: { charge: 0.1, flight: 0.2, recovery: 0.2 } }
  }, 0);
  const t3 = fighter(3, false); golem.superMeter = 100;
  assert.equal(m3.start(golem, t3), true);
  m3.update(0.1);
  assert.ok(m3.active.geysers, 'spicy slam erupts lava geysers');
  assert.equal(t3.health, 220 - 86);
  assert.ok(t3.vel.x > 8 && t3.vel.y > 8, 'spicy slam launches victim across arena');
  m3.finish(true);

  // 4. Candy MAL Sugar Rush Avalanche
  const game4 = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const m4 = new Manager(game4);
  const candy = new Fighter(scene, {
    id: 'candymal', name: 'Candy MAL',
    superMove: { type: 'candy_rush', damage: 85, blockDamage: 26, range: 13, blockable: true, reaction: 'sugar_crash', cinematic: { charge: 0.1, flight: 0.2, recovery: 0.2 } }
  }, 0);
  const t4 = fighter(3, false); candy.superMeter = 100;
  assert.equal(m4.start(candy, t4), true);
  assert.ok(m4.active.effect, 'candy rush charge effect created');
  m4.update(0.1);
  assert.ok(m4.active.candyStorm, 'candy rush releases sugar meteor and candy chunks');
  assert.equal(t4.health, 220 - 85);
  assert.ok(t4.vel.x > 9 && t4.vel.y > 8, 'candy rush launches victim with sugar crash reaction');
  m4.finish(true);

  // 5. Candy MAL Umang Vati Bhaang Goli (eat packet -> 12s unstable drunken rampage pulling absurd moves continuously)
  const game5 = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const m5 = new Manager(game5);
  const bhangCandy = new Fighter(scene, {
    id: 'candymal', name: 'Candy MAL',
    superMove: { type: 'umang_goli', damage: 15, blockDamage: 5, frenzyDuration: 12.0, reaction: 'drunk_tumble', cinematic: { charge: 0.1, flight: 0.1, recovery: 0.1 } }
  }, 0);
  const t5 = fighter(1.4, false); bhangCandy.superMeter = 100;
  assert.equal(m5.start(bhangCandy, t5), true);
  m5.update(0.1);
  assert.ok(bhangCandy.drunkFrenzyTimer >= 11.5 && bhangCandy.drunkFrenzyTimer <= 12.0, 'Umang Vati must start ~12s continuous drunken frenzy');
  m5.finish(false);
  const seenMoves = new Set();
  for (let i = 0; i < 40; i++) {
    bhangCandy.update(t5, 0.1);
    if (bhangCandy.state.startsWith('drunk_')) seenMoves.add(bhangCandy.state);
  }
  assert.ok(seenMoves.size >= 3, `Drunken rampage must cycle through absurd moves continuously, saw: ${[...seenMoves].join(', ')}`);
  assert.ok(t5.health < 220, 'Drunken frenzy continuous moves must damage opponent');
}

// Verify 7.5-head cel-shaded anime Goku & Itachi construction, curved hair shells, toon shader & BackSide ink outlines.
{
  class AnimeColor extends Color { setHex(v) { this.value = v; return this; } }
  class AnimeMaterial extends Material {
    constructor(options = {}) { super(options); this.color = new AnimeColor(options.color); this.emissive = new AnimeColor(0); }
  }
  class PhysicalMaterial extends AnimeMaterial {}
  class StandardMaterial extends AnimeMaterial {}
  class MockColor extends AnimeColor { clone() { return new MockColor(this.value); } }
  class MockBufferGeometry extends Geometry {
    constructor() { super(); this.attributes = {}; this.index = null; }
    setAttribute(name, attr) { this.attributes[name] = attr; }
    setIndex(idx) { this.index = idx; }
    computeVertexNormals() {}
  }
  class MockBufferAttribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; }
  }
  class MockDataTexture {
    constructor(data, width, height, format) { this.data = data; this.width = width; this.height = height; this.format = format; }
  }
  class MockVector2 {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
    set(x, y) { this.x = x; this.y = y; return this; }
  }
  const noopGrad = { addColorStop() {} };
  const stubCtx2d = new Proxy({}, {
    get(_, prop) {
      if (prop === 'createRadialGradient' || prop === 'createLinearGradient') return () => noopGrad;
      if (prop === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (prop === 'measureText') return () => ({ width: 20 });
      return () => {};
    }
  });
  class AnimeGroup extends Group {
    constructor() {
      super();
      this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }, copy(r) { this.x = r.x; this.y = r.y; this.z = r.z; return this; } };
      this.scale = {
        x: 1, y: 1, z: 1,
        set(x, y, z) { this.x = x; this.y = y; this.z = z; },
        setScalar(v) { this.x = v; this.y = v; this.z = v; },
        copy(s) { this.x = s.x; this.y = s.y; this.z = s.z; return this; },
        multiplyScalar(v) { this.x *= v; this.y *= v; this.z *= v; return this; }
      };
    }
    add(...children) { this.children.push(...children); }
    remove(child) { this.children = this.children.filter(c => c !== child); }
    traverse(callback) {
      callback(this);
      this.children.forEach(c => (typeof c.traverse === 'function' ? c.traverse(callback) : callback(c)));
    }
  }
  class AnimeMesh extends AnimeGroup {
    constructor(geometry, material) { super(); this.geometry = geometry; this.material = material; }
  }
  class MockSkinnedMesh extends AnimeMesh {
    constructor(geom, mat) { super(geom, mat); this.isMesh = true; this.isSkinnedMesh = true; this.skeleton = {}; this.bindMatrix = {}; }
    bind(sk, bm) { this.skeleton = sk; this.bindMatrix = bm; }
  }
  const animeCtx = {
    window: {},
    document: {
      createElement: () => ({ width: 256, height: 256, getContext: () => stubCtx2d })
    },
    THREE: {
      Vector3, Vector2: MockVector2, Color: MockColor, Group: AnimeGroup, Mesh: AnimeMesh,
      MeshBasicMaterial: AnimeMaterial, MeshStandardMaterial: StandardMaterial, MeshPhysicalMaterial: PhysicalMaterial,
      SkinnedMesh: MockSkinnedMesh, DataTexture: MockDataTexture,
      CanvasTexture: class CanvasTexture { constructor(c) { this.canvas = c; this.repeat = new MockVector2(1, 1); } },
      RGBAFormat: 1023, NearestFilter: 1003, LinearEncoding: 3000, sRGBEncoding: 3001, RepeatWrapping: 1000,
      BackSide: 1, FrontSide: 0, DoubleSide: 2, AdditiveBlending: 2,
      BufferGeometry: MockBufferGeometry, BufferAttribute: MockBufferAttribute, LatheGeometry: Geometry,
      ConeGeometry: Geometry, CylinderGeometry: Geometry, SphereGeometry: Geometry, BoxGeometry: Geometry,
      PlaneGeometry: Geometry, TorusGeometry: Geometry, RingGeometry: Geometry, CircleGeometry: Geometry,
      OctahedronGeometry: Geometry, TextureLoader: class TextureLoader { load() {} }, LinearMipmapLinearFilter: 1008,
      PointLight: class PointLight { constructor(c, i, d) { this.color = new MockColor(c); this.intensity = i; this.distance = d; this.position = new Vector3(); } }
    },
    Math, console
  };
  vm.createContext(animeCtx);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/engine/model3d.js'), 'utf8'), animeCtx);
  const AnimeModel = animeCtx.window.HumanoidFighter3D;

  const animeScene = { add() {}, remove() {} };
  const goku = new AnimeModel(animeScene, { id: 'goku', color: '#ff6200', accent: '#1f3d73' });
  assert.equal(goku.pelvisRestOffset, 0.35, 'goku must use 7.5-head pelvisRestOffset 0.35');
  assert.ok(goku.hairMat instanceof StandardMaterial, 'goku hairMat must use PBR MeshStandardMaterial');
  assert.equal(goku.hairMat.alphaTest, 0.5, 'goku hair must set alphaTest 0.5');
  assert.equal(goku.hairMat.transparent, false, 'goku hair must set transparent false to prevent depth sorting glitches');
  assert.equal(goku.hairMat.side, animeCtx.THREE.DoubleSide, 'goku hair must set DoubleSide');
  const hairGeo = goku.curvedHairGeo(0.08, 0.55, 0.14, 0.08);
  assert.ok(hairGeo.attributes.position.array.length > 0 && hairGeo.index.length > 0, 'curvedHairGeo must generate non-empty vertices and indices');
  let backSideOutlines = 0;
  goku.root.traverse(obj => {
    if (obj.material && obj.material.side === animeCtx.THREE.BackSide) backSideOutlines++;
  });
  assert.equal(backSideOutlines, 0, 'cel-shaded BackSide ink outline meshes must be removed in PBR pipeline');

  const itachi = new AnimeModel(animeScene, { id: 'itachi', color: '#11131a', accent: '#aa1522' }, false);
  assert.equal(itachi.pelvisRestOffset, 0, 'itachi must keep pelvisRestOffset 0');
  assert.ok(itachi.sharinganGroup && itachi.sharinganLeft && itachi.sharinganRight, 'itachi must build Sharingan eye group & irises');
  itachi.head.localToWorld = (v) => new Vector3(v.x, 2.78 + v.y, v.z);
  const eyes = itachi.getEyeWorldPositions();
  assert.ok(eyes.left.y > 2.8 && eyes.left.y < 2.95, `expected Itachi Sharingan eye height around 2.83, got ${eyes.left.y}`);

  // Also smoke-instantiate the 4 original characters (including avatar face disc path)
  for (const ch of [
    { id: 'detective', color: '#00d2d3', avatar: 'assets/detective.png' },
    { id: 'wizard', color: '#3742fa', avatar: 'assets/wizard.png' },
    { id: 'explorer', color: '#ffa502', avatar: 'assets/explorer.png' },
    { id: 'golem', color: '#ff4757', avatar: 'assets/golem.png' }
  ]) {
    const m = new AnimeModel(animeScene, ch);
    assert.equal(m.pelvisRestOffset, 0, `${ch.id} keeps original pelvisRestOffset 0`);
  }

  // Verify assets/models/goku.glb loads cleanly into realistic PBR materials, sRGB albedo, linear data maps, morph targets & spring belt
  const parseGlbJson = (relPath) => {
    const cleanRel = relPath.split('?')[0];
    const buf = fs.readFileSync(path.join(root, cleanRel));
    assert.equal(buf.readUInt32LE(0), 0x46546C67, `${cleanRel} must start with glTF magic header`);
    const jsonLen = buf.readUInt32LE(12);
    return JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
  };
  const gokuJson = parseGlbJson('assets/models/goku.glb');
  const glbTris = gokuJson.meshes.reduce((acc, m) => acc + (gokuJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(glbTris >= 22000 && glbTris <= 24000, `expected 22k-24k triangles in goku.glb, got ${glbTris}`);
  assert.equal(gokuJson.skins[0].joints.length, 31, 'expected 31 skeleton bones (Humanoid + 6 Hair + 2 Sash + 2 Fingers)');
  assert.equal(gokuJson.images.length, 3, 'expected 3 embedded 2K PBR images (Diffuse, Normal, Roughness)');

  const itachiJson = parseGlbJson('assets/models/itachi.glb');
  const itachiTris = itachiJson.meshes.reduce((acc, m) => acc + (itachiJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(itachiTris >= 25500 && itachiTris <= 27500, `expected ~26.5k triangles in itachi.glb, got ${itachiTris}`);
  assert.equal(itachiJson.skins[0].joints.length, 41, 'expected 41 skeleton bones (Humanoid + 8 Cloak + 4 Ponytail/Headband + Seal Fingers/Thumbs)');
  assert.equal(itachiJson.images.length, 6, 'expected 6 embedded 2K PBR images (Body D/N/R + Cloak D/N/R)');

  const candyJson = parseGlbJson('assets/models/candymal.glb');
  const candyTris = candyJson.meshes.reduce((acc, m) => acc + (candyJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(candyTris >= 16500 && candyTris <= 20000, `expected ~18k triangles in candymal.glb, got ${candyTris}`);
  assert.equal(candyJson.skins[0].joints.length, 25, 'expected 25 skeleton bones (Humanoid + Hoodie Flaps + Finger Curl)');
  assert.equal(candyJson.images.length, 6, 'expected 6 embedded 2K PBR images (Body D/N/R + Outfit D/N/R)');

  const fuzanJson = parseGlbJson('assets/models/fuzan.glb');
  const fuzanTris = fuzanJson.meshes.reduce((acc, m) => acc + (fuzanJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(fuzanTris >= 17000 && fuzanTris <= 20000, `expected ~18.5k triangles in fuzan.glb, got ${fuzanTris}`);
  assert.equal(fuzanJson.skins[0].joints.length, 25, 'expected 25 skeleton bones (Humanoid + Kurta Flaps + Finger Curl)');
  assert.equal(fuzanJson.images.length, 6, 'expected 6 embedded 2K PBR images (Body D/N/R + Outfit D/N/R)');

  const brahminJson = parseGlbJson('assets/models/fuzan_brahmin.glb');
  const brahminTris = brahminJson.meshes.reduce((acc, m) => acc + (brahminJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(brahminTris >= 12000 && brahminTris <= 17000, `expected ~14.6k triangles in fuzan_brahmin.glb, got ${brahminTris}`);
  assert.equal(brahminJson.skins[0].joints.length, 25, 'expected 25 matching skeleton bones in fuzan_brahmin.glb');
  assert.equal(brahminJson.images.length, 6, 'expected 6 embedded 2K PBR images in fuzan_brahmin.glb');
  assert.ok(Array.isArray(brahminJson.buffers) && brahminJson.buffers[0].byteLength > 0, 'fuzan_brahmin.glb must declare glTF binary buffer');

  const ubhamJson = parseGlbJson('assets/models/ubham.glb');
  const ubhamTris = ubhamJson.meshes.reduce((acc, m) => acc + (ubhamJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(ubhamTris >= 15000 && ubhamTris <= 23000, `expected ~17-19k triangles in ubham.glb, got ${ubhamTris}`);
  assert.equal(ubhamJson.skins[0].joints.length, 25, 'expected 25 skeleton bones (Humanoid + Haori Flaps + Finger Curl)');
  assert.equal(ubhamJson.images.length, 6, 'expected 6 embedded 2K PBR images (Body D/N/R + Outfit D/N/R)');
  assert.ok(Array.isArray(ubhamJson.buffers) && ubhamJson.buffers[0].byteLength > 0, 'ubham.glb must declare glTF binary buffer');

  const shilionJson = parseGlbJson('assets/models/shilion.glb');
  const shilionTris = shilionJson.meshes.reduce((acc, m) => acc + (shilionJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(shilionTris >= 15000 && shilionTris <= 26000, `expected ~20k-24k triangles in shilion.glb, got ${shilionTris}`);
  assert.equal(shilionJson.skins[0].joints.length, 25, 'expected 25 skeleton bones in shilion.glb');
  assert.equal(shilionJson.images.length, 6, 'expected 6 embedded 2K PBR images in shilion.glb');
  assert.ok(Array.isArray(shilionJson.buffers) && shilionJson.buffers[0].byteLength > 0, 'shilion.glb must declare glTF binary buffer');

  const activaJson = parseGlbJson('assets/models/activa_6g.glb');
  const activaTris = activaJson.meshes.reduce((acc, m) => acc + (activaJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(activaTris >= 12000 && activaTris <= 24000, `expected ~15.4k triangles in activa_6g.glb, got ${activaTris}`);
  assert.ok(activaJson.meshes.some(m => m.name === 'Wheel_Front') && activaJson.meshes.some(m => m.name === 'Wheel_Rear'), 'activa_6g.glb must export independent pivoting front/rear wheels');

  const raphJson = parseGlbJson('assets/models/raph.glb');
  const raphTris = raphJson.meshes.reduce((acc, m) => acc + (raphJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(raphTris >= 15000 && raphTris <= 20000, `expected ~16.8k triangles in raph.glb, got ${raphTris}`);
  assert.equal(raphJson.skins[0].joints.length, 25, 'expected 25 skeleton bones in raph.glb');
  assert.equal(raphJson.images.length, 6, 'expected 6 embedded 2K PBR images in raph.glb');

  const kabirJson = parseGlbJson('assets/models/kabir.glb');
  const kabirTris = kabirJson.meshes.reduce((acc, m) => acc + (kabirJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(kabirTris >= 17000 && kabirTris <= 21000, `expected ~18.8k triangles in kabir.glb, got ${kabirTris}`);
  assert.equal(kabirJson.skins[0].joints.length, 25, 'expected 25 skeleton bones in kabir.glb');
  assert.equal(kabirJson.images.length, 6, 'expected 6 embedded 2K PBR images in kabir.glb');

  const malaJson = parseGlbJson('assets/models/mala.glb');
  const malaTris = malaJson.meshes.reduce((acc, m) => acc + (malaJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(malaTris >= 16500 && malaTris <= 21000, `expected ~17.8k triangles in mala.glb, got ${malaTris}`);
  assert.equal(malaJson.skins[0].joints.length, 25, 'expected 25 skeleton bones in mala.glb');
  assert.equal(malaJson.images.length, 6, 'expected 6 embedded 2K PBR images in mala.glb');

  const peacockJson = parseGlbJson('assets/models/peacock.glb');
  const peacockTris = peacockJson.meshes.reduce((acc, m) => acc + (peacockJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(peacockTris >= 20000 && peacockTris <= 27000, `expected ~23.2k triangles in peacock.glb, got ${peacockTris}`);
  assert.equal(peacockJson.images.length, 3, 'expected 3 embedded 1K PBR images in peacock.glb');
  ['Peacock_Body', 'Peacock_Neck', 'Peacock_Head', 'Peacock_Wing_L', 'Peacock_Wing_R', 'Peacock_Leg_L', 'Peacock_Leg_R', 'Peacock_Tail', 'Peacock_Tail_Dome', 'Peacock_Tail_Quills'].forEach(nName => {
    assert.ok(peacockJson.nodes.some(n => n.name === nName), `peacock.glb must expose articulated node ${nName}`);
  });

  const fuzanAvatarJson = parseGlbJson('assets/models/fuzan_avatar.glb');
  const fuzanAvatarTris = fuzanAvatarJson.meshes.reduce((acc, m) => acc + (fuzanAvatarJson.accessors[m.primitives[0].indices].count / 3), 0);
  assert.ok(fuzanAvatarTris >= 7500 && fuzanAvatarTris <= 14000, `expected ~9.0k triangles in fuzan_avatar.glb, got ${fuzanAvatarTris}`);
  assert.equal(fuzanAvatarJson.skins[0].joints.length, 25, 'expected 25 skeleton bones in fuzan_avatar.glb');
  assert.equal(fuzanAvatarJson.images.length, 6, 'expected 6 embedded 2K PBR images in fuzan_avatar.glb');
  assert.ok(fuzanAvatarJson.meshes.some(m => m.name === 'Navi_Spear'), 'fuzan_avatar.glb must export Navi_Spear weapon mesh');
  fuzanAvatarJson.nodes.forEach((n, ni) => {
    if (Array.isArray(n.children)) {
      assert.equal(n.children.includes(ni), false, `fuzan_avatar.glb node ${n.name} (${ni}) must not include itself in children`);
    }
  });
  assert.ok(fs.existsSync(path.join(root, 'assets/audio/mala_peacock.mp3')), 'assets/audio/mala_peacock.mp3 must exist for Mala Ult cry');

  animeCtx.THREE.GLTFLoader = class {
    load(p, cb) {
      const targetJson = p.includes('activa') ? activaJson : (p.includes('mala') ? malaJson : (p.includes('kabir') ? kabirJson : (p.includes('raph') ? raphJson : (p.includes('itachi') ? itachiJson : (p.includes('candymal') ? candyJson : (p.includes('brahmin') ? brahminJson : (p.includes('fuzan') ? fuzanJson : (p.includes('ubham') ? ubhamJson : (p.includes('shilion') ? shilionJson : gokuJson)))))))));
      const rootNode = new AnimeGroup();
      if (targetJson.skins && targetJson.skins[0]) {
        const boneNames = targetJson.skins[0].joints.map(ji => targetJson.nodes[ji].name);
        boneNames.forEach(bn => {
          const b = new AnimeGroup();
          b.isBone = true;
          b.name = bn;
          rootNode.add(b);
        });
      }
      targetJson.meshes.forEach(m => {
        const sm = new MockSkinnedMesh(new Geometry(), new AnimeMaterial({ map: {}, normalMap: {}, roughnessMap: {} }));
        sm.name = m.name;
        if (m.name === 'Goku_Skin' || m.name === 'Itachi_Skin') {
          sm.morphTargetDictionary = { brow_angry: 0, mouth_shout: 1, eyes_squint: 2 };
          sm.morphTargetInfluences = [0, 0, 0];
        }
        rootNode.add(sm);
      });
      cb({ scene: rootNode });
    }
  };
  const gokuRigged = new AnimeModel(animeScene, { id: 'goku', color: '#ff6200', modelPath: 'assets/models/goku.glb' });
  assert.equal(gokuRigged.hasSkinnedGlb, true, 'goku must bind skinned goku.glb skeleton');
  assert.equal(gokuRigged.pelvisRestOffset, 0.17, 'skinned goku.glb must ground feet with pelvisRestOffset 0.17');

  const meshesByName = {};
  gokuRigged.meshParts.forEach(m => { meshesByName[m.name] = m; });
  assert.ok(meshesByName.Goku_Skin.material instanceof PhysicalMaterial, 'skin must use MeshPhysicalMaterial');
  assert.equal(meshesByName.Goku_Skin.material.clearcoat, 0.15, 'skin clearcoat must be 0.15');
  assert.equal(meshesByName.Goku_Skin.material.roughness, 0.45, 'skin roughness must be 0.45');
  assert.equal(meshesByName.Goku_Skin.material.map.encoding, animeCtx.THREE.sRGBEncoding, 'albedo map must use sRGBEncoding');
  assert.equal(meshesByName.Goku_Skin.material.normalMap.encoding, animeCtx.THREE.LinearEncoding, 'normalMap must remain LinearEncoding');
  assert.equal(meshesByName.Goku_Skin.material.roughnessMap.encoding, animeCtx.THREE.LinearEncoding, 'roughnessMap must remain LinearEncoding');
  assert.ok(meshesByName.Goku_Face_Details.material instanceof PhysicalMaterial && meshesByName.Goku_Face_Details.material.clearcoat === 1.0 && meshesByName.Goku_Face_Details.material.roughness === 0.05, 'eyes must use glossy clearcoat 1.0 PBR');
  assert.equal(meshesByName.Goku_Gi.material.roughness, 0.85, 'Gi cloth roughness must be 0.85');
  assert.equal(meshesByName.Goku_Boots_Obi.material.roughness, 0.55, 'Boots material roughness must be 0.55');
  assert.equal(meshesByName.Goku_Boots_Obi.material.metalness, 0.05, 'Boots material metalness must be 0.05');
  assert.equal(meshesByName.Goku_Hair.material.alphaTest, 0.5, 'GLB hair must set alphaTest 0.5');

  // Verify morph targets + velocity spring belt + pooled energy light
  gokuRigged.updateAnimation('super_attack', 1, 0.1, 0.1, 'kamehameha', 'hit_high', false, { vx: 5.0, vy: 2.0 });
  assert.ok(meshesByName.Goku_Skin.morphTargetInfluences[1] > 0.5, 'mouth_shout morph target must activate during super_attack');
  assert.ok(Math.abs(gokuRigged.gokuSashL.rotation.z) > 0.01, 'velocity-driven spring sash bone must swing under vx/vy');
  assert.ok(gokuRigged.gokuHairMat.emissive.value === 0xffb700, 'Goku hair material must turn glowing SSJ gold on Kamehameha');

  // Verify assets/models/itachi.glb loads cleanly into 6 PBR meshes, Sharingan eye anchoring, dual-seal fingers & cloak/ponytail dynamics
  const itachiRigged = new AnimeModel(animeScene, { id: 'itachi', color: '#54243c', modelPath: 'assets/models/itachi.glb?v=1.0' });
  assert.equal(itachiRigged.hasSkinnedGlb, true, 'itachi must bind skinned itachi.glb skeleton');
  assert.equal(itachiRigged.pelvisRestOffset, 0.17, 'skinned itachi.glb must use 7.5-head pelvisRestOffset 0.17');

  const itachiMeshes = {};
  itachiRigged.meshParts.forEach(m => { itachiMeshes[m.name] = m; });
  assert.ok(itachiMeshes.Itachi_Skin.material instanceof PhysicalMaterial && itachiMeshes.Itachi_Skin.material.roughness === 0.45, 'Itachi skin must use PBR PhysicalMaterial');
  assert.ok(itachiMeshes.Itachi_Face_Eyes.material instanceof PhysicalMaterial && itachiMeshes.Itachi_Face_Eyes.material.clearcoat === 1.0, 'Itachi Sharingan eyes must use glossy clearcoat 1.0 PBR');
  assert.equal(itachiMeshes.Itachi_Metal.material.metalness, 0.85, 'Itachi metal headband/necklace/ring must use brushed metalness 0.85');
  assert.equal(itachiMeshes.Itachi_Metal.material.roughness, 0.28, 'Itachi metal material must use roughness 0.28');
  assert.equal(itachiMeshes.Itachi_Cloak.material.roughness, 0.85, 'Itachi Akatsuki cloak must use woven cloth roughness 0.85');
  assert.equal(itachiMeshes.Itachi_Gear_Cloth.material.roughness, 0.85, 'Itachi gear/trousers/wraps must use woven cloth roughness 0.85');
  assert.equal(itachiMeshes.Itachi_Hair.material.alphaTest, 0.5, 'Itachi hair must set alphaTest 0.5');

  itachiRigged.head.localToWorld = (v) => new Vector3(v.x, 2.83 + v.y, v.z);
  const itachiEyes = itachiRigged.getEyeWorldPositions();
  assert.ok(itachiEyes.left.y > 2.94 && itachiEyes.left.y < 2.99, `expected 7.5-head Itachi Sharingan eye world Y ~2.961, got ${itachiEyes.left.y}`);
  assert.ok(Math.abs(itachiRigged.sharinganGroup.children[0].position.z - 0.232) < 0.01, 'Itachi Sharingan ring must sit flush on 7.5-head GLB iris');

  itachiRigged.updateHandPose(1, 'seal', 1.0);
  assert.ok(Math.abs(itachiRigged.itachiSealBones.rightIM.rotation.z) < 0.15, 'Itachi 2-finger shinobi seal must extend Index/Middle straight');
  assert.ok(itachiRigged.itachiSealBones.rightRP.rotation.z < -1.0, 'Itachi 2-finger shinobi seal must curl Ring/Pinky inward');
  for (let i = 0; i < 4; i++) {
    itachiRigged.updateAnimation('walk_fwd', 1, 0.05, 0.1 + i * 0.05, 'amaterasu', 'idle', false, { vx: 4.5, vy: 0 });
  }
  assert.ok(Math.abs(itachiRigged.itachiCloakSkirtBones[0].bone.rotation.x) > 0.01, 'Itachi cloak skirt bones must sway dynamically on movement');
  assert.ok(Math.abs(itachiRigged.itachiPonytailBones[0].rotation.x) + Math.abs(itachiRigged.itachiPonytailBones[0].rotation.z) > 0.01, 'Itachi ponytail root must sway with velocity');
  assert.ok(Math.abs(itachiRigged.itachiHeadbandTailBone.rotation.z) + Math.abs(itachiRigged.itachiHeadbandTailBone.rotation.x) > 0.01, 'Itachi headband tails must flutter dynamically');

  // Verify Sharingan bright red glow during super_charge & 5s Susanoo guardian stance + punch surge on real HumanoidFighter3D
  itachiRigged.updateAnimation('super_charge', 1, 0.05, 0.4, 'amaterasu', 'idle', false);
  assert.ok(itachiRigged.eyeLight.intensity >= 5.5, `Itachi eyeLight must glow intensely crimson on Amaterasu charge, got ${itachiRigged.eyeLight.intensity}`);
  itachiRigged.updateAnimation('idle', 1, 0.05, 0.1, 'amaterasu', 'idle', false, { vx: 0, vy: 0, susanoo: true, susanooPunch: false, susanooTimeLeft: 4.2 });
  assert.equal(itachiRigged.susanooGroup.visible, true, 'Susanoo guardian ribcage/arm must remain visible across 5s window while idling/moving');
  itachiRigged.updateAnimation('punch_3', 1, 0.05, 0.16, 'amaterasu', 'idle', false, { vx: 0, vy: 0, susanoo: true, susanooPunch: true, susanooTimeLeft: 3.5 });
  assert.equal(itachiRigged.susanooGroup.visible, true, 'Susanoo spectral punch rig must activate cleanly on punch_3 susanoo proc');
  assert.ok(itachiRigged.susanooArm.position.x > 0.5, 'Susanoo arm must surge forward during strike');

  // Verify assets/models/candymal.glb loads cleanly into 7 PBR meshes, grounded sneakers (offset 0.03), & swaying hoodie flaps
  const candyRigged = new AnimeModel(animeScene, { id: 'candymal', color: '#32496d', modelPath: 'assets/models/candymal.glb?v=1.0' });
  assert.equal(candyRigged.hasSkinnedGlb, true, 'candymal must bind skinned candymal.glb skeleton');
  assert.equal(candyRigged.pelvisRestOffset, 0.03, 'candymal 162cm proportions must use pelvisRestOffset 0.03');

  const candyMeshes = {};
  candyRigged.meshParts.forEach(m => { candyMeshes[m.name] = m; });
  assert.ok(candyMeshes.Candy_Skin.material instanceof PhysicalMaterial && candyMeshes.Candy_Skin.material.roughness === 0.78 && candyMeshes.Candy_Skin.material.clearcoat === 0.0, 'Candy MAL skin must use matte calibrated PBR PhysicalMaterial (roughness 0.78, clearcoat 0)');
  assert.ok(candyMeshes.Candy_Face_Eyes.material instanceof PhysicalMaterial && candyMeshes.Candy_Face_Eyes.material.clearcoat === 1.0, 'Candy MAL eyes must use glossy clearcoat 1.0 PBR');
  assert.equal(candyMeshes.Candy_Hair.material.alphaTest, 0.5, 'Candy MAL hair must set alphaTest 0.5');
  assert.equal(candyMeshes.Candy_Hoodie_Cloth.material.roughness, 0.85, 'Candy MAL hoodie cloth must use roughness 0.85');
  assert.equal(candyMeshes.Candy_Cargo_Pants.material.roughness, 0.85, 'Candy MAL cargo pants must use roughness 0.85');
  assert.equal(candyMeshes.Candy_Sneakers.material.roughness, 0.55, 'Candy MAL sneakers must use roughness 0.55');
  assert.equal(candyMeshes.Candy_Metal.material.metalness, 0.85, 'Candy MAL zippers must use brushed metalness 0.85');
  assert.equal(candyRigged.candyHoodieFlaps.length, 2, 'Candy MAL must bind both hoodie flap cloth bones');
  candyRigged.updateAnimation('walk_fwd', 1, 0.05, 0.2, 'umang_goli', 'idle', false, { vx: 4.0, vy: 0 });
  assert.ok(Math.abs(candyRigged.candyHoodieFlaps[0].rotation.x) > 0.01, 'Candy MAL open hoodie flaps must sway during movement');
  assert.ok(candyRigged.umangPropGroup && candyRigged.umangPacket && candyRigged.umangGoli, 'Candy MAL must initialize Umang Vati packet & green goli prop');
  candyRigged.updateAnimation('super_charge', 1, 0.1, 0.6, 'umang_goli', 'idle', false, { vx: 0, vy: 0 });
  assert.equal(candyRigged.umangPropGroup.visible, true, 'Umang Vati packet & goli must be visible while eating');
  candyRigged.updateAnimation('drunk_windmill', 1, 0.1, 0.2, 'umang_goli', 'idle', false, { vx: 3.0, vy: 0, drunk: true, drunkTimeLeft: 10.5 });
  assert.equal(candyRigged.dizzyStars.visible, true, 'Spinning dizzy stars must appear overhead during drunken frenzy');
  for (let i = 0; i < 8; i++) candyRigged.updateAnimation('walk_back', 1, 0.05, i * 0.05);
  assert.ok(candyRigged.modelGroup.rotation.y < -0.2, `walk_back facing=1 must look backward (negative Y), got ${candyRigged.modelGroup.rotation.y}`);
  for (let i = 0; i < 8; i++) candyRigged.updateAnimation('idle', 1, 0.05, i * 0.05);
  assert.ok(candyRigged.modelGroup.rotation.y > 0.2, `idle facing=1 must face opponent again, got ${candyRigged.modelGroup.rotation.y}`);

  // Verify assets/models/fuzan.glb loads cleanly into 7 PBR meshes, sandals, accessories & kurta flap dynamics
  const fuzanRigged = new AnimeModel(animeScene, { id: 'fuzan', color: '#243963', modelPath: 'assets/models/fuzan.glb?v=1.0' });
  assert.equal(fuzanRigged.hasSkinnedGlb, true, 'fuzan must bind skinned fuzan.glb skeleton');
  const fuzanMeshes = {};
  fuzanRigged.meshParts.forEach(m => { fuzanMeshes[m.name] = m; });
  assert.ok(fuzanMeshes.Fuzan_Skin.material instanceof PhysicalMaterial && fuzanMeshes.Fuzan_Skin.material.roughness === 0.78 && fuzanMeshes.Fuzan_Skin.material.clearcoat === 0.0, 'Fuzan skin must use matte-warm PBR PhysicalMaterial (roughness 0.78, clearcoat 0)');
  assert.ok(fuzanMeshes.Fuzan_Face_Eyes.material instanceof PhysicalMaterial && fuzanMeshes.Fuzan_Face_Eyes.material.clearcoat === 1.0, 'Fuzan eyes must use glossy clearcoat 1.0 PBR');
  assert.equal(fuzanMeshes.Fuzan_Hair.material.alphaTest, 0.5, 'Fuzan curly hair must set alphaTest 0.5');
  assert.equal(fuzanMeshes.Fuzan_Panjabi_Cloth.material.roughness, 0.85, 'Fuzan indigo Panjabi cloth must use roughness 0.85');
  assert.equal(fuzanMeshes.Fuzan_Jeans_Cloth.material.roughness, 0.85, 'Fuzan denim jeans must use roughness 0.85');
  assert.equal(fuzanMeshes.Fuzan_Sandals.material.roughness, 0.55, 'Fuzan leather Kolhapuri sandals must use roughness 0.55');
  assert.equal(fuzanMeshes.Fuzan_Accessories.material.metalness, 0.55, 'Fuzan pendant/kada/rakhi accessories must use metalness 0.55');
  assert.equal(fuzanRigged.fuzanKurtaFlaps.length, 2, 'Fuzan Mistisuji must bind both Kurta_Flap_L/R cloth bones');
  fuzanRigged.updateAnimation('walk_fwd', 1, 0.05, 0.2, 'imposter_brahmin', 'idle', false, { vx: 4.5, vy: 0 });
  assert.ok(Math.abs(fuzanRigged.fuzanKurtaFlaps[0].rotation.z) + Math.abs(fuzanRigged.fuzanKurtaFlaps[0].rotation.x) > 0.02, 'Fuzan Panjabi kurta flaps must sway dynamically during movement');
  assert.ok(fuzanRigged.fuzanCigGroup && fuzanRigged.fuzanHangerL && fuzanRigged.fuzanHangerR, 'Fuzan must initialize mouth cigarette and two hand coat hangers');
  for (let i = 0; i < 6; i++) fuzanRigged.updateAnimation('super_charge', 1, 0.05, 0.5 + i * 0.05, 'imposter_brahmin', 'idle', false, { vx: 0, vy: 0 });
  assert.ok(fuzanRigged.brahminRig && fuzanRigged.brahminRig.root.visible === true && fuzanRigged.defaultRig.root.visible === false, 'Fuzan must transform into Brahmin GLB during Imposter Brahmin ult');
  assert.equal(fuzanRigged.fuzanCigGroup.visible, true, 'Mouth burning cigarette must appear during Imposter Brahmin charge');
  assert.equal(fuzanRigged.fuzanHangerL.visible, true, 'Left red coat hanger must appear during Imposter Brahmin charge');
  assert.equal(fuzanRigged.fuzanHangerR.visible, true, 'Right green coat hanger must appear during Imposter Brahmin charge');
  assert.equal(fuzanRigged.fuzanHangerL.userData.barColor, 0xff1e2d, 'Left coat hanger must be red');

  // Verify assets/models/ubham.glb loads cleanly into 7 PBR meshes, sneakers, Haori flaps & crescent accessories
  const ubhamRigged = new AnimeModel(animeScene, { id: 'ubham', color: '#74399e', modelPath: 'assets/models/ubham.glb?v=1.0' });
  assert.equal(ubhamRigged.hasSkinnedGlb, true, 'ubham must bind skinned ubham.glb skeleton');
  const ubhamMeshes = {};
  ubhamRigged.meshParts.forEach(m => { ubhamMeshes[m.name] = m; });
  assert.ok(ubhamMeshes.Ubham_Skin.material instanceof PhysicalMaterial && ubhamMeshes.Ubham_Skin.material.roughness === 0.78 && ubhamMeshes.Ubham_Skin.material.clearcoat === 0.0, 'Ubham skin must use matte calibrated PBR PhysicalMaterial (roughness 0.78, clearcoat 0)');
  assert.ok(ubhamMeshes.Ubham_Face_Eyes.material instanceof PhysicalMaterial && ubhamMeshes.Ubham_Face_Eyes.material.clearcoat === 1.0, 'Ubham eyes must use glossy clearcoat 1.0 PBR');
  assert.equal(ubhamMeshes.Ubham_Hair.material.alphaTest, 0.5, 'Ubham spiky hair must set alphaTest 0.5');
  assert.equal(ubhamMeshes.Ubham_Haori_Cloth.material.roughness, 0.85, 'Ubham purple-hex Haori + tee cloth must use roughness 0.85');
  assert.equal(ubhamMeshes.Ubham_Cargo_Pants.material.roughness, 0.85, 'Ubham cargo pants must use roughness 0.85');
  assert.equal(ubhamMeshes.Ubham_Sneakers.material.roughness, 0.55, 'Ubham sneakers must use roughness 0.55');
  assert.equal(ubhamMeshes.Ubham_Metal.material.metalness, 0.85, 'Ubham silver crescent pendant must use brushed metalness 0.85');
  assert.equal(ubhamMeshes.Ubham_Face_Beard.material.roughness, 0.82, 'Ubham beard & mustache must use matte beard PBR roughness 0.82');
  assert.ok(ubhamMeshes.Ubham_Glasses_Frame.material instanceof PhysicalMaterial && ubhamMeshes.Ubham_Glasses_Frame.material.roughness === 0.18 && ubhamMeshes.Ubham_Glasses_Frame.material.clearcoat === 0.85, 'Ubham rectangular black glasses frame must use glossy acetate PBR');
  assert.ok(ubhamMeshes.Ubham_Glasses_Lens.material.transparent && ubhamMeshes.Ubham_Glasses_Lens.material.opacity === 0.16, 'Ubham glasses lenses must use clear glass PBR');
  assert.equal(ubhamRigged.ubhamHaoriFlaps.length, 2, 'Screenshot Ubham must bind both Haori_Flap_L/R cloth bones');
  assert.ok(ubhamRigged.ubhamRifleGroup && ubhamRigged.ubhamRifleParts, 'Screenshot Ubham must build 3D Valorant rifle prop');
  ubhamRigged.updateAnimation('walk_fwd', 1, 0.05, 0.2, 'skin_roulette', 'idle', false, { vx: 4.5, vy: 0 });
  assert.ok(Math.abs(ubhamRigged.ubhamHaoriFlaps[0].rotation.z) + Math.abs(ubhamRigged.ubhamHaoriFlaps[0].rotation.x) > 0.02, 'Ubham Haori flaps must sway dynamically during movement');
  // Verify dynamic skin swap morphs Ubham hair/Haori/gun and restores cleanly
  ubhamRigged.updateAnimation('super_attack', 1, 0.05, 0.2, 'skin_roulette', 'idle', false, { vx: 0, vy: 0, ubhamSkinId: 'champions', ubhamRifle: true });
  assert.equal(ubhamRigged.ubhamRifleGroup.visible, true, '3D Valorant rifle must appear when equipped in Skin Roulette');
  assert.equal(ubhamRigged.ubhamDressAuraGroup.visible, true, 'Glowing dress aura must radiate in pulled skin color');
  assert.equal(ubhamRigged.ubhamDressAuraParts.ringMat.color.value, 0xfacc15, 'Champions 2025 dress aura must glow gold (0xfacc15)');
  assert.equal(ubhamMeshes.Ubham_Hair.material.emissive.value, 0xf59e0b, 'Champions 2025 form must morph Ubham hair to glowing gold-white');
  assert.equal(ubhamMeshes.Ubham_Haori_Cloth.material.emissive.value, 0xf59e0b, 'Champions 2025 form must morph Ubham Haori to Champions gold glow');
  assert.equal(ubhamRigged.ubhamRifleParts.accentMat.color.value, 0xfacc15, 'Rifle accent must match Champions 2025 Gold');
  ubhamRigged.updateAnimation('victory_dance', 1, 0.05, 0.6, 'skin_roulette', 'idle', false, { vx: 0, vy: 0, ubhamSkinId: 'champions', ubhamRifle: false, ubhamPhonePose: true, ubhamPhotoFlash: true });
  assert.equal(ubhamRigged.ubhamPhoneGroup.visible, true, 'Smartphone must appear in Ubham hand during KO victory photo pose');
  assert.equal(ubhamRigged.ubhamPhoneFlashMesh.visible, true, 'Smartphone flash must illuminate on victory snap');
  assert.equal(ubhamRigged.ubhamDressAuraGroup.visible, true, 'Dress color aura must remain visible through victory');
  ubhamRigged.updateAnimation('idle', 1, 0.05, 0.2, 'skin_roulette', 'idle', false, { vx: 0, vy: 0, ubhamSkinId: null, ubhamRifle: false });
  assert.equal(ubhamRigged.ubhamRifleGroup.visible, false, '3D rifle must hide after Skin Roulette ends');
  assert.equal(ubhamMeshes.Ubham_Hair.material.emissiveIntensity, 0.0, 'Original Ubham black hair emissive must restore cleanly');

  // Verify assets/models/shilion.glb loads cleanly into 7 PBR meshes, Activa scooty, Diet Coke & Black Dog transform
  const shilionRigged = new AnimeModel(animeScene, { id: 'shilion', color: '#566346', modelPath: 'assets/models/shilion.glb?v=1.7' });
  assert.equal(shilionRigged.hasSkinnedGlb, true, 'shilion must bind skinned shilion.glb skeleton');
  const shilionMeshes = {};
  shilionRigged.meshParts.forEach(m => { shilionMeshes[m.name] = m; });
  assert.ok(shilionMeshes.Shilion_Skin && shilionMeshes.Shilion_Hair && shilionMeshes.Shilion_Jacket_Cloth && shilionMeshes.Shilion_Pants_Cloth && shilionMeshes.Shilion_Shoes && shilionMeshes.Shilion_Metal, 'shilion.glb must expose skin, hair, and outfit PBR meshes');
  assert.equal(shilionMeshes.Shilion_Skin.material.roughness, 0.78, 'Shi Lion skin must use matte calibrated PBR roughness 0.78');
  assert.equal(shilionMeshes.Shilion_Hair.material.alphaTest, 0.5, 'Shi Lion hair must set alphaTest 0.5');
  assert.equal(shilionMeshes.Shilion_Jacket_Cloth.material.roughness, 0.85, 'Shi Lion varsity jacket cloth must use roughness 0.85');
  assert.equal(shilionMeshes.Shilion_Shoes.material.roughness, 0.55, 'Shi Lion sneakers must use roughness 0.55');
  assert.equal(shilionRigged.shilionJacketFlaps.length, 2, 'Shi Lion must bind both Jacket_Flap_L/R cloth bones');
  assert.ok(shilionRigged.shilionScootyGroup && shilionRigged.shilionDietCokeGroup && shilionRigged.shilionRageGroup && shilionRigged.shilionWhistleGroup, 'Shi Lion must build Activa Scooty, Diet Coke can, rage vein & whistle wave props');
  shilionRigged.updateAnimation('super_charge', 1, 0.05, 0.35, 'activa_crash', 'idle', false, { vx: 0, vy: 0, shilionScooty: true, shilionDietCoke: false });
  assert.equal(shilionRigged.shilionWhistleGroup.visible, true, 'Whistle waves must show while Shi Lion whistles for Activa');
  assert.ok(shilionRigged.shilionScootyGroup.position.z < -0.5, 'Activa scooty must glide in from behind during whistle');
  shilionRigged.updateAnimation('super_charge', 1, 0.05, 1.20, 'activa_crash', 'idle', false, { vx: 0, vy: 0, shilionScooty: true, shilionDietCoke: false });
  assert.ok(shilionRigged.pelvis.position.y > 2.0 && shilionRigged.pelvis.rotation.x > 0.5, 'Shi Lion must vault and frontflip onto the Activa seat');
  shilionRigged.updateAnimation('super_charge', 1, 0.05, 1.85, 'activa_crash', 'idle', false, { vx: 0, vy: 0, shilionScooty: true, shilionDietCoke: true });
  assert.equal(shilionRigged.pelvis.rotation.x, 0, 'Pelvis X rotation must reset cleanly after landing on Activa');
  assert.ok(shilionRigged.shilionDietCokeGroup.position.z > 0.6, 'Diet Coke can must start dropping high from above into raised palm during Beat 3');
  shilionRigged.updateAnimation('super_charge', 1, 0.05, 2.55, 'activa_crash', 'idle', false, { vx: 0, vy: 0, shilionScooty: true, shilionDietCoke: true });
  assert.ok(Math.abs(shilionRigged.shilionDietCokeGroup.position.z - 0.075) < 0.01, 'Diet Coke can must settle cleanly into Shi Lion hand after catch');
  shilionRigged.updateAnimation('super_attack', 1, 0.05, 0.3, 'activa_crash', 'idle', false, { vx: 10.0, vy: 0, shilionScooty: true, shilionDietCoke: true });
  assert.equal(shilionRigged.shilionScootyGroup.visible, true, 'Activa scooty must be visible during Activa Crash ride');
  assert.equal(shilionRigged.shilionDietCokeGroup.visible, true, 'Diet Coke can must be visible in Shi Lion hand during ride');
  ubhamRigged.updateAnimation('idle', -1, 0.05, 0.1, null, 'hit_high', false, { vx: 0, vy: 0, blackDogForm: true });
  assert.equal(ubhamRigged.blackDogGroup.visible, true, 'Opponent must transform visually into 3D Black Dog when blackDogForm=true');
  assert.equal(ubhamRigged.modelGroup.visible, false, 'Opponent humanoid mesh must hide while morphed into Black Dog');
  ubhamRigged.updateAnimation('idle', -1, 0.05, 0.1, null, 'hit_high', false, { vx: 0, vy: 0, blackDogForm: false });
  assert.equal(ubhamRigged.modelGroup.visible, true, 'Opponent humanoid mesh must restore cleanly when blackDogForm ends');

  // Verify assets/models/raph.glb loads cleanly into 7 PBR meshes, matte skin, curly hair & protein shaker prop
  const raphRigged = new AnimeModel(animeScene, { id: 'raph', color: '#e2e8f0', modelPath: 'assets/models/raph.glb?v=1.1' });
  assert.equal(raphRigged.hasSkinnedGlb, true, 'raph must bind skinned raph.glb skeleton');
  const raphMeshes = {};
  raphRigged.meshParts.forEach(m => { raphMeshes[m.name] = m; });
  assert.ok(raphMeshes.Raph_Skin && raphMeshes.Raph_Face_Eyes && raphMeshes.Raph_Hair && raphMeshes.Raph_Tee_Cloth && raphMeshes.Raph_Pants_Cloth && raphMeshes.Raph_Shoes && raphMeshes.Raph_Face_Beard, 'raph.glb must expose all 7 gym-bro PBR meshes');
  assert.equal(raphMeshes.Raph_Skin.material.roughness, 0.78, 'Fatta Master Raph skin must use matte PBR roughness 0.78');
  assert.equal(raphMeshes.Raph_Hair.material.alphaTest, 0.5, 'Raph curly hair must set alphaTest 0.5');
  assert.ok(raphRigged.raphShakerGroup, 'Raph must build in-hand protein shaker prop');

  // Verify assets/models/kabir.glb loads cleanly into all 9 PBR meshes, matte skin, aviators & Love Sign prop
  const kabirRigged = new AnimeModel(animeScene, { id: 'kabir', color: '#ef4444', modelPath: 'assets/models/kabir.glb?v=1.0' });
  assert.equal(kabirRigged.hasSkinnedGlb, true, 'kabir must bind skinned kabir.glb skeleton');
  const kabirMeshes = {};
  kabirRigged.meshParts.forEach(m => { kabirMeshes[m.name] = m; });
  assert.ok(kabirMeshes.Kabir_Skin && kabirMeshes.Kabir_Face_Eyes && kabirMeshes.Kabir_Hair && kabirMeshes.Kabir_Coat_Cloth && kabirMeshes.Kabir_Pants_Cloth && kabirMeshes.Kabir_Shoes && kabirMeshes.Kabir_Face_Beard && kabirMeshes.Kabir_Glasses_Frame && kabirMeshes.Kabir_Glasses_Lens, 'kabir.glb must expose all 9 PBR meshes');
  assert.equal(kabirMeshes.Kabir_Skin.material.roughness, 0.78, 'Kabir Singh skin must use matte PBR roughness 0.78');
  assert.ok(kabirRigged.kabirHeartGroup, 'Kabir Singh must build in-hand crimson Love Sign prop');
  kabirRigged.updateAnimation('super_charge', 1, 0.05, 0.45, 'love_nuke', 'idle', false, { vx: 0, vy: 0, kabirHeart: true });
  assert.equal(kabirRigged.kabirHeartGroup.visible, true, 'Love Sign prop must display in hand during charge');
  raphRigged.updateAnimation('raph_defeat_slump', 1, 0.05, 0.2, null, 'idle', false, { vx: 0, vy: 0 });
  assert.ok(raphRigged.joints.head.rotation.x > 0.2, 'Defeated Raph slump pose must bow head downward looking at floor');
  raphRigged.updateAnimation('raph_look_kabir', 1, 0.05, 0.2, null, 'idle', false, { vx: 0, vy: 0 });
  assert.ok(raphRigged.joints.head.rotation.y < -0.1, 'Raph look-up pose must turn head toward arriving Kabir');
  kabirRigged.updateAnimation('kabir_walk_slow', 1, 0.05, 0.4, null, 'idle', false, { vx: 0, vy: 0 });
  kabirRigged.updateAnimation('kabir_comfort', 1, 0.05, 0.2, null, 'idle', false, { vx: 0, vy: 0 });
  assert.ok(kabirRigged.joints.rightShoulder.rotation.x < -0.2, 'Kabir comfort pose must extend supportive arm toward Raph');
  kabirRigged.updateAnimation('kabir_ignite', 1, 0.05, 0.2, null, 'idle', false, { vx: 0, vy: 0, kabirHeart: true });
  assert.equal(kabirRigged.kabirHeartGroup.visible, true, 'Kabir ignite pose must illuminate Love Sign in hand');
  vm.runInContext(fs.readFileSync(path.join(root, 'js/characters.js'), 'utf8'), animeCtx);
  assert.equal(animeCtx.window.CHARACTERS.length, 12, 'Character select roster must have 12 fighters including Mala the Mayur King Boss');
  assert.equal(animeCtx.window.CHARACTERS.some(c => c.id === 'mala'), true, 'Mala the Mayur King must be present on Character Select');
  assert.equal(animeCtx.window.CHARACTERS.some(c => c.id === 'kabir'), false, 'Kabir Singh must not appear as a separate selectable character');
  assert.equal(animeCtx.window.getCharacterById('kabir').id, 'kabir', 'getCharacterById("kabir") must still resolve Kabir Stage-2 pack config');

  // Verify assets/models/mala.glb loads cleanly into 8 PBR meshes (photo face, gold glasses & crown)
  const malaRigged = new AnimeModel(animeScene, { id: 'mala', color: '#0d9488', modelPath: 'assets/models/mala.glb?v=1.1' });
  assert.equal(malaRigged.hasSkinnedGlb, true, 'mala must bind skinned mala.glb skeleton');
  const malaMeshes = {};
  malaRigged.meshParts.forEach(m => { malaMeshes[m.name] = m; });
  assert.ok(malaMeshes.Mala_Skin && malaMeshes.Mala_Hair && malaMeshes.Mala_Robe_Cloth && malaMeshes.Mala_Pants_Cloth && malaMeshes.Mala_Shoes && malaMeshes.Mala_Crown && malaMeshes.Mala_Glasses_Frame && malaMeshes.Mala_Glasses_Lens, 'mala.glb must expose all 8 PBR meshes including gold glasses & crown');
  assert.equal(malaMeshes.Mala_Skin.material.roughness, 0.78, 'Mala skin must use matte PBR roughness 0.78');
  assert.ok(malaRigged.malaTailFanGroup && malaRigged.malaCrestCrown && malaRigged.malaWingL && malaRigged.malaWingR && malaRigged.malaWhistleFX, 'Mala must build Peacock Hybrid tail fan, crest crown, wings & whistle FX');
  malaRigged.updateAnimation('super_charge', 1, 0.05, 1.35, 'mayur_hybrid', 'idle', false, { vx: 0, vy: 0, malaHybrid: true });
  assert.equal(malaRigged.malaTailFanGroup.visible, true, 'Human-Peacock Hybrid tail fan must bloom in hybrid state');
  assert.equal(malaRigged.malaCrestCrown.visible, true, 'Hybrid peacock crest crown must bloom in hybrid state');
  malaRigged.updateAnimation('idle', 1, 0.05, 0.2, null, 'idle', false, { vx: 0, vy: 0, malaWhistle: true, malaHybrid: false });
  assert.equal(malaRigged.malaWhistleFX.visible, true, 'Whistle soundwaves must appear when calling small birds');
  assert.equal(malaRigged.malaTailFanGroup.visible, false, 'Hybrid plumage must hide when malaHybrid=false');
  malaRigged.updateAnimation('victory_dance', 1, 0.05, 0.4, null, 'idle', false, { vx: 0, vy: 0 });
  assert.ok(Math.abs(malaRigged.joints.leftShoulder.rotation.z) > 0.5, 'Mala victory rain dance must flare arms wide like peacock wings');
  assert.equal(animeCtx.window.TAG_PARTNERS.kabir.isTagPartner, true, 'Kabir Singh must be tagged as Raph Stage-2 partner pack');
  {
    const preloaded = [];
    const audioCreated = [];
    class MockAudio {
      constructor(src) {
        this.src = src;
        this.volume = 1;
        this.loop = false;
        this.paused = false;
        this.currentTime = 0;
        audioCreated.push(this);
      }
      play() { return Promise.resolve(); }
      pause() { this.paused = true; }
    }
    const audCtx = {
      window: {},
      document: { addEventListener() {} },
      fetch: (url) => { preloaded.push(url); return Promise.resolve({ ok: false }); },
      Audio: MockAudio,
      setInterval: () => 123,
      clearInterval: () => {},
      console
    };
    vm.createContext(audCtx);
    vm.runInContext(fs.readFileSync(path.join(root, 'js/audio.js'), 'utf8'), audCtx);
    const se = audCtx.window.soundEngine;
    assert.ok(preloaded.some(u => u.includes('assets/audio/kabir_entry.mp3')), 'SoundEngine must preload kabir_entry.mp3 (13s-45s cut)');
    assert.equal(se.startKabirEntryBGM(), true, 'startKabirEntryBGM must start entry BGM handle');
    assert.ok(se.kabirBgmHandle !== null && audioCreated.some(a => a.src.includes('kabir_entry.mp3')), 'kabirBgmHandle must track active kabir_entry.mp3 playback');
    se.stopKabirEntryBGM();
    assert.equal(se.kabirBgmHandle, null, 'stopKabirEntryBGM must clear active entry BGM when fight starts');
    assert.equal(audioCreated[audioCreated.length - 1].paused, true, 'stopKabirEntryBGM must pause/stop the Audio instance');
  }
  raphRigged.updateAnimation('super_charge', 1, 0.05, 0.85, 'fetta_cloud', 'idle', false, { vx: 0, vy: 0, raphShaker: true });
  assert.equal(raphRigged.raphShakerGroup.visible, true, 'Protein shaker prop must show while shaking Fetta Cloud charge');
  raphRigged.updateAnimation('idle', 1, 0.05, 0.1, 'fetta_cloud', 'idle', false, { vx: 0, vy: 0, raphShaker: false });
  assert.equal(raphRigged.raphShakerGroup.visible, false, 'Protein shaker prop must hide outside Fetta Cloud charge');
  assert.equal(fuzanRigged.fuzanHangerR.userData.barColor, 0x16db48, 'Right coat hanger must be green');
  assert.ok(fuzanRigged.motionGroup.position.y > 0.4, 'Fuzan must levitate upward in Padmasana during Imposter Brahmin charge');
  assert.ok(fuzanRigged.joints.leftHip.rotation.x < -0.6 && fuzanRigged.joints.leftKnee.rotation.x > 0.8, 'Padmasana pose must fold hips & knees');
  fuzanRigged.updateAnimation('super_attack', 1, 0.1, 0.2, 'imposter_brahmin', 'idle', false, { vx: 3.0, vy: 0 });
  assert.ok(fuzanRigged.joints.leftShoulder.rotation.x < -0.4 && fuzanRigged.joints.rightShoulder.rotation.x < -0.4, 'imposter_brahmin super_attack must thrust both arms forward throwing the aura circle');
  fuzanRigged.updateAnimation('idle', 1, 0.05, 0.1, 'imposter_brahmin', 'idle', false, { vx: 0, vy: 0 });
  assert.ok(fuzanRigged.defaultRig.root.visible === true && fuzanRigged.brahminRig.root.visible === false, 'Returning to idle must restore Fuzan normal Panjabi model');

  // Verify GameScene3D r128 PBR setup + PMREMGenerator + 3-point rig + Fighter3D pooled energyLight fade
  class MockWebGLRenderer {
    constructor() { this.domElement = {}; this.shadowMap = {}; }
    setSize() {}
    setPixelRatio() {}
  }
  const envResult = { texture: { isEnvTexture: true }, dispose() {} };
  const pbrSceneCtx = {
    window: { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {} },
    document: { createElement: () => ({ width: 256, height: 256, getContext: () => stubCtx2d }) },
    THREE: {
      Vector3, Group: AnimeGroup,
      Scene: class Scene { constructor() { this.children = []; } add(o) { this.children.push(o); } remove(o) { this.children = this.children.filter(c => c !== o); } },
      Color: MockColor, FogExp2: class { constructor(c, d) { this.color = new MockColor(c); this.density = d; } },
      PerspectiveCamera: class { constructor() { this.position = new Vector3(); } lookAt() {} },
      WebGLRenderer: MockWebGLRenderer,
      sRGBEncoding: 3001, LinearEncoding: 3000, ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, PCFShadowMap: 1,
      RepeatWrapping: 1000, BackSide: 1, DoubleSide: 2, AdditiveBlending: 2,
      PMREMGenerator: class { compileEquirectangularShader() {} fromScene() { return envResult; } dispose() {} },
      AmbientLight: class { constructor(c, i) { this.color = new MockColor(c); this.intensity = i; } },
      HemisphereLight: class { constructor(s, g, i) { this.intensity = i; this.position = new Vector3(); } },
      DirectionalLight: class { constructor(c, i) { this.color = new MockColor(c); this.intensity = i; this.position = new Vector3(); this.shadow = { mapSize: {}, camera: {} }; } },
      PointLight: class { constructor(c, i, d) { this.color = new MockColor(c); this.intensity = i; this.distance = d; this.position = new Vector3(); } },
      BoxGeometry: Geometry, PlaneGeometry: Geometry, SphereGeometry: Geometry, CylinderGeometry: Geometry, ConeGeometry: Geometry, OctahedronGeometry: Geometry, TorusGeometry: Geometry,
      MeshStandardMaterial: StandardMaterial, MeshBasicMaterial: AnimeMaterial,
      CanvasTexture: class { constructor(c) { this.canvas = c; this.repeat = new MockVector2(1, 1); } },
      Mesh: class extends AnimeGroup { constructor(g, m) { super(); this.geometry = g; this.material = m; } lookAt() {} }
    },
    Math, console
  };
  vm.createContext(pbrSceneCtx);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/engine/scene3d.js'), 'utf8'), pbrSceneCtx);
  const pbrScene = new pbrSceneCtx.window.GameScene3D({ appendChild() {} });
  const shilionFailErrs = [];
  const origErr = animeCtx.console.error;
  animeCtx.console.error = (...args) => shilionFailErrs.push(args.join(' '));
  animeCtx.THREE.GLTFLoader = class {
    load(p, cb, _prog, onErr) {
      if (p.includes('missing_bad_path')) {
        if (onErr) onErr(new Error('404 Not Found'));
        return;
      }
      cb({ scene: new AnimeGroup() });
    }
  };
  for (const cid of ['fuzan', 'ubham', 'candymal', 'shilion', 'raph']) {
    shilionFailErrs.length = 0;
    const failedChar = new AnimeModel(animeScene, { id: cid, color: '#566346', modelPath: 'assets/models/missing_bad_path.glb' });
    assert.equal(failedChar.meshParts.length, 0, `${cid} must have zero Sphere/Cylinder Lego fallback meshes when GLB fails`);
    assert.ok(shilionFailErrs.some(m => m.includes('GLB failed to load:')), `${cid} GLTFLoader failure must log console.error GLB failed to load`);
  }
  animeCtx.console.error = origErr;

  assert.equal(pbrScene.renderer.outputEncoding, pbrSceneCtx.THREE.sRGBEncoding, 'renderer.outputEncoding must be sRGBEncoding');
  assert.equal(pbrScene.renderer.toneMapping, pbrSceneCtx.THREE.ACESFilmicToneMapping, 'renderer must use ACESFilmicToneMapping');
  assert.equal(pbrScene.renderer.toneMappingExposure, 1.0, 'renderer toneMappingExposure must be 1.0');
  assert.equal(pbrScene.renderer.shadowMap.type, pbrSceneCtx.THREE.PCFSoftShadowMap, 'renderer must use PCFSoftShadowMap');
  assert.equal(pbrScene.mainLight.shadow.mapSize.width, 2048, 'key shadow map must be 2048x2048');
  assert.equal(pbrScene.mainLight.shadow.bias, -0.0005, 'key shadow bias must be -0.0005');
  assert.ok(pbrScene.rimLight && pbrScene.hemiLight && pbrScene.scene.environment === envResult.texture, '3-point rig + PMREM scene.environment must be active');

  // Verify Arena Switching between Disco Chamber, Playing Field, and Festive Rotunda
  assert.equal(pbrScene.currentArena, 'disco', 'default arena should start as Disco Chamber');
  assert.ok(pbrScene.discoProps && pbrScene.discoProps.spotBeams.length === 4 && pbrScene.discoProps.eqBars.length === 11, 'Disco Chamber must build disco ball, spotlights, and EQ bars');
  const prevBallY = pbrScene.discoProps.discoBall.rotation.y;
  pbrScene.updateCamera(new Vector3(-2, 0, 0), new Vector3(2, 0, 0), false, 0.1);
  assert.ok(pbrScene.discoProps.discoBall.rotation.y > prevBallY, 'Disco ball must spin during updateCamera');

  pbrScene.setArena('field');
  assert.equal(pbrScene.currentArena, 'field', 'setArena(field) must switch to Playing Field');
  assert.equal(pbrScene.discoProps, null, 'Disco Chamber props must clear when switching to Playing Field');
  assert.ok(pbrScene.fieldProps && pbrScene.fieldProps.clouds.length === 5, 'Playing Field must create drifting sky clouds');
  assert.equal(pbrScene.hemiLight.intensity, 1.2, 'Playing Field must use neutral HemisphereLight intensity 1.2');
  assert.equal(pbrScene.mainLight.intensity, 2.0, 'Playing Field must use warm front-top DirectionalLight intensity 2.0');
  const prevCloudX = pbrScene.fieldProps.clouds[0].group.position.x;
  pbrScene.updateCamera(new Vector3(-2, 0, 0), new Vector3(2, 0, 0), false, 0.2);
  assert.ok(pbrScene.fieldProps.clouds[0].group.position.x > prevCloudX, 'Playing Field clouds must drift horizontally');

  const fettaCloudEntry = pbrScene.spawnFettaCloudAndRain(1.5, 2.2, 1.2);
  assert.ok(fettaCloudEntry && pbrScene.fettaClouds.length === 1 && fettaCloudEntry.drops.length === 36 && fettaCloudEntry.splashes.length === 8, 'spawnFettaCloudAndRain must create overhead Fetta Cloud + 36 white Fatta Rain drops + 8 ground splashes');
  pbrScene.updateProjectiles([], 0.25);
  assert.equal(pbrScene.fettaClouds.length, 1, 'Fetta Cloud & Fatta Rain must animate continuously while active');
  pbrScene.updateProjectiles([], 2.2);
  assert.equal(pbrScene.fettaClouds.length, 0, 'Fetta Cloud & Fatta Rain must clean up cleanly once duration expires');

  pbrScene.setArena('festive');
  assert.equal(pbrScene.currentArena, 'festive', 'setArena(festive) must restore Festive Rotunda');
  assert.equal(pbrScene.fieldProps, null, 'Playing Field props must clear when switching back to Festive Rotunda');
  assert.ok(pbrScene.diyas.length === 14, 'Festive Rotunda must rebuild perimeter diyas');

  // Verify Gojo Infinite Void 4-stage Domain Expansion opening transitions -> uploaded backdrop -> clean arena restore
  const domainBgStat = fs.statSync(path.join(root, 'assets/backgrounds/fuzan_domain.jpg'));
  assert.ok(domainBgStat.size > 50000, 'fuzan_domain.jpg must exist cleanly');
  pbrScene.domainBgTex = { isTexture: true };
  pbrScene.setArena('field');
  pbrScene.setInfiniteVoidDomain(true, 1.5);
  assert.equal(pbrScene.domainVoidActive, true, 'Infinite Void domain must mark active');
  assert.equal(pbrScene.arenaGroup.visible, false, 'Regular arena must hide during Infinite Void domain');
  pbrScene.updateInfiniteVoidDomain(0.05, 0.016); // Stage 1: stark whiteout
  assert.equal(pbrScene.domainVoidGroup.userData.inkGroup.visible, false);
  pbrScene.updateInfiniteVoidDomain(0.24, 0.016); // Stage 2: expanding black ink rift
  assert.equal(pbrScene.domainVoidGroup.userData.inkGroup.visible, true, 'Stage 2 must expand ink void behind caster');
  pbrScene.updateInfiniteVoidDomain(0.50, 0.016); // Stage 3: pink/violet/white warp speedlines
  assert.equal(pbrScene.domainVoidGroup.userData.warpLinesGroup.visible, true, 'Stage 3 must stream warp speedlines across dark void');
  pbrScene.updateInfiniteVoidDomain(0.90, 0.016); // Stage 4: Infinite Void Black-Hole artwork
  assert.equal(pbrScene.scene.background.isTexture, true, 'Stage 4 must apply uploaded artwork texture to scene.background');
  pbrScene.setInfiniteVoidDomain(false);
  assert.equal(pbrScene.domainVoidGroup.visible, false, 'Infinite Void must hide on domain exit');
  assert.equal(pbrScene.arenaGroup.visible, true, 'Regular arena must restore after domain exit');
  assert.ok(!pbrScene.scene.background.isTexture, 'scene.background must restore to Color after Infinite Void ends');

  // Verify pooled fighter energyLight activates on charge and decays cleanly toward 0
  const lightScene = {
    scene: { added: [], add(o) { this.added.push(o); }, remove(o) { this.added = this.added.filter(x => x !== o); } },
    projectiles3D: [], particles: [],
    triggerShake() {}, spawn3DHitSparks() {}, spawnImpactFlash() {}, applyBlackFlames() {},
    setSuperLighting() {}, updateSuperLighting() {}, disposeEffect() {}
  };
  const fEnergy = new Fighter(lightScene, { id: 'goku', name: 'Goku', superMove: { type: 'kamehameha', auraColor: '#278cff', damage: 78 } }, -2);
  assert.ok(fEnergy.energyLight, 'Fighter3D must create a pooled energy PointLight');
  const fOpp = fighter(2, false);
  fEnergy.setEnergyLight('#278cff', 3.5);
  fEnergy.update(fOpp, 0.1);
  assert.ok(fEnergy.energyLight.intensity > 2.0, 'energyLight must illuminate fighter during charge/super');
  fEnergy.setEnergyLight(null, 0);
  fEnergy.update(fOpp, 0.3);
  assert.ok(fEnergy.energyLight.intensity < 1.0, 'energyLight must smoothly fade back toward 0 when inactive');
}

// Verify SoundEngine plays Goku Kamehameha + Itachi Amaterasu voice clips (via Web Audio buffer or Audio fallback) and stops cleanly on mute
{
  const mp3Stat = fs.statSync(path.join(root, 'assets/audio/goku_kamehameha.mp3'));
  const amaterasuStat = fs.statSync(path.join(root, 'assets/audio/itachi_amaterasu.mp3'));
  const umangStat = fs.statSync(path.join(root, 'assets/audio/candymal_umang.mp3'));
  const fuzanAudioStat = fs.statSync(path.join(root, 'assets/audio/fuzan_domain.m4a'));
  const ubhamAudioStat = fs.statSync(path.join(root, 'assets/audio/ubham_gun_pick.ogg'));
  assert.ok(mp3Stat.size > 10000, 'goku_kamehameha.mp3 must exist cleanly');
  assert.ok(amaterasuStat.size > 10000, 'itachi_amaterasu.mp3 must exist cleanly');
  assert.ok(umangStat.size > 10000, 'candymal_umang.mp3 must exist cleanly');
  assert.ok(fuzanAudioStat.size > 10000, 'fuzan_domain.m4a must exist cleanly');
  assert.ok(ubhamAudioStat.size > 2000, 'ubham_gun_pick.ogg must exist cleanly');
  const played = [];
  class MockAudio {
    constructor(src) { this.src = src; this.paused = false; this.volume = 1; this.currentTime = 0; }
    pause() { this.paused = true; }
    play() { this.paused = false; played.push(this.src); return Promise.resolve(); }
  }
  const audioCtx = { window: { AudioContext: null }, Audio: MockAudio };
  vm.createContext(audioCtx);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/audio.js'), 'utf8'), audioCtx);
  audioCtx.window.soundEngine.playKamehamehaCharge();
  assert.equal(played[0], 'assets/audio/goku_kamehameha.mp3?v=1.0', 'playKamehamehaCharge fallback must play Goku voice clip');
  audioCtx.window.soundEngine.playAmaterasu();
  assert.equal(played[1], 'assets/audio/itachi_amaterasu.mp3?v=1.0', 'playAmaterasu fallback must play Itachi voice clip');
  audioCtx.window.soundEngine.playUmangVati();
  assert.equal(played[2], 'assets/audio/candymal_umang.mp3?v=1.0', 'playUmangVati fallback must play Candy MAL voice clip');
  audioCtx.window.soundEngine.playFuzanDomain();
  assert.equal(played[3], 'assets/audio/fuzan_domain.m4a?v=1.0', 'playFuzanDomain fallback must play Fuzan Domain Expansion voice clip');
  audioCtx.window.soundEngine.playUbhamGunPick();
  assert.equal(played[4], 'assets/audio/ubham_gun_pick.ogg?v=1.0', 'playUbhamGunPick fallback must play Ubham gun-pick voice clip');

  let started = 0;
  const decodedMock = { duration: 3.0 };
  audioCtx.window.soundEngine.ctx = {
    state: 'running', currentTime: 0, destination: {},
    decodeAudioData: () => Promise.resolve(decodedMock),
    createOscillator: () => ({ type: 'triangle', frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {}, start() {}, stop() {} }),
    createGain: () => ({ gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }),
    createBufferSource: () => ({ buffer: null, connect() {}, start() { started++; }, stop() {} })
  };
  audioCtx.window.soundEngine.decodedBuffers.set('assets/audio/goku_kamehameha.mp3?v=1.0', decodedMock);
  audioCtx.window.soundEngine.decodedBuffers.set('assets/audio/itachi_amaterasu.mp3?v=1.0', decodedMock);
  audioCtx.window.soundEngine.decodedBuffers.set('assets/audio/candymal_umang.mp3?v=1.0', decodedMock);
  audioCtx.window.soundEngine.decodedBuffers.set('assets/audio/fuzan_domain.m4a?v=1.0', decodedMock);
  audioCtx.window.soundEngine.decodedBuffers.set('assets/audio/ubham_gun_pick.ogg?v=1.0', decodedMock);
  audioCtx.window.soundEngine.playKamehamehaCharge();
  audioCtx.window.soundEngine.playAmaterasu();
  audioCtx.window.soundEngine.playUmangVati();
  audioCtx.window.soundEngine.playFuzanDomain();
  audioCtx.window.soundEngine.playUbhamGunPick();
  assert.equal(started, 5, 'decoded Web Audio buffers must play immediately for Goku, Itachi, Candy MAL, Fuzan Domain & Ubham Gun Pick');

  audioCtx.window.soundEngine.toggleMute();
  assert.equal(audioCtx.window.soundEngine.activeVoices.size, 0, 'muting soundEngine must pause/clear active voice clips');
}

// Verify Candy MAL's 2 signature moves: Belly Rebound counter absorb/bounce & Cannonball Belly-Slam w/ 3s dizzy stun
{
  const candy = new Fighter(scene, { id: 'candymal', name: 'Candy MAL', superMove: { type: 'umang_goli', cinematic: { charge: 4.45 } } }, 0, true);
  const target = fighter(1.5, false);

  // Move 1: Belly Rebound on grab() absorbs incoming damage and launches attacker back
  candy.grab();
  assert.equal(candy.state, 'belly_rebound', 'Candy MAL grab() must enter belly_rebound');
  step(candy, target, 4); // ~0.20s into Belly Absorb window
  const hpBefore = candy.health;
  const oppHpBefore = target.health;
  candy.takeDamage(20, target, false, false, 'hit_high');
  assert.equal(candy.health, hpBefore, 'Belly Rebound absorb window must take 0 damage');
  assert.equal(candy.bellyCounterTriggered, true, 'Belly Rebound must mark counter triggered');
  assert.ok(target.health < oppHpBefore && target.state === 'knockdown' && target.vel.x > 6, 'Belly Rebound must damage and launch attacker backward');

  // Move 2: Forward+Kick enters cannonball_slam -> lands on opponent with 3s dizzy stun -> proud belly_pat_recovery
  const candy2 = new Fighter(scene, { id: 'candymal', name: 'Candy MAL', superMove: { type: 'umang_goli' } }, 0, true);
  const target2 = fighter(2.0, false);
  candy2.state = 'walk_fwd';
  candy2.kick();
  assert.equal(candy2.state, 'cannonball_slam', 'Candy MAL walk_fwd + kick() must enter cannonball_slam');
  assert.equal(candy2.isGrounded, false, 'Cannonball Belly-Slam must launch airborne');
  candy2.pos.y = 0.01; candy2.vel.y = -2;
  candy2.update(target2, 0.05);
  assert.equal(candy2.state, 'belly_pat_recovery', 'Cannonball landing must transition to satisfied belly_pat_recovery');
  assert.ok(target2.dizzyTimer >= 2.9, 'Cannonball Belly-Slam must dizzy-stun unblocked opponent for 3 seconds');
  assert.ok(target2.health < 220, 'Cannonball Belly-Slam must deal area slam damage');
}

// Verify A/D movement never freezes in 'block' when holding back (isBlocking=true, isManualBlocking=false)
{
  const p1 = fighter(0, true);
  const p2 = fighter(3, false);
  for (let frame = 0; frame < 10; frame++) {
    p1.isManualBlocking = false;
    p1.isBlocking = true; // holding A while facing right
    assert.equal(p1.canMove(), true, `Holding A back-walk must remain movable on frame ${frame}`);
    p1.moveLeft();
    assert.equal(p1.state, 'walk_back');
    p1.update(p2, 0.05);
  }
  assert.ok(p1.pos.x < -1.5, `Expected continuous leftward movement while holding A, got pos.x=${p1.pos.x}`);

  // Manual block holds block while H is pressed, then unlocks immediately when released
  p1.isManualBlocking = true; p1.isBlocking = true;
  p1.update(p2, 0.05);
  assert.equal(p1.state, 'block', 'Manual block key must hold block stance');
  assert.equal(p1.canMove(), false);
  p1.isManualBlocking = false; p1.isBlocking = false;
  p1.update(p2, 0.05);
  assert.equal(p1.state, 'idle', 'Releasing manual block key must return cleanly to idle');
  assert.equal(p1.canMove(), true);

  // During drunken ultimate, Candy MAL continuously tracks and turns toward moving opponent
  const candyChase = new Fighter(scene, { id: 'candymal', name: 'Candy MAL', superMove: { type: 'umang_goli' } }, 0, true);
  const runner = fighter(3, false);
  candyChase.startDrunkFrenzy(10.0);
  step(candyChase, runner, 2, 0.05);
  assert.equal(candyChase.facing, 1, 'Initially faces right toward opponent');
  runner.pos.x = -4.5;
  step(candyChase, runner, 4, 0.05);
  assert.equal(candyChase.facing, -1, 'Drunken ultimate must flip facing left to follow opponent behind Candy MAL');
  assert.ok(candyChase.vel.x < -1.0, `Drunken ultimate must steer leftward toward opponent, got vel.x=${candyChase.vel.x}`);
}

// Verify Fuzan Mistisuji Imposter Brahmin ultimate throws the spinning aura circle at opponent after first dialogue & completes full sequence
{
  const game = { scene3D: scene, superCinematic: { active:false, fighter:null, timer:0 } };
  const manager = new Manager(game);
  const fuzan = new Fighter(scene, { id: 'fuzan', name: 'FUZAN MISTISUJI', superMove: { type: 'imposter_brahmin', name: 'IMPOSTER BRAHMIN', damage: 84, cinematic: { charge: 0.9, flight: 0.6, recovery: 0.4 } } }, 0, true);
  fuzan.superMeter = 100;
  const opp = fighter(2.4, false);
  const hpBefore = opp.health;

  assert.equal(manager.start(fuzan, opp), true, 'imposter_brahmin must start when superMeter=100');
  assert.ok(manager.active && manager.active.effect, 'imposter_brahmin charge must create 2D cigarette halo');
  assert.equal(manager.active.effect.userData.spokes.length, 16, 'imposter_brahmin aura must have 16 radial lit cigarettes');
  const startAngle = manager.active.effect.rotation.z;
  manager.update(0.5);
  assert.ok(manager.active.effect.rotation.z < startAngle && manager.active.effect.position.z < 0, 'imposter_brahmin 2D cigarette aura must spin slowly behind back (z < 0)');
  manager.update(0.45); // triggers release & begins throwing the aura circle forward
  assert.equal(fuzan.pos.x, 0, 'Fuzan must stay on his side and throw the aura circle instead of teleporting');
  assert.ok(manager.active.effect.position.x > 0 && manager.active.effect.position.z > -0.45, 'Thrown aura circle must fly forward toward opponent');
  manager.update(0.25); // circle hits opponent cleanly mid-flight!

  assert.ok(opp.health < hpBefore, `imposter_brahmin thrown aura circle must deal damage to opponent (before=${hpBefore}, after=${opp.health})`);
  assert.equal(opp.state, 'knockdown', 'imposter_brahmin brahmin_expose reaction must launch opponent into knockdown');
  assert.ok(opp.vel.y > 4 && opp.vel.x > 4, 'imposter_brahmin brahmin_expose must knock opponent high up & back');
  manager.finish(true);
}

// Verify Screenshot Ubham Crescent Screenshot ultimate attack frames, flashes, hits, and triggers screenshot_launch
{
  const game = { scene3D: scene, superCinematic: { active:false, fighter:null, timer:0 } };
  const manager = new Manager(game);
  const ubham = new Fighter(scene, { id: 'ubham', name: 'Screenshot Ubham', superMove: { type: 'screenshot_flash', name: 'CRESCENT SCREENSHOT!!', damage: 82, blockDamage: 24, range: 14.0, reaction: 'screenshot_launch', cinematic: { charge: 1.0, flight: 0.7, recovery: 0.5 } } }, 0, true);
  ubham.superMeter = 100;
  const opp = fighter(2.6, false);
  const hpBefore = opp.health;

  assert.equal(manager.start(ubham, opp), true, 'screenshot_flash must start when superMeter=100');
  assert.ok(manager.active && manager.active.effect && manager.active.effect.userData.cornerGroups.length === 4, 'screenshot_flash charge must create 4 camera viewfinder corner brackets');
  manager.update(0.5);
  manager.update(0.6); // triggers release
  manager.update(0.2);

  assert.ok(opp.health < hpBefore, `screenshot_flash must deal damage to opponent (before=${hpBefore}, after=${opp.health})`);
  assert.equal(opp.state, 'knockdown', 'screenshot_flash screenshot_launch reaction must knock opponent into knockdown');
  assert.ok(opp.vel.y > 4 && opp.vel.x > 4, 'screenshot_flash screenshot_launch must knock opponent upward & back');
  manager.finish(true);
}

// Verify all 8 high-res Valorant weapon cutout sprites exist on disk cleanly
for (const cutout of ['01_Reaver_cutout.png', '02_Kuronami_cutout.png', '03_Blackthorn_cutout.png', '04_Mystbloom_cutout.png', '05_Ayakashi_cutout.png', '06_Ora_DJ_cutout.png', '07_Dolmirs_Revenge_cutout.png', '08_Champions_2025_cutout.png']) {
  assert.ok(fs.statSync(path.join(root, 'assets/weapons', cutout)).size > 20000, `${cutout} must exist cleanly`);
}

// Verify Screenshot Ubham "THE SKIN ROULETTE!!" spins 8-skin Valorant wheel (Reaver, Kuronami, Blackthorn, Mystbloom, Ayakashi, Ora, Dolmir, Champions), locks in, swaps fighter skin, and fires signature finisher across all 8 skins
for (const expectedSkin of ['reaver', 'kuronami', 'blackthorn', 'mystbloom', 'ayakashi', 'ora', 'dolmir', 'champions']) {
  const game = { scene3D: scene, superCinematic: { active:false, fighter:null, timer:0 } };
  const manager = new Manager(game);
  const ubham = new Fighter(scene, { id: 'ubham', name: 'Screenshot Ubham', superMove: { type: 'skin_roulette', name: 'THE SKIN ROULETTE!!', damage: 86, blockDamage: 26, range: 14.5, reaction: 'roulette_blast', cinematic: { charge: 1.0, flight: 0.7, recovery: 0.5 } } }, 0, true);
  ubham.superMeter = 100;
  ubham.nextRouletteSkin = expectedSkin;
  const opp = fighter(3.2, false);
  const hpBefore = opp.health;

  assert.equal(manager.start(ubham, opp), true, `skin_roulette must start (${expectedSkin})`);
  assert.ok(manager.active && manager.active.effect && manager.active.effect.userData.gunSlots.length === 8, 'Skin Roulette wheel must display 8 Valorant gun skins');
  manager.update(0.3); // Stage 01 spin
  ubham.update(opp, 0.05);
  assert.equal(ubham.ubhamSkinId, null, 'Character skin must stay default during initial wheel spin before RNG lock-in');
  manager.update(0.35); // Stage 02/03 lock-in (progress = 0.65 >= 0.54)
  ubham.update(opp, 0.05);
  assert.equal(ubham.ubhamSkinId, expectedSkin, `Stage 02/03 RNG lock-in must swap Ubham character skin to ${expectedSkin}`);
  assert.equal(ubham.ubhamRifleActive, true, `Stage 02/03 lock-in must equip matching Valorant rifle for ${expectedSkin}`);
  manager.update(0.45); // Stage 04 release themed finisher
  ubham.update(opp, 0.05);
  assert.ok(Math.abs(opp.pos.x - ubham.pos.x) >= 5.5, `Stage 04 gunfire shootout must open >=5.5m separation, got ${Math.abs(opp.pos.x - ubham.pos.x)}`);
  assert.ok(manager.active && manager.active.finisherVfx && manager.active.finisherVfx.userData.monumentSpin && manager.active.finisherVfx.userData.tracers.length === 4, `Stage 04 release must spawn ${expectedSkin} finisher monument + bullet tracers`);
  assert.equal(opp.health, hpBefore - 86, `${expectedSkin} finisher must deal 86 unblocked damage`);
  assert.equal(opp.state, 'knockdown', `${expectedSkin} finisher must launch opponent into knockdown`);
  const projCountBefore = scene.projectiles3D.length;
  manager.finish(false); // Normal end throws the currently held gun at the opponent!
  assert.equal(ubham.ubhamRifleActive, false, 'In-hand rifle must be thrown once Ult finishes');
  assert.equal(scene.projectiles3D.length, projCountBefore + 1, `Normal completion of ${expectedSkin} must hurl held Valorant rifle projectile`);
  const thrown = scene.projectiles3D.pop();
  assert.equal(thrown.damage, 18, 'Thrown Valorant rifle must hurt opponent for 18 damage');
  assert.ok(thrown.spin > 5 && thrown.vel.x > 10, 'Thrown Valorant rifle must spin forward fast toward opponent');
}

// Verify Screenshot Ubham KO victory: walks up to fallen opponent and snaps smartphone photo
{
  const ubhamVic = new Fighter(scene, { id: 'ubham', name: 'Screenshot Ubham', superMove: { type: 'skin_roulette' } }, -3.0, true);
  const loser = fighter(3.5, false);
  loser.isDead = true; loser.health = 0; loser.state = 'knockdown';
  ubhamVic.state = 'victory_dance'; ubhamVic.actionTime = 0; ubhamVic.ubhamVictoryWalking = true;
  for (let i = 0; i < 40; i++) ubhamVic.update(loser, 0.05);
  assert.ok(Math.abs(loser.pos.x - ubhamVic.pos.x) <= 1.5, `Ubham must walk right beside fallen opponent (${Math.abs(loser.pos.x - ubhamVic.pos.x)})`);
  assert.equal(ubhamVic.ubhamVictoryWalking, false, 'Ubham must stop walking once positioned beside fallen body');
  assert.equal(ubhamVic.ubhamPhotoTaken, true, 'Ubham must trigger smartphone photo snap over fallen opponent');
}

// Verify Shi Lion 5-beat Activa 6G Diet Coke Rage ultimate: whistle & Activa arrival -> 360 flip mount -> Diet Coke catch -> flash to Black Dog -> drive & crash into dog
{
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  const shilion = new Fighter(scene, {
    id: 'shilion',
    name: 'Shi Lion',
    superMove: { type: 'activa_crash', name: 'ACTIVA DIET COKE CRASH!!', auraColor: '#ef4444', damage: 86, blockDamage: 25, range: 16.0, reaction: 'activa_dog_crash', cinematic: { charge: 2.65, flight: 2.60, recovery: 0.6 } }
  }, -3.5, true);
  const opp = fighter(3.5, false);
  shilion.superMeter = 100;
  const hpBefore = opp.health;
  assert.equal(manager.start(shilion, opp), true, 'Shi Lion activa_crash ultimate must start');
  assert.equal(shilion.shilionScootyActive, true, 'Activa scooty must spawn during whistle arrival');
  assert.equal(shilion.shilionDietCokeActive, false, 'Diet Coke can waits until Shi Lion flip-mounts onto the Activa 6G');
  assert.equal(opp.blackDogForm, false, 'Opponent stays human before scooty starts moving');
  assert.equal(opp.shilionPanicFlee, true, 'Opponent must enter panic-flee state as soon as Shi Lion ult triggers');
  assert.ok(opp.bubbleText.includes('SONU AAGAYA BHAGOOOO'), 'Opponent must shout Bapre SONU AAGAYA BHAGOOOO!! when ult triggers');

  // Beat 1: Whistle & Activa roll-in (0.35s)
  for (let i = 0; i < 7; i++) manager.update(0.05);
  assert.equal(manager.active.flipAnnounced, false, 'Shi Lion stays in whistle pose before 0.88s');
  assert.ok(opp.pos.x > 6.5, 'Opponent must run rapidly toward farthest stage edge while Shi Lion charges');

  // Beat 2: 360-deg frontflip mount (step to ~1.20s mid-flip)
  for (let i = 0; i < 17; i++) manager.update(0.05);
  assert.equal(manager.active.flipAnnounced, true, 'Shi Lion must initiate flip mount at >= 0.88s');
  assert.ok(opp.pos.x >= 9.0, `Opponent must reach farthest stage edge (~9.2), got ${opp.pos.x}`);

  // Beat 3: Land in saddle (>= 1.54s) & Diet Coke sky-drop (>= 1.72s) -> catch (>= 2.52s)
  for (let i = 0; i < 27; i++) manager.update(0.05);
  assert.equal(manager.active.satAnnounced, true, 'Shi Lion must land seated on Activa 6G after flip');
  assert.equal(shilion.shilionDietCokeActive, true, 'Shi Lion must catch Diet Coke can once seated on Activa 6G');
  assert.equal(manager.active.caughtCoke, true, 'Diet Coke catch burst must trigger at >= 2.52s');
  assert.equal(opp.blackDogForm, false, 'Opponent stays human until release');

  // Advance past 2.65s release (Black Dog morph at far edge!)
  for (let i = 0; i < 4; i++) manager.update(0.05);
  assert.equal(opp.blackDogForm, true, 'Opponent must transform into Black Dog on release');
  assert.equal(opp.shilionPanicFlee, false, 'Opponent stops sprinting once transformed into Black Dog');

  // Step through 0.42s pause + Activa ride across stage until crash impact into the Black Dog
  for (let i = 0; i < 42; i++) manager.update(0.05);
  assert.equal(manager.active.crashed, true, 'Activa scooty must crash into the Black Dog opponent');
  assert.equal(opp.health, hpBefore - 86, 'Activa crash into Black Dog must deal 86 damage');
  assert.equal(opp.state, 'knockdown', 'Black Dog opponent must launch into knockdown on Activa impact');

  // Advance past dog revert & cleanup
  manager.finish(false);
  assert.equal(opp.blackDogForm, false, 'Opponent must revert back from Black Dog cleanly after Ult finishes');
  assert.equal(opp.shilionPanicFlee, false, 'shilionPanicFlee must clear after Ult finishes');
  assert.equal(shilion.shilionScootyActive, false, 'Activa scooty must clear after Ult finishes');
  assert.equal(shilion.shilionDietCokeActive, false, 'Diet Coke can must clear after Ult finishes');
}

// Verify Fatta Master Raph "FETTA CLOUD STORM!!" ultimate (4-beat sync: 2 short shakes + 1 long churn/lid-pop -> Beat 4 Fetta Cloud + 3s White Goo coat -> 3s Pale Green Spiral-Eye Vomit)
{
  let cloudSpawns = 0;
  const fettaScene = { ...scene, spawnFettaCloudAndRain() { cloudSpawns++; return { group: {} }; } };
  const game = { scene3D: fettaScene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  const raph = new Fighter(fettaScene, {
    id: 'raph',
    name: 'Fatta Master Raph',
    superMove: { type: 'fetta_cloud', name: 'FETTA CLOUD STORM!!', auraColor: '#f8fafc', damage: 84, blockDamage: 24, range: 15.5, reaction: 'fetta_soak', cinematic: { charge: 2.95, flight: 6.5, recovery: 0.6 } }
  }, -2.8, true);
  const opp = fighter(2.8, false);
  raph.superMeter = 100;
  const hpBefore = opp.health;
  assert.equal(manager.start(raph, opp), true, 'Fatta Master Raph fetta_cloud ultimate must start');
  assert.equal(raph.raphShakerActive, true, 'Protein shaker prop must activate during overhead charge');
  assert.equal(JSON.stringify(raph.raphBeatTimes), '[0.05,0.78,1.55,2.95]', 'Raph beat times must initialize cleanly for 2 short + 2 long sync');
  manager.update(0.10); // Beat 1 short
  assert.equal(manager.active.beatFlags[0], true, 'Beat 1 short shaker pulse must trigger');
  manager.update(0.75); // 0.85s -> Beat 2 short
  assert.equal(manager.active.beatFlags[1], true, 'Beat 2 short shaker pulse must trigger');
  manager.update(0.80); // 1.65s -> Beat 3 long churn
  assert.equal(manager.active.beatFlags[2], true, 'Beat 3 long power shake must trigger');
  assert.equal(manager.active.extrovertHyped, true, 'Raph must enter long overhead shaker churn on Beat 3');
  manager.update(0.95); // 2.60s >= popStart!
  assert.equal(manager.active.capPopped, true, 'Shaker lid must pop off with white froth right near end of Beat 3');
  manager.update(0.40); // 3.00s >= 2.95s -> Beat 4 long Fetta Cloud release!
  assert.equal(manager.active.beatFlags[3], true, 'Beat 4 long sound must align with Fetta Cloud release');
  assert.equal(cloudSpawns, 1, 'fetta_cloud release must spawn Fetta Cloud & Fatta Rain');
  assert.equal(raph.raphShakerActive, false, 'Protein shaker prop must deactivate on release');
  assert.equal(opp.health, hpBefore - 84, 'FETTA CLOUD STORM!! must deal 84 damage');
  assert.equal(opp.state, 'fetta_goo', 'Opponent must enter 3s white goo coat stage instead of immediate knockdown end');
  assert.ok(opp.fettaGooTimer >= 2.95, 'White goo coat timer must last 3 seconds');
  assert.equal(opp.canMove(), false, 'Opponent cannot move while encased in white goo');

  // Advance 2.5s (still in 3s white goo coat)
  for (let i = 0; i < 50; i++) opp.update(raph, 0.05);
  assert.equal(opp.state, 'fetta_goo', 'Opponent remains covered in white goo until 3s elapses');

  // Advance 0.6s past 3.0s mark -> white goo removes -> pale green dizzy spiral-eye vomit starts for next 3s!
  for (let i = 0; i < 12; i++) opp.update(raph, 0.05);
  assert.equal(opp.state, 'fetta_vomit', 'After 3s white goo clears, opponent must enter dizzy pale-green vomit stage');
  assert.ok(opp.fettaVomitTimer > 2.5, 'Dizzy vomit stage must run for 3 seconds');
  assert.equal(opp.canMove(), false, 'Opponent remains dizzy/locked during 3s vomit stage');

  // Advance 3.1s through nausea vomit -> clean recovery to idle!
  for (let i = 0; i < 62; i++) opp.update(raph, 0.05);
  assert.equal(opp.fettaVomitTimer, 0, 'Vomit timer must expire cleanly after 3s');
  assert.equal(opp.state, 'idle', 'Opponent recovers cleanly to idle once 3s vomit completes');
  manager.finish(false);

  // Verify Fatta Master Raph Special Defeat Passive (on KO defeat, spawns Farewell Fetta Cloud + Fatta Rain!)
  raph.health = 0;
  raph.die();
  assert.equal(raph.isDead, true, 'Raph must be marked dead on KO');
  assert.equal(cloudSpawns, 2, 'Defeating Fatta Master Raph must spawn Farewell Fetta Cloud & Fatta Rain');
  assert.ok(raph.bubbleText.includes('FETTA CLOUD RELEASE'), 'Defeated Raph must trigger farewell Fetta Cloud speech bubble');
}

// Verify Kabir Singh "LOVE SIGN SKY NUKE!!" ultimate (hold Love Sign -> hurl into center sky -> swell huge -> drop nuke & detonate)
{
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  const kabir = new Fighter(scene, {
    id: 'kabir',
    name: 'Kabir Singh',
    superMove: { type: 'love_nuke', name: 'LOVE SIGN SKY NUKE!!', auraColor: '#ef4444', damage: 88, blockDamage: 26, range: 16.0, reaction: 'love_nuke_blast', cinematic: { charge: 1.55, flight: 2.85, recovery: 0.85 } }
  }, -3.0, true);
  const opp = fighter(3.0, false);
  kabir.superMeter = 100;
  const hpBefore = opp.health;
  assert.equal(manager.start(kabir, opp), true, 'Kabir Singh love_nuke ultimate must start');
  assert.equal(kabir.kabirHeartActive, true, 'In-hand crimson Love Sign must display at charge start');

  manager.update(1.25); // progress = 1.25/1.55 >= 0.68 -> thrown up to sky!
  assert.equal(manager.active.threwToSky, true, 'Kabir must throw Love Sign into the center sky late in charge');
  assert.equal(kabir.kabirHeartActive, false, 'In-hand Love Sign hides once hurled into the sky');
  assert.ok(manager.active.effect.userData.skyHeart.position.y > 2.8, 'Thrown Love Sign must ascend toward sky');

  manager.update(0.35); // releases at 1.55s -> sky growth phase!
  manager.update(1.10); // t = 1.05s inside flight -> swollen giant in center sky
  assert.ok(manager.active.effect.userData.skyHeart.scale.x > 2.5, `Sky Love Sign must grow huge (>2.5x), got ${manager.active.effect.userData.skyHeart.scale.x}`);
  assert.equal(manager.active.nukeHitApplied, false, 'Must wait until sky drop finishes before detonating');

  manager.update(0.90); // t = 1.95s -> nuclear drop hits & detonates!
  assert.equal(manager.active.nukeHitApplied, true, 'Giant Love Sign must drop & detonate as a nuke');
  assert.equal(opp.health, hpBefore - 88, 'Love Nuke detonation must deal 88 unblocked damage');
  assert.equal(opp.state, 'knockdown', 'love_nuke_blast must launch opponent into knockdown');
  assert.ok(manager.active.nukeVfx && manager.active.nukeVfx.userData.dome, 'Detonation must spawn nuclear dome & mushroom cloud');
  manager.finish(false);
}

// Verify Mala the Mayur King (Ultimate Boss: 320 HP, whistle small birds assist, 2 peacocks behind back -> Hybrid Peacock form -> sharp feather projectiles)
{
  let birdSwarmCalls = 0;
  const malaScene = {
    ...scene,
    spawnSmallBirdSwarm(owner) {
      birdSwarmCalls++;
      const flockCap = { dealt: 0, maxTotal: 4 };
      for (let i = 0; i < 6; i++) this.projectiles3D.push({ owner, isSmallBird: true, damage: 1, flockCap });
      return 6;
    }
  };
  const game = { scene3D: malaScene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  const malaCfg = {
    id: 'mala',
    name: 'Mala the Mayur King',
    isBoss: true,
    bossStats: { maxHealth: 320, damageMult: 1.24, meterMult: 1.28 },
    superMove: { type: 'mayur_hybrid', name: 'TWO-PEACOCK HYBRID STORM!!', auraColor: '#0ea5e9', damage: 18, blockDamage: 5, range: 16.5, reaction: 'mayur_feather_slice', cinematic: { charge: 2.65, flight: 1.65, recovery: 0.90 } }
  };
  const mala = new Fighter(malaScene, malaCfg, -3.5, true);
  const opp = fighter(3.5, false);
  assert.equal(mala.maxHealth, 320, 'Mala Boss must have 320 max HP (tougher than 220)');
  assert.equal(mala.health, 320, 'Mala Boss starts at 320 HP');

  // Test random mid-fight multiple-birds whistle assist (flock of 6, 1-2% capped chip damage)
  const projCount0 = malaScene.projectiles3D.length;
  assert.equal(mala.callSmallBirdAssist(opp), true, 'Mala must be able to whistle for small birds mid-fight');
  assert.equal(birdSwarmCalls, 1, 'Whistle assist must invoke spawnSmallBirdSwarm');
  assert.equal(malaScene.projectiles3D.length, projCount0 + 6, 'Small bird whistle must launch 6 small birds flying across');
  assert.equal(malaScene.projectiles3D[projCount0].flockCap.maxTotal, 4, 'Bird flock damage must cap at 4 HP (~1.8% of 220)');
  assert.ok(mala.malaWhistleTimer > 0, 'Mala must enter brief whistle animation window');

  // Test Two-Peacock Hybrid Storm Ultimate
  mala.superMeter = 100;
  const projBeforeUlt = malaScene.projectiles3D.length;
  assert.equal(manager.start(mala, opp), true, 'Mala mayur_hybrid ultimate must start');
  assert.ok(manager.active.effect.userData.peacockL && manager.active.effect.userData.peacockR, 'Two 3D peacocks must spawn behind Mala');
  manager.update(1.30); // >= 1.15s -> triggers Human-Peacock Hybrid form!
  assert.equal(manager.active.hybridTransformed, true, 'Two peacocks must trigger Mala Human-Peacock Hybrid power');
  assert.ok(mala.malaHybridTimer > 0, 'Mala Hybrid timer must activate during transformation');
  const pL = manager.active.effect.userData.peacockL;
  const pR = manager.active.effect.userData.peacockR;
  assert.ok(pL.userData && pL.userData.headGrp && pL.userData.tail && pL.userData.bodyGrp, 'Peacocks must expose articulated body/head/tail rigs for dancing');
  const danceMotion = Math.abs(pL.userData.tail.rotation.z) + Math.abs(pL.userData.bodyGrp.rotation.z) + Math.abs(pR.userData.tail.rotation.z);
  assert.ok(danceMotion > 0.01, `Both peacocks must actively dance behind Mala during ult (motion=${danceMotion})`);
  manager.update(1.45); // crosses 2.65s release -> throws volley 1 of sharp peacock feathers!
  assert.ok(pL.scale.x >= 0.95 && pR.scale.x >= 0.95, 'Both dancing peacocks must stay clearly visible behind Mala during feather volleys');
  assert.ok(malaScene.projectiles3D.length >= projBeforeUlt + 5, 'Mala release must hurl volley of 5 sharp peacock feather projectiles');
  const firstFeather = malaScene.projectiles3D.slice(projBeforeUlt).find(p => p.isPeacockFeather);
  assert.ok(firstFeather && firstFeather.damage === 18 && firstFeather.reaction === 'mayur_feather_slice', 'Thrown peacock feathers must deal sharp slice damage & reaction');
  manager.update(0.35); // +0.35s into flight -> fires second feather volley!
  assert.ok(manager.active.volley2Fired === true && malaScene.projectiles3D.length >= projBeforeUlt + 9, 'Mala must fire second sharp feather volley during barrage');
  manager.finish(false);
}

// Verify Fuzan Avatar Stage 2 (Na'vi Warrior + Eywa Pandora Spear Storm Ultimate)
{
  const game = { scene3D: scene, superCinematic: { active: false, fighter: null, timer: 0 } };
  const manager = new Manager(game);
  const avatarCfg = {
    id: 'fuzan_avatar',
    name: 'FUZAN AVATAR',
    superMove: { type: 'navi_eywa_spear', name: 'EYWA PANDORA SPEAR STORM!!', auraColor: '#00e5ff', damage: 20, blockDamage: 5, range: 16.5, reaction: 'navi_spear_impale', cinematic: { charge: 1.45, flight: 1.55, recovery: 0.75 } }
  };
  const fuzanAv = new Fighter(scene, avatarCfg, -3.5, true);
  const opp = fighter(3.5, false);
  fuzanAv.superMeter = 100;
  const p0 = scene.projectiles3D.length;
  assert.equal(manager.start(fuzanAv, opp), true, 'Fuzan Avatar navi_eywa_spear ultimate must start');
  assert.ok(manager.active.effect.userData.eywaRing && manager.active.effect.userData.spores.length === 14, 'Eywa spores & ring must spawn on charge');
  manager.update(1.55); // crosses 1.45s release -> fires 4 glowing Pandora spears!
  assert.ok(scene.projectiles3D.length >= p0 + 4, 'Eywa release must hurl 4 Pandora Stone Spears');
  const firstSpear = scene.projectiles3D.slice(p0).find(p => p.isEywaSpear);
  assert.ok(firstSpear && firstSpear.damage === 20 && firstSpear.reaction === 'navi_spear_impale', 'Pandora spears must deal navi_spear_impale reaction & 20 damage');
  manager.update(0.35);
  assert.ok(manager.active.volley2Fired === true && scene.projectiles3D.length >= p0 + 7, 'Eywa spear barrage must fire second volley');
  manager.finish(false);
}

console.log('Combat smoke tests passed: jump, aerial hit/landing lockout, sweep/trip/recovery/block/miss, Super lifecycle, Kamehameha beam, Amaterasu damage ticks/guard/cleanup, Mega Blaster, Cyber Popup, GPS Pin Drop, Spicy Belly-Slam, punch combo & non-freezing hand motion, Goku sideways Kamehameha, Candy MAL Belly Rebound & Cannonball Slam + Umang audio, A/D back-walk & block-release, walk_back look & ult tracking, Fuzan Mistisuji GLB + Imposter Brahmin, Screenshot Ubham GLB + Valorant Skin Roulette + KO Smartphone Snap, Shi Lion GLB + Activa Diet Coke Black Dog Crash, Fatta Master Raph GLB + Fetta Cloud & Fatta Rain, Sansad Showdown dramatic face close-up and ultimate lockout.');
