import { describe, expect, it } from 'vitest';
import { flagEmoji } from '../src/lib/flags';

describe('flagEmoji', () => {
  it('maps a country code to its flag', () => {
    expect(flagEmoji('us')).toBe('🇺🇸');
    expect(flagEmoji('GB')).toBe('🇬🇧');
    expect(flagEmoji('in')).toBe('🇮🇳');
  });

  it('maps EU to the EU flag', () => {
    expect(flagEmoji('EU')).toBe('🇪🇺');
  });

  it('returns an empty string for codes that are not two letters', () => {
    expect(flagEmoji('')).toBe('');
    expect(flagEmoji('USA')).toBe('');
    expect(flagEmoji('1A')).toBe('');
  });
});
