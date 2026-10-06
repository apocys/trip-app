import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createTripInterface} from '../public/trip-interface-ui.mjs';
import {tripInterfaceMessages} from '../public/trip-interface-i18n.mjs';

class Node {
 constructor(attributes={}){this.attributes={...attributes};this.label={textContent:''};this.focuses=0;}
 getAttribute(name){return this.attributes[name]??null;}
 setAttribute(name,value){this.attributes[name]=String(value);}
 removeAttribute(name){delete this.attributes[name];}
 closest(selector){return selector==='button[data-trip-interface-mode]'&&this.attributes['data-trip-interface-mode']?this:null;}
 querySelector(selector){return selector==='[data-trip-interface-label]'?this.label:null;}
 focus(options){this.focuses++;this.focusOptions=options;}
}
class Container {
 constructor(){this.listeners=new Map();this.nodes=[];this.html='';this.writes=0;}
 set innerHTML(value){this.html=value;this.writes++;this.nodes=[];for(const match of value.matchAll(/<(button|div)\b([^>]*)>/g)){const attrs={};for(const attr of match[2].matchAll(/([^\s=]+)(?:="([^"]*)")?/g))attrs[attr[1]]=attr[2]??'';this.nodes.push(new Node(attrs));}}
 get innerHTML(){return this.html;}
 querySelector(selector){const parsed=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(selector);return parsed?this.nodes.find(node=>Object.hasOwn(node.attributes,parsed[1])&&(parsed[2]===undefined||node.getAttribute(parsed[1])===parsed[2]))??null:null;}
 contains(node){return this.nodes.includes(node);}
 addEventListener(name,fn){this.listeners.set(name,fn);}
 removeEventListener(name){this.listeners.delete(name);}
 replaceChildren(){this.innerHTML='';}
 click(mode){const target=this.querySelector('[data-trip-interface-mode="'+mode+'"]');this.listeners.get('click')?.({target});}
}
function setup(t,{previous=null}={}){
 let language='en';const container=new Container(),root=new Node(previous===null?{}:{'data-trip-interface':previous}),changes=[],panels={form:{value:'unchanged',checked:true},timing:{open:true,innerHTML:'original clocks'},stay:{reservation:'confirmed',price:'100'}};
 const before=structuredClone(panels),controller=createTripInterface({container,root,getLanguage:()=>language,onChange:mode=>changes.push(mode)});t.after(()=>controller.destroy());
 return {container,root,controller,changes,panels,before,setLanguage:value=>{language=value;}};
}
test('default Easy is local presentation only and creates accessible native buttons',t=>{
 const h=setup(t);assert.equal(h.controller.getMode(),'easy');assert.equal(h.root.getAttribute('data-trip-interface'),'easy');assert.deepEqual(h.changes,[]);assert.deepEqual(h.panels,h.before);
 for(const mode of ['easy','customize']){const button=h.container.querySelector('[data-trip-interface-mode="'+mode+'"]');assert.equal(button.getAttribute('type'),'button');assert.equal(button.getAttribute('aria-pressed'),String(mode==='easy'));assert.ok(button.getAttribute('aria-label'));assert.ok(button.label.textContent);}
 assert.match(h.container.innerHTML,/role="group"/);assert.equal(h.container.listeners.has('keydown'),false,'Enter and Space are handled by native buttons');
});
test('mode toggles preserve existing form values, open details, DOM and button identities',t=>{
 const h=setup(t),button=h.container.querySelector('[data-trip-interface-mode="customize"]'),writes=h.container.writes;h.container.click('customize');assert.equal(h.controller.getMode(),'customize');assert.equal(h.root.getAttribute('data-trip-interface'),'customize');assert.equal(button.getAttribute('aria-pressed'),'true');assert.equal(h.container.querySelector('[data-trip-interface-mode="customize"]'),button);assert.equal(h.container.writes,writes);assert.deepEqual(h.panels,h.before);assert.deepEqual(h.changes,['customize']);
 h.controller.setMode('customize');h.controller.render();assert.deepEqual(h.changes,['customize']);h.container.click('easy');assert.deepEqual(h.changes,['customize','easy']);assert.deepEqual(h.panels,h.before);
});
test('only the actual advanced panels reveal Customize without moving focus',t=>{
 const h=setup(t),hidden=['trip-input-checks','trip-expenses','energy-planning','itinerary-comparison','live-planning','overnight-alternatives','overnight-journeys','real-stays','stay-comparison','contact-options'];
 for(const id of hidden){h.controller.setMode('easy');assert.equal(h.controller.reveal(id),true);assert.equal(h.controller.getMode(),'customize');assert.equal(h.container.querySelector('[data-trip-interface-mode="customize"]').focuses,0);}
 h.controller.setMode('easy');for(const id of ['trip-stops','trip-source-preparation','trip-schedule','meal-agenda','restaurant-search','meal-road-search','road-options','fuel-journeys','charging-journeys','breaks-view','unknown',null]){assert.equal(h.controller.reveal(id),false);assert.equal(h.controller.getMode(),'easy');}
});
test('language redraw preserves selected mode and focusable buttons without callbacks or tool mutations',t=>{
 const h=setup(t);h.controller.setMode('customize',{focus:true});const button=h.container.querySelector('[data-trip-interface-mode="customize"]');assert.equal(button.focuses,1);assert.deepEqual(button.focusOptions,{preventScroll:true});h.setLanguage('fr');h.controller.render();assert.equal(button.label.textContent,'Personnaliser');assert.equal(button.getAttribute('aria-pressed'),'true');assert.equal(h.controller.getMode(),'customize');assert.equal(h.root.getAttribute('data-trip-interface'),'customize');assert.equal(h.container.querySelector('[data-trip-interface-mode="customize"]'),button);assert.deepEqual(h.changes,['customize']);assert.deepEqual(h.panels,h.before);h.setLanguage('unknown');h.controller.render();assert.equal(button.label.textContent,'Customize');
});
test('invalid modes are atomic and repeated explicit mode can focus without callback',t=>{
 const h=setup(t),before=h.container.innerHTML;for(const mode of ['advanced','Easy','',null,{},1])assert.throws(()=>h.controller.setMode(mode),TypeError);assert.equal(h.controller.getMode(),'easy');assert.equal(h.root.getAttribute('data-trip-interface'),'easy');assert.equal(h.container.innerHTML,before);assert.deepEqual(h.changes,[]);h.controller.setMode('easy',{focus:true});assert.equal(h.container.querySelector('[data-trip-interface-mode="easy"]').focuses,1);assert.deepEqual(h.changes,[]);
});
test('destroy restores original root presentation and removes only owned controls and listeners',t=>{
 const h=setup(t,{previous:'previous-controller'});h.controller.setMode('customize');h.controller.destroy();assert.equal(h.root.getAttribute('data-trip-interface'),'previous-controller');assert.equal(h.container.innerHTML,'');assert.equal(h.container.listeners.size,0);h.controller.setMode('easy');h.controller.render();assert.equal(h.controller.reveal('energy-planning'),false);assert.equal(h.container.innerHTML,'');assert.equal(h.root.getAttribute('data-trip-interface'),'previous-controller');assert.deepEqual(h.panels,h.before);assert.deepEqual(h.changes,['customize']);
});
test('destroy removes absent-before mode attribute rather than installing a persisted default',t=>{const h=setup(t);h.controller.destroy();assert.equal(h.root.getAttribute('data-trip-interface'),null);});
test('clicks outside the owned controls cannot change presentation',t=>{const h=setup(t),target=new Node({'data-trip-interface-mode':'customize'});h.container.listeners.get('click')({target});assert.equal(h.controller.getMode(),'easy');assert.deepEqual(h.changes,[]);});
test('EN/FR labels expose matching keys',()=>assert.deepEqual(Object.keys(tripInterfaceMessages.en).sort(),Object.keys(tripInterfaceMessages.fr).sort()));
test('CSS hides only requested precise Easy panels and keeps simple tools and Explore available',async()=>{
 const css=await readFile(new URL('../public/trip-interface.css',import.meta.url),'utf8'),hiddenRule=css.match(/body\[data-planning-mode="precise"\]\[data-trip-interface="easy"\]\s*:is\(([^)]*)\)\s*\{([^}]*)\}/);assert.ok(hiddenRule);assert.match(hiddenRule[2],/display:\s*none\s*!important/);assert.deepEqual(hiddenRule[1].split(',').map(value=>value.trim()).sort(),['#trip-input-checks','#trip-expenses','#energy-planning','#itinerary-comparison','#live-planning','#overnight-alternatives','#overnight-journeys','#real-stays'].sort());assert.match(css,/min-height:\s*44px/);assert.match(css,/min-width:\s*44px/);assert.match(css,/prefers-reduced-motion:\s*reduce/);assert.match(css,/body\[data-planning-mode="sample"\]\s*#trip-interface\s*\{\s*display:\s*none/);
});
test('host mounts a single mode interface with trip steps outside the journey form',async()=>{
 const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');assert.equal([...html.matchAll(/id="trip-interface"/g)].length,1);assert.match(html,/<link rel="stylesheet" href="\/trip-interface.css">/);assert.match(html,/<div id="trip-flow-navigation"><div class="trip-mode-bar"><div id="trip-interface"><\/div><\/div><div id="trip-flow-steps"><\/div><\/div>/);assert.ok(html.indexOf('id="trip-interface"')<html.indexOf('id="journey-form"'));
});

test('compact precise header keeps heading accessible and mode/reset actions reachable after road selection',async()=>{
 const css=await readFile(new URL('../public/trip-interface.css',import.meta.url),'utf8');assert.match(css,/body\[data-planning-mode="precise"\] \.journey-panel \.panel-heading h1\s*\{[^}]*position:\s*absolute[^}]*clip:/);assert.match(css,/body\[data-planning-mode="precise"\] #trip-interface\s*\{[^}]*flex:\s*1/);assert.match(css,/body\[data-planning-mode="precise"\]\[data-route-ready="true"\]\[data-view="planner"\] \.journey-panel \.panel-heading\s*\{\s*display:\s*flex/);assert.match(css,/body\[data-planning-mode="precise"\] \.panel-heading #reset-form\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/);
});
