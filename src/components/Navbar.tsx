import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, FileText, LibraryBig, Maximize2, Minimize2, X } from 'lucide-react';
import { CHAPTERS } from '../data/storyGuide';

interface NavbarProps {
  activeSection: string;
  onNavigate: (sectionId: string) => void;
  isPresentationMode: boolean;
  onTogglePresentationMode: () => void;
  onOpenSources: () => void;
  onOpenGlossary?: () => void;
  onOpenReport?: () => void;
  onOpenQuickTour?: () => void;
}

/** The voyage in five acts — every chapter belongs to exactly one. */
export const ACTS: { key: string; label: string; ids: string[] }[] = [
  { key: 'voyage', label: 'The voyage', ids: ['intro', 'problem', 'vessel', 'retrofit', 'how-it-works', 'voyage'] },
  { key: 'model', label: 'The model', ids: ['simulator', 'waterfall', 'charter', 'carbon'] },
  { key: 'financing', label: 'Financing', ids: ['feet', 'india', 'ecosystem', 'scale'] },
  { key: 'trust', label: 'Trust', ids: ['verification', 'risk', 'sources'] },
  { key: 'finale', label: 'Finale', ids: ['closing'] },
];

/**
 * Premium navigation: the brand, the five acts (with the current chapter),
 * utilities, and a full-screen chapter menu. Presentation mode, glossary,
 * sources and the printable report keep their v3 behaviour.
 */
export const Navbar: React.FC<NavbarProps> = ({
  activeSection, onNavigate, isPresentationMode, onTogglePresentationMode, onOpenSources, onOpenGlossary, onOpenReport,
}) => {
  const reduce = useReducedMotion();
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const menuBtn = useRef<HTMLButtonElement>(null);
  const firstLink = useRef<HTMLButtonElement>(null);
  const cur = CHAPTERS.find(c => c.id === activeSection) ?? CHAPTERS[0];
  const act = ACTS.find(a => a.ids.includes(activeSection)) ?? ACTS[0];

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setMenuOpen(false); menuBtn.current?.focus(); } };
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => firstLink.current?.focus());
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = ''; };
  }, [menuOpen]);

  const goChapter = (id: string) => {
    if (!menuOpen) { onNavigate(id); return; }
    // unlock page scrolling first, then jump once the menu has started to close
    document.body.style.overflow = '';
    setMenuOpen(false);
    requestAnimationFrame(() => requestAnimationFrame(() => onNavigate(id)));
  };

  return (
    <>
      <header id="shiploop-navbar" className={`nav-bar ${scrolled || menuOpen ? 'is-solid' : ''}`}>
        <div className="nav-inner">
          <button onClick={() => goChapter('intro')} className="nav-brand" id="nav-brand-logo" title="Back to the start">
            <span className="hero-mark" aria-hidden><span /></span>
            <span className="nav-word">SHIP<span>LOOP</span></span>
            <span className="nav-proto">Prototype</span>
          </button>

          <nav aria-label="Acts" className="nav-acts">
            {ACTS.map(a => {
              const on = a.key === act.key;
              return (
                <button key={a.key} type="button" onClick={() => goChapter(a.ids[0] === 'intro' && a.key === 'voyage' ? 'problem' : a.ids[0])} className={`nav-act ${on ? 'is-active' : ''}`} aria-current={on ? 'location' : undefined}>
                  {a.label}
                  {on && (
                    <motion.span layoutId="nav-act-line" className="nav-act-line" transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 40 }} />
                  )}
                </button>
              );
            })}
          </nav>

          <div className="nav-tools">
            <span className="nav-where" aria-live="polite"><span className="font-mono text-accent">{cur.num}</span> {cur.nav}</span>
            <button onClick={onOpenGlossary} className="nav-util" title="Plain-English glossary (G)"><LibraryBig className="w-4 h-4" aria-hidden /><span className="nav-util-l">Glossary</span></button>
            <button id="btn-open-sources" onClick={onOpenSources} className="nav-util" title="Research sources and references"><BookOpen className="w-4 h-4" aria-hidden /><span className="nav-util-l">Sources</span></button>
            <button onClick={onOpenReport} className="nav-util" title="Printable shipowner report"><FileText className="w-4 h-4" aria-hidden /><span className="nav-util-l">Report</span></button>
            <button onClick={onTogglePresentationMode} className="nav-util nav-util-present" title={isPresentationMode ? 'Exit presentation (Esc)' : 'Present full-screen (P)'}>
              {isPresentationMode ? <Minimize2 className="w-4 h-4" aria-hidden /> : <Maximize2 className="w-4 h-4" aria-hidden />}
              <span className="nav-util-l">Present</span>
            </button>
            <button ref={menuBtn} type="button" onClick={() => setMenuOpen(o => !o)} className="nav-menu-btn" aria-expanded={menuOpen} aria-controls="nav-menu" aria-label={menuOpen ? 'Chapters — close the menu' : 'Chapters — open the menu'}>
              <span className="nav-burger" data-open={menuOpen ? '1' : '0'} aria-hidden><span /><span /></span>
              <span className="nav-menu-l">{menuOpen ? 'Close' : 'Chapters'}</span>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            id="nav-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Chapters"
            className="nav-menu"
            initial={reduce ? { opacity: 0 } : { clipPath: 'inset(0 0 100% 0)' }}
            animate={reduce ? { opacity: 1 } : { clipPath: 'inset(0 0 0% 0)' }}
            exit={reduce ? { opacity: 0 } : { clipPath: 'inset(0 0 100% 0)' }}
            transition={{ duration: reduce ? 0.15 : 0.6, ease: [0.76, 0, 0.24, 1] }}
          >
            <div className="nav-menu-inner">
              {ACTS.map((a, ai) => (
                <motion.section key={a.key} className="nav-menu-act" initial={reduce ? false : { opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : 0.25 + ai * 0.06, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}>
                  <h2 className="nav-menu-act-t"><span className="font-mono">{['I', 'II', 'III', 'IV', 'V'][ai]}</span>{a.label}</h2>
                  <ul>
                    {a.ids.map(id => {
                      const c = CHAPTERS.find(x => x.id === id);
                      if (!c) return null;
                      const first = ai === 0 && id === a.ids[0];
                      return (
                        <li key={id}>
                          <button ref={first ? firstLink : undefined} type="button" onClick={() => goChapter(id)} className={`nav-menu-link ${id === activeSection ? 'is-active' : ''}`}>
                            <span className="font-mono">{c.num}</span>
                            <span className="nav-menu-link-t">{c.title}</span>
                            <span className="nav-menu-link-d">{c.oneLiner}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </motion.section>
              ))}
            </div>
            <button type="button" className="nav-menu-close" onClick={() => { setMenuOpen(false); menuBtn.current?.focus(); }} aria-label="Close chapter menu"><X className="w-5 h-5" aria-hidden /></button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
