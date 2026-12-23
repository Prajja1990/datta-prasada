import { test } from 'node:test';
import assert from 'node:assert/strict';
import { kitchenLine } from '../src/pages/kitchen/kitchenLine.ts';

test('Heritage Special lists each dish while keeping sides and parentheses intact', () => {
  const names = ['Kaayi Idli with Ghee + Mint chutney', 'Habbe Vade with Ghee + Mint chutney', 'Ginnu (Colostrum Milk Pudding)'];
  const name = 'Heritage Special (' + names.map(n => '1 × ' + n).join(' + ') + ')';
  const line = kitchenLine({ name, quantity: 1 }, 'en');
  assert.equal(line.title, 'Heritage Special');
  assert.deepEqual(line.dishes, names.map(name => ({ name, quantity: 1 })));
});

test('totals use the ordered quantity and Kannada titles retain the saved contents', () => {
  const line = kitchenLine({name:'Combo (2 × Idli + 1 × Vade)', nameKn:'ಕಾಂಬೊ', quantity:3}, 'kn');
  assert.equal(line.title,'ಕಾಂಬೊ');
  assert.deepEqual(line.dishes.map(d => d.quantity),[6,3]);
});

test('regular dishes remain a single row', () => {
  const name = 'Ginnu (Colostrum Milk Pudding)';
  assert.deepEqual(kitchenLine({ name, quantity:2 }, 'en'), { title:name, dishes:[] });
});
