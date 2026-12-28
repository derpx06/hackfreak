// Glitch, the HackFreak mascot (original artwork), built from primitives and lit like a vinyl toy.
// The site ships only the rendered pictures; see render.mjs to change them.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";

const SIZE = 900;
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(2);
renderer.setSize(SIZE, SIZE);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const env = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

const vinyl = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, clearcoat: 0.6, clearcoatRoughness: 0.28, ...o });
const matte = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.82, sheen: 1, sheenRoughness: 0.5, sheenColor: new THREE.Color(color).offsetHSL(0, 0, 0.18), ...o });
const glow = (color, k = 2.2) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: k });

function mesh(parent, geometry, material, [x = 0, y = 0, z = 0] = [], rot = [0, 0, 0], scale) {
  const m = new THREE.Mesh(geometry, material);
  m.position.set(x, y, z);
  m.rotation.set(...rot);
  if (scale) m.scale.set(...scale);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}
const sphere = (r, w = 96, h = 96, ...rest) => new THREE.SphereGeometry(r, w, h, ...rest);
const capsule = (r, l) => new THREE.CapsuleGeometry(r, l, 16, 40);
const tube = (points, radius) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), 80, radius, 20);

function screenTexture(draw, w = 1024, h = 768) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// pixel art from rows of # and spaces
function pixels(g, art, x, y, size, color) {
  g.fillStyle = color;
  art.forEach((row, j) => [...row].forEach((ch, i) => ch === "#" && g.fillRect(x + i * size, y + j * size, size - 4, size - 4)));
}

function headphones(parent, { radius, y, cup, band, accent }) {
  mesh(parent, new THREE.TorusGeometry(radius, 0.085, 24, 96, Math.PI), vinyl(band), [0, y, 0]);
  for (const side of [-1, 1]) {
    mesh(parent, new THREE.CylinderGeometry(cup, cup, 0.3, 64), vinyl(band), [side * radius, y, 0], [0, 0, Math.PI / 2]);
    mesh(parent, new THREE.TorusGeometry(cup * 0.82, 0.09, 24, 64), matte(band), [side * (radius - 0.13), y, 0], [0, Math.PI / 2, 0]);
    mesh(parent, new THREE.TorusGeometry(cup * 0.55, 0.035, 16, 64), glow(accent), [side * (radius + 0.16), y, 0], [0, Math.PI / 2, 0]);
  }
}

// eyes and mouth as pixel art, one set per mood
const EYE = [" #### ", "######", "##  ##", "##  ##", "######", "######", " #### "];
const EYES = {
  happy: [EYE, ["      ", "      ", " #### ", "######", "##  ##", "#    #", "      "]],
  confused: [EYE, ["      ", "      ", " ###  ", "## ## ", "##### ", " ###  ", "      "]],
  dead: [["##  ##", "######", " #### ", "  ##  ", " #### ", "######", "##  ##"], ["##  ##", "######", " #### ", "  ##  ", " #### ", "######", "##  ##"]],
  sleepy: [["      ", "      ", "      ", "      ", "######", "######", "      "], ["      ", "      ", "      ", "      ", "######", "######", "      "]],
};
const MOUTHS = {
  happy: ["##########", "##      ##", " ##    ## ", "  ######  "],
  confused: ["   ##   ##", " ##  ###  "],
  dead: [" ######## ", "    ####  ", "    ####  "],
  sleepy: ["    ##    ", "   #  #   ", "    ##    "],
};

