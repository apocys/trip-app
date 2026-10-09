// Original vector props, deliberately separate from the supplied character artwork.
// No value, rating, supplier result or charging progress is encoded by these props.
const drawings=Object.freeze({
 route:'<path fill="#fcfaf3" d="m4 10 17-6 20 6 19-6v43l-19 6-20-6-17 6Z"/><path d="M21 4v43m20-37v43"/><path class="milo-route-trace" stroke="#b07950" stroke-dasharray="3 4" d="m12 34 11-12 13 13 14-13"/><circle cx="50" cy="22" r="3" fill="#b07950"/>',
 food:'<path fill="#fff6e5" d="M10 5h42v45H10z"/><path d="M17 5v45M25 15h19m-19 7h15m-15 8h19m-19 7h12"/><path class="milo-menu-mark" stroke="#b07950" d="m36 43 3 3 7-8"/>',
 stay:'<path d="M24 12V6h16v6"/><rect x="10" y="12" width="44" height="35" rx="6" fill="#f0edfa"/><path d="M21 12v35m22-35v35M19 50h2m22 0h2"/><path stroke="#9a829f" d="M28 25h8v9h-8Z"/>',
 fuel:'<path fill="#fbefe6" d="M7 44a25 25 0 1 1 50 0Z"/><path d="m15 30 4 2m3-15 2 4m15-4-2 4m12 9-4 2"/><g class="milo-gauge-needle"><path stroke="#ae7955" d="m32 38-8-14"/><circle cx="32" cy="38" r="3" fill="#ae7955"/></g>',
 charging:'<path d="M34 36v7a9 9 0 0 1-18 0v-3"/><g class="milo-plug"><path d="M28 5v11m13-11v11"/><path fill="#e9f2df" d="M23 16h23v9a11.5 11.5 0 0 1-23 0Z"/><path stroke="#73945b" d="m35 19-5 7h7l-4 6"/></g>',
 rest:'<path class="milo-steam" d="M20 13c-6-5 5-6 0-11m12 11c-6-5 5-6 0-11"/><path fill="#f4ede0" d="M12 19h32v18a11 11 0 0 1-11 11H23a11 11 0 0 1-11-11Z"/><path d="M44 22h5a8 8 0 0 1 0 16h-5M7 52h44"/>'
});
/** Decorative context only. Nearby labelled controls and status text carry the meaning. */
export function miloScene(context='route',size=48){
 const key=Object.hasOwn(drawings,context)?context:'route';
 const pixels=[40,44,48,52,56,64,154].includes(size)?size:48;
 return `<span class="milo-scene" data-milo-context="${key}" data-milo-size="${pixels}" aria-hidden="true"><img data-milo src="/assets/mascot/idle.png" alt="" width="${pixels}" height="${pixels}"><span class="milo-prop"><svg viewBox="0 0 64 58" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${drawings[key]}</svg></span></span>`;
}
/** Upgrade the one static search scene with the same source-owned map prop. */
export function hydrateMiloScenes(root=document){
 for(const scene of root.querySelectorAll('.milo-scene[data-milo-context="route"]')){
  const prop=scene.querySelector('.milo-prop');if(prop)prop.innerHTML=`<svg viewBox="0 0 64 58" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${drawings.route}</svg>`;
 }
}
