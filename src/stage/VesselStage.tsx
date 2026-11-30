import React, { useEffect, useRef, useState } from 'react';
import { motion, type MotionValue } from 'motion/react';
import { createPortal } from 'react-dom';
import { anchors, director, stageModel, type StageState } from './director';
import type { StageScene, Quality } from './scene/createScene';
import { RealisticShip } from '../components/ux/RealisticShip';

/**
 * The persistent vessel stage: one fixed WebGL canvas behind the whole page.
 *
 * · The three.js scene is a separate lazy chunk, fetched after the hero has
 *   painted, so the headline stays the first and largest paint.
 * · Rendering stops whenever the stage is hidden under an opaque chapter,
 *   when the tab is in the background, and — with reduced motion — whenever
 *   nothing has changed (water is still, the camera cuts between stills).
 * · Without WebGL (or if the scene fails), a CSS ocean with the SVG vessel
 *   stands in. Every figure the 3D labels show is also in the page text.
 */

type Status = 'idle' | 'loading' | 'ready' | 'fallback';

const LABEL_ROOT_ID = 'stage-labels';

/** A body-level layer for labels pinned to the vessel (immune to transformed ancestors). */
function labelRoot() {
  let el = document.getElementById(LABEL_ROOT_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = LABEL_ROOT_ID;
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
  }
  return el;
}

/**
 * WebGL2 with a hardware GPU. Software rasterisers (SwiftShader, llvmpipe…)
 * would block the main thread for hundreds of milliseconds a frame, so they get
 * the static stage instead. `?gl=force` overrides this for testing.
 */
export function supportsWebGL() {
  try {
    if (new URLSearchParams(location.search).get('gl') === 'off') return false;
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    if (new URLSearchParams(location.search).get('gl') === 'force') return true;
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer);
  } catch { return false; }
}

function pickQuality(): Quality {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const lowMem = ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4;
  const low = coarse || small || lowMem;
  return low
    ? { tier: 'low', shadows: false, dpr: Math.min(window.devicePixelRatio || 1, 1.25), oceanSeg: 170, smoke: 46, wind: false, cloudOctaves: 2 }
    : { tier: 'high', shadows: true, dpr: Math.min(window.devicePixelRatio || 1, 1.75), oceanSeg: 320, smoke: 110, wind: true, cloudOctaves: 4 };
}

const sameState = (a: StageState | null, b: StageState) =>
  !!a && a.mood === b.mood && a.rotors === b.rotors && a.smoke === b.smoke && a.ring === b.ring && a.ringStep === b.ringStep &&
  a.wind === b.wind && a.opacity === b.opacity && a.glow === b.glow && a.ghost === b.ghost && a.retrofit === b.retrofit && a.orbit === b.orbit &&
  a.cam.join() === b.cam.join() && a.target.join() === b.target.join();

