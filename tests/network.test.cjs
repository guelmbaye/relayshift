const test=require('node:test'),assert=require('node:assert/strict');
const {relayTree}=require('../.relay-test-build/shared/tree.js');
const {railwayNetwork,confirmedHandoff,shareHandoff}=require('../.relay-test-build/shared/network.js');
const N=(id,parentId,depth,effect='detour')=>({id,parentId,depth,effect,seed:id,author:'test',createdAt:'2026-11-20T00:00:00Z'});
const root=N('root',null,0,'root'),a=N('a','root',1,'switch'),b=N('b','a',2),c=N('c','root',1);
const map=nodes=>railwayNetwork(relayTree([...nodes].reverse()));
test('G8 real railway stations and edges preserve branching and stable numbering',()=>{
 const g=map([root,a,b,c]);assert.equal(g.stations.length,4);assert.equal(g.edges.length,3);
 assert.deepEqual(g.edges.map(e=>[e.parent.row.node.id,e.child.row.node.id]),[['root','a'],['a','b'],['root','c']]);
 assert.equal(g.edges.filter(e=>e.highlighted).length,2);assert.equal(new Set(g.stations.map(s=>`${s.x},${s.y}`)).size,4);
 assert.equal(g.stations.find(s=>s.row.node.id==='b').row.number,2);
});
test('G8 longest-only network introduces no phantom stations or missing-parent links',()=>{
 const rows=relayTree([c,b,a,root]);const g=railwayNetwork(rows.filter(r=>r.highlighted));assert.equal(g.stations.length,3);assert.equal(g.edges.length,2);
 const orphan=map([N('orphan','not-present',5)]);assert.equal(orphan.edges.length,0);assert.equal(orphan.stations.length,1);
 assert.equal(map([]).stations.length,0);
});
test('G8 deep and broad 400-station networks remain complete and nonoverlapping',()=>{
 for(const broad of [true,false]){
  const nodes=[root];for(let i=1;i<400;i++)nodes.push(N(String(i),broad?'root':nodes[i-1].id,broad?1:i));
  const g=map(nodes);assert.equal(g.stations.length,400);assert.equal(g.edges.length,399);assert.equal(new Set(g.stations.map(s=>`${s.x},${s.y}`)).size,400);
  for(const s of g.stations){assert.ok(s.x>=62&&s.x+62<=g.width);assert.ok(s.y>=22&&s.y+22<=g.height);}
 }
});
const state={day:'2026-11-20',postId:'t3_abc123',challenge:b,progress:{status:'passed',childId:'b',nodeId:'a'},nodes:[b,a,root],handoffs:2,maxDepth:2,quality:{minCells:13,minTurns:13,minJunctions:0}};
test('G8 receipt requires matching committed child, day, parent and snapshot',()=>{
 const r=confirmedHandoff(state,'b',state.day);assert.ok(r);assert.deepEqual([r.parentNumber,r.childNumber,r.minCells,r.depth],[1,2,13,2]);
 for(const x of [{...state,progress:null},{...state,progress:{...state.progress,status:'solved'}},{...state,progress:{...state.progress,nodeId:'root'}},{...state,nodes:[a,root]},{...state,nodes:[b,root]},{...state,challenge:a}])assert.equal(confirmedHandoff(x,'b',state.day),null);
 assert.equal(confirmedHandoff(state,'b','2026-11-21'),null);assert.equal(confirmedHandoff(state,'a',state.day),null);
});
test('G8 share uses saved branch and actual quality, never a fictitious score or deep link',()=>{
 const r=confirmedHandoff(state,'b',state.day);const text=shareHandoff(r,'Desert Crossing');assert.match(text,/#1 → #2 \(Detour, depth 2\)/);assert.match(text,/13 min\. route cells · 13 optimal turns/);assert.match(text,/select the dated relay and branch/);assert.match(text,/https:\/\/www.reddit.com\/comments\/abc123\//);assert.doesNotMatch(text,/PERFECT|I solved.*13/);
 assert.doesNotMatch(shareHandoff({...r,postId:'not-a-post'},'Desert Crossing'),/https:/);
});
