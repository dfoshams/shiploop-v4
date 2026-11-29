import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { DrawSVGPlugin } from 'gsap/DrawSVGPlugin';
import { MotionPathPlugin } from 'gsap/MotionPathPlugin';
import { SplitText } from 'gsap/SplitText';

/**
 * GSAP owns SVG diagrams, money and data flows and split-text timelines;
 * Motion for React owns interface state; the director owns the 3D camera.
 * No two of them animate the same property. (GSAP 3.13, standard no-charge licence.)
 */
gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin, MotionPathPlugin, SplitText);
gsap.defaults({ ease: 'expo.out', duration: 0.7 });

export const prefersReducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export { gsap, ScrollTrigger, SplitText };
