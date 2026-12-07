const test=require('node:test');
const assert=require('node:assert/strict');
const audio=require('../.relay-test-build/client/audio.js');
test('audio is opt-in, unlocks on gesture, mutes immediately and handles storage failure',()=>{
  let opened=0,played=0,level=0;
  global.localStorage={ getItem(){throw new Error('blocked')},setItem(){throw new Error('blocked')} };
  const param=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
  class MockAudioContext {
    constructor(){opened++;this.state='running';this.currentTime=0;this.destination={};}
    createGain(){const gain=param();gain.setValueAtTime=(v)=>{level=v};return {gain,connect(){},disconnect(){}};}
    createOscillator(){return {frequency:param(),connect(){},disconnect(){},start(){played++},stop(){}};}
  }
  global.window={AudioContext:MockAudioContext};
  assert.equal(audio.storedSound(),false);audio.configureSound(false,true);audio.unlockSound();audio.playSound('ready');assert.equal(opened,0);assert.equal(played,0);
  audio.configureSound(true,true);audio.unlockSound(()=>audio.playSound('connect'));assert.equal(opened,1);assert.equal(played,1);
  audio.playSound('arrive');assert.equal(played,5);audio.configureSound(false,true);assert.equal(level,0);audio.playSound('roll');assert.equal(played,5);
  delete global.window;delete global.localStorage;
});
