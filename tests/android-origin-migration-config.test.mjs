import test from 'node:test';import assert from 'node:assert/strict';import {fileURLToPath} from 'node:url';
import {migrationOrigins,migrationModuleFiles,RELEASED_ORIGINS} from '../native/android/scripts/migration-config.mjs';
test('only exact previously released origins can become migration sources; never ordinary native trust',()=>{
 assert.deepEqual(migrationOrigins([RELEASED_ORIGINS[0]],'https://trips.example.test'),[RELEASED_ORIGINS[0]]);
 for(const list of [['https://evil.example'],[RELEASED_ORIGINS[0]+'/'],['http://vcr-doug-wiki-rentals.trycloudflare.com'],[RELEASED_ORIGINS[0],RELEASED_ORIGINS[0]]])assert.throws(()=>migrationOrigins(list,'https://trips.example.test'));
 assert.throws(()=>migrationOrigins([RELEASED_ORIGINS[0]],RELEASED_ORIGINS[0]));assert.throws(()=>migrationOrigins([RELEASED_ORIGINS[0]],''));
});
test('offline recovery schema graph includes existing validators and never the app entry point',()=>{
 const graph=migrationModuleFiles(fileURLToPath(new URL('../',import.meta.url)));assert.ok(graph.includes('public/route-drafts.mjs'));assert.ok(graph.includes('public/traveller-profiles.mjs'));assert.ok(graph.includes('public/personal-stops.mjs'));assert.ok(!graph.includes('public/app.js'));assert.ok(graph.length<100);
});

test('bundle recovery declarations permit only exact required packaged schema files',async()=>{
 const {validateEntries}=await import('../native/android/scripts/bundle.mjs');
 const entries=new Map(['manifest/AndroidManifest.xml','resources.pb','dex/classes.dex','assets/bridge.js','assets/recovery/index.html'].map(name=>[name,Buffer.from('package')]));
 assert.throws(()=>validateEntries(entries,'module'),/Unexpected/);validateEntries(entries,'module',['assets/recovery/index.html']);
 assert.throws(()=>validateEntries(entries,'module',['assets/recovery/modules/public/missing.mjs']),/Missing/);
 assert.throws(()=>validateEntries(entries,'module',['assets/recovery/../escape.js']),/Unexpected/);
});
test('actual native source provenance includes only the declared recovery HTML asset',async()=>{
 const {nativeSourceRecords}=await import('../native/android/scripts/bundle.mjs');const rows=nativeSourceRecords(fileURLToPath(new URL('../native/android/app/src/main/',import.meta.url)));
 assert.ok(rows.some(row=>row.path==='assets/recovery/index.html'&&/^[a-f0-9]{64}$/.test(row.sha256)));
});
