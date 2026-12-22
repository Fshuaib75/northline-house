import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import NLPastOrders from '../../orders/past-orders.js';

const read = path => fs.readFileSync(new URL('../../'+path, import.meta.url),'utf8');
const orders = read('orders/index.html');
const shop = read('shop/index.html');

test('Orders reads legacy and city-only messages identically', () => {
  const ctx = vm.createContext({NLPastOrders, DATA:{agents:[]}, CAT:new Map(), PRICES:{}, today:()=> '2026-12-22'});
  vm.runInContext(orders.slice(orders.indexOf('const money='),orders.indexOf('let PARSED=')),ctx);
  const message = details => `NORTHLINE ORDER (shop)
Agent: DIRECT
Customer: Test
${details}
1. Boston · Khaki · size 42 · x2 · ₦88,000 [SIV-BOSTON-KHK-M]
Total: ₦88,000 (2 items)
Seen: delivery up to 14 days · bank transfer · no size exchanges`;
  const [old,city] = ctx.parseOrders(message('Phone: 000\nDelivery: Test Road, Abuja')+'\n'+
    message('City: Abuja').replace(' · x2',' · Foot length: 26.5 cm · x2'));
  assert.deepEqual(city.items,old.items);
  assert.equal(city.channel,old.channel);
  assert.equal(city.problems.length,0);
  assert.equal(city.items[0].ref,'SIV-BOSTON-KHK-M');
  assert.equal(city.items[0].price,44000);
  assert.equal(city.items[0].size,'42');
});

test('intercept WhatsApp and copy, including legacy rows and failed stock checks', async()=>{
  const fields={}, events=[], sent=[];
  const $=id=>fields[id]??={value:'',addEventListener(type,handler){this[type]=handler}};
  const shoe={ref:'SIV-BOSTON-KHK-M',model:'Boston',colour:'Khaki',size:'42',price:44000,qty:1};
  let ready=false,checks=0;
  const ctx=vm.createContext({
    $, cart:[shoe,{...shoe,foot:'26.5'}], PRICE_READY:true,
    REF:{code:'TEST'}, WA:'000', N:v=>'₦'+v.toLocaleString('en-NG'),
    location:{set href(url){sent.push(new URL(url).searchParams.get('text'))}},
    currentCart:async()=>{checks++;return ready}, track:name=>events.push(name),
    copy:text=>sent.push(text)
  });
  vm.runInContext(shop.slice(shop.indexOf('function orderText('),shop.indexOf('// who referred')),ctx);
  const click=()=>$('send').click({preventDefault(){}});
  $('cCity').value='Abuja';
  await click();
  assert.match($('err').textContent,/name/);
  $('cName').value='Test';
  $('cCity').value=' ';
  await click();
  assert.match($('err').textContent,/city/);
  $('cCity').value=' Abuja ';
  await click();
  await $('copyOrder').onclick();
  assert.equal(sent.length,0);
  assert.equal(checks,2);
  ready=true;
  await click();
  await $('copyOrder').onclick();
  assert.equal(checks,4);
  assert.deepEqual(events,['order/sent']);
  assert.equal(sent[0],sent[1]);
  assert.equal(sent[0],`NORTHLINE ORDER (shop)
Agent: TEST
Customer: Test
City: Abuja
1. Boston · Khaki · size 42 · x1 · ₦44,000 [SIV-BOSTON-KHK-M]
2. Boston · Khaki · size 42 · Foot length: 26.5 cm · x1 · ₦44,000 [SIV-BOSTON-KHK-M]
Total: ₦88,000 (2 items)
Delivery from Abuja: paid on delivery
Seen: delivery up to 14 days · bank transfer · no size exchanges`);
});
