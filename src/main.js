import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.174.0/build/three.module.js';
import { PointerLockControls } from 'https://cdn.jsdelivr.net/npm/three@0.174.0/examples/jsm/controls/PointerLockControls.js';

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffb370, 40, 280);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.1, 1000);
camera.position.set(0, 2, 14);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.getElementById('app').appendChild(renderer.domElement);

const controls = new PointerLockControls(camera, renderer.domElement);

const ambient = new THREE.HemisphereLight(0xffb584, 0x394863, 0.7);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xff925f, 2.8);
sun.position.set(100, 60, -70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 1;
sun.shadow.camera.far = 300;
sun.shadow.camera.left = -100;
sun.shadow.camera.right = 100;
sun.shadow.camera.top = 100;
sun.shadow.camera.bottom = -100;
scene.add(sun);

const skyGeo = new THREE.SphereGeometry(450, 64, 64);
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide,
  uniforms: {
    topColor: { value: new THREE.Color(0xff6f6f) },
    bottomColor: { value: new THREE.Color(0xffc27a) }
  },
  vertexShader: `
    varying vec3 vWorldPosition;
    void main() {
      vec4 worldPosition = modelMatrix * vec4(position, 1.0);
      vWorldPosition = worldPosition.xyz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform vec3 topColor;
    uniform vec3 bottomColor;
    varying vec3 vWorldPosition;
    void main() {
      float h = normalize(vWorldPosition + vec3(0.0, 20.0, 0.0)).y;
      gl_FragColor = vec4(mix(bottomColor, topColor, max(pow(max(h, 0.0), 0.9), 0.0)), 1.0);
    }
  `
});
scene.add(new THREE.Mesh(skyGeo, skyMat));

const sandTexture = new THREE.CanvasTexture(makeSandTexture());
sandTexture.wrapS = sandTexture.wrapT = THREE.RepeatWrapping;
sandTexture.repeat.set(60, 60);
const sandMat = new THREE.MeshStandardMaterial({ map: sandTexture, roughness: 0.97, metalness: 0.03 });
const beach = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), sandMat);
beach.rotation.x = -Math.PI / 2;
beach.receiveShadow = true;
scene.add(beach);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(600, 260),
  new THREE.MeshStandardMaterial({ color: 0x1a4c7d, roughness: 0.2, metalness: 0.55, transparent: true, opacity: 0.85 })
);
water.rotation.x = -Math.PI / 2;
water.position.set(0, -0.1, -165);
scene.add(water);

addRocks();
addPalmSilhouettes();

const projectileMat = new THREE.MeshStandardMaterial({ color: 0xfff29a, emissive: 0xff9f40, emissiveIntensity: 0.6 });
const slingshotMat = new THREE.MeshStandardMaterial({ color: 0x8f6338, roughness: 0.8 });

const state = {
  score: 0,
  weaponIndex: 0,
  weapons: ['Plasma Rifle', 'Hands', 'Slingshot'],
  move: { forward: false, back: false, left: false, right: false, sprint: false },
  canJump: true,
  velocity: new THREE.Vector3(),
  direction: new THREE.Vector3(),
  bullets: [],
  aliens: [],
  lastSpawn: 0,
  shootCooldown: 0,
  combatStarted: false
};

const scoreEl = document.getElementById('score');
const weaponEl = document.getElementById('weapon');
const overlay = document.getElementById('overlay');

const weaponModel = new THREE.Group();
camera.add(weaponModel);
scene.add(camera);
buildWeaponModel();

const clock = new THREE.Clock();

function spawnAlien() {
  const alien = new THREE.Group();

  const body = new THREE.Mesh(
    new THREE.CapsuleGeometry(0.5, 1.1, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x5cff8d, roughness: 0.5, metalness: 0.05 })
  );
  body.castShadow = true;
  alien.add(body);

  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 20, 20),
    new THREE.MeshStandardMaterial({ color: 0x72ffb5, emissive: 0x0d5a31, emissiveIntensity: 0.2 })
  );
  head.position.y = 1;
  head.castShadow = true;
  alien.add(head);

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xff4562, emissive: 0xff2248, emissiveIntensity: 1.3 });
  const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), eyeMat);
  eyeL.position.set(-0.14, 1.03, 0.33);
  const eyeR = eyeL.clone();
  eyeR.position.x = 0.14;
  alien.add(eyeL, eyeR);

  const distance = 70 + Math.random() * 130;
  const angle = Math.random() * Math.PI * 2;
  alien.position.set(Math.cos(angle) * distance, 1.2, Math.sin(angle) * distance - 100);
  alien.userData.health = 100;
  alien.userData.speed = 2.3 + Math.random() * 0.8;
  alien.userData.bob = Math.random() * Math.PI * 2;

  state.aliens.push(alien);
  scene.add(alien);
}

