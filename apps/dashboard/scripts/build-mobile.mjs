// Builds the Flutter mobile apps for the web and copies them to public/mobile,
// so `npm run dev` / `npm run preview` serve all five apps from one origin.
import { execFileSync } from 'node:child_process';
import { cpSync, rmSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const mobile = resolve(here, '../../mobile');
const target = resolve(here, '../public/mobile');

// Extra arguments go to flutter, e.g. `npm run build:mobile -- --dart-define=AF_API_BASE_URL=https://api.example.com`.
const args = ['build', 'web', '--release', '--base-href', '/mobile/', '--no-web-resources-cdn', ...process.argv.slice(2)];
execFileSync('flutter', args, { cwd: mobile, stdio: 'inherit', shell: process.platform === 'win32' });
if (existsSync(target)) rmSync(target, { recursive: true, force: true });
cpSync(resolve(mobile, 'build/web'), target, { recursive: true });
console.log(`Mobile apps copied to ${target}. Start the dashboard and open <dashboard URL>/mobile/`);
