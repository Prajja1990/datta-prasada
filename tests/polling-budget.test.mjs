import { test } from 'node:test';
import assert from 'node:assert/strict';

// Planning model, not vendor metering. All sizes include a response overhead allowance.
// Menu assumes the two embedded images have been migrated. Photo files use Cloudflare.
function simulate({orders=300, browsers=300, staff=2, minutes=10, prep=5, days=31}={}) {
  let bytes=0, requests=0;
  function add(count, responseBytes) { requests+=count; bytes+=count*responseBytes; }
  const hours=12;
  add(staff*hours*3600/5,900); // mostly empty deltas
  add(staff*hours*4,40000); // allow a full day of tickets for each reconciliation
  add(staff*orders*6*2,900); // state changes plus overlap
  add(browsers*2*5,4200); // two menu/profile loads, 21 KB each
  add(browsers,900); // rating
  add(orders*Math.ceil(minutes*60/120),4500); // tracking profile
  add(orders*(Math.ceil(prep*60/4)+Math.ceil((minutes-prep)*60/15)),900);
  add(orders*6,1700); // initial tracking and five changes
  add(orders*23,1600); // checkout, staff mutations and follow-up reads
  const gb=bytes*days/1e9;
  return { requestsPerDay:requests, gbPerMonth:gb, withReserve:gb+0.5 };
}
test('monthly transfer model at 300 daily orders with 0.5 GB overhead reserve',()=>{
  const normal=simulate(), heavy=simulate({browsers:1200,staff:4,minutes:20,prep:12});
  console.log({normal,heavy});
  assert.ok(normal.withReserve<3.5);
  assert.ok(heavy.withReserve>5);
});
