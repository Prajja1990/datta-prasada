import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const files = readdirSync('dist', { recursive: true }).map(f => 'dist/' + f.replaceAll('\\','/')).filter(f => statSync(f).isFile());
assert(files.length <= 20000);
const photoMap = JSON.parse(readFileSync('src/services/menuPhotos.json', 'utf8'));
const optimized = JSON.parse(readFileSync('src/services/menuWebp.json','utf8'));
for (const path of new Set([...Object.values(photoMap), ...Object.values(optimized), ...Object.values(JSON.parse(readFileSync('src/services/menuThumbs.json','utf8'))), '/menu-photos/54981681a3125f4902f723de.webp'])) {
  const digest = createHash('sha256').update(readFileSync('dist' + path)).digest('hex');
  assert(path.startsWith('/menu-photos/' + digest.slice(0, 24) + '.'), 'Menu photo checksum mismatch');
}
const secrets = ['RAZORPAY_KEY_SECRET','RAZORPAY_WEBHOOK_SECRET','SUPABASE_SERVICE_ROLE_KEY'].map(k => process.env[k]).filter(Boolean);
for (const match of readFileSync('src/services/auth.ts','utf8').matchAll(/password:\s*'([^']+)'/g)) secrets.push(match[1]);
for (const f of files) {
  assert(/^dist\/(index\.html|_headers|logo\.(jpg|png|webp)|fssai-logo\.png|(?:assets|menu-photos)\/[\w.-]+\.(js|css|png|jpg|webp|avif|svg|woff2?))$/.test(f), 'Unexpected public file: ' + f);
  assert(statSync(f).size <= 25 * 1024 ** 2);
  const bytes = readFileSync(f);
  assert(!secrets.some(s => bytes.includes(s)), 'Private credential found in ' + f);
}
const js = files.filter(f => f.endsWith('.js')).map(f => readFileSync(f,'utf8')).join('');
for (const name of ['VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','VITE_RAZORPAY_KEY_ID']) {
  assert(process.env[name] && js.includes(process.env[name]), 'Check ' + name);
}
assert(!process.env.VITE_SUPABASE_ANON_KEY.startsWith('sb_secret_'));
if (process.env.VITE_SUPABASE_ANON_KEY.includes('.')) {
  assert.equal(JSON.parse(Buffer.from(process.env.VITE_SUPABASE_ANON_KEY.split('.')[1],'base64url')).role,'anon');
}
console.log('Pages checks passed:',files.length,'files,',Object.keys(optimized).length,'optimized menu photos.');
