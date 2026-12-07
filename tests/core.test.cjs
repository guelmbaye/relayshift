const test = require('node:test');
const assert = require('node:assert/strict');
const game = require('../.relay-test-build/shared/game.js');
const relay = require('../.relay-test-build/server/core/relay.js');

class FakeRedis {
  #values = new Map();
  #version = new Map();
  async get(key) { return this.#values.get(key) || null; }
  async watch(key) {
    const old = this.#version.get(key) || 0;
    let queued;
    return {
      async multi() {},
      async set(k, value) { queued = [k, value]; },
      exec: async () => {
        // JS executes this synchronous section without interleaving.
        if ((this.#version.get(key) || 0) !== old) return null;
        if (!queued) return [];
        const [k, value] = queued;
        this.#values.set(k, value);
        this.#version.set(k, (this.#version.get(k) || 0) + 1);
        return ['OK'];
      },
      async discard() {}, async unwatch() {},
    };
  }
}
const post = 't3_abc123';
const today = game.getUtcDay();
const solve = (node) => game.createBoard(node.seed, node.effect).tiles.map(() => 0);

// Verifies the exact orientation payload accepted by the server, not just a path count.
test('1,000 boards of each effect retain a valid authored solution and detours are long', () => {
  for (const effect of ['root', 'detour', 'switch']) for (let i = 0; i < 1000; i++) {
    const board = game.createBoard(`${effect}:${i}`, effect);
    assert.ok(game.findRoute(board.tiles.map((tile) => ({ ...tile, rotation: 0 }))), `${effect}:${i}`);
    if (effect === 'detour') assert.ok(board.authoredPath.length >= 11);
    assert.equal(board.tiles.length, 25);
    assert.equal(game.findRoute(board.tiles), null, `${effect}:${i} should require play`);
    if (effect === 'switch') assert.ok(board.authoredPath.filter((index) => board.tiles[index].ports.length === 3).length >= 2);
  }
});

test('A -> B -> C: separate authenticated users, persistent ancestry', async () => {
  const store = new FakeRedis();
  const a = await relay.readRelay(store, post, 't2_A');
  assert.equal(a.challenge.id, 'root');
  assert.equal(a.handoffs, 0);
  await relay.completeRelay(store, post, 't2_A', { day: today, challengeId: 'root', orientations: solve(a.challenge) });
  const bnode = await relay.handoffRelay(store, post, 't2_A', { day: today, choice: 'detour' });
  const b = await relay.readRelay(store, post, 't2_B');
  assert.equal(b.challenge.id, bnode.id);
  assert.equal(b.challenge.parentId, 'root');
  await relay.completeRelay(store, post, 't2_B', { day: today, challengeId: bnode.id, orientations: solve(bnode) });
  const cnode = await relay.handoffRelay(store, post, 't2_B', { day: today, choice: 'switch' });
  const c = await relay.readRelay(store, post, 't2_C');
  assert.equal(c.challenge.id, cnode.id);
  assert.equal(c.challenge.depth, 2);
  assert.equal(c.handoffs, 2);
  assert.equal(c.maxDepth, 2);
});

test('forged route, invalid orientations, anonymous submissions, and duplicate daily completions fail', async () => {
  const store = new FakeRedis();
  const initial = await relay.readRelay(store, post, 't2_A');
  await assert.rejects(relay.completeRelay(store, post, '', { day: today, challengeId: 'root', orientations: solve(initial.challenge) }), /Sign in/);
  await assert.rejects(relay.completeRelay(store, post, 't2_A', { day: today, challengeId: 'root', orientations: Array(25).fill(9) }), /route does not connect/);
  await assert.rejects(relay.completeRelay(store, post, 't2_A', { day: '2026-01-01', challengeId: 'root', orientations: solve(initial.challenge) }), /New daily/);
  const board = game.createBoard(initial.challenge.seed, 'root');
  const invalid = Array(25).fill(0); invalid[10] = 1; // START is locked.
  assert.equal(game.boardFromOrientations(initial.challenge.seed, 'root', invalid), null);
  await relay.completeRelay(store, post, 't2_A', { day: today, challengeId: 'root', orientations: solve(initial.challenge) });
  await relay.handoffRelay(store, post, 't2_A', { day: today, choice: 'switch' });
  await assert.rejects(relay.completeRelay(store, post, 't2_A', { day: today, challengeId: 'another', orientations: solve(initial.challenge) }), /already completed/);
  assert.ok(board.authoredPath.length > 0);
});

test('double click to handoff is idempotent, even if second choice differs', async () => {
  const store = new FakeRedis();
  const initial = await relay.readRelay(store, post, 't2_A');
  await relay.completeRelay(store, post, 't2_A', { day: today, challengeId: 'root', orientations: solve(initial.challenge) });
  const [one, two] = await Promise.all([
    relay.handoffRelay(store, post, 't2_A', { day: today, choice: 'detour' }),
    relay.handoffRelay(store, post, 't2_A', { day: today, choice: 'switch' }),
  ]);
  assert.equal(one.id, two.id);
  const latest = await relay.readRelay(store, post, 't2_B');
  assert.equal(latest.handoffs, 1);
});

test('ten simultaneous players add ten sibling branches without lost updates', async () => {
  const store = new FakeRedis();
  const root = (await relay.readRelay(store, post, 't2_TEST')).challenge;
  const ids = Array.from({ length: 10 }, (_, i) => `t2_Player${i}`);
  await Promise.all(ids.map((userId) => relay.completeRelay(store, post, userId, { day: today, challengeId: root.id, orientations: solve(root) })));
  const children = await Promise.all(ids.map((userId, i) => relay.handoffRelay(store, post, userId, { day: today, choice: i % 2 ? 'switch' : 'detour' })));
  assert.equal(new Set(children.map((child) => child.id)).size, 10);
  for (const child of children) assert.equal(child.parentId, 'root');
  assert.equal((await relay.readRelay(store, post, 't2_Observer')).handoffs, 10);
});


// RELAYSHIFT v0.2.1 regression: compare different comparator call orders.
test('generator is independent of sort implementation and API board agrees with server', async () => {
  const cases = ['root', 'detour', 'switch'].flatMap(effect =>
    Array.from({length: 80}, (_, i) => ({effect, seed: 'sort-regression:' + i})));
  const expected = cases.map(({seed, effect}) => game.createBoard(seed, effect));
  const nativeSort = Array.prototype.sort;
  try {
    Array.prototype.sort = function(compare) {
      if (!compare) return nativeSort.call(this);
      // Selection-sort makes comparisons in a different sequence from V8.
      for (let i = 0; i < this.length - 1; i++) {
        let min = i;
        for (let j = i + 1; j < this.length; j++) if (compare(this[j], this[min]) < 0) min = j;
        if (min !== i) [this[i], this[min]] = [this[min], this[i]];
      }
      return this;
    };
    assert.deepEqual(cases.map(({seed, effect}) => game.createBoard(seed, effect)), expected);
  } finally { Array.prototype.sort = nativeSort; }
  const store = new FakeRedis();
  const state = JSON.parse(JSON.stringify(await relay.readRelay(store, post, 't2_Regression')));
  assert.equal(state.board.length, 25);
  assert.deepEqual(state.board, game.createBoard(state.challenge.seed, state.challenge.effect).tiles);
  const orientations = state.board.map(() => 0);
  assert.ok(game.findRoute(state.board.map((tile, i) => ({...tile, rotation: orientations[i]}))));
  const progress = await relay.completeRelay(store, post, 't2_Regression', {day: state.day, challengeId: state.challenge.id, orientations});
  assert.equal(progress.status, 'solved');
});

// G1: exact route and turn floors (not merely authored solution length).
const quality = require('../.relay-test-build/shared/quality.js');
test('G1 analyzer handles exact known routes, rotation symmetries and shortcuts', () => {
  // All elbows except the center corridor. A straight-only corridor has five cells.
  const tiles = Array.from({length:25}, () => ({ports:[0,1], rotation:0, locked:true}));
  tiles[10] = {ports:[1], rotation:0, locked:true};
  tiles[14] = {ports:[3], rotation:0, locked:true};
  for (const i of [11,12,13]) tiles[i] = {ports:[0,2], rotation:0, locked:false};
  assert.deepEqual(quality.analyzePuzzle(tiles), {minCells:5,minTurns:3,minJunctions:0});
  tiles[11] = {ports:[0,1,2], rotation:0, locked:false};
  assert.deepEqual(quality.analyzePuzzle(tiles), {minCells:5,minTurns:3,minJunctions:1});
  for (const i of [12,13]) tiles[i].rotation=1;
  assert.deepEqual(quality.analyzePuzzle(tiles), {minCells:5,minTurns:1,minJunctions:1});
});

test('G1 exact optima agree with independent geometric path enumeration', () => {
  // Enumerate geometry first, then separately test orientations for every full path.
  const paths=[];
  const near=(i)=>[i>=5?i-5:-1,i%5<4?i+1:-1,i<20?i+5:-1,i%5>0?i-1:-1];
  function visit(p){const i=p.at(-1); if(i===14){paths.push(p);return;} for(const n of near(i)){if(n<0||p.includes(n)||n===14&&i!==13)continue;visit([...p,n]);}}
  visit([10,11]);
  function oracle(tiles){let cells=Infinity,turns=Infinity,junctions=Infinity;
    for(const p of paths){let clicks=0,j=0,valid=true;
      for(let k=0;k<p.length;k++){const i=p[k],t=tiles[i],required=[p[k-1],p[k+1]].filter(x=>x!==undefined).map(x=>near(i).indexOf(x));
        const options=Array.from({length:t.locked?1:4},(_,d)=>d).filter(d=>required.every(r=>t.ports.some(port=>(port+t.rotation+d)%4===r)));
        if(!options.length){valid=false;break;} clicks+=options[0];j+=Number(t.ports.length===3);
      }
      if(valid){cells=Math.min(cells,p.length);turns=Math.min(turns,clicks);junctions=Math.min(junctions,j);}
    }
    return {minCells:cells,minTurns:turns,minJunctions:junctions};
  }
  for(const effect of ['root','detour','switch'])for(let i=0;i<12;i++){
    const b=game.createBoard('oracle:'+i,effect).tiles;
    assert.deepEqual(quality.analyzePuzzle(b),oracle(b));
  }
});

test('G1 1,200 qualified boards meet real route, click and junction floors', () => {
  for(const [effect,parent] of [['root',0],['detour',7],['detour',11],['switch',13]])for(let i=0;i<300;i++){
    const base=`quality:${effect}:${parent}:${i}`;
    const seed=quality.qualifiedSeed(base,effect,parent);
    const board=game.createBoard(seed,effect);
    const q=quality.analyzePuzzle(board.tiles);
    assert.ok(quality.qualifies(q,effect,parent),JSON.stringify(q));
    assert.ok(q.minTurns>=4&&q.minTurns<=18);
    assert.ok(q.minCells>=(effect==='detour'?(parent===11?13:11):7));
    if(effect==='switch')assert.ok(q.minJunctions>=1);
    assert.ok(game.findRoute(board.tiles.map(t=>({...t,rotation:0}))));
    assert.equal(game.findRoute(board.tiles),null);
    if(i<10)assert.equal(seed,quality.qualifiedSeed(base,effect,parent));
  }
});

test('G1 preserves existing daily state and validates new descendants with exact quality', async()=>{
  const store=new FakeRedis();
  const legacy=relay.freshDay(post,today);
  legacy.nodes[0].seed=`root:${post}:${today}`;
  const old={id:'old-detour',parentId:'root',effect:'detour',seed:'legacy:stored:detour',depth:1,author:'Redditor LEGACY',createdAt:today+'T01:00:00Z'};
  legacy.nodes.push(old);
  const txn=await store.watch(relay.keyFor(post,today));await txn.multi();await txn.set(relay.keyFor(post,today),JSON.stringify(legacy));await txn.exec();
  const before=await relay.readRelay(store,post,'t2_New',old.id);
  assert.deepEqual(before.board,game.createBoard(old.seed,old.effect).tiles);
  await relay.completeRelay(store,post,'t2_New',{day:today,challengeId:old.id,orientations:solve(old)});
  const child=await relay.handoffRelay(store,post,'t2_New',{day:today,choice:'detour'});
  const after=await relay.readRelay(store,post,'t2_Second');
  assert.equal(after.challenge.id,child.id);assert.equal(after.challenge.parentId,old.id);
  assert.deepEqual(after.parentQuality,before.quality);
  assert.ok(quality.qualifies(after.quality,'detour',before.quality.minCells));
  assert.deepEqual(JSON.parse(await store.get(relay.keyFor(post,today))).nodes.slice(0,2),legacy.nodes.slice(0,2));
  assert.equal(relay.freshDay(post,'2026-11-19').nodes[0].seed,`root:${post}:2026-11-19`);
  assert.ok(quality.qualifies(quality.analyzePuzzle(game.createBoard(relay.freshDay(post,'2026-11-20').nodes[0].seed,'root').tiles),'root'));
});

test('G4 live flow follows reciprocal ports, never a disconnected rail', () => {
  const board = game.createBoard('live-flow-test', 'root').tiles;
  const solved = board.map(t => ({...t, rotation:0}));
  const route = game.findRoute(solved);
  assert.ok(route);
  assert.ok(route.every(i => game.reachableRails(solved).includes(i)));
  const broken = solved.map((t,i) => i === 11 ? {...t,rotation: [0,1,2,3].find(r => !game.portsAt({...t,rotation:r}).includes(3))} : t);
  assert.deepEqual(game.reachableRails(broken), [10]);
  assert.equal(game.findRoute(broken), null);
  assert.deepEqual(game.reachableRails([]), []);
});

test('G4 practice mode never grants a second official run and pending twist is recoverable', () => {
  assert.equal(game.relayRunMode(true,undefined,false,false),'official');
  assert.equal(game.relayRunMode(true,undefined,false,true),'practice');
  assert.equal(game.relayRunMode(false,undefined,false,false),'practice');
  assert.equal(game.relayRunMode(false,'solved',true,false),'pending');
  assert.equal(game.relayRunMode(false,'solved',false,false),'practice');
  assert.equal(game.relayRunMode(false,'passed',true,false),'practice');
  assert.equal(game.relayRunMode(true,'passed',false,false),'practice');
});

const {relayTree,shareRelay}=require('../.relay-test-build/shared/tree.js');
test('G4B full snapshot exposes old ancestors and selected branches past the 16-node window', async()=>{
  const store=new FakeRedis(); const day=relay.freshDay(post,today);
  for(let i=1;i<40;i++)day.nodes.push({id:'branch-'+i,parentId:i===1||i%3===0?'root':'branch-'+(i-1),depth:i===1||i%3===0?1:day.nodes.at(-1).depth+1,seed:'test-'+i,effect:'root',author:'Redditor TEST',createdAt:new Date(Date.parse(today+'T00:00:00Z')+i*1000).toISOString()});
  const tx=await store.watch(relay.keyFor(post,today));await tx.multi();await tx.set(relay.keyFor(post,today),JSON.stringify(day));await tx.exec();
  const result=await relay.readRelay(store,post,'t2_Viewer','branch-1');
  assert.equal(result.nodes.length,40);assert.equal(result.challenge.id,'branch-1');assert.equal(result.handoffs,39);
  const rows=relayTree(result.nodes);assert.equal(rows.length,40);assert.equal(rows[0].node.id,'root');
  for(const row of rows.slice(1)){const parent=rows.find(r=>r.node.id===row.node.parentId);assert.ok(parent);assert.ok(rows.indexOf(parent)<rows.indexOf(row));assert.equal(row.parentNumber,parent.number);assert.equal(row.level,parent.level+1);}
  const chain=rows.filter(r=>r.highlighted);assert.equal(chain.length,result.maxDepth+1);for(let i=1;i<chain.length;i++)assert.equal(chain[i].node.parentId,chain[i-1].node.id);
  assert.deepEqual(JSON.parse(await store.get(relay.keyFor(post,today))),day);
});
test('G4B 400-node tree has unique rows, bounded ancestry and explicit sibling links',()=>{
  const nodes=[{id:'root',parentId:null,depth:0,seed:'x',effect:'root',author:'Daily seed',createdAt:'2026-11-19T00:00:00Z'}];
  for(let i=1;i<400;i++){const parent=nodes[i===399?0:i-1];nodes.push({id:'n'+i,parentId:parent.id,depth:parent.depth+1,seed:'x',effect:'detour',author:'Redditor TEST',createdAt:new Date(Date.UTC(2026,10,19,0,0,i)).toISOString()});}
  const rows=relayTree([...nodes].reverse());assert.equal(rows.length,400);assert.equal(new Set(rows.map(r=>r.node.id)).size,400);assert.equal(rows[0].childCount,2);assert.equal(rows.filter(r=>r.highlighted).length,399);assert.equal(rows.find(r=>r.node.id==='n399').parentNumber,0);
});
test('G4B share text distinguishes practice from official delivery and never invents a score',()=>{
  const base={day:today,postId:post,handoffs:2,maxDepth:2,depth:1,effect:'detour'};
  assert.match(shareRelay({...base,cells:11,turns:12,optimal:12,practice:true}),/Practice: 11 cells · 12 turns · PERFECT TURNS/);
  assert.match(shareRelay({...base,cells:11,turns:14,optimal:12}),/Official delivery/);
  assert.doesNotMatch(shareRelay(base),/turns|delivery/i);assert.match(shareRelay(base),/reddit\.com\/comments\/abc123/);
});

const daily = require('../.relay-test-build/shared/daily.js');
test('G3 UTC boundaries and streaks ignore missing days and keep yesterday streak until midnight', () => {
  assert.equal(daily.dayOffset('2026-12-01',-1),'2026-11-30');
  assert.equal(daily.untilNextDay(Date.parse('2026-11-19T23:59:59Z')),'00:00:01');
  assert.equal(daily.untilNextDay(Date.parse('2026-11-20T00:00:00Z')),'24:00:00');
  const entry=(day,contributed,myDepth=0)=>({day,contributed,myDepth,handoffs:2,maxDepth:9});
  const stats=daily.summarizeHistory('2026-11-19',[entry('2026-11-18',true,2),entry('2026-11-17',true,3),entry('2026-11-15',true,1),entry('2026-11-14',false)],true);
  assert.equal(stats.streak,2);assert.equal(stats.bestStreak,2);assert.equal(stats.contributions,3);assert.equal(stats.maxDepth,3);
  assert.equal(new Set(daily.recentDays('2026-11-19').slice(0,7).map(d=>daily.dailyTheme(d).name)).size,7);
});
test('G3 historical relays are read only and records derive from actual saved handoffs per user', async () => {
  const store=new FakeRedis();const day=daily.dayOffset(today,-1);
  const saved=relay.freshDay(post,day);saved.nodes.push({id:'archive-child',parentId:'root',depth:1,effect:'detour',seed:'archive-seed',author:'Redditor archived',createdAt:day+'T14:00:00Z'});
  saved.progress.t2_A={nodeId:'root',status:'passed',childId:'archive-child'};
  saved.progress.t2_B={nodeId:'root',status:'solved'};
  const key=relay.keyFor(post,day);const tx=await store.watch(key);await tx.multi();await tx.set(key,JSON.stringify(saved));await tx.exec();
  const archive=await relay.readRelay(store,post,'t2_A','archive-child',day);
  assert.equal(archive.challenge.id,'archive-child');assert.equal(archive.canSubmit,false);assert.equal(archive.progress,null);
  assert.equal((await relay.readDailyHistory(store,post,'t2_A')).streak,1);
  assert.equal((await relay.readDailyHistory(store,post,'t2_B')).contributions,0);
  assert.equal((await relay.readDailyHistory(store,post,undefined)).contributions,0);
  await assert.rejects(relay.completeRelay(store,post,'t2_B',{day,challengeId:'root',orientations:solve(saved.nodes[0])}),e=>e.status===409);
  await assert.rejects(relay.handoffRelay(store,post,'t2_B',{day,choice:'switch'}),e=>e.status===409);
  await assert.rejects(relay.readRelay(store,post,'t2_A',undefined,daily.dayOffset(today,-2)),e=>e.status===404);
  await assert.rejects(relay.readRelay(store,post,'t2_A',undefined,daily.dayOffset(today,1)),e=>e.status===400);
  assert.equal(await store.get(key),JSON.stringify(saved));
  const root=await relay.readRelay(store,post,'t2_A');
  assert.equal(root.canSubmit,true);assert.equal(root.handoffs,0);
  await relay.completeRelay(store,post,'t2_A',{day:today,challengeId:root.challenge.id,orientations:solve(root.challenge)});
  assert.equal((await relay.readDailyHistory(store,post,'t2_A')).contributions,1);
  await relay.handoffRelay(store,post,'t2_A',{day:today,choice:'detour'});
  const stats=await relay.readDailyHistory(store,post,'t2_A');assert.equal(stats.streak,2);assert.equal(stats.contributions,2);
});

const worlds = require('../.relay-test-build/shared/themes.js');
test('G5 historical theme rotation is unchanged over 5,000 days; planned worlds cannot enter it',()=>{
  const old=[['Midnight Express','#b8ff75'],['Desert Crossing','#ffcb77'],['Arctic Line','#92d9ff'],['Forest Junction','#8de2a0'],['Neon Metro','#e29aff'],['Golden Valley','#ffda72'],['Ocean Link','#58e4da']];
  for(let i=0;i<5000;i++){const day=daily.dayOffset('2020-01-01',i),theme=daily.dailyTheme(day),index=Math.floor(Date.parse(day+'T00:00:00Z')/86400000);assert.deepEqual([theme.name,theme.accent],old[index%7]);assert.equal(theme.status,'active');}
  assert.equal(new Set(worlds.THEMES.map(t=>t.id)).size,worlds.THEMES.length);assert.equal(new Set(worlds.THEMES.map(t=>t.iconPath)).size,worlds.THEMES.length);
  assert.ok(worlds.THEMES.every(t=>/^#[0-9a-f]{6}$/i.test(t.accent)&&t.iconPath.startsWith('M')));
  assert.equal(daily.dailyTheme('2026-11-18').name,'Ocean Link');assert.equal(daily.dailyTheme('2026-11-19').name,'Midnight Express');
});
test('G5 shared results include the actual selected daily or archived theme without changing run type',()=>{
  const {shareRelay}=require('../.relay-test-build/shared/tree.js');const day='2026-11-18';const result=shareRelay({day,theme:daily.dailyTheme(day).name,postId:'t3_abc123',handoffs:2,maxDepth:2,depth:1,effect:'detour',cells:11,turns:12,optimal:12,practice:true});
  assert.match(result,/Ocean Link/);assert.match(result,/Practice: 11 cells/);assert.match(result,/PERFECT TURNS/);assert.doesNotMatch(result,/Official delivery/);
});
