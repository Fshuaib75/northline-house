import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const shop=fs.readFileSync(new URL('../../shop/index.html',import.meta.url),'utf8');
const ctx=vm.createContext({
  soldOut:i=>i.out, needsConfirmation:i=>i.stale, oneSize:i=>i.one,
  N:n=>'₦'+n.toLocaleString('en-NG')
});
vm.runInContext(shop.slice(shop.indexOf('function purchaseLabel('),shop.indexOf('function updatePurchase(')),ctx);
const label=(props={},size=null,qty=1,phone=true)=>ctx.purchaseLabel({price:44000,...props},size,qty,phone);

test('phone label follows size and quantity',()=>{
  assert.equal(label(),'Choose your size');
  assert.equal(label({},'42'),'Add size 42 · ₦44,000');
  assert.equal(label({},'42',2),'Add size 42 · ₦88,000');
  assert.equal(label({},'12-18m'),'Add size 12-18m · ₦44,000');
  assert.equal(label({one:true},'One size',2),'Add to bag · ₦88,000');
});
test('stock takes precedence and desktop keeps its original action',()=>{
  for(const phone of [true,false]){
    assert.equal(label({out:true,stale:true},null,1,phone),'Sold out');
    assert.equal(label({stale:true},null,1,phone),'Confirm availability');
    assert.equal(label({stale:true,one:true},'One size',1,phone),'Confirm availability');
  }
  assert.equal(label({},'42',2,false),'Add to bag');
});