export const VesselStage: React.FC<{ reduced: boolean }> = ({ reduced }) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fallbackRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [fallbackRotors, setFallbackRotors] = useState(false);

  useEffect(() => { director.reduced = reduced; director.invalidate(); }, [reduced]);

  // Load the scene once the first screen has painted
  useEffect(() => {
    if (!supportsWebGL()) { setStatus('fallback'); return; }
    if (!reduced && window.scrollY < 40) director.intro = 0;
    let cancelled = false;
    const start = () => { if (!cancelled) setStatus(s => (s === 'idle' ? 'loading' : s)); };
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (h: number) => void };
    const handle = w.requestIdleCallback ? w.requestIdleCallback(start, { timeout: 1400 }) : window.setTimeout(start, 600);
    const early = () => start();
    window.addEventListener('scroll', early, { once: true, passive: true });
    window.addEventListener('pointerdown', early, { once: true });
    return () => {
      cancelled = true;
      if (w.cancelIdleCallback && typeof handle === 'number') w.cancelIdleCallback(handle);
      window.clearTimeout(handle as number);
      window.removeEventListener('scroll', early);
      window.removeEventListener('pointerdown', early);
    };
  }, []);

  // Fallback: follow the director with the SVG vessel (opacity + rotors only)
  useEffect(() => {
    if (status !== 'fallback') return;
    director.intro = 1;
    let raf = 0;
    const tick = () => {
      raf = 0;
      const s = director.state();
      if (fallbackRef.current) fallbackRef.current.style.opacity = String(s.opacity);
      setFallbackRotors(s.rotors > 0.5);
    };
    const on = () => { if (!raf) raf = requestAnimationFrame(tick); };
    tick();
    window.addEventListener('scroll', on, { passive: true });
    window.addEventListener('resize', on);
    const off = director.onChange(on);
    return () => { cancelAnimationFrame(raf); window.removeEventListener('scroll', on); window.removeEventListener('resize', on); off(); };
  }, [status]);

  // The live scene
  useEffect(() => {
    if (status === 'idle' || status === 'fallback') return;
    let scene: StageScene | null = null;
    let alive = true;
    let raf = 0;
    let last = performance.now();
    let time = 0;
    let prev: StageState | null = null;
    let needsSnap = true;
    let visibleFrames = 0;
    let slowFrames = 0;
    let downgraded = false;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const finePointer = window.matchMedia('(pointer: fine)').matches;

    const onPointer = (e: PointerEvent) => {
      if (!finePointer || reduced) return;
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    const onResize = () => {
      if (!scene) return;
      scene.resize(window.innerWidth, window.innerHeight);
      needsSnap = reduced; prev = null;
    };
    const onVisibility = () => { last = performance.now(); };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!scene || document.hidden) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const s = director.state();
      const wrap = wrapRef.current;
      if (wrap) wrap.style.opacity = String(s.opacity);
      const hidden = s.opacity < 0.004;
      if (hidden) {
        anchors.items.forEach((_n, el) => { el.dataset.off = '1'; });
        needsSnap = true;
        return;
      }
      if (reduced && sameState(prev, s) && !needsSnap) return;
      if (!reduced) time += dt;
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt * 2.5);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt * 2.5);
      const parallax = Math.max(0, 1 - window.scrollY / Math.max(1, window.innerHeight));
      const t0 = performance.now();
      scene.frame(s, dt, { reduction: stageModel.reduction, time, pointer: { x: pointer.x * parallax, y: pointer.y * parallax }, snap: needsSnap || reduced, frozen: reduced });
      // Adaptive quality: a sustained slow GPU first drops resolution, then falls back to the static stage
      if (!reduced && visibleFrames >= 3) {
        const cost = performance.now() - t0;
        slowFrames = cost > 34 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
        if (slowFrames > 24 && !downgraded) { downgraded = true; slowFrames = 0; scene.setPixelRatio(1); }
        else if (slowFrames > 24 && downgraded) { setStatus('fallback'); return; }
      }
      needsSnap = false;
      prev = s;
      // place the labels pinned to the vessel, and project anchors that DOM diagrams connect to
      anchors.items.forEach((name, el) => {
        const p = scene!.project(name);
        anchors.pos.set(name, p);
        if (!p.ok) { el.dataset.off = '1'; return; }
        el.dataset.off = '0';
        el.style.transform = `translate3d(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px, 0)`;
      });
      anchors.watched.forEach(name => anchors.pos.set(name, scene!.project(name)));
      if (visibleFrames < 3 && ++visibleFrames === 3 && canvasRef.current) {
        canvasRef.current.dataset.ready = '1';
        window.dispatchEvent(new Event('shiploop:stage-ready'));
      }
    };

    import('./scene/createScene')
      .then(({ createScene }) => {
        if (!alive || !canvasRef.current) return;
        if (scene) return;
        try {
          scene = createScene(canvasRef.current, pickQuality());
        } catch {
          setStatus('fallback');
          return;
        }
        canvasRef.current.addEventListener('webglcontextlost', e => { e.preventDefault(); setStatus('fallback'); }, { once: true });
        anchors.live = true;
        scene.resize(window.innerWidth, window.innerHeight);
        raf = requestAnimationFrame(loop);
        setStatus('ready');
      })
      .catch(() => { if (alive) setStatus('fallback'); });

    window.addEventListener('pointermove', onPointer, { passive: true });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    const offDirector = director.onChange(() => { prev = null; });
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', onPointer);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      offDirector();
      anchors.live = false;
      scene?.dispose();
    };
    // `ready` is set from inside this effect; keep the scene alive across it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status === 'loading' || status === 'ready', reduced]);

  return (
    <>
      <div ref={wrapRef} className="stage-root" aria-hidden>
        <div className="stage-atmosphere" />
        {status === 'fallback' && (
          <div ref={fallbackRef} className="stage-fallback">
            <div className="stage-fallback-sea" />
            <RealisticShip className="stage-fallback-ship" rotors={fallbackRotors} rotorsSpinning={false} smoke={fallbackRotors ? 0.25 : 0.6} />
          </div>
        )}
        <canvas ref={canvasRef} className="stage-canvas" data-status={status} />
        <div className="stage-vignette" />
      </div>
    </>
  );
};

/** A label pinned to a point on the vessel. Decorative: the same figure is in the page text. */
export const StageLabel: React.FC<{ anchor: Parameters<typeof anchors.add>[1]; className?: string; children: React.ReactNode; opacity?: MotionValue<number> | number; below?: boolean; mobile?: boolean }> = ({ anchor, className, children, opacity = 1, below, mobile }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [root, setRoot] = useState<HTMLElement | null>(null);
  useEffect(() => { setRoot(labelRoot()); }, []);
  useEffect(() => {
    if (!ref.current) return;
    return anchors.add(ref.current, anchor);
  }, [anchor, root]);
  if (!root) return null;
  return createPortal(
    <div ref={ref} className={`stage-label-pos ${mobile ? '' : 'is-desktop-only'}`} data-off="1">
      <motion.div className={`stage-label ${below ? 'stage-label-below' : ''} ${className ?? ''}`} style={{ opacity }}>{children}</motion.div>
    </div>,
    root,
  );
};
