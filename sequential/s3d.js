import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const G = { b1: 10.7088, Ro: 12.2696, atip: 17.9604, La: 33.1356, Lb: 34.7466 };

export function signShape(w = 4.13, n = 96) {
  const { b1, Ro, atip, La, Lb } = G;
  const b2 = Lb - b1, bc = b1 + w - Ro, Ri = Ro - w;
  const ac = atip - Math.sqrt(Ro * Ro - bc * bc);
  const th0 = Math.atan2(-bc, atip - ac);        // tip, on the outer circle
  const thP = Math.asin((b1 - bc) / Ro);         // where the outer arc meets the body
  const thQ = Math.asin((w - bc) / Ri);          // where the inner arc meets the arm
  const arc = (R, t0, t1) => Array.from({ length: n + 1 }, (_, i) => {
    const t = t0 + (t1 - t0) * i / n;
    return [ac + R * Math.cos(t), bc + R * Math.sin(t)];
  });
  const rot = (pts) => pts.map(([a, b]) => [La - a, Lb - b]);
  const cx = La / 2, cy = Lb / 2;
  const v = ([a, b]) => new THREE.Vector2(((a - cx) - (b - cy)) / Math.SQRT2, -((a - cx) + (b - cy)) / Math.SQRT2);

  const half = [[0, 0], [atip, 0], ...arc(Ro, th0, thP).slice(1), [La, b1]];
  const outer = [...half, ...rot(half)];
  const counter = [[w, w], ...arc(Ri, thQ, Math.PI / 2), [w, b1]];
  const body = [[w, b1 + w], [La - w, b1 + w], [La - w, b2 - w], [w, b2 - w]];

  const wind = (pts, cw) => (THREE.ShapeUtils.isClockWise(pts) === cw ? pts : pts.reverse());
  const shape = new THREE.Shape(wind(outer.map(v), true));
  for (const h of [counter, body, rot(counter)]) shape.holes.push(new THREE.Path(wind(h.map(v), false)));
  return shape;
}

function soft(w, h, edge = 0.28) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const x = c.getContext('2d'), img = x.createImageData(128, 128);
  const s = v => { const q = Math.min(1, Math.max(0, v / edge)); return q * q * (3 - 2 * q); };
  for (let j = 0; j < 128; j++) for (let i = 0; i < 128; i++) {
    const u = (i + .5) / 128, v = (j + .5) / 128;
    const a = s(Math.min(u, 1 - u)) * s(Math.min(v, 1 - v));
    const o = (j * 128 + i) * 4;
    img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(a * 255);
  }
  x.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function studio() {
  const s = new THREE.Scene();
  const sphere = new THREE.SphereGeometry(50, 64, 32);
  const pos = sphere.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 50;
    let k = 0.012 + 0.16 * Math.pow((y + 1) / 2, 2.4);
    k += 0.6 * Math.exp(-Math.pow((y + 0.05) / 0.03, 2));        // the horizon line
    col.push(k, k, k * 1.015);
  }
  sphere.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  s.add(new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const box = (w, h, k, at, edge) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
      map: soft(w, h, edge), color: new THREE.Color(k, k, k), transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    m.position.set(...at); m.lookAt(0, 0, 0); s.add(m);
  };
  box(46, 18, 4.2, [-4, 32, 10], .4);     // key, a wide soft box overhead and a little in front
  box(6, 50, 7, [-28, 4, 14], .3);        // tall strip, left front: the long bright edges
  box(4, 42, 3.2, [27, -2, 6], .3);       // tall strip, right, weaker
  box(4, 44, 5, [-16, 2, -30], .25);      // rim, behind left
  box(4, 44, 5, [17, 2, -30], .25);       // rim, behind right
  box(70, 34, 2.4, [-4, 7, 46], .55);
  box(40, 30, 1.8, [34, 4, 33], .5);      // front right, 45°
  box(40, 30, 1.9, [-36, 6, 31], .5);     // front left, 50°
  box(26, 34, 1.2, [48, 2, -6], .5);      // side right
  box(26, 34, 1.2, [-48, 4, -8], .5);     // side left
  return s;
}

export function mountSign(canvas, { depth = 7, color = 0xd3d5d9, roughness = 0.12 } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(2);                    // the canvas is small: always render at 2× for clean edges
  renderer.toneMapping = THREE.NeutralToneMapping;   // made for product shots: true metal greys, clean whites
  renderer.toneMappingExposure = 1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(studio(), 0.012).texture;
  scene.environment = env;

  const camera = new THREE.PerspectiveCamera(22, 1, 1, 1000);
  camera.position.set(0, 0, 150);

  let geo = new THREE.ExtrudeGeometry(signShape(), {
    depth, steps: 1, curveSegments: 1,
    bevelEnabled: true, bevelThickness: 1.1, bevelSize: 0.85, bevelOffset: -0.85, bevelSegments: 18,
  });
  geo.center();
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(38));
  const nrm = geo.attributes.normal, caps = geo.groups[0];
  for (let i = caps.start; i < caps.start + caps.count; i++) nrm.setXYZ(i, 0, 0, Math.sign(nrm.getZ(i)) || 1);
  nrm.needsUpdate = true;

  const mat = new THREE.MeshPhysicalMaterial({
    color, metalness: 1, roughness,
    clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1,
  });
  const mesh = new THREE.Mesh(geo, mat);
  const pivot = new THREE.Group();
  pivot.add(mesh);
  scene.add(pivot);

  const fit = () => {
    const { clientWidth: cw, clientHeight: ch } = canvas;
    if (!cw || !ch) return;
    renderer.setSize(cw, ch, false);
    camera.aspect = cw / ch;
    const h = 62, d = h / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.z = Math.max(d, d / camera.aspect * 0.72);
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(() => { fit(); draw(); });
  ro.observe(canvas);

  let angle = 0;
  const draw = () => {
    pivot.rotation.set(0, angle, 0);
    renderer.render(scene, camera);
  };
  fit(); draw();

  return {
    set(a) { if (a !== angle) { angle = a; draw(); } },
    dispose() { ro.disconnect(); geo.dispose(); mat.dispose(); env.dispose(); pmrem.dispose(); renderer.dispose(); },
  };
}
