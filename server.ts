import "dotenv/config";
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distServer = path.resolve(__dirname, 'dist', 'server.js');

const isProductionStart =
  process.env.NODE_ENV === 'production' || process.env.npm_lifecycle_event === 'start';

if (fs.existsSync(distServer) && isProductionStart) {
  await import(pathToFileURL(distServer).href);
} else {
  // In development mode with tsx
  await import('./src/server/main.ts');
}
