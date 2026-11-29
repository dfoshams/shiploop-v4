/**
 * One motion language for the whole voyage. Every timeline — Motion for React,
 * GSAP or the 3D director — draws its easing, timing and stagger from here.
 */
export const EASE = {
  out: [0.16, 1, 0.3, 1] as const,          // arrivals: type, panels, data
  inOut: [0.65, 0, 0.35, 1] as const,       // scene changes, camera cuts
  gsapOut: 'expo.out',
  gsapInOut: 'power3.inOut',
  gsapFlow: 'none',                          // money and data travelling at constant speed
};

export const DUR = { quick: 0.35, base: 0.7, slow: 1.2, scene: 1.8 };
export const STAGGER = { chars: 0.018, words: 0.045, items: 0.08, stages: 0.12 };

/** Scroll-scrub smoothing for GSAP ScrollTrigger (seconds the playhead lags the scrollbar). */
export const SCRUB = 0.6;
