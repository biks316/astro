import type { CheckResult } from '../../lib/photo/checks';

const ICON: Record<CheckResult['status'], string> = {
  pass: '✅',
  warn: '⚠️',
  fail: '❌',
  info: 'ℹ️',
};

export default function ResultChecklist({ results }: { results: CheckResult[] }) {
  return (
    <ul className="space-y-3" aria-label="Automatic photo checks">
      {results.map((r) => (
        <li key={r.id} className="flex gap-3 rounded-lg border border-[var(--color-border)] p-3">
          <span aria-hidden="true" className="text-xl leading-6">
            {ICON[r.status]}
          </span>
          <div>
            <p className="font-semibold">{r.label}</p>
            <p className="text-sm text-[var(--color-muted)]">{r.advice}</p>
          </div>
          <span className="sr-only">{r.status === 'pass' ? 'passed' : r.status === 'warn' ? 'warning' : r.status === 'fail' ? 'failed' : 'information'}</span>
        </li>
      ))}
    </ul>
  );
}