for (let i = 0; i < 12; i += 1) spawnAlien();

function shoot() {
  if (state.shootCooldown > 0) return;

  const dir = new THREE.Vector3();
  camera.getWorldDirection(dir);

  if (state.weaponIndex === 1) {
    const reach = 2;
    const nearest = state.aliens.find((alien) => alien.position.distanceTo(camera.position) < reach);
    if (nearest) {
      damageAlien(nearest, 80);
      state.shootCooldown = 0.45;
    }
    return;
  }

  const bullet = new THREE.Mesh(new THREE.SphereGeometry(state.weaponIndex === 0 ? 0.055 : 0.11, 8, 8), state.weaponIndex === 0 ? projectileMat : slingshotMat);
  bullet.position.copy(camera.position).add(new THREE.Vector3(0, -0.2, 0));
  bullet.userData.velocity = dir.clone().multiplyScalar(state.weaponIndex === 0 ? 130 : 65);
  bullet.userData.damage = state.weaponIndex === 0 ? 50 : 34;
  bullet.castShadow = true;
  scene.add(bullet);
  state.bullets.push(bullet);
  state.shootCooldown = state.weaponIndex === 0 ? 0.14 : 0.55;
}

function damageAlien(alien, damage) {
  alien.userData.health -= damage;
  if (alien.userData.health <= 0) {
    state.score += 100;
    scoreEl.textContent = `Score: ${state.score}`;
    scene.remove(alien);
    state.aliens = state.aliens.filter((a) => a !== alien);
    spawnAlien();
  }
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.033);
  state.shootCooldown = Math.max(0, state.shootCooldown - dt);

  if (controls.isLocked) {
    const speed = state.move.sprint ? 30 : 17;
    state.direction.z = Number(state.move.forward) - Number(state.move.back);
    state.direction.x = Number(state.move.right) - Number(state.move.left);
    state.direction.normalize();

    state.velocity.x -= state.velocity.x * 10 * dt;
    state.velocity.z -= state.velocity.z * 10 * dt;
    state.velocity.y -= 23 * dt;

    if (state.move.forward || state.move.back) state.velocity.z -= state.direction.z * speed * dt;
    if (state.move.left || state.move.right) state.velocity.x -= state.direction.x * speed * dt;

    controls.moveRight(-state.velocity.x * dt);
    controls.moveForward(-state.velocity.z * dt);
    camera.position.y += state.velocity.y * dt;

    if (camera.position.y < 2) {
      state.velocity.y = 0;
      camera.position.y = 2;
      state.canJump = true;
    }

    for (const bullet of state.bullets) {
      bullet.position.addScaledVector(bullet.userData.velocity, dt);

      let hit = false;
      for (const alien of state.aliens) {
        if (bullet.position.distanceTo(alien.position) < 1.2) {
          damageAlien(alien, bullet.userData.damage);
          hit = true;
          break;
        }
      }
      const expired = bullet.position.length() > 500 || bullet.position.y < -5;
      if (hit || expired) {
        scene.remove(bullet);
      }
    }
    state.bullets = state.bullets.filter((b) => b.parent);

    for (const alien of state.aliens) {
      const toPlayer = new THREE.Vector3().subVectors(camera.position, alien.position);
      const dist = toPlayer.length();
      toPlayer.normalize();
      alien.position.addScaledVector(toPlayer, alien.userData.speed * dt);
      alien.userData.bob += dt * 5;
      alien.position.y = 1.2 + Math.sin(alien.userData.bob) * 0.16;
      alien.lookAt(camera.position.x, alien.position.y, camera.position.z);

      if (dist < 1.6) {
        state.score = Math.max(0, state.score - 20);
        scoreEl.textContent = `Score: ${state.score}`;
        alien.position.addScaledVector(toPlayer, -4.4);
      }
    }

    if (state.combatStarted && performance.now() - state.lastSpawn > 2600 && state.aliens.length < 18) {
      spawnAlien();
      state.lastSpawn = performance.now();
    }
  }

  water.material.normalScale = new THREE.Vector2(0.18, 0.18);
  water.position.y = -0.1 + Math.sin(performance.now() * 0.001) * 0.12;
  weaponModel.position.set(0.38, -0.34 + Math.sin(performance.now() * 0.007) * 0.015, -0.72);

  renderer.render(scene, camera);
}

