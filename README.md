# Official Photo & Doc Tools

A fast, static website that helps people prepare photos and documents for official applications
(passport, visa and government forms), selected by country. Built with Astro, React islands,
MediaPipe and pdf.js.

**Privacy rule: no file ever leaves the browser.** Photos and documents are read, checked, changed and
saved entirely on the user's device. There is no backend, no database, no file upload and no AI API.
Do not add code that uploads user files anywhere. Analytics (optional) records only the tool name and a
country code, never file names, images or personal data.

This project is not affiliated with any government agency. Requirements shown on the site must come
from official sources and are shown with the source link and a last-verified date.

## Prerequisites

- Node.js **22.23.4 or newer** (Astro 7 requires it). The version used here is in `.nvmrc`
  (`22.23.5`). With nvm: `nvm install && nvm use`.
- pnpm **12** (`npm i -g pnpm`). Version 12.23.0 is pinned in CI.
- Google Chrome, only if you run the Playwright tests on macOS (see [Testing](#testing)).

## Install and run

```bash
pnpm install
pnpm fetch-models   # downloads MediaPipe models into public/models; copies the WASM runtime and pdf.js worker
pnpm dev            # http://localhost:4321
```

The models are also committed, so a fresh clone builds without the network. `pnpm fetch-models` skips
any file that is already present and refreshes the copied runtime from `node_modules`.

| Command | What it does |
| --- | --- |
| `pnpm dev` | Dev server. Shows the "Requirements pending verification" banner on unverified pages. |
| `pnpm build` | Static build into `dist/`. Fails if any requirement file is invalid. |
| `pnpm preview` | Serves the built site (Astro's own preview server). |
| `pnpm fetch-models` | Ensures models, MediaPipe WASM and the pdf.js worker are in `public/`. |
| `pnpm test` | Vitest unit tests (pure logic and the requirement schema). |
| `pnpm test:watch` | Vitest in watch mode. |
| `pnpm test:e2e` | Playwright end-to-end tests (builds the site first). |
| `pnpm exec tsc --noEmit` | Strict TypeScript check. |

## Project layout

```
src/
  content/config.ts            Zod schema for requirement files (the single source of truth)
  content/requirements/*.json  One file per country and document
  content.config.ts            Astro collection that loads the requirement files
  lib/photo/                   Pure logic: geometry, crop, quality, checks, output size, compositing
  lib/image/                   Pure logic: fit-to-bytes search, signature cleaning, image loading
  lib/pdf/                     Pure logic: page layout, 4x6 sheet, PDF builders
  lib/seo/                     SEO text and JSON-LD built from requirement data
  workers/photo.worker.ts      MediaPipe analysis (classic worker; see the comment in photo.client.ts)
  components/tools/            React islands (PhotoMaker, CompressImage, ImagesToPdf, CompressPdf, ...)
  pages/[country]/[document].astro   One page per requirement, generated from the data
  pages/tools/*.astro          Generic tools
public/models/                 MediaPipe model files
public/mediapipe/wasm/         MediaPipe WASM runtime
public/pdfjs/                  pdf.js worker
tests/                         Vitest unit tests, Playwright E2E tests, local-only fixtures
scripts/fetch-models.mjs       Model and runtime fetch script
```

## Adding a country or document

1. **Copy a template.** Start from `src/content/requirements/ca-passport-photo.json` (it has the most
   fields filled in). Name it `<iso-country>-<document>.json`, for example `fr-passport-photo.json`.
   The `country` field is a 2-letter code (use `EU` only for the Schengen area).
2. **Fill values from the official source only.** Each value needs a source. Leave a value `null`
   if you cannot confirm it. Do not guess.
   - `output`: `width_mm` / `height_mm` and/or `size_in`. If both are given they must agree.
     `dpi_print`, `width_px` and `height_px` only if the official source states them. Otherwise
     the tool labels its 300 DPI assumption on the result. `min_file_kb` / `max_file_kb` and
     `allowed_formats` as stated officially.
   - `face.head_height_ratio_min` / `_max`: chin-to-crown height as a fraction of the photo height.
     If the source gives millimetres, divide by the photo height in millimetres.
   - `background.target_hex`: the colour to use when replacing the background, or `null`.
   - `rules_text` and `manual_checks`: plain-language rules. Anything the tool cannot measure (glasses,
     headwear, expression) belongs in `manual_checks`.
3. **Set `source_url` and `last_verified`.** The URL is the official page. `last_verified` is the
   date you checked it, as `YYYY-MM-DD`.
4. **Keep `verified: false`** until a person has checked every value against the official page.
   Write the open questions in `todo`. It is required on every file.
5. **Run the tests and the build:**
   ```bash
   pnpm test && pnpm build
   ```
   The schema test and the build fail on any missing or invalid field. A file cannot be
   `verified: true` while a required numeric value is still `null`.
6. When a person has verified the values, set `verified: true`. The page then leaves `noindex`,
   joins the sitemap, and loses the pending banner.

## How the requirement JSON drives the site

| Field | Used by |
| --- | --- |
| `country`, `slug` | URL: `/<country lowercase>/<slug>/` |
| `output.size_in` / `width_mm` / `height_mm` | Crop aspect ratio, the printable 4 x 6 sheet, the title and summary text |
| `output.width_px` / `height_px`, `dpi_print` | Output pixel size. If none are set, the size is derived at 300 DPI and labelled as assumed. |
| `output.min_file_kb` / `max_file_kb` | Compress-to-size search for the photo and the signature tools; warnings when the result is outside the range |
| `output.allowed_formats` | Summary and FAQ text |
| `face.head_height_ratio_min` / `_max` | Automatic crop (the head is centred in the middle of the range) and the head-size check |
| `background.target_hex` | Default colour for background replacement |
| `rules_text`, `manual_checks` | Summary text, and the manual checklist shown with the results |
| `source_url`, `last_verified` | Source line on the page, and the FAQ text |
| `verified`, `todo` | `noindex` and the sitemap, the dev-only pending banner, and blocking of unverified sizes |

**How the photo maker works.** MediaPipe finds the face, the landmarks (for head tilt, facing direction
and eye state) and the person mask, all in a Web Worker. The top of the head is taken from the mask. The
crop is computed by `computeCrop`, and background replacement uses the soft person map. The checks in
`lib/photo/checks.ts` turn the measurements into ✅ / ⚠️ / ❌ results. Each result is plain text, and the
tool never says a photo will be accepted.

## Testing

**Unit tests (Vitest)** cover the pure logic: geometry and crop maths, quality statistics, the checks,
composite and feather, fit-to-bytes, page layout, PDF output, SEO helpers, and every requirement file
against the schema. Run them with `pnpm test`.

**End-to-end tests (Playwright)** build the site and serve `dist/`. They cover:
- the tools (with inline 1 x 1 PNG and generated PDF inputs, so no binary fixtures are committed);
- SEO metadata, `noindex`, JSON-LD and the sitemap;
- legal pages and the 404 response;
- that MediaPipe, models, pdf.js and HEIC code are **not** requested before a tool starts.

Browsers:
- On macOS, locally: the system Google Chrome (`channel: 'chrome'`). Playwright's bundled Chromium does not
  support older macOS versions.
- Everywhere else (CI): Playwright's bundled **Chromium and WebKit**. Install them with
  `pnpm exec playwright install --with-deps chromium webkit`.

Run with `pnpm test:e2e`.

**Real-face tests use local-only photos.** The full-flow test (a real portrait goes through the photo
maker and the JPEG download is checked) needs a photo you took yourself or have a licence for. Put it in
`tests/fixtures/` (git-ignored) and set `FACE_FIXTURE` to its file name:

```bash
FACE_FIXTURE=good.jpg pnpm test:e2e
```

Without `FACE_FIXTURE` the test prints a SKIPPED message. Planned cases for local photos: good, tilted,
eyes closed, glasses, dark, and two faces. Do not commit photos of people.

**Lighthouse CI** runs in `.github/workflows/lighthouse.yml` on pull requests and on pushes to `main`. It
builds the site and runs `lighthouserc.json` on mobile emulation for the home page, a requirement page
and two tools. Thresholds: performance ≥ 90; accessibility, best practices and SEO ≥ 95.

## Known limitations

- **Crown estimate fallback.** The top of the head comes from the person mask when the mask is reliable.
  Otherwise the estimate is 1.4 × (chin to forehead-top). That estimate depends on hairstyle, so the
  head-size result is shown as ⚠️ "estimated" and is never a failure.
- **Glasses, headwear and expression are manual checks.** The tool detects eyes open, mouth open and
  smiling, but it does not decide whether glasses or headwear are allowed. Those rules are in
  `manual_checks`.
- **300 DPI assumption.** When an official source gives no pixel size or DPI, the output is sized at
  300 DPI and labelled as assumed on the result. It is never presented as an official value.
- **Background replacement** uses a soft mask with a 1-pixel feather. Fine hair can still look off.
- **Checks are heuristics.** Brightness, sharpness and shadow thresholds are named constants in
  `lib/photo/checks.ts`. They are not calibrated against any authority's rules.
- **Pending requirements.** All country pages start unverified. The pages show the pending banner in
  development, and they stay out of search and the sitemap until verified.
- **PDF compression rasterises pages.** Text cannot be selected or searched after compression. The tool
  says so.
- **Classic worker.** The photo worker is a classic worker, not a module worker. MediaPipe's WASM loader
  needs `importScripts`, which module workers do not have. See the comment in
  `src/workers/photo.client.ts`.
- **HEIC** is converted with `heic2any`, which is large (about 1.3 MB). It loads only when a HEIC file is chosen.

## Deploy

The output is a fully static `dist/` folder. Set `site` in `astro.config.mjs` to the production domain
first. Canonical URLs and the sitemap use it.

### Cloudflare Pages

- Build command: `npm i -g pnpm@12.23.0 && pnpm install --frozen-lockfile && pnpm build`
- Build output directory: `dist`
- Node version: 22.23.5 or newer, set in the build environment (`.nvmrc` is the reference). Confirm
  this in the Cloudflare dashboard, because its defaults change.
- Check after the first deploy that `/mediapipe/wasm/*.wasm` is served as `application/wasm`
  (`curl -I <url>`). If it isn't, add a header rule for that path.
- Caching of `/models/*`, `/mediapipe/*` and `/pdfjs/*` is optional. Those files change rarely.

### S3 + CloudFront

```bash
pnpm build
# Pages and app code: short cache, so releases show quickly.
aws s3 sync dist/ s3://<bucket>/ --delete \
  --exclude "models/*" --exclude "mediapipe/*" --exclude "pdfjs/*" \
  --cache-control "public,max-age=300"
# Large static runtime files: long cache. `aws s3 sync` sets Content-Type from the extension
# (.wasm becomes application/wasm); confirm with `curl -I` after upload.
aws s3 sync dist/ s3://<bucket>/ \
  --exclude "*" --include "models/*" --include "mediapipe/*" --include "pdfjs/*" \
  --cache-control "public,max-age=31536000,immutable"
aws cloudfront create-invalidation --distribution-id <id> --paths "/*"
```

Set the CloudFront default root object to `index.html`. Map 404 responses to `/404.html` with a custom
error response. Because `/models/*` is cached for a year, change a model's file name when you replace it.

## Licences and third-party notices

Project code: add the licence you choose in `LICENSE` before publishing.

Runtime (shipped to the browser):

| Package | Licence | Notes |
| --- | --- | --- |
| `@mediapipe/tasks-vision` (library and WASM) | Apache-2.0 | Google MediaPipe |
| MediaPipe model files in `public/models` | Apache-2.0 | Check each model card on the MediaPipe model page before launch |
| `pdfjs-dist` (pdf.js) | Apache-2.0 | Mozilla |
| `pdf-lib` | MIT | |
| `heic2any` | MIT | Loaded only for HEIC input |
| `comlink` | Apache-2.0 | |
| `react`, `react-dom` | MIT | |
| `zod` | MIT | |
| `lucide-react` | ISC | |
| `tailwindcss`, `@tailwindcss/vite` | MIT | |
| `astro`, `@astrojs/react` | MIT | |

Development only: `vitest`, `@playwright/test`, `typescript`, and the `@types` packages (all MIT or
Apache-2.0).

Before launch, add a `NOTICE` file that lists these notices, and confirm each licence against the
installed versions with `pnpm licenses list`.
