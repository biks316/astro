import { Lock } from 'lucide-react';

export default function ToolTrust() {
  return (
    <p className="flex items-center gap-2 text-sm text-[var(--color-muted)]">
      <Lock size={16} aria-hidden="true" /> 🔒 Processed on your device. Nothing is uploaded.
    </p>
  );
}