function buildWeaponModel() {
  weaponModel.clear();

  if (state.weaponIndex === 0) {
    const gunBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.6), new THREE.MeshStandardMaterial({ color: 0x3b3e4a, roughness: 0.45, metalness: 0.65 }));
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.45, 12), new THREE.MeshStandardMaterial({ color: 0x252833, roughness: 0.3, metalness: 0.8 }));
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.45;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 10), new THREE.MeshStandardMaterial({ emissive: 0x2ec9ff, color: 0x1a1f29, emissiveIntensity: 2 }));
    glow.position.set(0, 0.02, -0.15);
    weaponModel.add(gunBody, barrel, glow);
  } else if (state.weaponIndex === 1) {
    const handMat = new THREE.MeshStandardMaterial({ color: 0xe2b183, roughness: 0.8, metalness: 0.05 });
    const left = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.22, 0.18), handMat);
    left.position.set(-0.1, -0.04, -0.35);
    left.rotation.y = 0.2;
    const right = left.clone();
    right.position.x = 0.12;
    right.rotation.y = -0.2;
    weaponModel.add(left, right);
  } else {
    const fork = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.02, 10, 20, Math.PI), slingshotMat);
    fork.rotation.x = Math.PI / 2;
    fork.position.set(0, 0.03, -0.42);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.28, 12), slingshotMat);
    stick.position.set(0, -0.11, -0.42);
    weaponModel.add(fork, stick);
  }

  weaponEl.textContent = `Weapon: ${state.weapons[state.weaponIndex]} (${state.weaponIndex + 1})`;
}

function makeSandTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
  gradient.addColorStop(0, '#d9bc8e');
  gradient.addColorStop(1, '#b89a71');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  for (let i = 0; i < 17000; i += 1) {
    const x = Math.random() * canvas.width;
    const y = Math.random() * canvas.height;
    const s = Math.random() * 1.2;
    const alpha = 0.03 + Math.random() * 0.14;
    ctx.fillStyle = `rgba(80, 62, 44, ${alpha})`;
    ctx.fillRect(x, y, s, s);
  }

  return canvas;
}

function addRocks() {
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x7d736e, roughness: 0.92, metalness: 0.02 });
  for (let i = 0; i < 120; i += 1) {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6 + Math.random() * 1.4, 0), rockMat);
    rock.scale.set(0.9 + Math.random() * 1.5, 0.4 + Math.random() * 0.9, 0.9 + Math.random() * 1.5);
    const x = (Math.random() - 0.5) * 340;
    const z = (Math.random() - 0.5) * 340;
    rock.position.set(x, rock.scale.y * 0.45, z);
    rock.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
  }
}

function addPalmSilhouettes() {
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x59392b, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x273d2a, roughness: 0.9 });

  for (let i = 0; i < 28; i += 1) {
    const x = (Math.random() - 0.5) * 380;
    const z = -70 - Math.random() * 120;

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.55, 9 + Math.random() * 6, 7), trunkMat);
    trunk.position.set(x, trunk.geometry.parameters.height / 2, z);
    trunk.rotation.z = (Math.random() - 0.5) * 0.35;
    trunk.castShadow = true;
    scene.add(trunk);

    for (let j = 0; j < 6; j += 1) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.45, 5.8, 6), leafMat);
      leaf.position.set(x, trunk.position.y + trunk.geometry.parameters.height / 2 - 0.5, z);
      leaf.rotation.z = (Math.PI / 2) * 0.88;
      leaf.rotation.y = (j / 6) * Math.PI * 2 + Math.random() * 0.25;
      scene.add(leaf);
    }
  }
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyW') state.move.forward = true;
  if (e.code === 'KeyS') state.move.back = true;
  if (e.code === 'KeyA') state.move.left = true;
  if (e.code === 'KeyD') state.move.right = true;
  if (e.code === 'ShiftLeft') state.move.sprint = true;

  if (e.code === 'Space' && state.canJump) {
    state.velocity.y = 9.5;
    state.canJump = false;
  }

  if (e.code === 'Digit1') state.weaponIndex = 0;
  if (e.code === 'Digit2') state.weaponIndex = 1;
  if (e.code === 'Digit3') state.weaponIndex = 2;
  buildWeaponModel();
});

window.addEventListener('keyup', (e) => {
  if (e.code === 'KeyW') state.move.forward = false;
  if (e.code === 'KeyS') state.move.back = false;
  if (e.code === 'KeyA') state.move.left = false;
  if (e.code === 'KeyD') state.move.right = false;
  if (e.code === 'ShiftLeft') state.move.sprint = false;
});

window.addEventListener('mousedown', () => {
  if (controls.isLocked) shoot();
});

document.getElementById('startButton').addEventListener('click', () => {
  controls.lock();
  overlay.style.display = 'none';
  state.combatStarted = true;
  state.lastSpawn = performance.now();
});

controls.addEventListener('unlock', () => {
  overlay.style.display = 'grid';
});

animate();
