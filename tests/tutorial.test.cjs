const test=require('node:test');
const assert=require('node:assert/strict');
const t=require('../.relay-test-build/shared/tutorial.js');
const g=require('../.relay-test-build/shared/game.js');
const q=require('../.relay-test-build/shared/quality.js');
test('G7 training starts disconnected and is solved by three clockwise turns',()=>{
  const fresh=t.tutorialBoard();let board=fresh;
  assert.equal(g.findRoute(board),null);
  assert.deepEqual(board.flatMap((tile,i)=>tile.locked?[]:[i]).sort((a,b)=>a-b),[7,11,13]);
  for(const [n,i] of t.TUTORIAL_ROTATABLE.entries()){board=t.rotateTutorial(board,i);if(n<2)assert.equal(g.findRoute(board),null);}
  assert.deepEqual(g.findRoute(board),[10,11,6,7,8,13,14]);
  assert.equal(g.findRoute(fresh),null);assert.deepEqual(t.tutorialBoard(),fresh);
});
test('G7 locked rails, invalid indices and delivered training board cannot rotate',()=>{
  let board=t.tutorialBoard();for(const i of [-1,0,6,10,14,25,100])assert.equal(t.rotateTutorial(board,i),board);
  for(const i of t.TUTORIAL_ROTATABLE)board=t.rotateTutorial(board,i);
  assert.equal(t.rotateTutorial(board,11),board);
});
test('G7 both preview children are deterministic and meet the exact transformation rules',()=>{
  for(const c of ['detour','switch']){const child=t.tutorialChild(c);assert.deepEqual(child,t.tutorialChild(c));assert.equal(child.length,25);const quality=q.analyzePuzzle(child);assert.ok(q.qualifies(quality,c,7));}
  assert.ok(q.analyzePuzzle(t.tutorialChild('detour')).minCells>=11);assert.ok(q.analyzePuzzle(t.tutorialChild('switch')).minJunctions>=1);
});
test('G7 auto offer respects dismissal and existing official progress',()=>{
  assert.equal(t.shouldOfferTutorial(false,false),true);assert.equal(t.shouldOfferTutorial(true,false),false);assert.equal(t.shouldOfferTutorial(false,true),false);assert.equal(t.shouldOfferTutorial(true,true),false);
});
