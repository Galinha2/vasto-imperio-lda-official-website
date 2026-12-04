import test from 'node:test';
import assert from 'node:assert/strict';
import {applyBaseDiscount, lineNet, lineDiscount} from '../lib/quote-discounts.mjs';

test('changing base replaces imported line rates and later overrides never stack', () => {
 const original=[{produto:'Viga',preco:100,unidades:1,total:100,discountPercent:15},{produto:'Bastidor',preco:100,unidades:1,total:100,discountPercent:0},{produto:'Portes',preco:10,unidades:1,total:10,isPortes:true}];
 const lines=applyBaseDiscount(original);
 assert.deepEqual(lines.map(line=>lineNet(line,10)),[90,90,10]);
 const edited=[{...lines[0],discountPercent:28},{...lines[1],discountPercent:0},lines[2]];
 assert.deepEqual(edited.map(line=>lineNet(line,10)),[72,100,10]);
 assert.deepEqual(applyBaseDiscount(edited).map(line=>lineNet(line,20)),[80,80,10]);
 assert.equal(original[0].discountPercent,15);
});
import {validateQuoteLines} from '../lib/admin/editable-quote.mjs';
test('mixed rack, picking and light discounts survive JSON and validate against net totals',()=>{
 const lines=[25,15,10].map((discountPercent,i)=>({produto:['Racks','Picking','Ligeiras'][i],preco:100,unidades:2,total:200,discountPercent}));
 assert.equal(lines.reduce((sum,line)=>sum+lineNet(line,50),0),500);
 assert.ok(validateQuoteLines(JSON.parse(JSON.stringify(lines)),500,50));
 assert.equal(validateQuoteLines(lines,300,50),false);
 assert.equal(validateQuoteLines([{...lines[0],discountPercent:101}],-2,0),false);
 assert.equal(validateQuoteLines([{...lines[0],discountPercent:'25'}],150,0),false);
});
test('legacy default, explicit zero, empty override and transport',()=>{
 const line={produto:'Viga',preco:100,unidades:1,total:100};
 assert.equal(lineNet(line,15),85);
 assert.equal(lineNet({...line,discountPercent:0},15),100);
 assert.equal(lineNet({...line,discountPercent:null},15),85);
 assert.equal(lineDiscount({...line,isPortes:true,discountPercent:80},50),0);
 assert.ok(validateQuoteLines([line,{...line,isPortes:true,discountPercent:80}],185,15));
});

test('merging mixed discounts preserves net prices without applying discounts twice',async()=>{
 const {combinedQuoteLines}=await import('../lib/admin/merge-quotes.mjs');
 const source=[25,15,10].map((discountPercent,i)=>({produto:['Racks','Picking','Ligeiras'][i],preco:100,unidades:2,total:200,discountPercent}));
 const merged=combinedQuoteLines([{lines:source,discount:50}]);
 assert.equal(merged.reduce((sum,line)=>sum+lineNet(line,0),0),500);
 assert.ok(validateQuoteLines(merged,500,0));
});
