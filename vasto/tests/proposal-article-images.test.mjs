import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {proposalArticleImage,withProposalArticleImages} from '../lib/admin/proposal-article-images.mjs';
test('quote lines use the catalogue photo of the exact requested component',()=>{
 const cases=[['3.23','Bastidor Picking Galvanizado 2000×500mm','/orcamento/galvanizado.png'],['3.7','Viga Z60 c/ 2500mm suporta 350Kg par de Vigas','/orcamento/i32.jpg'],['3.153','Prat. Madeira. Aglom. 2500x500x19mm (CxPxA)','/orcamento/tampo madeira.png'],['3.130','Reforço central c/ 500mm (AxP)','/orcamento/reforco central.png']];
 for(const [reference,name,image] of cases){assert.equal(proposalArticleImage({reference,name}),image);assert.ok(existsSync(fileURLToPath(new URL('../public'+image,import.meta.url))));}
});
test('missing photos and custom descriptions do not receive an unrelated illustration',()=>{
 assert.equal(proposalArticleImage({reference:'3.273',name:'Freio de segurança Picking'}),null);
 assert.equal(proposalArticleImage({reference:'3.23',name:'Artigo personalizado'}),null);
 assert.equal(proposalArticleImage({reference:'0.1',name:'Portes de envio'}),null);
});
test('existing proposals can resolve photos without rewriting their stored amounts or snapshot',()=>{
 const quote={total:100,articles:[{reference:'old',name:'Reforço central c/ 500mm (AxP)',quantity:10,net:31.64}]};
 const result=withProposalArticleImages(quote);
 assert.equal(result.articles[0].image,'/orcamento/reforco central.png');assert.equal(result.articles[0].net,31.64);assert.equal(result.total,100);assert.equal(quote.articles[0].image,undefined);
});
