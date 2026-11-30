import React, { useState, useEffect, useRef, useCallback, startTransition, Suspense, lazy } from 'react';
import { useReducedMotion } from 'motion/react';
import { Navbar } from './components/Navbar';
import { SourceDrawer } from './components/SourceDrawer';
import { DEMO_DATA } from './data/demoData';
import { SimulationParams } from './types';
import { calculateSimulation } from './logic/financialModel';
import { AnalysisOptions, DEFAULT_ANALYSIS } from './logic/projectAnalysis';
import { EvidenceProvider, useEvidence } from './context/EvidenceContext';
import { StoryProvider, useStory } from './context/StoryContext';
import { CHAPTERS } from './data/storyGuide';
import { ChapterIntro } from './components/ux/ChapterIntro';
import { Reveal } from './components/ux/Reveal';
import { ScrollProgress } from './components/ux/ScrollProgress';
import { VesselStage } from './stage/VesselStage';
import { stageModel } from './stage/director';
import { Opening } from './story/Opening';
import { ProblemChapter } from './story/ProblemChapter';
import { VesselChapter } from './story/VesselChapter';
import { RetrofitChapter } from './story/RetrofitChapter';
import { MechanismChapter } from './story/MechanismChapter';
import { EngineStage, Handoff } from './story/Handoff';
import { CursorRing } from './story/CursorRing';
import { CarbonChapter } from './story/CarbonChapter';
import { ArrowNav, stepStop, useSwipeNav } from './nav/ArrowNav';
import { ErrorBoundary } from './components/ux/ErrorBoundary';
import { handleSpace } from './nav/spaceTargets';
import { cancelGlide } from './nav/glide';
import type { VoyageLink } from './voyage/VoyageChapter';
import { GlossaryDrawer } from './components/ux/GlossaryDrawer';
import { isActivationKey, isInteractiveTarget, otherDialogOpen } from './components/ux/keyboard';

const SECTION_IDS = CHAPTERS.map(c => c.id);
const TOTAL = Number(CHAPTERS[CHAPTERS.length - 1].num); // last chapter number (00 = welcome)

/* ── Progressive rendering ────────────────────────────────────────────
   The story chapters (opening → mechanism) render immediately: they are light
   and define the vessel stage's scroll timeline. Every later chapter lives in
   one separately-loaded chunk (src/sections.ts) and mounts one chapter per
   frame-separated task, so the first screen appears and responds faster.
   Jumping to a chapter that isn't mounted yet mounts everything at once and
   then scrolls — no content is ever skipped. */
type Sections = typeof import('./sections');
let sectionsPromise: Promise<Sections> | null = null;
const loadSections = () => (sectionsPromise ??= import('./sections'));

/* The voyage chapter (map, routes, voyage model) is its own chunk; MapLibre loads only near it. */
const VoyageChapter = lazy(() => import('./voyage/VoyageChapter'));

const LAZY_CHAPTERS = [
  'engine', 'voyage', 'simulator', 'waterfall', 'charter', 'carbon', 'feet', 'india', 'ecosystem', 'scale',
  'verification', 'risk', 'sources', 'closing',
];

/** Runs `fn` in a fresh task after the next frame, so each chapter mounts as
 *  its own short task and the page can paint and respond in between. */
const nextSlot = (fn: () => void): (() => void) => {
  let timer = 0;
  const raf = requestAnimationFrame(() => { timer = window.setTimeout(fn, 0); });
  return () => { cancelAnimationFrame(raf); window.clearTimeout(timer); };
};

/**
 * Renders its chapter once the visitor is within about two screens of it, so
 * a heavy interactive chapter (the voyage map and panels) never competes with
 * the first screens. A placeholder of similar height keeps the page in place.
 */
const NearMount: React.FC<{ id: string; className: string; label: string; children: React.ReactNode }> = ({ id, className, label, children }) => {
  const ref = useRef<HTMLElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (near || !ref.current) return;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) setNear(true); }, { rootMargin: '200% 0px 200% 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [near]);
  return near ? <>{children}</> : <section ref={ref} id={id} className={className} aria-label={label} />;
};

