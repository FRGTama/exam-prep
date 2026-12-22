# Luma — Exam Prep

An adaptive, Vietnamese-first learning workspace. Built with React, TypeScript, Vinext, a Cloudflare Worker, D1 (SQLite) and R2. Includes four original practice courses with 13 short lessons that work without an AI connection.

## Development

Use Node 22.13+ (Node 24 recommended) and npm. From a fresh clone on a trusted machine, run the following in the project root.

```sh
npm ci
node scripts/local-setup.mjs
npm run build
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0001_luma.sql
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0002_document_parts.sql
npm run dev
```

Apply each migration once in order. Existing databases need only pending migrations. The dev server reloads edits. Run `npx tsc --noEmit` and `node --test tests/*.mjs` for type checks and regression tests. The tests use real in-memory SQLite, simulated R2 and identity, and a mock model. Development has one local test identity. Keep it on loopback. The production build requires trusted Sites identity headers and must be served behind the Sites gateway. Do not trust client-supplied headers on another host.

## Use

1. Open a sample or import a PDF, PPTX, DOCX, TXT or Markdown file in Thư viện. Text extraction runs in the browser. Limits are 20 MB, 500 pages or sections and one million characters per file. Scans need OCR first. Charts, speaker notes and embedded images are not interpreted.
2. Open Cài đặt to connect your own ChatGPT account via the third-party [openai-oauth](https://github.com/EvanZhouDev/openai-oauth) browser extension and SDK. Review the extension permissions. Use a supported desktop browser with popups enabled. Site sign-in and the AI connection are separate. The SDK stores its AI session in the browser. Disconnect it or sign out from Luma on shared devices.
3. Choose Tạo bài giảng, select up to 12 documents and enter your learning goal. The app saves the outline before requesting the first slide. Open additional sections on demand. Answer a quiz, retry mistakes, generate a variant or ask the tutor.
4. Select a source below a slide to check the extracted passage. For PDF and PPTX the reference points to the original page or slide number. Text and DOCX use approximate sections. Retrieval samples long documents for outlines and ranks chunks by lexical matches for individual questions. Check the material yourself when the model is uncertain.

## Architecture

- The private Sites gateway identifies visitors. First access creates a profile. D1 persists project names, prompts and versioned courses with bookmarks, slide history, chats and attempts. Stale revisions return HTTP 409. Each serialized course is limited to 1.6 MB.
- The document service stores originals and extracted text in a private R2 bucket. If an R2 write fails, D1 can store up to 4 MiB of combined original and serialized text per document in a single atomic batch. Download, deletion and retrieval are scoped to the authenticated owner. Existing R2 documents still require R2 for reads.
- The dedicated /api/proxy endpoint runs in the same Worker as the workspace. TutorProxy alone handles model calls. It forwards selected text, learning settings, recent mistakes and relevant conversation to the model provider using the browser user's AI authorization. It validates structured output and resolves cited excerpt IDs. No upstream tokens are saved in D1 or R2. Do not enable request-header logging.
- To publish from a separate ChatGPT Sites project, replace the local placeholder in .openai/hosting.json with your registered project ID. Retain DB and BUCKET bindings and ensure the migration directory is packaged. Production identity and credentials are supplied by Sites. No private site IDs, personal source documents, production credentials or student histories ship with this repository.
