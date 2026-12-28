import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {Match} from '../runtime/match.mjs'
import {sandbox} from '../runtime/sandbox.mjs'
const read=f=>readFileSync(new URL(f,import.meta.url))
const code=read('../runtime/public/mod.js').toString(),mod=await sandbox(code,{wasm:read('../runtime/public/quickjs.wasm'),seed:()=>1})
const start=async()=>{await mod.next();const m=new Match(5,0,null,mod.createMode);m.spreadSeed=1;return m}
const levels=m=>m.mode.state().level
const kill=(m,from,to,weapon)=>{m.players[to].hp=0;m.mode.death({from,to,weapon,head:false,through:false,frame:m.frame})}
test('the game that is published is the one in sdk',()=>assert.equal(code,read('../sdk/gun-game.mjs').toString()))
test('kills with your gun climb, the knife steals, and falling costs nothing',async()=>{
 const m=await start();assert.deepEqual(m.players[0].loadout,[null,'glock18'])
 kill(m,0,1,'glock18');assert.equal(levels(m)[0],1);assert.deepEqual(m.players[0].loadout,[null,'usp'])
 m.frame++;kill(m,0,2,'glock18');assert.equal(levels(m)[0],1,'the gun before does not count')
 kill(m,3,0,'knife');assert.deepEqual([levels(m)[3],levels(m)[0]],[1,0])
 kill(m,4,4,'fall');assert.equal(levels(m)[4],0)
})
test('new arrivals cannot be hurt until their time is up',async()=>{
 const m=await start(),scale=(from,to)=>m.mode.scale(from,to,'glock18','chest',30)
 assert.equal(scale(0,1),0)
 for(let t=0;t<100;t++)m.step(m.players.map(a=>({yaw:a.yaw,pitch:0,f:0,r:0,weapon:1})))
 assert.equal(scale(0,1),30)
})
test('whoever shoots first gives up their protection',async()=>{
 const m=await start(),scale=(from,to)=>m.mode.scale(from,to,'glock18','chest',30)
 m.step(m.players.map(()=>null));kill(m,0,1,'glock18')
 for(let t=0;t<121;t++)m.step(m.players.map(a=>({yaw:a.yaw,pitch:0,f:0,r:0,weapon:1})))
 assert.ok(m.players[1].hp);assert.equal(scale(0,1),0,'back a moment ago');assert.equal(scale(1,0),30);assert.equal(scale(0,1),30)
})
test('ten bots play it to the end, and the winner has a knife',async()=>{
 const m=await start();let last
 for(let t=0;t<36100&&!m.result;t++){m.step(m.players.map(()=>null));last=m.feed.at(-1)??last}
 assert.match(m.result,/^\{\d\} wins the gun game$/);assert.equal(last.weapon,'knife');assert.equal(levels(m)[last.from],22)
 assert.ok(m.players.every(a=>a.kills>3))
})
test('one shell that kills two gives two levels, and the same gun a moment later gives none',async()=>{
 const m=await start(),climb=['glock18','usp','p228','fiveseven','elite','deagle']
 for(const gun of climb){kill(m,0,1,gun);m.frame++}
 assert.equal(levels(m)[0],6)
 kill(m,0,2,'m3super90');kill(m,0,3,'m3super90');assert.equal(levels(m)[0],8)
 m.frame++;kill(m,0,4,'m3super90');assert.equal(levels(m)[0],8)
})
test('when time runs out, only kills of this match break a tie',async()=>{
 const m=await start();m.players[7].kills=20
 kill(m,2,1,'glock18');kill(m,7,1,'glock18');m.frame++;kill(m,2,3,'glock18')
 assert.deepEqual([levels(m)[2],levels(m)[7]],[1,1])
 m.mode.timeout();assert.match(m.result,/\{2\} wins with level 2/)
})
test('on Office everybody starts on its own ground',()=>{
 const play=`import {readFileSync} from 'node:fs'
import {Match} from './runtime/match.mjs'
import {sandbox} from './runtime/sandbox.mjs'
const mod=await sandbox(readFileSync('runtime/public/mod.js','utf8'),{wasm:readFileSync('runtime/public/quickjs.wasm'),seed:()=>1})
await mod.next();const m=new Match(5,0,null,mod.createMode);m.spreadSeed=1;let low=0
for(let t=0;t<7200&&!m.result;t++){m.step(m.players.map(()=>null));for(const a of m.players)low=Math.min(low,a.p[2])}
console.log(JSON.stringify({low,kills:m.players.reduce((n,a)=>n+a.kills,0)}))`
 const {low,kills}=JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',play],{cwd:fileURLToPath(new URL('..',import.meta.url)),env:{...process.env,GAME_MAP:'office'},encoding:'utf8'}))
 assert.ok(low>-600,'fell to '+low);assert.ok(kills>10,kills+' kills')
})
