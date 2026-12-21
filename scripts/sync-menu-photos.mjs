// Copy public menu photos to the static hosting origin before deployment.
import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const { VITE_SUPABASE_URL: url, VITE_SUPABASE_ANON_KEY: key } = process.env;
const db = createClient(url, key);
const { data, error } = await db.from('menu_items').select('image_url');
if (error) throw error;
const urls = [...new Set(data.map(row => row.image_url).filter(src =>
  src === 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=800&auto=format&fit=crop&q=80' ||
  (src?.startsWith(new URL('/storage/v1/object/public/menu-photos/', url).href)
  && /\.(png|webp|jpe?g)$/i.test(src))))].sort();
const manifest = {};
await mkdir('public/menu-photos', { recursive: true });
for (const src of urls) {
  const response = await fetch(src, { redirect: 'error' });
  const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif' }[response.headers.get('content-type')?.split(';')[0]];
  if (!response.ok || !ext)
    throw new Error('Could not sync menu photo: ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  const hash = createHash('sha256').update(bytes).digest('hex').slice(0, 24);
  const path = '/menu-photos/' + hash + '.' + ext;
  await writeFile('public' + path, bytes);
  manifest[src] = path;
}
await writeFile('src/services/menuPhotos.json', JSON.stringify(manifest, null, 2) + '\n');
console.log('Synced', urls.length, 'photo URLs.');