function faceTexture(mood) {
  return screenTexture((c, w, h) => {
    const bg = c.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, w * 0.66);
    bg.addColorStop(0, "#10301a");
    bg.addColorStop(1, "#040c07");
    c.fillStyle = bg;
    c.fillRect(0, 0, w, h);
    const [left, right] = EYES[mood];
    const mouth = MOUTHS[mood];
    const draw = (dx, color) => {
      pixels(c, left, 172 + dx, 118, 44, color);
      pixels(c, right, 588 + dx, 118, 44, color);
      pixels(c, mouth, w / 2 - mouth[0].length * 20 + dx, 520, 40, color);
    };
    // the glitch: the same face in two wrong colours, slightly off
    c.globalAlpha = 0.6;
    draw(-13, "#ff3d9a");
    draw(13, "#29d9ff");
    c.globalAlpha = 1;
    c.shadowColor = "#b6ff3b";
    c.shadowBlur = 40;
    draw(0, "#c8ff5e");
    c.shadowBlur = 0;
    if (mood === "happy" || mood === "confused") {
      c.fillStyle = "#fff";
      c.fillRect(264, 214, 40, 40);
      c.fillStyle = "rgba(255,90,160,.75)";
      for (const x of [110, 850]) c.fillRect(x, 455, 76, 30);
    }
    c.fillStyle = "rgba(0,0,0,.24)";
    for (let y = 0; y < h; y += 9) c.fillRect(0, y, w, 3);
    // two torn scanlines
    for (const [y, dx] of [[372, 26], [690, -34]]) c.drawImage(c.canvas, 0, y, w, 22, dx, y, w, 22);
  });
}

function label(text, bg, fg, w = 512, h = 384) {
  return screenTexture((c) => {
    c.fillStyle = bg;
    c.beginPath();
    c.roundRect(0, 0, w, h, 80);
    c.fill();
    c.fillStyle = fg;
    c.font = `900 ${h * 0.5}px monospace`;
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText(text, w / 2, h / 2);
  }, w, h);
}
const decal = (parent, w, h, map, pos, rot = [0, 0, 0]) => mesh(parent, new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.5 }), pos, rot);

const LIME = 0xb6ff3b, VIOLET = 0x8a6bff, SHELL = 0xeee9dd, DARK = 0x22212b, HOODIE = 0x45416a, PINK = 0xff5fa2;

// shoulder, elbow, hand for the left and right arm
const ARMS = {
  happy: [[[-0.5, -0.12, 0], [-0.92, -0.55, -0.05], [-0.74, -0.96, 0.45]], [[0.5, -0.12, 0], [1.3, -0.34, 0.3], [1.72, 0.12, 0.62]]],
  confused: [[[-0.5, -0.12, 0], [-1.05, -0.5, 0.2], [-1.42, -0.18, 0.5]], [[0.5, -0.12, 0], [1.05, -0.5, 0.2], [1.42, -0.18, 0.5]]],
  dead: [[[-0.5, -0.12, 0], [-0.82, -0.52, 0.05], [-0.86, -0.98, 0.18]], [[0.5, -0.12, 0], [0.82, -0.52, 0.05], [0.86, -0.98, 0.18]]],
  sleepy: [[[-0.5, -0.12, 0], [-0.9, -0.55, 0.15], [-0.42, -0.78, 0.66]], [[0.5, -0.12, 0], [0.9, -0.55, 0.15], [0.42, -0.78, 0.66]]],
};

