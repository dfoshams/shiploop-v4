/**
 * The 3D vessel on the voyage map: a MapLibre custom layer that draws the same
 * procedural Panamax as the cinematic stage (stage/scene/vessel.ts) into the
 * map's own WebGL context, at the simulated position and heading.
 *
 * The ship is drawn enlarged so it stays visible at ocean scale (a 225 m hull
 * would be a fraction of a pixel); the map says so. It carries navigation
 * lights, a Kelvin wake and exhaust, and shows the rotor sails only in the
 * retrofit view — the exhaust then thins by the modelled fuel saving.
 */
import * as THREE from 'three';
import maplibregl, { type CustomLayerInterface, type CustomRenderMethodInput, type Map as MLMap } from 'maplibre-gl';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildVessel, type Vessel } from '../../stage/scene/vessel';

const SHIP_LENGTH_M = 225;

export interface VesselState {
  lng: number;
  lat: number;
  /** degrees clockwise from north */
  heading: number;
  /** on-screen hull length in CSS pixels */
  screenPx: number;
  /** rotor sails, 0 none → 1 installed (animates toward `rotorsTarget`) */
  rotors: number;
  rotorsTarget: number;
  /** exhaust strength 0–1 */
  smoke: number;
  /** 0 hidden → 1 fully shown */
  visible: number;
  /** wake / speed 0–1 */
  speed: number;
}

const WAKE_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const WAKE_FRAG = /* glsl */ `
uniform float uTime; uniform float uAlpha; uniform vec3 uColor;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
void main() {
  float along = vUv.x;               // 0 at the stern → 1 far astern
  float across = vUv.y * 2.0 - 1.0;  // −1 … 1
  float spread = 0.06 + along * 0.94;
  float a = abs(across) / spread;
  // two Kelvin arms at the edge of the wedge, and the turbulent centre
  float arms = smoothstep(0.62, 0.92, a) * (1.0 - smoothstep(0.92, 1.0, a));
  float centre = (1.0 - smoothstep(0.0, 0.32, a)) * (1.0 - along * 0.85);
  float foam = noise(vec2(along * 46.0 - uTime * 1.6, across * 9.0)) * 0.6 + noise(vec2(along * 120.0 - uTime * 3.0, across * 30.0)) * 0.4;
  float fade = pow(1.0 - along, 1.6) * smoothstep(0.0, 0.04, along);
  float v = (arms * 0.85 + centre * 0.75) * (0.45 + foam * 0.9) * fade;
  gl_FragColor = vec4(uColor * v, v * uAlpha);
}`;
const SMOKE_FRAG = /* glsl */ `
uniform float uTime; uniform float uAlpha;
varying vec2 vUv;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 15731.743); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), u.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y); }
void main() {
  float along = vUv.x, across = abs(vUv.y * 2.0 - 1.0);
  float width = 0.25 + along * 0.75;
  float body = (1.0 - smoothstep(0.0, width, across)) * smoothstep(0.0, 0.06, along) * pow(1.0 - along, 1.2);
  float n = noise(vec2(along * 10.0 - uTime * 0.7, vUv.y * 4.0 + uTime * 0.2)) * 0.7 + 0.3;
  float v = body * n;
  gl_FragColor = vec4(vec3(0.62, 0.66, 0.72) * v, v * uAlpha);
}`;
const HALO_FRAG = /* glsl */ `
uniform float uTime; uniform float uAlpha; uniform vec3 uColor;
varying vec2 vUv;
void main() {
  float r = length(vUv * 2.0 - 1.0);
  float ring = smoothstep(0.62, 0.8, r) * (1.0 - smoothstep(0.8, 1.0, r));
  float pulse = 0.55 + 0.45 * sin(uTime * 2.2);
  float core = (1.0 - smoothstep(0.0, 0.75, r)) * 0.18;
  float v = (ring * pulse + core);
  gl_FragColor = vec4(uColor * v, v * uAlpha);
}`;

