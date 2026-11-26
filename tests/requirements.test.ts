import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { requirementSchema } from '../src/content/config';

const dir = join(process.cwd(), 'src/content/requirements');
const files = readdirSync(dir).filter((f) => f.endsWith('.json'));

const load = (name: string) => JSON.parse(readFileSync(join(dir, name), 'utf8'));

describe('requirement files', () => {
  it('finds the five initial requirement files', () => {
    expect(files.length).toBeGreaterThanOrEqual(5);
  });

  it.each(files)('%s passes the Zod schema', (file) => {
    const result = requirementSchema.safeParse(load(file));
    if (!result.success) console.error(file, result.error.issues);
    expect(result.success).toBe(true);
  });

  it.each(files)('%s is marked unverified with a TODO', (file) => {
    const data = load(file);
    expect(data.verified).toBe(false);
    expect(data.todo).toMatch(/TODO/);
  });
});

describe('requirement schema rejects bad data', () => {
  const base = load(files[0]);

  it('rejects a missing source_url', () => {
    const { source_url: _omit, ...rest } = base;
    expect(requirementSchema.safeParse(rest).success).toBe(false);
  });

  it('rejects a malformed last_verified date', () => {
    expect(requirementSchema.safeParse({ ...base, last_verified: '26/11/2026' }).success).toBe(false);
  });

  it('rejects verified: true while required numbers are still null', () => {
    const result = requirementSchema.safeParse({ ...base, verified: true });
    expect(result.success).toBe(false);
  });

  it('accepts verified: true once all required values are filled', () => {
    const filled = {
      ...base,
      verified: true,
      output: { ...base.output, dpi_print: 300, min_file_kb: 50, max_file_kb: 4096, allowed_formats: ['JPEG'] },
      face: { ...base.face, head_height_ratio_min: 0.5, head_height_ratio_max: 0.7 },
      background: { ...base.background, target_hex: '#FFFFFF' },
    };
    expect(requirementSchema.safeParse(filled).success).toBe(true);
  });
});
