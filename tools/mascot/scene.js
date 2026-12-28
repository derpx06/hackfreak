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
renderer.shadowMap.enabled = false; // cast shadows left jagged edges on the hoodie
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
    mesh(parent, new THREE.TorusGeometry(cup * 0.55, 0.035, 16, 64), glow(accent, 1.3), [side * (radius + 0.155), y, 0], [0, Math.PI / 2, 0]);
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
    c.shadowColor = "#b6ff3b";
    c.shadowBlur = 30;
    pixels(c, left, 172, 118, 44, "#b6ff3b");
    pixels(c, right, 588, 118, 44, "#b6ff3b");
    pixels(c, mouth, w / 2 - mouth[0].length * 20, 520, 40, "#b6ff3b");
    c.shadowBlur = 0;
    if (mood === "happy" || mood === "confused") {
      c.fillStyle = "#fff";
      c.fillRect(260, 206, 40, 40);
      c.fillStyle = "rgba(255,95,162,.7)";
      for (const x of [130, 894]) {
        c.beginPath();
        c.ellipse(x, 470, 52, 24, 0, 0, Math.PI * 2);
        c.fill();
      }
    }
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

const LIME = 0xb6ff3b, VIOLET = 0x8a6bff, SHELL = 0xeee9dd, DARK = 0x22212b, HOODIE = 0x45416a, TRIM = 0x57527f, PINK = 0xff5fa2;

// each arm: shoulder, the bend, the wrist; a fourth point places the hand by itself
const ARMS = {
  happy: [[[-0.46, -0.16, 0], [-1.08, -0.5, -0.2], [-1.0, -1.05, 0.2], [-0.99, -1.02, 0.4]], [[0.46, -0.16, 0], [1.38, -0.62, 0.25], [1.66, 0.02, 0.5]]],
  confused: [[[-0.46, -0.16, 0], [-1.08, -0.72, 0.15], [-1.38, -0.24, 0.45]], [[0.46, -0.16, 0], [1.08, -0.72, 0.15], [1.38, -0.24, 0.45]]],
  dead: [[[-0.46, -0.16, 0], [-0.92, -0.4, 0], [-0.9, -0.92, 0.12]], [[0.46, -0.16, 0], [0.92, -0.4, 0], [0.9, -0.92, 0.12]]],
  sleepy: [[[-0.46, -0.16, 0], [-0.88, -0.42, 0.05], [-0.8, -0.9, 0.28]], [[0.46, -0.16, 0], [0.88, -0.42, 0.05], [0.8, -0.9, 0.28]]],
};
const vec = (p) => new THREE.Vector3(...p);
const UP = new THREE.Vector3(0, 1, 0);

/** A sleeve on a smooth curve, closed at both ends, with its cuff and mitten turned the way the arm points. */
function arm(parent, side, [shoulder, bend, wrist, at]) {
  const curve = new THREE.QuadraticBezierCurve3(vec(shoulder), vec(bend), vec(wrist));
  const along = curve.getTangent(1);
  mesh(parent, new THREE.TubeGeometry(curve, 64, 0.155, 32), matte(HOODIE));
  for (const end of [shoulder, wrist]) mesh(parent, sphere(0.155, 32, 32), matte(HOODIE), end);
  mesh(parent, new THREE.TorusGeometry(0.135, 0.055, 20, 48), matte(TRIM), wrist).quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), along);
  const hand = new THREE.Group();
  hand.position.copy(at ? vec(at) : vec(wrist).addScaledVector(along, 0.19));
  hand.quaternion.setFromUnitVectors(UP, at ? UP : along);
  parent.add(hand);
  mesh(hand, sphere(0.19, 48, 48), vinyl(SHELL), [0, 0, 0], [0, 0, 0], [1, 1.12, 0.82]);
  mesh(hand, capsule(0.065, 0.09), vinyl(SHELL), [-side * 0.17, -0.02, 0.03], [0, 0, side * 0.8]);
}