/** A little hacker whose head is an old monitor. */
function glitch(mood = "happy") {
  const g = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, mood === "sleepy" ? 0.95 : 1.05, mood === "sleepy" ? 0.08 : 0);
  head.rotation.set(mood === "sleepy" ? 0.13 : 0, 0, { happy: -0.08, confused: 0.17, dead: -0.2, sleepy: 0.11 }[mood]);
  g.add(head);
  mesh(head, new RoundedBoxGeometry(2.4, 1.92, 1.6, 8, 0.46), vinyl(SHELL));
  mesh(head, new RoundedBoxGeometry(2.02, 1.54, 0.14, 8, 0.32), vinyl(DARK), [0, 0.06, 0.77]);
  mesh(head, new THREE.PlaneGeometry(1.8, 1.34), new THREE.MeshPhysicalMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: faceTexture(mood), emissiveIntensity: 1.05, roughness: 0.1, clearcoat: 1 }), [0, 0.06, 0.85]);
  // knobs and a power light under the screen
  for (const [x, c] of [[0.52, PINK], [0.72, VIOLET]]) mesh(head, new THREE.CylinderGeometry(0.065, 0.065, 0.07, 32), vinyl(c), [x, -0.83, 0.8], [Math.PI / 2, 0, 0]);
  mesh(head, sphere(0.035, 24, 24), glow(LIME, 1.6), [-0.78, -0.83, 0.8]);
  for (let i = 0; i < 4; i++) mesh(head, new RoundedBoxGeometry(0.09, 0.06, 0.8, 2, 0.02), vinyl(0x9d978a), [-0.24 + i * 0.16, 0.95, -0.05]);
  headphones(head, { radius: 1.36, y: -0.02, cup: 0.5, band: DARK, accent: LIME });
  const tip = mood === "dead" ? [1.22, 1.46, 0] : [0.9, 1.72, 0];
  mesh(head, tube([[0.45, 0.93, 0], [0.56, 1.42, 0], [tip[0] - 0.05, tip[1] - 0.05, 0]], 0.045), vinyl(DARK));
  mesh(head, sphere(0.16, 48, 48), mood === "dead" ? vinyl(0x6b6875) : glow(LIME, 1.5), tip);
  // pixels coming loose from one corner
  const loose = [[-1.34, 1.02, 0.3, 0.2, LIME], [-1.6, 1.24, 0.1, 0.13, VIOLET], [-1.34, 1.42, 0.2, 0.09, PINK], [-1.78, 0.98, 0.3, 0.08, LIME], [-1.62, 1.62, 0, 0.06, LIME]];
  for (const [x, y, z, size, color] of loose) mesh(head, new RoundedBoxGeometry(size, size, size, 2, size * 0.18), vinyl(color, { emissive: color, emissiveIntensity: 0.35 }), [x, y, z], [0.3, 0.5, x]);

  // hoodie
  mesh(g, capsule(0.55, 0.3), matte(HOODIE), [0, -0.42, 0], [0, 0, 0], [1.12, 1, 0.92]);
  mesh(g, new THREE.TorusGeometry(0.46, 0.17, 24, 64), matte(0x57527f), [0, 0.06, 0], [Math.PI / 2, 0, 0]);
  mesh(g, new RoundedBoxGeometry(0.8, 0.36, 0.2, 6, 0.09), matte(0x3a3659), [0, -0.66, 0.44], [0.08, 0, 0]);
  decal(g, 0.34, 0.2, label(">_", "#14131c", "#b6ff3b", 512, 300), [0, -0.27, 0.53]);
  for (const s of [-1, 1]) {
    mesh(g, tube([[s * 0.16, -0.05, 0.56], [s * 0.23, -0.27, 0.6], [s * 0.24, -0.46, 0.6]], 0.026), vinyl(LIME));
    mesh(g, sphere(0.045, 24, 24), vinyl(LIME), [s * 0.24, -0.48, 0.6]);
    // legs and high-tops
    mesh(g, capsule(0.21, 0.26), matte(DARK), [s * 0.31, -1.08, 0]);
    const shoe = new THREE.Group();
    shoe.position.set(s * 0.36, -1.45, 0.14);
    shoe.rotation.y = s * 0.24;
    g.add(shoe);
    mesh(shoe, new RoundedBoxGeometry(0.46, 0.3, 0.7, 6, 0.14), vinyl(SHELL), [0, 0, 0]);
    mesh(shoe, new RoundedBoxGeometry(0.5, 0.13, 0.76, 4, 0.06), vinyl(LIME), [0, -0.17, 0]);
    mesh(shoe, new RoundedBoxGeometry(0.4, 0.22, 0.34, 4, 0.1), vinyl(VIOLET), [0, 0.14, -0.12]);
    for (let i = 0; i < 2; i++) mesh(shoe, new RoundedBoxGeometry(0.26, 0.035, 0.05, 2, 0.015), vinyl(DARK), [0, 0.155, 0.12 + i * 0.1]);
  }
  ARMS[mood].forEach((arm, i) => {
    const s = i ? 1 : -1;
    mesh(g, tube(arm, 0.165), matte(HOODIE));
    const [x, y, z] = arm[2];
    mesh(g, sphere(0.175, 32, 32), matte(HOODIE), arm[0]);
    mesh(g, new THREE.TorusGeometry(0.15, 0.055, 16, 40), matte(0x57527f), [x, y, z], [Math.PI / 2, 0, -s * (y > -0.3 ? 0.5 : 0)]);
    const up = y > -0.3 ? 1 : -1;
    mesh(g, sphere(0.2, 48, 48), vinyl(SHELL), [x + s * 0.03, y + up * 0.15, z], [0, 0, 0], [1, 1.1, 0.75]);
    mesh(g, capsule(0.065, 0.09), vinyl(SHELL), [x - s * 0.18, y + up * 0.14, z + 0.03], [0, 0, s * up * 0.8]);
  });

  if (mood === "happy") {
    // a laptop tucked under the arm, stickered
    const laptop = new THREE.Group();
    laptop.position.set(-1.08, -0.62, 0.34);
    laptop.rotation.set(0, -0.25, 0.3);
    g.add(laptop);
    mesh(laptop, new RoundedBoxGeometry(0.92, 0.66, 0.1, 4, 0.045), vinyl(0xb9b6c6, { metalness: 0.5 }));
    decal(laptop, 0.3, 0.2, label("HF", "#b6ff3b", "#101800"), [-0.14, 0.1, 0.056], [0, 0, -0.14]);
    decal(laptop, 0.2, 0.15, label("</>", "#8a6bff", "#ffffff"), [0.2, 0.02, 0.056], [0, 0, 0.18]);
    // waving
    for (const r of [0.34, 0.48]) mesh(g, new THREE.TorusGeometry(r, 0.022, 12, 40, 0.9), glow(LIME, 1.2), [1.78, 0.3, 0.62], [0, 0, 0.1]);
  }
  const line = (points, color, r = 0.055) => mesh(g, tube(points, r), vinyl(color, { emissive: color, emissiveIntensity: 0.3 }));
  if (mood === "confused") {
    line([[1.45, 1.85, 0.3], [1.55, 2.14, 0.3], [1.82, 2.14, 0.3], [1.9, 1.9, 0.3], [1.7, 1.72, 0.3], [1.68, 1.52, 0.3]], LIME, 0.065);
    mesh(g, sphere(0.085, 32, 32), glow(LIME, 1), [1.68, 1.28, 0.3]);
  }
  if (mood === "sleepy")
    for (const [x, y, k] of [[1.4, 1.75, 0.2], [1.75, 2.15, 0.3]]) line([[x, y + k, 0.3], [x + k, y + k, 0.3], [x, y, 0.3], [x + k, y, 0.3]], VIOLET, k * 0.16);

  // a soft patch of floor
  const floor = screenTexture((c, w, h) => {
    const r = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    r.addColorStop(0, "rgba(0,0,0,.55)");
    r.addColorStop(1, "rgba(0,0,0,0)");
    c.fillStyle = r;
    c.fillRect(0, 0, w, h);
  }, 256, 256);
  const shadow = mesh(g, new THREE.PlaneGeometry(2.6, 1.6), new THREE.MeshBasicMaterial({ map: floor, transparent: true, depthWrite: false }), [0, -1.69, 0.1], [-Math.PI / 2, 0, 0]);
  shadow.castShadow = shadow.receiveShadow = false;
  return { group: g, rim: LIME };
}

window.render = (mood) => {
  const { group, rim } = glitch(mood);
  const scene = new THREE.Scene();
  scene.environment = env;
  scene.environmentIntensity = 0.6;
  group.rotation.y = -0.26;
  scene.add(group);
  const key = new THREE.DirectionalLight(0xfff2e6, 2.2);
  key.position.set(3.5, 5, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 8;
  key.shadow.bias = -0.0004;
  const back = new THREE.DirectionalLight(rim, 3.4);
  back.position.set(-5, 1.5, -3);
  const back2 = new THREE.DirectionalLight(VIOLET, 3.4);
  back2.position.set(5, 0.5, -3);
  scene.add(key, back, back2);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  camera.position.set(0, 1.5, 14);
  camera.lookAt(0, 0.45, 0);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/png");
};
window.ready = true;