export function createVesselLayer(detail: 'high' | 'low', reduced: boolean) {
  const state: VesselState = { lng: 0, lat: 0, heading: 90, screenPx: 70, rotors: 0, rotorsTarget: 0, smoke: 0.8, visible: 1, speed: 1 };
  const accent = new THREE.Color('#22d3ee');
  let map: MLMap | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let vessel: Vessel | null = null;
  let envReady = false;
  let failed = false;
  let time = 0;
  let rotorAngle = 0;
  let last = performance.now();
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const root = new THREE.Group();
  scene.add(root);

  const hemi = new THREE.HemisphereLight(0x9fc6ff, 0x0a1426, 1.1);
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
  key.position.set(-0.4, 1, 0.55);
  const rim = new THREE.DirectionalLight(0x7dd3fc, 0.8);
  rim.position.set(0.6, 0.5, -0.8);
  scene.add(hemi, key, rim);

  const wakeU = { uTime: { value: 0 }, uAlpha: { value: 0.9 }, uColor: { value: new THREE.Color('#dff7ff') } };
  const wake = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 1, 1),
    new THREE.ShaderMaterial({ vertexShader: WAKE_VERT, fragmentShader: WAKE_FRAG, uniforms: wakeU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
  );
  // wedge astern of the transom: 3.2 hull lengths long, opening at the Kelvin angle (≈19.5°)
  const wakeLen = SHIP_LENGTH_M * 2.4;
  wake.geometry.rotateX(-Math.PI / 2);
  wake.scale.set(wakeLen, 1, wakeLen * Math.tan((19.5 * Math.PI) / 180) * 2);
  wake.position.set(-112 - wakeLen / 2, 0.4, 0);
  wake.geometry.attributes.uv.array.forEach((_, i, arr) => { if (i % 2 === 0) (arr as Float32Array)[i] = 1 - (arr as Float32Array)[i]; });
  wake.geometry.attributes.uv.needsUpdate = true;
  root.add(wake);

  const smokeU = { uTime: { value: 0 }, uAlpha: { value: 0.8 } };
  const smoke = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({ vertexShader: WAKE_VERT, fragmentShader: SMOKE_FRAG, uniforms: smokeU, transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  smoke.geometry.rotateX(-Math.PI / 2);
  smoke.scale.set(240, 1, 60);
  smoke.position.set(-106 - 130, 48, 6);
  smoke.geometry.attributes.uv.array.forEach((_, i, arr) => { if (i % 2 === 0) (arr as Float32Array)[i] = 1 - (arr as Float32Array)[i]; });
  root.add(smoke);

  const haloU = { uTime: { value: 0 }, uAlpha: { value: 0.55 }, uColor: { value: accent.clone() } };
  const halo = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({ vertexShader: WAKE_VERT, fragmentShader: HALO_FRAG, uniforms: haloU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  halo.geometry.rotateX(-Math.PI / 2);
  halo.scale.set(SHIP_LENGTH_M * 1.7, 1, SHIP_LENGTH_M * 1.7);
  halo.position.y = 0.2;
  root.add(halo);

  const m4 = new THREE.Matrix4();
  const l4 = new THREE.Matrix4();
  const rx = new THREE.Matrix4().makeRotationX(Math.PI / 2);
  const sv = new THREE.Vector3();

  function pixelsPerMeter(m: MLMap) {
    const lat = Math.max(-80, Math.min(80, state.lat));
    const dLon = 1000 / (111320 * Math.cos((lat * Math.PI) / 180));
    const a = m.project([state.lng, lat]);
    const b = m.project([state.lng + dLon, lat]);
    return Math.hypot(b.x - a.x, b.y - a.y) / 1000;
  }

  const layer: CustomLayerInterface = {
    id: 'vessel-3d',
    type: 'custom',
    renderingMode: '3d',
    onAdd(m, gl) {
      map = m;
      try {
        renderer = new THREE.WebGLRenderer({ canvas: m.getCanvas(), context: gl as WebGL2RenderingContext, antialias: true });
        renderer.autoClear = false;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.05;
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        vessel = buildVessel(detail);
        // lights read at ocean scale; windows lit for night
        vessel.navLights.forEach(l => { l.scale.setScalar(7); (l.material as THREE.MeshBasicMaterial).opacity = 1; });
        vessel.windows.emissiveIntensity = 0.5;
        root.add(vessel.group);
      } catch {
        failed = true;
      }
    },
    render(_gl: WebGL2RenderingContext | WebGLRenderingContext, args: CustomRenderMethodInput) {
      if (!renderer || !vessel || !map || failed) return;
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (!reduced) time += dt;
      if (!envReady) {
        // built inside the render callback, where MapLibre expects the GL state to change
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        scene.environmentIntensity = 0.45;
        pmrem.dispose();
        envReady = true;
      }
      // rotors: installed one after another, then spinning
      const k = reduced ? 1 : Math.min(1, dt * 1.4);
      state.rotors += (state.rotorsTarget - state.rotors) * k;
      const ease = state.rotors * state.rotors * (3 - 2 * state.rotors);
      if (!reduced) rotorAngle += dt * 3.2 * Math.max(0, (state.rotors - 0.8) / 0.2);
      vessel.rotors.forEach((g, i) => {
        const local = THREE.MathUtils.clamp(ease * 1.75 - i * 0.25, 0, 1);
        g.visible = local > 0.002;
        g.scale.set(1, Math.max(0.001, local), 1);
        g.children[0].rotation.y = rotorAngle * (1 + i * 0.04) + i * 0.9;
      });
      if (!reduced) { vessel.radars[0].rotation.y += dt * 1.6; vessel.radars[1].rotation.y -= dt * 1.1; }

      wakeU.uTime.value = time;
      // a big ship on screen (the opening close-up) gets a quieter wake and exhaust
      const near = THREE.MathUtils.clamp((state.screenPx - 70) / 140, 0, 1);
      wakeU.uAlpha.value = (0.75 - 0.4 * near) * state.speed * state.visible;
      smokeU.uTime.value = time;
      smokeU.uAlpha.value = (0.55 - 0.3 * near) * state.smoke * state.visible;
      smoke.visible = state.smoke > 0.01;
      haloU.uTime.value = time;
      haloU.uAlpha.value = (0.45 - 0.25 * near) * state.visible;

      root.rotation.y = ((90 - state.heading) * Math.PI) / 180;
      const grow = 0.6 + 0.4 * state.visible;
      root.scale.setScalar(grow);
      root.visible = state.visible > 0.01;
      root.updateMatrixWorld(true);

      const ppm = pixelsPerMeter(map);
      const enlarge = ppm > 0 ? state.screenPx / (SHIP_LENGTH_M * ppm) : 1;
      const merc = maplibregl.MercatorCoordinate.fromLngLat([state.lng, state.lat], 0);
      const s = merc.meterInMercatorCoordinateUnits() * Math.max(1, enlarge);
      m4.fromArray(args.defaultProjectionData.mainMatrix as unknown as number[]);
      l4.makeTranslation(merc.x, merc.y, merc.z).scale(sv.set(s, -s, s)).multiply(rx);
      camera.projectionMatrix = m4.multiply(l4);
      renderer.resetState();
      renderer.render(scene, camera);
    },
    onRemove() {
      vessel?.dispose();
      [wake, smoke, halo].forEach(o => { o.geometry.dispose(); (o.material as THREE.Material).dispose(); });
      scene.environment?.dispose();
      renderer = null;
      vessel = null;
    },
  };

  return {
    layer,
    state,
    get failed() { return failed; },
    setAccent(hex: string) { haloU.uColor.value.set(hex); },
  };
}

export type VesselLayer = ReturnType<typeof createVesselLayer>;
