import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import { buildSignaturePdf } from '../src/lib/pdf/signature-pdf';
import { TINY_PNG } from './tiny-png';

describe('buildSignaturePdf', () => {
  it('returns a PDF whose page matches the signature size in pixels', async () => {
    const bytes = await buildSignaturePdf(new Uint8Array(TINY_PNG), 300, 100);
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    const doc = await PDFDocument.load(bytes);
    const page = doc.getPage(0);
    expect(page.getWidth()).toBe(300);
    expect(page.getHeight()).toBe(100);
    expect(doc.getPageCount()).toBe(1);
  });

  it('rejects a zero or negative size', async () => {
    await expect(buildSignaturePdf(new Uint8Array(TINY_PNG), 0, 100)).rejects.toThrow();
    await expect(buildSignaturePdf(new Uint8Array(TINY_PNG), 300, -1)).rejects.toThrow();
  });
});
