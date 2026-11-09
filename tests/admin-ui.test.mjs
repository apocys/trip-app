import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {adminMetric,adminPortal} from '../public/admin.mjs';

test('owner indicators distinguish unavailable measures from a measured zero',()=>{
 for(const value of [null,undefined,NaN,Infinity,-1,'0'])assert.equal(adminMetric(value,'en'),'Not measured');
 assert.equal(adminMetric(0,'en'),'0');assert.equal(adminMetric(12.25,'en'),'12.3');assert.equal(adminMetric(undefined,'fr'),'Non mesuré');
});
test('provider links cannot inject scripts, credentials, fragments or query data',()=>{
 assert.equal(adminPortal('https://console.example.test/keys/'),'https://console.example.test/keys/');
 for(const value of ['javascript:alert(1)','//example.test/','http://example.test/','https://user:password@example.test/','https://example.test/?key=private','https://example.test/#private',null,'bad'])assert.equal(adminPortal(value),null);
});
test('owner bundle is isolated from traveller controllers and persistent browser storage',async()=>{
 const [script,document,worker]=await Promise.all(['public/admin.mjs','public/admin.html','public/sw.js'].map(file=>readFile(new URL('../'+file,import.meta.url),'utf8')));
 assert.doesNotMatch(script,/\b(?:localStorage|sessionStorage)\b|console\.(?:log|error)|navigator\.serviceWorker|\/api\/hotels|\/api\/route/);
 assert.doesNotMatch(document,/app\.js|styles\.css|manifest\.webmanifest|http-equiv/i);
 assert.match(document,/type="password"/);assert.match(document,/noindex, nofollow/);
 const shell=JSON.parse(worker.match(/const SHELL = (\[.*?\]);/)[1]);assert.equal(shell.some(file=>/^\/admin(?:\.|\/|$)/.test(file)),false);
});
