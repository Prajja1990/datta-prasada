import {test} from 'node:test';
import assert from 'node:assert/strict';
import {packingLines} from '../src/services/packingLines.ts';
const cart = (id, quantity) => ({menuItem:{id, name:id, parcelCharge:10}, quantity});
const rates = ['juice','idli3','rice','combo','butter','add-on'].map((id,i)=>({id,parcel_charge:[8,10,10,15,0,5][i],packaging_type:'Pack'}));
test('two bottles, three-idli pack and rice use current rates, not basket values',()=>{
  const lines=packingLines([cart('juice',2),cart('idli3',1),cart('rice',1)], rates);
  assert.deepEqual(lines.map(l=>l.amount),[1600,1000,1000]);
});
test('combos are charged once per pack, free extras and paid add-ons stay separate',()=>{
  assert.deepEqual(packingLines([cart('combo',2),cart('butter',2),cart('add-on',1)],rates).map(l=>l.amount),[3000,0,500]);
});
test('missing prices block checkout and fractional charges use paise',()=>{
  assert.throws(()=>packingLines([cart('unknown',1)], rates));
  assert.equal(packingLines([cart('juice',3)],[{...rates[0],parcel_charge:7.35}])[0].amount,2205);
});