/** Chapter opener + animated section, in one call. */
const Chapter: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => (
  <>
    <ChapterIntro id={id} total={TOTAL} index={SECTION_IDS.indexOf(id)} />
    <Reveal>{children}</Reveal>
  </>
);

function MainAppContent() {
  const [params, setParams] = useState<SimulationParams>(DEMO_DATA.defaultSimulationParams);
  // Optional link from the voyage chapter: annual fuel and days at sea come from a year on the selected route.
  const [voyageLink, setVoyageLink] = useState<{ link: VoyageLink; own: { annualFuelConsumption: number; operatingDays: number } } | null>(null);
  const [analysisOptions, setAnalysisOptions] = useState<AnalysisOptions>(DEFAULT_ANALYSIS);
  const [presetId, setPresetId] = useState('panamax-bulk');
  const [reportOpen, setReportOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('intro');
  const [isPresentationMode, setIsPresentationMode] = useState<boolean>(false);
  const { openSource } = useEvidence();
  const { openGlossary } = useStory();
  const reduceMotion = !!useReducedMotion();

  // Live real-time financial simulation calculations
  const result = calculateSimulation(params);
  // The 3D exhaust after retrofit is reduced exactly in proportion to the modelled fuel saving
  stageModel.reduction = params.annualFuelConsumption > 0 ? Math.min(1, result.annualFuelSavedTonnes / params.annualFuelConsumption) : 0;

  const onVoyageLink = useCallback((link: VoyageLink | null) => {
    if (!link) {
      if (voyageLink) setParams(p => ({ ...p, ...voyageLink.own }));
      setVoyageLink(null);
      return;
    }
    const own = voyageLink?.own ?? { annualFuelConsumption: params.annualFuelConsumption, operatingDays: params.operatingDays };
    setVoyageLink({ link, own });
    setParams(p => ({ ...p, annualFuelConsumption: link.annualFuelT, operatingDays: link.sailingDays }));
  }, [voyageLink, params.annualFuelConsumption, params.operatingDays]);
  // Editing annual fuel or days at sea in the calculator ends the link (the visitor's value wins)
  useEffect(() => {
    if (voyageLink && (params.annualFuelConsumption !== voyageLink.link.annualFuelT || params.operatingDays !== voyageLink.link.sailingDays)) setVoyageLink(null);
  }, [params.annualFuelConsumption, params.operatingDays, voyageLink]);
  const voyageBasis = voyageLink ? { ...params, ...voyageLink.own } : params;

  const [sections, setSections] = useState<Sections | null>(null);
  const [mountedCount, setMountedCount] = useState(0);
  const allMounted = sections !== null && mountedCount >= LAZY_CHAPTERS.length;
  const isMounted = (id: string) => sections !== null && LAZY_CHAPTERS.indexOf(id) < mountedCount;


  // Background rendering waits until the hero's entrance has played (or the visitor
  // starts scrolling), so the opening animation gets the main thread to itself.
  const [warm, setWarm] = useState(false);
  useEffect(() => {
    const go = () => setWarm(true);
    const t = window.setTimeout(go, 1500);
    window.addEventListener('scroll', go, { once: true, passive: true });
    window.addEventListener('keydown', go, { once: true });
    return () => { window.clearTimeout(t); window.removeEventListener('scroll', go); window.removeEventListener('keydown', go); };
  }, []);

  // The four story chapters mount one per frame-separated task once warm (each is a separate commit)
  const [storyCount, setStoryCount] = useState(0);
  useEffect(() => {
    if (!warm || storyCount >= 4) return;
    return nextSlot(() => startTransition(() => setStoryCount(n => Math.min(4, n + 1))));
  }, [warm, storyCount]);

  // Fetch the chapter code once warm, so it doesn't compete with the first paint for bandwidth
  // (jumping to a chapter or opening the report fetches it on demand)
  useEffect(() => {
    if (!warm) return;
    let alive = true;
    loadSections().then(m => { if (alive) setSections(() => m); });
    return () => { alive = false; };
  }, [warm]);

  // Then mount one chapter at a time, in page order, each as its own short task
  useEffect(() => {
    if (!warm || storyCount < 4 || !sections || mountedCount >= LAZY_CHAPTERS.length) return;
    return nextSlot(() => startTransition(() => setMountedCount(n => Math.min(LAZY_CHAPTERS.length, n + 1))));
  }, [warm, storyCount, sections, mountedCount]);

  // The report lives in the chapters chunk; load it first if needed
  const openReport = useCallback(() => {
    loadSections().then(m => { setSections(() => m); setReportOpen(true); });
  }, []);
  const closeReport = useCallback(() => setReportOpen(false), []);

  const mountAll = useCallback(() => {
    setWarm(true);
    setStoryCount(4);
    loadSections().then(m => { setSections(() => m); setMountedCount(LAZY_CHAPTERS.length); });
  }, []);

  // Phones: the floating chapter dock stands aside inside the calculator, where it would cover controls
  const [narrow, setNarrow] = useState(() => window.matchMedia('(max-width: 767px)').matches);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const on = () => setNarrow(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);

  const isAutoScrolling = useRef(false);
  const userScrolled = useRef(false);
  const pendingJump = useRef<string | null>(null);
  const scrollTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A wheel or touch gesture during an automatic jump means the visitor took over
  useEffect(() => {
    const took = () => { userScrolled.current = true; };
    window.addEventListener('wheel', took, { passive: true });
    window.addEventListener('touchmove', took, { passive: true });
    return () => { window.removeEventListener('wheel', took); window.removeEventListener('touchmove', took); };
  }, []);

  // Smooth scroll to a chapter — lands on its plain-English opener when there is one.
  // Also accepts an anchor inside a chapter (e.g. "calc-analysis"), which lands just below the header.
  const scrollToSection = useCallback((sectionId: string) => {
    const isChapter = SECTION_IDS.includes(sectionId);
    const find = () => (isChapter ? document.getElementById(`guide-${sectionId}`) : null) ?? document.getElementById(sectionId);
    const el = find();
    if (!el) {
      // Not rendered yet: render every chapter, then jump (see effect below)
      pendingJump.current = sectionId;
      mountAll();
      return;
    }
    const offset = sectionId === 'intro' ? 0 : isChapter ? 8 : 88;
    isAutoScrolling.current = true;
    userScrolled.current = false;
    if (scrollTimeout.current) clearTimeout(scrollTimeout.current);
    if (isChapter) setActiveSection(sectionId);
    else {
      const owner = SECTION_IDS.find(id => document.getElementById(id)?.contains(el));
      if (owner) setActiveSection(owner);
    }
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: 'smooth' });
    scrollTimeout.current = setTimeout(() => {
      isAutoScrolling.current = false;
      // If content above the target changed size during the jump, settle precisely on it
      const settle = () => {
        const t = find();
        if (t && !userScrolled.current) {
          const drift = t.getBoundingClientRect().top - offset;
          if (Math.abs(drift) > 24) window.scrollTo({ top: window.scrollY + drift, behavior: 'auto' });
        }
      };
      settle();
      // content that mounts late (idle-time sections) can still move the target: check once more
      window.setTimeout(settle, 900);
      window.dispatchEvent(new Event('scroll')); // re-sync once the jump settles
    }, 1100);
  }, [mountAll]);

  // Complete a jump that was waiting for its chapter to render
  useEffect(() => {
    if (!allMounted || !pendingJump.current) return;
    const id = pendingJump.current;
    pendingJump.current = null;
    requestAnimationFrame(() => requestAnimationFrame(() => scrollToSection(id)));
  }, [allMounted, scrollToSection]);

  // Presentation mode also goes full-screen
  const setPresentation = useCallback((on: boolean) => {
    setIsPresentationMode(on);
    try {
      if (on && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
      if (!on && document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    } catch { /* fullscreen not available — presentation still works */ }
  }, []);

  useEffect(() => {
    const onFs = () => { if (!document.fullscreenElement) setIsPresentationMode(false); };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  // Keyboard: ← / → = previous / next stop (chapters, and the beats inside the cinematic scenes);
  // Space = play / pause the voyage when it is on screen; P = present; Esc = exit presentation.
  // ↑ / ↓, PgUp / PgDn, Home / End and the wheel keep their native scrolling. Keys never act while
  // typing, on a slider or select, inside a composite control (radio group, map) or with a dialog open.
  const activeRef = useRef(activeSection);
  activeRef.current = activeSection;
  const step = useCallback((dir: 1 | -1) => stepStop(dir, reduceMotion, activeRef.current, scrollToSection), [reduceMotion, scrollToSection]);
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isPresentationMode && !otherDialogOpen()) { setPresentation(false); return; }
      if (isInteractiveTarget(e) || otherDialogOpen()) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.('.maplibregl-map, [data-arrow-local]')) return;
      if (e.key === 'p' || e.key === 'P') { setPresentation(!isPresentationMode); return; }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); return; }
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); return; }
      if (e.key === ' ' && !isActivationKey(e) && handleSpace()) { e.preventDefault(); cancelGlide(); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isPresentationMode, setPresentation, step]);
  useSwipeNav(step, !isPresentationMode);

  // Track the active chapter: the last chapter whose opener (or section) has passed 40% of the screen.
  // A rAF-throttled scroll check is deterministic, even after long smooth-scroll jumps.
  useEffect(() => {
    let raf = 0;
    const measure = () => {
      raf = 0;
      if (isAutoScrolling.current) return;
      const line = window.innerHeight * 0.4;
      let current = SECTION_IDS[0];
      for (const id of SECTION_IDS) {
        const el = document.getElementById(`guide-${id}`) ?? document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= line) current = id;
      }
      setActiveSection(prev => (prev === current ? prev : current));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(measure); };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <div className={`min-h-screen text-fg selection:bg-accent/30 antialiased font-sans relative ${isPresentationMode ? 'presentation-mode-active' : ''}`}>
      <VesselStage reduced={reduceMotion} />
      <CursorRing reduced={reduceMotion} />
      <ScrollProgress />

      {isPresentationMode && (
        <button
          type="button"
          onClick={() => setPresentation(false)}
          className="fixed top-3 right-3 z-[70] inline-flex items-center gap-2 h-9 px-3 rounded-lg border border-line-strong bg-ink-900/90 text-[13px] font-medium text-fg hover:bg-ink-800"
          title="Exit presentation (Esc)"
        >
          Exit presentation <kbd className="kbd">Esc</kbd>
        </button>
      )}

      {!isPresentationMode && (
        <Navbar
          activeSection={activeSection}
          onNavigate={scrollToSection}
          isPresentationMode={isPresentationMode}
          onTogglePresentationMode={() => setPresentation(true)}
          onOpenSources={() => openSource()}
          onOpenGlossary={() => openGlossary()}
          onOpenReport={openReport}
        />
      )}

      <main className="relative z-10">
        {/* Act I · the voyage — the opening renders at once; the next chapters mount
            once the first paint is done (same-height placeholders hold their place,
            so nothing moves). Each chapter drives the vessel stage. */}
        <Opening params={params} result={result} onExplore={() => scrollToSection('problem')} onModel={() => scrollToSection('simulator')} />
        {storyCount > 0 ? <ProblemChapter params={params} /> : <section id="problem" aria-label="The maritime problem" className="story-pin h-[400vh] max-sm:h-[330vh]" />}
        {storyCount > 1 ? <VesselChapter params={params} presetId={presetId} /> : <section id="vessel" aria-label="The vessel and its fuel bill" className="story-pin h-[300vh] max-sm:h-[240vh]" />}
        {storyCount > 2 ? <RetrofitChapter params={params} result={result} /> : <section id="retrofit" aria-label="The retrofit and the money gap" className="story-pin h-[440vh] max-sm:h-[360vh]" />}
        {storyCount > 3 ? <MechanismChapter params={params} result={result} /> : <section id="how-it-works" aria-label="How pay-as-you-save works in six steps" className="story-pin h-[560vh] max-sm:h-[440vh]" />}

        {sections && (
          <>
            {isMounted('engine') && <EngineStage><sections.LoopEngine /></EngineStage>}
            {isMounted('voyage') && (
              <NearMount id="voyage" className="voyage-slot" label="The voyage">
              <ErrorBoundary fallback={<section id="voyage" aria-label="The voyage" className="px-6 py-24 text-center text-fg-muted">The voyage map could not be shown in this browser. The calculator below works as usual.</section>}>
                <Suspense fallback={<section id="voyage" className="voyage-slot" aria-label="The voyage" />}>
                  <VoyageChapter params={params} basisParams={voyageBasis} result={result} linked={!!voyageLink} onLink={onVoyageLink} />
                </Suspense>
              </ErrorBoundary>
              </NearMount>
            )}
            {isMounted('voyage') && <Handoff params={params} />}

            {/* Act II–IV · the model, financing and trust — opaque surfaces over a paused stage */}
            <div className="surface">
              <div className="surface-edge" aria-hidden>
                <svg viewBox="0 0 1440 96" preserveAspectRatio="none">
                  <path d="M0 64 C 180 30 300 30 480 56 S 820 92 1000 60 S 1300 22 1440 48 L1440 96 L0 96 Z" fill="#060e1b" />
                  <path d="M0 64 C 180 30 300 30 480 56 S 820 92 1000 60 S 1300 22 1440 48" fill="none" stroke="rgb(34 211 238 / 0.35)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
              {isMounted('simulator') && (
                <Chapter id="simulator">
                  {voyageLink && (
                    <div className="vp-calc-link" role="status">
                      <span>Annual fuel ({voyageLink.link.annualFuelT.toLocaleString('en-IN')} t) and days at sea ({voyageLink.link.sailingDays}) come from a year on the voyage: {voyageLink.link.label}. Modelled — not measured.</span>
                      <button type="button" className="vp-btn" onClick={() => onVoyageLink(null)}>Restore my values</button>
                    </div>
                  )}
                  <sections.VesselSimulator
                    params={params}
                    onParamsChange={setParams}
                    result={result}
                    options={analysisOptions}
                    onOptionsChange={setAnalysisOptions}
                    presetId={presetId}
                    onPresetChange={setPresetId}
                    onOpenReport={openReport}
                  />
                </Chapter>
              )}
              {isMounted('waterfall') && (
                <Chapter id="waterfall">
                  <sections.FinancialWaterfall params={params} onParamsChange={setParams} result={result} />
                </Chapter>
              )}
              {isMounted('charter') && (
                <Chapter id="charter">
                  <sections.CharterSimulator params={params} onParamsChange={setParams} result={result} />
                </Chapter>
              )}
              <div className="surface-edge surface-edge-bottom" aria-hidden>
                <svg viewBox="0 0 1440 96" preserveAspectRatio="none">
                  <path d="M0 64 C 180 30 300 30 480 56 S 820 92 1000 60 S 1300 22 1440 48 L1440 96 L0 96 Z" fill="#060e1b" />
                  <path d="M0 64 C 180 30 300 30 480 56 S 820 92 1000 60 S 1300 22 1440 48" fill="none" stroke="rgb(34 211 238 / 0.35)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
            </div>

            {/* The ocean returns between the model and the financing chapters: carbon impact */}
            {isMounted('carbon') && <CarbonChapter params={params} result={result} />}

            <div className="surface">
              <div className="surface-edge" aria-hidden>
                <svg viewBox="0 0 1440 96" preserveAspectRatio="none">
                  <path d="M0 64 C 180 30 300 30 480 56 S 820 92 1000 60 S 1300 22 1440 48 L1440 96 L0 96 Z" fill="#060e1b" />
                  <path d="M0 64 C 180 30 300 30 480 56 S 820 92 1000 60 S 1300 22 1440 48" fill="none" stroke="rgb(34 211 238 / 0.35)" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
              {isMounted('feet') && <Chapter id="feet"><sections.FeetBenchmark /></Chapter>}
              {isMounted('india') && <Chapter id="india"><sections.GlobalAndIndia params={params} result={result} /></Chapter>}
              {isMounted('ecosystem') && <Chapter id="ecosystem"><sections.EcosystemAndBusiness /></Chapter>}
              {isMounted('scale') && (
                <Chapter id="scale">
                  <sections.ScaleSimulator baseParams={params} baseResult={result} />
                </Chapter>
              )}
              {isMounted('verification') && (
                <Chapter id="verification">
                  <sections.VerificationLayer params={params} result={result} />
                </Chapter>
              )}
              {isMounted('risk') && <Chapter id="risk"><sections.RiskLab params={params} /></Chapter>}
              {isMounted('sources') && <Chapter id="sources"><sections.EvidenceLibrary /></Chapter>}
            </div>

            {/* Act V · the vessel returns at dawn */}
            {isMounted('closing') && (
              <sections.ClosingVoyage
                params={params}
                result={result}
                onRestart={() => scrollToSection('intro')}
                onGoToSimulator={() => scrollToSection('simulator')}
                onOpenSources={() => scrollToSection('sources')}
              />
            )}
          </>
        )}
      </main>

      <SourceDrawer />
      <GlossaryDrawer />
      {reportOpen && sections && (
        <sections.RetrofitReport params={params} options={analysisOptions} presetId={presetId} onClose={closeReport} />
      )}
      <ArrowNav activeSection={activeSection} onNavigate={scrollToSection} reduced={reduceMotion} hidden={isPresentationMode || (narrow && (activeSection === 'simulator' || activeSection === 'voyage'))} />

      {allMounted && (
        <footer className="relative z-10 border-t border-line bg-ink-950 py-10 px-4 sm:px-8 text-[13px] font-sans text-fg-muted">
          <div className="max-w-7xl mx-auto grid gap-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)]">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="relative flex items-center justify-center w-5 h-5" aria-hidden>
                  <span className="absolute inset-[2px] border border-accent rotate-45 rounded-[2px]" />
                  <span className="w-1.5 h-1.5 bg-accent rounded-[1px]" />
                </span>
                <span className="font-display text-fg font-bold tracking-[0.02em]">SHIP<span className="text-accent">LOOP</span></span>
                <span className="text-[11px] font-medium px-1.5 py-[1px] rounded border border-warning/40 text-warning">Prototype</span>
              </div>
              <p className="text-[12px] tracking-[0.08em] uppercase text-fg-subtle">Maritime energy × finance × verified savings</p>
              <p className="max-w-md text-[12.5px] leading-relaxed">
                An interactive concept. Figures are modelled from public research and illustrative assumptions — not live vessel data
                or a financial offer. Tap the eye icon beside any claim, or open Sources, to see where it comes from.
              </p>
            </div>
            <nav aria-label="Footer — product" className="space-y-2">
              <div className="text-[12px] font-semibold text-fg">Product</div>
              <ul className="space-y-1.5">
                <li><button onClick={() => scrollToSection('how-it-works')} className="hover:text-fg transition-colors">How it works</button></li>
                <li><button onClick={() => scrollToSection('simulator')} className="hover:text-fg transition-colors">Retrofit calculator</button></li>
                <li><button onClick={() => scrollToSection('calc-scenarios')} className="hover:text-fg transition-colors">Scenarios</button></li>
                <li><button onClick={openReport} className="hover:text-fg transition-colors">Printable report</button></li>
              </ul>
            </nav>
            <nav aria-label="Footer — evidence" className="space-y-2">
              <div className="text-[12px] font-semibold text-fg">Evidence &amp; help</div>
              <ul className="space-y-1.5">
                <li><button onClick={() => scrollToSection('sources')} className="hover:text-fg transition-colors">Evidence library</button></li>
                <li><button onClick={() => openSource()} className="hover:text-fg transition-colors">Sources drawer</button></li>
                <li><button onClick={() => openGlossary()} className="hover:text-fg transition-colors">Glossary <kbd className="kbd ml-1">G</kbd></button></li>
                <li><button onClick={() => scrollToSection('calc-assumptions')} className="hover:text-fg transition-colors">Assumptions</button></li>
                <li>
                  <button onClick={() => setPresentation(!isPresentationMode)} className="hover:text-fg transition-colors">
                    {isPresentationMode ? 'Exit presentation' : 'Presentation mode'} <kbd className="kbd ml-1">P</kbd>
                  </button>
                </li>
              </ul>
            </nav>
          </div>
        </footer>
      )}
    </div>
  );
}

export default function App() {
  return (
    <EvidenceProvider>
      <StoryProvider>
        <MainAppContent />
      </StoryProvider>
    </EvidenceProvider>
  );
}
