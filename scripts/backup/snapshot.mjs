import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { vault } from './vault.mjs';

export function saveSnapshot({ manifest, local, key, log }) {
  const disk = vault(local, key);
  const daily = 'daily/' + manifest.day + '-' + manifest.at.getTime() + '-' + randomUUID() + '.enc';
  const bytes = Buffer.from(JSON.stringify(manifest));
  disk.put(daily, bytes);
  disk.verify(daily);
  log('Local verified ' + daily + ' database bytes ' + manifest.bytes);
  if (Number(manifest.bytes) >= 300000000) log('WARNING: review database storage and archive retention now');
  // Use the first verified snapshot AFTER month end to include late transactions.
  const months = new Map();
  const files = readdirSync(join(local, 'daily')).filter(f => f.endsWith('.enc')).sort();
  for (const part of manifest.tables['public.orders']) {
    const month = part.bucket.slice(0,7);
    if (/^\d{4}-\d{2}$/.test(month) && month < manifest.day.slice(0,7)) {
      months.set(month, files.find(f => f.slice(0,7) > month));
    }
  }
  for (const file of files) {
    const month = file.slice(0,7);
    if (month < manifest.day.slice(0,7)) months.set(month, files.find(f => f.slice(0,7) > month));
  }
  for (const [month, file] of months) {
    const archive = 'monthly/' + month + '.enc';
    if (!existsSync(join(local, archive))) {
      disk.verify('daily/' + file);
      disk.put(archive, disk.read('daily/' + file));
      disk.verify(archive);
    }
  }
  for (const month of months.keys()) disk.verify('monthly/' + month + '.enc');
  log('Verified local monthly archives ' + months.size);
  return daily;
}
