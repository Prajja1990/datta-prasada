import sharp from 'sharp';
import { createHash } from 'node:crypto';
import { readdir, writeFile } from 'node:fs/promises';

const dir = 'public/menu-photos/';
const map = {};
const thumbnails = {};
for (const name of (await readdir(dir)).sort()) {
  if (!/\.(jpg|png|jpeg)$/i.test(name)) continue;
  const bytes = await sharp(dir + name).rotate().resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true }).webp({ quality: 78 }).toBuffer();
  const file = createHash('sha256').update(bytes).digest('hex').slice(0, 24) + '.webp';
  await writeFile(dir + file, bytes);
  map['/menu-photos/' + name] = '/menu-photos/' + file;
  const thumb = await sharp(dir + name).rotate().resize(288, 288, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 76 }).toBuffer();
  const small = createHash('sha256').update(thumb).digest('hex').slice(0, 24) + '.webp';
  await writeFile(dir + small, thumb);
  thumbnails['/menu-photos/' + file] = '/menu-photos/' + small;
}
await writeFile('src/services/menuWebp.json', JSON.stringify(map, null, 2) + '\n');

await writeFile('src/services/menuThumbs.json', JSON.stringify(thumbnails, null, 2) + '\n');
