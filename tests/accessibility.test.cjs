const test=require('node:test');const assert=require('node:assert/strict');
const {nextRailFocus,requestFailure}=require('../.relay-test-build/shared/accessibility.js');
const all=Array.from({length:25},(_,i)=>i);
test('G12 arrows advance in the same row or column',()=>{assert.equal(nextRailFocus(6,'ArrowRight',all),7);assert.equal(nextRailFocus(6,'ArrowDown',all),11);assert.equal(nextRailFocus(6,'ArrowUp',all),1);assert.equal(nextRailFocus(6,'ArrowLeft',all),5);});
test('G12 no wrapping and no focus on disabled or empty tiles',()=>{assert.equal(nextRailFocus(4,'ArrowRight',all),4);assert.equal(nextRailFocus(5,'ArrowLeft',all),5);assert.equal(nextRailFocus(24,'ArrowDown',all),24);assert.equal(nextRailFocus(5,'ArrowRight',[5,8]),8);assert.equal(nextRailFocus(0,'ArrowDown',[0,15]),15);});
test('G12 native Tab and rotation keys remain untouched',()=>{for(const k of ['Tab','Enter',' ','Escape'])assert.equal(nextRailFocus(6,k,all),null);assert.equal(nextRailFocus(-1,'ArrowRight',all),null);});
test('G12 uncertain writes instruct verification, never claim a commit',()=>{const m=requestFailure(new Error('Timeout'),true);assert.match(m,/Could not confirm/);assert.match(m,/Verify saved progress/);assert.doesNotMatch(requestFailure(new Error('Offline'),false),/saved progress/);});
