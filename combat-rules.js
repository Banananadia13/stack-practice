// Small pure combat planner, shared by the app and regression checks.
(function(root){
function alive(state,i){const p=state.players[i],d=state.commanderDamage?.[i]||{};return !!p&&p.life>0&&p.poison<10&&(i===0||!Object.values(d).some(n=>n>=21))}
function keyword(c,k){return new RegExp('\\b'+k+'\\b','i').test(c.keywords||'')}
function canAttack(c,turn){return !c.removed&&!c.tapped&&!c.cannotAttack&&!keyword(c,'defender')&&!/\b(?:cannot|can’t|can't) attack\b/i.test(c.abilityText||'')&&(c.born<turn||c.combatReadyRound===turn||keyword(c,'haste'))}
function plan(state,creatures,op){if(!alive(state,op))return[];const targets=state.players.map((_,i)=>i).filter(i=>i!==op&&alive(state,i));if(!targets.length)return[];return creatures.filter(c=>c.op===op&&(c.goaded||!c.blockerOnly)&&canAttack(c,state.turn)).map(c=>{const other=targets.filter(i=>i!==0);const defender=c.goaded&&other.length?other[0]:targets.includes(0)?0:targets[0];return{cid:c.cid,op,defender,taps:!keyword(c,'vigilance'),goaded:!!c.goaded}})}
const api={alive,keyword,canAttack,plan};if(typeof module==='object')module.exports=api;else root.StackCombat=api;
})(globalThis);
