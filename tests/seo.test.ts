import { describe, expect, it } from 'vitest';
import { buildDescription, buildFaq, buildFaqSchema, buildHowTo, buildTitle, sizeText, type SeoInput } from '../src/lib/seo/seo';

const us: SeoInput = {
  countryName: 'United States',
  document: 'Passport photo',
  slug: 'us-passport-photo',
  country: 'US',
  verified: false,
  output: { width_mm: 50.8, height_mm: 50.8, size_in: { width_in: 2, height_in: 2 }, min_file_kb: 54, max_file_kb: 10240, allowed_formats: ['JPEG'] },
  source_url: 'https://travel.state.gov/content/travel/en/passports/how-apply/photos.html',
  last_verified: '2026-11-26',
};
const pending: SeoInput = { ...us, countryName: 'India', output: { width_mm: null, height_mm: null, min_file_kb: null, max_file_kb: null, allowed_formats: [] } };

describe('sizeText', () => {
  it('prefers inches', () => expect(sizeText(us.output)).toBe('2 x 2 inch'));
  it('uses mm when there is no inch size', () => expect(sizeText({ ...us.output, size_in: null })).toBe('50.8 x 50.8 mm'));
  it('is null while unverified', () => expect(sizeText(pending.output)).toBeNull());
});

describe('titles and descriptions', () => {
  it('builds search-style titles with the size', () => {
    expect(buildTitle(us)).toBe('United States Passport photo Online – 2 x 2 inch, Free');
  });
  it('never promises a size that is not confirmed', () => {
    expect(buildTitle(pending)).not.toMatch(/\d/);
  });
  it('keeps descriptions within 160 characters', () => {
    expect(buildDescription({ ...us, countryName: 'A'.repeat(200) }).length).toBeLessThanOrEqual(160);
  });
});

describe('FAQ and structured data', () => {
  it('FAQ answers state unconfirmed values as unconfirmed', () => {
    const faq = buildFaq(pending);
    expect(faq[0].a).toMatch(/not been confirmed/);
    expect(faq[1].a).toMatch(/not confirmed/i);
  });
  it('FAQ answers state the confirmed size and file range', () => {
    const faq = buildFaq(us);
    expect(faq[0].a).toContain('2 x 2 inch');
    expect(faq[1].a).toContain('10 MB');
  });
  it('FAQPage schema has one question per FAQ entry', () => {
    const s = buildFaqSchema(us);
    expect(s['@type']).toBe('FAQPage');
    expect(s.mainEntity.length).toBe(buildFaq(us).length);
  });
  it('HowTo schema has three steps in order', () => {
    const s = buildHowTo(us, 'https://example.com/us/x/');
    expect(s['@type']).toBe('HowTo');
    expect(s.step.map((x) => x.position)).toEqual([1, 2, 3]);
  });
});
