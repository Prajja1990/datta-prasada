import { hash } from './vault.mjs';

export const names = ['orders','payments','order_items','order_feedback','order_status_history'];

// Recover original JSON lines without reserializing amounts, timestamps or JSON fields.
export function recover(disk, file, month, ref) {
  const snapshot = JSON.parse(disk.read(file));
  if (snapshot.ref !== ref || snapshot.version !== 1) throw Error('Wrong backup project or version');
  const orders = new Set();
  const hashes = [];
  for (const name of names) {
    for (const part of snapshot.tables['public.' + name]) {
      const lines = disk.get(part.id).toString().split('\n');
      if (lines.length !== part.count) throw Error('Incomplete recovery');
      for (const line of lines) {
        const row = JSON.parse(line);
        if (name === 'orders') {
          const period = new Date(Date.parse(row.created_at) + 330 * 60000).toISOString().slice(0,7);
          if (period !== month || row.order_status !== 'COMPLETED' || row.payment_status !== 'PAID') continue;
          if (!row.id || orders.has(row.id)) throw Error('Invalid order ID');
          orders.add(row.id);
        } else if (!orders.has(row.order_id)) continue;
        hashes.push(hash(name + ':' + line));
      }
    }
  }
  if (!orders.size) throw Error('No qualifying orders recovered');
  return hash(hashes.sort().join(''));
}
