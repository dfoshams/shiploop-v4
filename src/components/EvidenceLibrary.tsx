import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, ChevronDown, ExternalLink, Search } from 'lucide-react';
import type { EvidenceType } from '../data/references';
import { LIBRARY, THEMES } from '../data/evidenceThemes';
import { useEvidence } from '../context/EvidenceContext';
import { SectionShell } from './ui/kit';
import { Deferred } from './ux/Deferred';

const TYPE_LABEL: Record<EvidenceType, string> = {
  'VERIFIED': 'Verified', 'POLICY': 'Official / policy', 'REAL-WORLD REFERENCE': 'Real-world reference', 'TECHNICAL DATA': 'Technical',
  'RESEARCH': 'Research', 'INDUSTRY DATA': 'Industry data', 'PEER-REVIEWED': 'Peer-reviewed', 'DRAFT POLICY': 'Draft policy',
};
const TYPE_KIND: Record<EvidenceType, string> = {
  'VERIFIED': 'is-confirmed', 'POLICY': 'is-confirmed', 'REAL-WORLD REFERENCE': 'is-confirmed', 'TECHNICAL DATA': 'is-model',
  'RESEARCH': 'is-target', 'INDUSTRY DATA': 'is-illustrative', 'PEER-REVIEWED': 'is-proposed', 'DRAFT POLICY': 'is-draft',
};
const host = (u: string) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
type Origin = 'all' | 'original' | 'v3';

/**
 * 14 · The evidence library — all 48 records of src/data/references.ts in ten
 * themes, searchable, each with its original URL, attribution and what it
 * supports. No source was added in the immersive redesign.
 */
export const EvidenceLibrary: React.FC = () => {
  const reduce = useReducedMotion();
  const { openSource } = useEvidence();
  const [theme, setTheme] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [origin, setOrigin] = useState<Origin>('all');
  const [open, setOpen] = useState<string | null>(null);

  const counts = useMemo(() => Object.fromEntries(THEMES.map(t => [t.key, LIBRARY.filter(l => l.themes.includes(t.key)).length])), []);
  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return LIBRARY.filter(l =>
      (theme === 'all' || l.themes.includes(theme)) &&
      (origin === 'all' || (origin === 'v3' ? l.added : !l.added)) &&
      (!q || [l.record.topic, l.record.claim, l.record.organization, l.record.title, l.record.id].some(s => s.toLowerCase().includes(q))),
    );
  }, [theme, query, origin]);
  const active = THEMES.find(t => t.key === theme);
  const originalCount = LIBRARY.filter(l => !l.added).length;

  return (
    <SectionShell
      id="sources"
      eyebrow={<><BookOpen className="w-3.5 h-3.5" aria-hidden /> Evidence library</>}
      title="Every claim, traced to its source."
      lede="The research behind SHIPLOOP, in ten themes. Each record says what it supports, who published it and when, and links to the original document."
      aside={<p className="text-[12.5px] text-fg-muted max-w-[18rem] lg:text-right">{LIBRARY.length} sources · {originalCount} from the original project · {LIBRARY.length - originalCount} added in the v3 research pass (Nov 2026). None added in this redesign.</p>}
    >
      <div className="lib-controls">
        <label className="lib-search">
          <Search className="w-4 h-4 text-fg-subtle" aria-hidden />
          <span className="sr-only">Search sources</span>
          <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search claims, publishers, topics…" />
        </label>
        <div className="lib-origin" role="radiogroup" aria-label="Where the source came from">
          {([['all', 'All'], ['original', 'Original'], ['v3', 'Added in v3']] as [Origin, string][]).map(([k, l]) => (
            <button key={k} type="button" role="radio" aria-checked={origin === k} onClick={() => setOrigin(k)} className={origin === k ? 'is-active' : ''}>{l}</button>
          ))}
        </div>
      </div>

      <div className="lib-themes" role="tablist" aria-label="Themes">
        <button type="button" role="tab" aria-selected={theme === 'all'} onClick={() => setTheme('all')} className={`lib-theme ${theme === 'all' ? 'is-active' : ''}`}>
          All <span className="font-mono">{LIBRARY.length}</span>
        </button>
        {THEMES.map(t => (
          <button key={t.key} type="button" role="tab" aria-selected={theme === t.key} onClick={() => setTheme(t.key)} className={`lib-theme ${theme === t.key ? 'is-active' : ''}`}>
            {t.label} <span className="font-mono">{counts[t.key]}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 min-h-[1.25rem] text-[13px] text-fg-muted" aria-live="polite">
        {active ? active.blurb + ' ' : ''}Showing {items.length} of {LIBRARY.length}.
      </p>

      <Deferred minHeight={2200} timeout={1600}>
      <ul className="lib-grid mt-4">
        <AnimatePresence initial={false}>
          {items.map(({ record: r, themes, added }) => {
            const isOpen = open === r.id;
            return (
              <motion.li
                key={r.id}
                layout={reduce ? false : 'position'}
                initial={reduce ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduce ? undefined : { opacity: 0 }}
                transition={{ duration: 0.25 }}
                className="lib-card"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`ui-badge ${TYPE_KIND[r.evidenceType]}`}>{TYPE_LABEL[r.evidenceType]}</span>
                  <span className={`ui-badge ${added ? 'is-target' : 'is-na'}`}>{added ? 'Added in v3 research' : 'Original source'}</span>
                  <span className="ml-auto font-mono text-[11px] text-fg-subtle">{r.id}</span>
                </div>
                <h3 className="lib-topic">{r.topic}</h3>
                <p className="lib-org">{r.organization} · {r.date}</p>
                <p className="lib-claim"><span className="text-fg-subtle">Supports: </span>{r.claim}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="lib-link">
                    {host(r.url)} <ExternalLink className="w-3.5 h-3.5" aria-hidden />
                  </a>
                  <button type="button" className="lib-more" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : r.id)}>
                    {isOpen ? 'Less' : 'Details'} <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isOpen ? 'rotate-180' : ''}`} aria-hidden />
                  </button>
                  <button type="button" className="lib-more" onClick={() => openSource(r.id)}>Open in drawer</button>
                </div>
                {isOpen && (
                  <div className="lib-details">
                    <p><span className="text-fg-subtle">Document: </span>{r.title}</p>
                    <p className="mt-2">{r.explanation}</p>
                    {r.additionalSources?.length ? (
                      <ul className="mt-2 space-y-1">
                        {r.additionalSources.map(a => (
                          <li key={a.url}><a href={a.url} target="_blank" rel="noopener noreferrer" className="lib-link">{a.organization} — {a.title}{a.date ? ` (${a.date})` : ''} <ExternalLink className="w-3 h-3" aria-hidden /></a></li>
                        ))}
                      </ul>
                    ) : null}
                    <p className="mt-2 text-[12px] text-fg-subtle">Themes: {themes.map(k => THEMES.find(t => t.key === k)?.label).join(' · ')}</p>
                  </div>
                )}
              </motion.li>
            );
          })}
        </AnimatePresence>
      </ul>
      </Deferred>
      {items.length === 0 && <p className="mt-6 text-[14px] text-fg-muted">No source matches. Clear the search or choose another theme.</p>}
      <p className="mt-6 text-[12.5px] text-fg-subtle max-w-3xl">
        Links were collected from search results during research and could not all be opened from the build environment — confirm each document before citing it. Some original records were corrected in the v3 fact-check; see docs/DATA_AUDIT.md.
      </p>
    </SectionShell>
  );
};
