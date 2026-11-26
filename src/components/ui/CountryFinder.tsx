import { useMemo, useState } from 'react';
import { Search, ArrowRight, CheckCircle2, Clock } from 'lucide-react';
import { flagEmoji } from '../../lib/flags';

export interface CountryEntry {
  code: string;
  countryName: string;
  document: string;
  href: string;
  verified: boolean;
}

/** Search box plus a grid of country cards. Filters as you type, with no page reload. */
export default function CountryFinder({ entries }: { entries: CountryEntry[] }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((e) => `${e.countryName} ${e.document} ${e.code}`.toLowerCase().includes(q));
  }, [entries, query]);

  return (
    <div className="space-y-4">
      <label className="relative block">
        <span className="sr-only">Search by country or document</span>
        <Search size={18} aria-hidden="true" className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--color-muted)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search: US, India, visa, passport…"
          className="min-h-12 w-full rounded-xl border border-[var(--color-border)] bg-transparent py-3 pl-11 pr-4 outline-none transition focus:border-[var(--color-accent)] focus:ring-4 focus:ring-[var(--color-accent)]/20"
        />
      </label>

      {shown.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[var(--color-border)] p-6 text-center text-[var(--color-muted)]">
          No match for “{query}”. Try a country name or “passport”.
        </p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((e) => (
            <li key={e.href}>
              <a
                href={e.href}
                className="group flex items-center gap-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-[var(--color-accent)] hover:shadow-md"
              >
                <span aria-hidden="true" className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-[var(--color-border)]/30 text-3xl">
                  {flagEmoji(e.code)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{e.countryName}</span>
                  <span className="block truncate text-sm text-[var(--color-muted)]">{e.document}</span>
                  <span className={`mt-1 inline-flex items-center gap-1 text-xs ${e.verified ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'}`}>
                    {e.verified ? <CheckCircle2 size={14} aria-hidden="true" /> : <Clock size={14} aria-hidden="true" />}
                    {e.verified ? 'Requirements verified' : 'Pending verification'}
                  </span>
                </span>
                <ArrowRight size={18} aria-hidden="true" className="shrink-0 text-[var(--color-muted)] transition group-hover:translate-x-1 group-hover:text-[var(--color-accent)]" />
              </a>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
