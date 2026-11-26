import { z } from 'zod';

/**
 * Requirement data schema. Every requirement file in ./requirements must pass this
 * schema or the build fails.
 *
 * Numeric values that could not be confirmed from an official source are `null`.
 * A file may not be `verified: true` while any required numeric value is still null
 * (enforced by the superRefine below).
 */

const isoOrNull = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'last_verified must be YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(s)), 'last_verified is not a real date');

export const requirementSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9-]+$/, 'id must be lowercase kebab-case'),
    /** ISO 3166-1 alpha-2, or "EU" for the Schengen area (not a single country). */
    country: z.string().regex(/^[A-Z]{2}$/, 'country must be a 2-letter code'),
    countryName: z.string().min(2),
    document: z.string().min(2), // e.g. "Passport photo"
    slug: z.string().regex(/^[a-z0-9-]+$/, 'slug must be lowercase kebab-case'),

    output: z.object({
      width_mm: z.number().positive().nullable(),
      height_mm: z.number().positive().nullable(),
      /** Optional inch size. When both mm and inches are set they must agree (see superRefine). */
      size_in: z
        .object({ width_in: z.number().positive(), height_in: z.number().positive() })
        .nullable()
        .optional(),
      dpi_print: z.number().int().positive().nullable(),
      width_px: z.number().int().positive().optional().nullable(),
      height_px: z.number().int().positive().optional().nullable(),
      min_file_kb: z.number().positive().nullable(),
      max_file_kb: z.number().positive().nullable(),
      allowed_formats: z.array(z.enum(['JPEG', 'PNG', 'PDF'])),
    }),

    face: z.object({
      /** chin-to-crown head height as a fraction of photo height */
      head_height_ratio_min: z.number().min(0).max(1).nullable(),
      head_height_ratio_max: z.number().min(0).max(1).nullable(),
      eye_line_ratio_min: z.number().min(0).max(1).optional().nullable(),
      eye_line_ratio_max: z.number().min(0).max(1).optional().nullable(),
    }),

    background: z.object({
      description: z.string().min(5),
      target_hex: z.string().regex(/^#[0-9A-Fa-f]{6}$/).nullable(),
    }),

    rules_text: z.array(z.string().min(3)).min(1),
    manual_checks: z.array(z.string().min(3)).min(1),

    source_url: z.string().url(),
    last_verified: isoOrNull,
    verified: z.boolean(),
    /** Required on every file until a human has verified the values. */
    todo: z.string().min(5),
  })
  .superRefine((r, ctx) => {
    const mm = r.output.width_mm !== null && r.output.height_mm !== null;
    if (r.output.size_in && mm) {
      const { width_in, height_in } = r.output.size_in;
      if (Math.abs(r.output.width_mm! - width_in * 25.4) > 0.1 || Math.abs(r.output.height_mm! - height_in * 25.4) > 0.1) {
        ctx.addIssue({ code: 'custom', message: 'output.size_in and output.width_mm/height_mm disagree' });
      }
    }
    if (!r.verified) return;
    const required: Array<[string, unknown]> = [
      ['output.width_mm', r.output.width_mm],
      ['output.height_mm', r.output.height_mm],
      ['output.dpi_print', r.output.dpi_print],
      ['output.min_file_kb', r.output.min_file_kb],
      ['output.max_file_kb', r.output.max_file_kb],
      ['face.head_height_ratio_min', r.face.head_height_ratio_min],
      ['face.head_height_ratio_max', r.face.head_height_ratio_max],
      ['background.target_hex', r.background.target_hex],
    ];
    for (const [path, value] of required) {
      if (value === null) {
        ctx.addIssue({ code: 'custom', message: `${path} must be set before verified: true` });
      }
    }
    if (r.output.allowed_formats.length === 0) {
      ctx.addIssue({ code: 'custom', message: 'allowed_formats must be set before verified: true' });
    }
  });

export type Requirement = z.infer<typeof requirementSchema>;
