import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { wallPanels } from '../../domain/room-scene.js';

const floorColors = {
  Wood: '#a66f43', Laminate: '#b79a7d', Tile: '#ded4c2',
  Carpet: '#88918c', Concrete: '#a8a8a0', Porcelain: '#ebe2d3',
};

function surfaceTexture(wood, floor) {
  const canvas = Object.assign(document.createElement('canvas'), { width: 512, height: 512 });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = floorColors[floor] || '#b8a487';
  ctx.fillRect(0, 0, 512, 512);
  if (wood) {
    for (let plank = 0; plank < 12; plank++) {
      const x = plank * 512 / 12;
      ctx.fillStyle = plank % 2 ? '#fbdaa02c' : '#44261720';
      ctx.fillRect(x, 0, 512 / 12, 512);
      ctx.fillStyle = '#3b281169';
      ctx.fillRect(x, 0, 1.4, 512);
      ctx.fillRect(x, (plank * 87) % 512, 512 / 12, 1.3);
    }
  } else if (floor === 'Tile' || floor === 'Porcelain') {
    ctx.fillStyle = '#79716a55';
    for (let i = 0; i < 512; i += 128) {
      ctx.fillRect(i, 0, 1.5, 512);
      ctx.fillRect(0, i, 512, 1.5);
    }
  }
  for (let i = 0; i < 1500; i++) {
    const x = (i * 193) % 512, y = (i * i * 23 + i * 17) % 512;
    ctx.fillStyle = i % 2 ? '#fff2d326' : '#27140e24';
    ctx.fillRect(x, y, 1, wood ? 5 + i % 27 : 1);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

export function buildRoom(scene, data) {
  const { room } = data;
  const span = Math.max(room.widthM, room.lengthM, room.heightM);
  const walls = new THREE.Group();
  const material = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .8, ...options });
  const bronze = material('#b88a52', { metalness: .43, roughness: .36 });
  const linen = material('#eee6d5');
  const sheet = material('#fff8ed');
  const velvet = material('#25424c', { roughness: .91 });
  const walnut = material('#4c3027');
  const glass = material('#9dbfc4', { transparent: true, opacity: .43, roughness: .25, depthWrite: false });
  const plaster = room.wallColor || '#ebe2d5';
  const rugFinish = material('#697b78');
  const lampShade = material('#f8e3bd', { emissive: '#f5a754', emissiveIntensity: .18 });
  const trimFinish = material('#a08a71');
  const wood = ['Wood', 'Laminate'].includes(room.floor);
  const map = surfaceTexture(wood, room.floor);
  const floorFinish = material('#ffffff', { map, roughness: wood ? .66 : .87 });
  const backdrop = material('#172336');

  function box(parent, finish, w, h, d, x, y, z, radius = 0) {
    const geometry = radius ? new RoundedBoxGeometry(w, h, d, 2, radius) : new THREE.BoxGeometry(w, h, d);
    const mesh = new THREE.Mesh(geometry, finish);
    mesh.position.set(x, y, z);
    mesh.castShadow = !finish.transparent && parent !== walls;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  scene.add(new THREE.HemisphereLight('#d4e3ff', '#ac7957', 1.65));
  const key = new THREE.DirectionalLight('#ffe0b5', 2.5);
  key.position.set(span * .4, span * 1.3, span * .25);
  key.castShadow = true;
  key.shadow.camera.left = key.shadow.camera.bottom = -span;
  key.shadow.camera.right = key.shadow.camera.top = span;
  key.shadow.camera.far = span * 4;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = .025;
  scene.add(key);
  const fill = new THREE.DirectionalLight('#b9d5ff', .8);
  fill.position.set(-span, span * .6, -span);
  scene.add(fill);

  const ground = box(scene, backdrop, span * 50, .1, span * 50, 0, -.25, 0);
  ground.castShadow = false;
  box(scene, walnut, room.widthM, .19, room.lengthM, 0, -.096, 0);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(room.widthM, room.lengthM), floorFinish);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const doorways = [];
  for (const wall of data.walls) {
    const angle = Math.atan2(wall.end.z - wall.start.z, wall.end.x - wall.start.x);
    const segment = new THREE.Group();
    segment.position.set(wall.start.x, 0, wall.start.z);
    segment.rotation.y = -angle;
    walls.add(segment);
    const panelFinish = material(plaster, { transparent: true, opacity: 1 });
    segment.userData.finish = panelFinish;
    segment.userData.center = new THREE.Vector2(
      (wall.start.x + wall.end.x) / 2, (wall.start.z + wall.end.z) / 2,
    );
    for (const panel of wallPanels(wall)) {
      box(segment, panelFinish, panel.width, panel.height, .055, panel.x, panel.y, 0);
    }
    for (const opening of wall.openings || []) {
      const { offsetM, widthM, heightM, sillM } = opening;
      if (widthM <= .07 || heightM <= .07) continue;
      const center = offsetM + widthM / 2;
      const middle = sillM + heightM / 2;
      const frame = opening.kind === 'door' ? trimFinish : bronze;
      box(segment, frame, .028, heightM, .076, offsetM, middle, 0);
      box(segment, frame, .028, heightM, .076, offsetM + widthM, middle, 0);
      box(segment, frame, widthM, .028, .076, center, sillM + heightM, 0);
      if (opening.kind === 'door') {
        doorways.push({
          x: wall.start.x + Math.cos(angle) * center,
          z: wall.start.z + Math.sin(angle) * center,
          radius: Math.max(widthM / 2 + .35, .8),
        });
      }
      if (opening.kind === 'window') {
        box(segment, frame, widthM, .032, .095, center, sillM, 0);
        box(segment, frame, .022, heightM, .045, center, middle, 0);
        box(segment, glass, widthM - .03, heightM - .03, .012, center, middle, 0);
      }
    }
  }
  scene.add(walls);

  const placed = [];
  function fits(group, bed, x, z, halfW, halfD) {
    const point = group.localToWorld(new THREE.Vector3(x, 0, z));
    const radius = Math.hypot(halfW, halfD);
    const inside = Math.abs(point.x) + radius + .08 < room.widthM / 2
      && Math.abs(point.z) + radius + .08 < room.lengthM / 2;
    const obstacles = [
      ...doorways,
      ...placed,
      ...data.beds.filter(other => other !== bed).map(other => ({
        x: other.x, z: other.z, radius: Math.hypot(other.widthM / 2, other.lengthM / 2),
      })),
    ];
    if (!inside || obstacles.some(item => Math.hypot(point.x - item.x, point.z - item.z) < radius + item.radius)) return false;
    placed.push({ x: point.x, z: point.z, radius });
    return true;
  }

  function addLamp(group, x, z) {
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(.014, .018, .31, 12), bronze);
    stand.position.set(x, .615, z);
    group.add(stand);
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(.085, .15, .16, 24), lampShade);
    shade.position.set(x, .78, z);
    group.add(shade);
  }

  for (const bed of data.beds) {
    const group = new THREE.Group();
    const { widthM: w, lengthM: d, heightM: h } = bed;
    group.position.set(bed.x, 0, bed.z);
    group.rotation.y = THREE.MathUtils.degToRad(bed.rotationDeg);
    const base = Math.min(.1, h * .2);
    box(group, walnut, w * .87, base, d * .87, 0, base / 2, 0, .025);
    box(group, velvet, w, h * .56, d, 0, base + h * .28, 0, .045);
    box(group, linen, w * .98, h * .29, d * .98, 0, h * .855, 0, .055);
    box(group, sheet, w * .97, .09, d * .76, 0, h + .025, d * .09, .044);
    box(group, velvet, w * 1.015, .085, d * .29, 0, h + .084, d * .327, .041);
    for (const x of [-w / 2, w / 2]) {
      box(group, velvet, .045, .19, d * .29, x, h + .008, d * .327, .021);
    }
    const headHeight = h * 1.82;
    box(group, walnut, w + .075, headHeight, .09, 0, headHeight / 2, -d / 2, .036);
    for (let i = 0; i < 6; i++) {
      const width = w / 6;
      box(group, velvet, width - .012, headHeight * .78, .055,
        (i - 2.5) * width, headHeight * .59, -d / 2 + .054, .024);
    }
    const pillowCount = w >= 1.3 ? 2 : 1;
    for (let i = 0; i < pillowCount; i++) {
      const x = (i - (pillowCount - 1) / 2) * w / pillowCount;
      const pillow = box(group, sheet, w / pillowCount * .87, .15, .38, x, h + .095, -d * .32, .074);
      pillow.rotation.x = -.14;
      const cushion = box(group, linen, w / pillowCount * .46, .135, .24, x, h + .126, -d * .2, .065);
      cushion.rotation.x = -.22;
    }
    scene.add(group);

    const side = w / 2 + .24;
    if (fits(group, bed, side, -d * .33, .19, .19)) {
      box(group, walnut, .37, .42, .37, side, .225, -d * .33, .024);
      box(group, bronze, .105, .018, .021, side, .32, -d * .33 + .189, .008);
      addLamp(group, side, -d * .33);
    }
    if (w >= 1.3 && fits(group, bed, 0, d / 2 + .51, .66, .25)) {
      const benchZ = d / 2 + .51;
      box(group, rugFinish, 1.31, .014, .53, 0, .009, benchZ, .006);
      box(group, walnut, 1.04, .31, .33, 0, .167, benchZ, .023);
      box(group, linen, 1.13, .078, .4, 0, .348, benchZ, .037);
    }
  }
  return walls;
}

export function updateCutaway(walls, camera, interior = false) {
  for (const segment of walls.children) {
    const { x, y: z } = segment.userData.center;
    const towardCamera = (camera.position.x - x) * x + (camera.position.z - z) * z;
    const distance = Math.max(1, Math.hypot(x, z));
    const reveal = interior ? 0 : THREE.MathUtils.smoothstep(towardCamera / distance, -.25, .4);
    const finish = segment.userData.finish;
    finish.opacity = THREE.MathUtils.lerp(.98, .05, reveal);
    finish.depthWrite = reveal < .1;
  }
}
