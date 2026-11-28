// Cheap development creatures remain untapped blockers in the abstract table.
const smallCreatures=[
['Llanowar Elves',1,1,1,'T: add G.'],
['Elvish Mystic',1,1,1,'T: add G.'],
['Fyndhorn Elves',1,1,1,'T: add G.'],
['Birds of Paradise',0,1,1,'Flying. T: add one mana of any color.'],
['Arbor Elf',1,1,1,'T: untap target Forest.'],
['Avacyn’s Pilgrim',1,1,1,'T: add W.'],
['Boreal Druid',1,1,1,'T: add C.'],
['Noble Hierarch',0,1,1,'Exalted. T: add G, W or U.'],
['Ignoble Hierarch',0,1,1,'Exalted. T: add B, R or G.'],
['Wall of Roots',0,5,2,'Defender. Put a −0/−1 counter on this creature: add G; activate only once each turn. Counters are manual.']
].map(([name,power,toughness,mv,keywords])=>({name,power,toughness,mv,keywords,blockerOnly:true}));
state.cfg.blockers??=true;
const blockerOption=document.createElement('div');blockerOption.innerHTML='<label><input id="enableBlockers" type="checkbox" style="width:auto"> Early creatures / blockers</label><p class="small">From round 1: 70% chance per round of one cheap creature across the table (45% after round 6), up to 3 per opponent. Unless goaded, these creatures never attack and stay available to block. Mana abilities are descriptive; this practice model keeps them untapped and does not simulate their mana production.</p>';$('setup').append(blockerOption);$('enableBlockers').checked=state.cfg.blockers;$('enableBlockers').onchange=()=>{state.cfg.blockers=$('enableBlockers').checked;save()};
const beforeBlockerTurns=enemyTurn;enemyTurn=function(){beforeBlockerTurns();if(!state.cfg.blockers||Math.random()> (state.turn<=6?.70:.45))return;const valid=state.players.map((p,i)=>i&&p.life>0&&p.poison<10&&!commanderOut(i)&&state.creatures.filter(c=>c.op===i&&c.blockerOnly&&!c.removed).length<3?i:null).filter(i=>i!==null);if(!valid.length)return;const op=valid[Math.floor(Math.random()*valid.length)],options=smallCreatures.filter(c=>c.mv<=state.turn&&!state.creatures.some(x=>x.op===op&&!x.removed&&x.name===c.name));if(!options.length)return;const template=options[Math.floor(Math.random()*options.length)],c={...template,op,born:state.turn,cid:uid()};state.events.push({uid:uid(),name:c.name,kind:'Cheap creature · blocker',op,spawn:c,text:`${state.players[op].name} casts ${c.name} (${c.mv} mana), ${c.power}/${c.toughness}. ${c.keywords} This creature stays back as a blocker unless goaded. If it resolves, it stays untapped and can block, including on the turn it enters. Answered means countered; Resolved against me adds it to their battlefield.`});log(state.players[op].name+' casts '+c.name+' as a blocker.')};
for(const c of smallCreatures){const e={id:c.name,name:c.name,kind:'Cheap creature · blocker',trigger:'script',min:1,bracket:2,mana:c.mv,creatureTemplate:c,text:`Opponent casts ${c.name} (${c.mv} mana), ${c.power}/${c.toughness}. ${c.keywords} Blocker unless goaded: goad makes it attack each combat if able. Answered means countered; Resolved against me adds it to the battlefield.`};named.push(e);pool.push(e);$('stype').insertAdjacentHTML('beforeend',`<option value="${esc(e.id)}">${esc(e.name)} — Cheap blocker</option>`)}
// Keep the combined battlefield view consistent with the per-opponent popup.
const blockerRender=render;render=function(){blockerRender();$('battle').querySelectorAll('[data-creature]').forEach(b=>{const c=state.creatures.find(c=>c.cid===b.dataset.creature);if(c?.blockerOnly){const line=b.querySelector('.small');if(line)line.innerHTML=`${esc(c.keywords)} · Blocker unless goaded<br>Tap to mark removed / destroyed`}})};
render();
