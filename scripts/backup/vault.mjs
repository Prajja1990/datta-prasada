import { createHash, createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { gzipSync, gunzipSync } from 'node:zlib';
import { readFileSync, existsSync, mkdirSync, writeFileSync, renameSync, appendFileSync } from 'node:fs';
import { join, dirname } from 'node:path';

export const hash = bytes => createHash('sha256').update(bytes).digest('hex');
export function vault(root, key) {
  if (key.length !== 32) throw Error('Missing encryption key');
  function read(file) { return readWithOriginalName(join(root, file), file); }
  function readWithOriginalName(path, file) {
    const data = readFileSync(path);
    const cipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
    cipher.setAAD(Buffer.from(file));
    cipher.setAuthTag(data.subarray(12, 28));
    return gunzipSync(Buffer.concat([cipher.update(data.subarray(28)), cipher.final()]));
  }
  function put(file, bytes) {
    const path = join(root, file);
    if (!existsSync(path)) {
      mkdirSync(dirname(path), { recursive: true });
      const iv = randomBytes(12);
      const cipher = createCipheriv('aes-256-gcm', key, iv);
      cipher.setAAD(Buffer.from(file));
      const encrypted = Buffer.concat([cipher.update(gzipSync(bytes)), cipher.final()]);
      const tmp = path + '.' + randomUUID() + '.part';
      writeFileSync(tmp, Buffer.concat([iv, cipher.getAuthTag(), encrypted]), { flag: 'wx', flush: true });
      if (!bytes.equals(readWithOriginalName(tmp, file))) throw Error('Write verification failed');
      renameSync(tmp, path);
    }
    if (!bytes.equals(read(file))) throw Error('Backup content mismatch');
  }
  function block(id) {
    if (!/^[0-9a-f]{64}$/.test(id)) throw Error('Invalid block');
    return 'objects/' + id + '.dat';
  }
  function get(id) {
    const bytes = read(block(id));
    if (hash(bytes) !== id) throw Error('Checksum mismatch');
    return bytes;
  }
  function store(bytes) {
    const id = hash(bytes);
    put(block(id), bytes);
    return id;
  }
  function verify(file, output) {
    if (!/^(daily|monthly)\/[\w.-]+\.enc$/.test(file)) throw Error('Invalid snapshot name');
    const manifest = JSON.parse(read(file));
    if (output) mkdirSync(output);
    for (const [name, parts] of Object.entries(manifest.tables)) {
      if (!/^[a-z_][a-z_0-9]*\.[a-z_][a-z_0-9]*$/.test(name)) throw Error('Invalid table name');
      const target = output && join(output, name + '.jsonl');
      if (target) writeFileSync(target, '', { flag: 'wx' });
      for (const part of parts) {
        const rows = get(part.id).toString();
        if (rows.split('\n').length !== part.count) throw Error('Row count mismatch');
        if (target) appendFileSync(target, rows + '\n');
      }
    }
    for (const photo of manifest.files) {
      const bytes = get(photo.id);
      if (output) writeFileSync(join(output, photo.id + '.bin'), bytes);
    }
    if (output) writeFileSync(join(output, 'manifest.json'), JSON.stringify(manifest, null, 2));
    return manifest;
  }
  return { put, read, store, get, verify, has: id => existsSync(join(root, block(id))) };
}
