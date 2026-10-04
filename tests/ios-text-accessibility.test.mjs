import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const source=readFileSync(new URL('../native/ios/Miloroute/TripWebView.swift',import.meta.url),'utf8');
const script=source.match(/static let textSizeScript = """\n([\s\S]*?)\n        """/)?.[1];
assert.ok(script);
function apply({percentage=200,origin='https://trip.test/',actualOrigin='https://trip.test',mainFrame=true,root=true}={}) {
 const style=new Map(),window={location:{origin:actualOrigin}};window.top=mainFrame?window:{};
 const context={window,origin,percentage,URL,document:{documentElement:root?{style:{setProperty:(name,value,priority)=>style.set(name,{value,priority})}}:null}};
 const run=vm.runInNewContext(`(function(){${script}\n})()`,context);return {run,style,context};
}
test('iOS Dynamic Type applies one absolute text scale and restores the default without compounding',()=>{
 const h=apply();assert.equal(h.run,true);
 assert.deepEqual(h.style.get('-webkit-text-size-adjust'),{value:'200%',priority:'important'});
 h.context.percentage=300;vm.runInNewContext(`(function(){${script}\n})()`,h.context);
 assert.equal(h.style.get('text-size-adjust').value,'300%');
 h.context.percentage=100;vm.runInNewContext(`(function(){${script}\n})()`,h.context);
 assert.equal(h.style.get('-webkit-text-size-adjust').value,'100%');
 assert.equal(h.style.size,2);
});
test('iOS text adjustment rejects changed origins, subframes, missing document and invalid native values',()=>{
 for(const options of [{actualOrigin:'https://foreign.test'},{actualOrigin:'https://trip.test:444'},{mainFrame:false},{root:false},{percentage:Infinity},{percentage:NaN},{percentage:0},{percentage:-1}]) {
  const h=apply(options);assert.equal(h.run,false);assert.equal(h.style.size,0);
 }
});
