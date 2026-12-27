import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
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
 kill(m,0,2,'glock18');assert.equal(levels(m)[0],1,'the gun before does not count')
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
