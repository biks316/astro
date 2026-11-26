/**
 * SEO text and structured data built only from requirement data, so no claim goes
 * beyond what the data says. Pure: unit-tested in tests/seo.test.ts.
 */

export interface SeoInput {
  countryName: string;
  document: string;
  slug: string;
  country: string;
  verified: boolean;
  output: {
    width_mm: number | null;
    height_mm: number | null;
    size_in?: { width_in: number; height_in: number } | null;
    min_file_kb: number | null;
    max_file_kb: number | null;
    allowed_formats: string[];
  };
  source_url: string;
  last_verified: string;
}

const MAX_DESCRIPTION = 160;

/** Human size, or null while unverified. Inches preferred, as on the official sites. */
export function sizeText(o: SeoInput['output']): string | null {
  if (o.size_in) return `${trim(o.size_in.width_in)} x ${trim(o.size_in.height_in)} inch`;
  if (o.width_mm !== null && o.height_mm !== null) return `${trim(o.width_mm)} x ${trim(o.height_mm)} mm`;
  return null;
}

function trim(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, '');
}

/** H1-style search phrasing, e.g. "US Passport Photo Online – 2 x 2 inch, Free". */
export function buildTitle(r: SeoInput): string {
  const size = sizeText(r.output);
  const base = `${r.countryName} ${r.document} Online`;
  return size ? `${base} – ${size}, Free` : `${base} – Free Tool`;
}

export function buildDescription(r: SeoInput): string {
  const text = `Make a ${r.countryName} ${r.document.toLowerCase()} on your device. Free checks for size, head position, lighting and background. Nothing is uploaded.`;
  return text.length <= MAX_DESCRIPTION ? text : `${text.slice(0, MAX_DESCRIPTION - 1).trimEnd()}…`;
}

export interface Faq {
  q: string;
  a: string;
}

export function buildFaq(r: SeoInput): Faq[] {
  const size = sizeText(r.output);
  const fileRange =
    r.output.min_file_kb !== null && r.output.max_file_kb !== null
      ? `between ${r.output.min_file_kb} KB and ${formatKb(r.output.max_file_kb)}`
      : null;
  const formats = r.output.allowed_formats.length ? r.output.allowed_formats.join(', ') : null;
  return [
    {
      q: `What size is a ${r.countryName} ${r.document.toLowerCase()}?`,
      a: size
        ? `The official size is ${size}.`
        : `The size has not been confirmed against the official source yet. Check ${r.source_url}.`,
    },
    {
      q: `What file size and format does the online upload need?`,
      a:
        fileRange || formats
          ? `${fileRange ? `The file should be ${fileRange}.` : 'The file size limit is not confirmed yet.'} ${formats ? `Accepted formats: ${formats}.` : 'Accepted formats are not confirmed yet.'}`
          : `Not confirmed yet. Check ${r.source_url}.`,
    },
    {
      q: 'Does this tool upload my photo?',
      a: 'No. Your photo is processed in your browser and never sent to a server. See the privacy page.',
    },
    {
      q: 'Will my photo be accepted?',
      a: 'The tool runs automatic checks and shows what to fix, but it cannot guarantee acceptance. Always confirm the requirements with the official source before you submit.',
    },
  ];
}

function formatKb(kb: number): string {
  return kb >= 1024 ? `${trim(kb / 1024)} MB` : `${kb} KB`;
}

/** schema.org HowTo: the three steps the tool actually has. */
export function buildHowTo(r: SeoInput, url: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'HowTo',
    name: buildTitle(r),
    description: buildDescription(r),
    url,
    step: [
      { '@type': 'HowToStep', position: 1, name: 'Choose your photo', text: 'Drop or take a photo. It is checked on your device.' },
      { '@type': 'HowToStep', position: 2, name: 'Check the results', text: 'Fix any failed checks and confirm the manual checklist.' },
      { '@type': 'HowToStep', position: 3, name: 'Create and download', text: 'Create the photo and download the JPG (and 4 x 6 print sheet if available).' },
    ],
  };
}

export function buildFaqSchema(r: SeoInput) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: buildFaq(r).map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}
