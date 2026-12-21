import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { vault } from './vault.mjs';
import { saveSnapshot } from './snapshot.mjs';

test('300 orders per day for 31 days, rollover, extraction and corruption', () => {
  const root = mkdtempSync(join(tmpdir(), 'datta-test-'));
  const local = join(root, 'local');
  const key = randomBytes(32);
  const disk = vault(local, key);
  const tables = { 'public.orders': [], 'public.payments': [] };
  for (let d = 1; d <= 31; d++) {
    const bucket = '2026-12-' + String(d).padStart(2, '0');
    for (const [table, parts] of Object.entries(tables)) {
      const rows = Array.from({length:300}, (_,i) => JSON.stringify({id: bucket + '-' + i, table, name:'ಇಡ್ಲಿ'}));
      parts.push({ bucket, count: rows.length, id: disk.store(Buffer.from(rows.join('\n'))) });
    }
  }
  const photo = disk.store(Buffer.from('photo'));
  const save = day => saveSnapshot({local,key,log:()=>{},manifest:{
    day, at:new Date(day), tables, files:[{id:photo,name:'idli.png'}]
  }});
  save('2026-12-31');
  save('2027-01-01');
  save('2027-01-02');
  assert.equal(readdirSync(join(local,'monthly')).length,1);
  assert.equal(readdirSync(join(local,'objects')).length,63);
  const archive = 'monthly/2026-12.enc';
  const out = join(root,'restore');
  disk.verify(archive,out);
  for (const table of Object.keys(tables)) {
    const rows = readFileSync(join(out,table+'.jsonl'),'utf8').trim().split('\n').map(row=>JSON.parse(row));
    assert.equal(rows.length,9300);
    assert.equal(rows[0].name,'ಇಡ್ಲಿ');
  }
  assert.equal(readFileSync(join(out,photo+'.bin'),'utf8'),'photo');
  assert.throws(()=>vault(local,randomBytes(32)).verify(archive));
  writeFileSync(join(local,'objects',photo+'.dat'),'broken');
  assert.throws(()=>disk.verify(archive));
});
