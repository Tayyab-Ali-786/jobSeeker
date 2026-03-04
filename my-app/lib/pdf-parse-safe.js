// Safe wrapper for pdf-parse that bypasses the buggy debug-mode test file loading.
// pdf-parse@1.1.1's index.js checks `!module.parent` to decide if it should
// load a test PDF file. In Next.js Turbopack, module.parent is null,
// which causes it to crash with ENOENT. This wrapper imports the actual
// parsing function directly from pdf-parse/lib/pdf-parse.js, skipping index.js.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const pdfParse = require('pdf-parse/lib/pdf-parse.js');
module.exports = pdfParse;