/** A little hacker whose head is an old monitor. */
function glitch(mood = "happy") {
  const g = new THREE.Group();
  const head = new THREE.Group();
  head.position.set(0, 1.27, 0);
  head.rotation.z = { happy: -0.07, confused: 0.13, dead: -0.14, sleepy: 0.08 }[mood];
  g.add(head);
  mesh(head, new RoundedBoxGeometry(2.4, 1.92, 1.6, 10, 0.38), vinyl(SHELL));
  mesh(head, new RoundedBoxGeometry(2.02, 1.58, 0.14, 8, 0.06), vinyl(DARK), [0, 0, 0.77]);
  mesh(head, new THREE.PlaneGeometry(1.84, 1.24), new THREE.MeshPhysicalMaterial({ color: 0x000000, emissive: 0xffffff, emissiveMap: faceTexture(mood), emissiveIntensity: 1.0, roughness: 0.25, clearcoat: 0.4 }), [0, 0.09, 0.842]);
  // knobs and a power light on the strip under the screen
  for (const [x, c] of [[0.58, PINK], [0.76, VIOLET]]) mesh(head, new THREE.CylinderGeometry(0.06, 0.06, 0.06, 32), vinyl(c), [x, -0.66, 0.85], [Math.PI / 2, 0, 0]);
  mesh(head, sphere(0.035, 24, 24), glow(LIME, 1.4), [-0.76, -0.66, 0.845]);
  headphones(head, { radius: 1.36, y: -0.02, cup: 0.5, band: DARK, accent: LIME });
  // the antenna grows out of the headband, so the two never cross
  const root = [0.68, 1.16, 0];
  const tip = mood === "dead" ? [1.36, 1.42, 0] : [1.0, 1.72, 0];
  mesh(head, new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(vec(root), vec([0.82, mood === "dead" ? 1.72 : 1.55, 0]), vec(tip)), 48, 0.042, 20), vinyl(DARK));
  mesh(head, sphere(0.15, 48, 48), mood === "dead" ? vinyl(0x6b6875) : glow(LIME, 1.3), tip);
  // three pixels coming loose from one corner
  for (const [x, y, size, color] of [[-1.3, 1.08, 0.2, LIME], [-1.52, 1.32, 0.13, VIOLET], [-1.68, 1.52, 0.08, LIME]]) mesh(head, new RoundedBoxGeometry(size, size, size, 2, size * 0.16), vinyl(color, { emissive: color, emissiveIntensity: 0.3 }), [x, y, 0.2], [0, 0, 0.5]);

  // hoodie: neck, torso, collar
  mesh(g, new THREE.CylinderGeometry(0.24, 0.24, 0.4, 48), matte(DARK), [0, 0.2, 0]);
  mesh(g, capsule(0.55, 0.3), matte(HOODIE), [0, -0.42, 0], [0, 0, 0], [1.12, 1, 0.92]);
  mesh(g, new THREE.TorusGeometry(0.34, 0.13, 32, 64), matte(TRIM), [0, 0.04, 0], [Math.PI / 2, 0, 0], [1.12, 0.92, 1]);
  decal(g, 0.38, 0.23, label(">_", "#14131c", "#b6ff3b", 512, 300), [0, -0.36, 0.525]);
  for (const s of [-1, 1]) {
    mesh(g, tube([[s * 0.2, 0.08, 0.36], [s * 0.26, -0.14, 0.51], [s * 0.27, -0.36, 0.52]], 0.022), vinyl(LIME));
    mesh(g, sphere(0.04, 24, 24), vinyl(LIME), [s * 0.27, -0.38, 0.525]);
    // legs and high-tops
    mesh(g, capsule(0.2, 0.3), matte(DARK), [s * 0.3, -1.08, 0]);
    const shoe = new THREE.Group();
    shoe.position.set(s * 0.33, -1.47, 0.1);
    shoe.rotation.y = s * 0.16;
    g.add(shoe);
    mesh(shoe, new THREE.CylinderGeometry(0.21, 0.23, 0.2, 48), vinyl(VIOLET), [0, 0.13, -0.1]);
    mesh(shoe, new RoundedBoxGeometry(0.46, 0.24, 0.68, 8, 0.095), vinyl(SHELL), [0, -0.01, 0]);
    mesh(shoe, new RoundedBoxGeometry(0.5, 0.11, 0.73, 6, 0.05), vinyl(LIME), [0, -0.15, 0]);
  }
  ARMS[mood].forEach((points, i) => arm(g, i ? 1 : -1, points));

  if (mood === "happy") {
    // a stickered laptop, held from below
    const laptop = new THREE.Group();
    laptop.position.set(-1.04, -0.64, 0.42);
    laptop.rotation.set(0, -0.16, 0.14);
    g.add(laptop);
    mesh(laptop, new RoundedBoxGeometry(0.9, 0.64, 0.09, 4, 0.04), vinyl(0xb9b6c6, { metalness: 0.5 }));
    decal(laptop, 0.3, 0.2, label("HF", "#b6ff3b", "#101800"), [-0.14, 0.08, 0.05], [0, 0, -0.14]);
    decal(laptop, 0.2, 0.15, label("</>", "#8a6bff", "#ffffff"), [0.2, 0.02, 0.05], [0, 0, 0.18]);
    // waving
    for (const r of [0.34, 0.48]) mesh(g, new THREE.TorusGeometry(r, 0.022, 12, 40, 0.8), glow(LIME, 1.1), [1.82, 0.26, 0.5], [0, 0, -0.1]);
  }
  const line = (points, color, r = 0.055) => {
    mesh(g, tube(points, r), vinyl(color, { emissive: color, emissiveIntensity: 0.3 }));
    for (const end of [points[0], points.at(-1)]) mesh(g, sphere(r, 24, 24), vinyl(color, { emissive: color, emissiveIntensity: 0.3 }), end);
  };
  if (mood === "confused") {
    line([[1.72, 2.02, 0.3], [1.82, 2.3, 0.3], [2.08, 2.3, 0.3], [2.16, 2.06, 0.3], [1.96, 1.9, 0.3], [1.94, 1.72, 0.3]], LIME, 0.065);
    mesh(g, sphere(0.085, 32, 32), glow(LIME, 1), [1.94, 1.48, 0.3]);
  }
  if (mood === "sleepy")
    for (const [x, y, k] of [[1.62, 1.86, 0.2], [1.95, 2.28, 0.3]]) {
      // straight strokes, so the letter is a Z and not an S
      const corners = [[x, y + k, 0.3], [x + k, y + k, 0.3], [x, y, 0.3], [x + k, y, 0.3]];
      for (let i = 0; i < 3; i++) line([corners[i], vec(corners[i]).lerp(vec(corners[i + 1]), 0.5).toArray(), corners[i + 1]], VIOLET, k * 0.15);
    }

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
  const back = new THREE.DirectionalLight(rim, 1.8);
  back.position.set(-5, 1.5, -3);
  const back2 = new THREE.DirectionalLight(VIOLET, 2.6);
  back2.position.set(5, 0.5, -3);
  scene.add(key, back, back2);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 100);
  camera.position.set(0, 1.5, 14);
  camera.lookAt(0, 0.45, 0);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL("image/png");
};
window.ready = true;
