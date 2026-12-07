// Run from this directory: node --test catalog.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const context=vm.createContext({URL,document:{querySelector(){return {}}}});
vm.runInContext(script.slice(0,script.indexOf('function render()')),context);
const valid=context.valid;
const base={authorized:true,category:'recambios',title:'TEST ONLY',seller:'TEST ONLY',source:'https://example.invalid/source',verifiedAt:new Date().toISOString(),affiliateUrl:'https://s.click.aliexpress.com/e/_SyntheticTest',price:1,currency:'EUR'};
test('catalog is empty before authorization',()=>assert.deepEqual(JSON.parse(fs.readFileSync(__dirname+'/catalog.json','utf8')),[]));
test('validator accepts structurally valid synthetic record',()=>assert.equal(Boolean(valid(base)),true));
for(const [name,patch] of Object.entries({unauthorized:{authorized:false},wrongCategory:{category:'ropa'},expired:{verifiedAt:new Date(Date.now()-90000000).toISOString()},future:{verifiedAt:new Date(Date.now()+90000000).toISOString()},wrongCurrency:{currency:'USD'},negativePrice:{price:-1},missingSeller:{seller:''},spoofedHost:{affiliateUrl:'https://aliexpress.com.example.invalid/test'},credentials:{affiliateUrl:'https://user@s.click.aliexpress.com/e/_SyntheticTest'},insecure:{affiliateUrl:'http://s.click.aliexpress.com/e/_SyntheticTest'},genericLink:{affiliateUrl:'https://aliexpress.com/test'},wrongPath:{affiliateUrl:'https://s.click.aliexpress.com/test'},nonstandardPort:{affiliateUrl:'https://s.click.aliexpress.com:8443/e/_SyntheticTest'},imageWithoutRights:{imageUrl:'https://example.invalid/image'}})){
test('reject '+name,()=>assert.equal(Boolean(valid({...base,...patch})),false));
}
