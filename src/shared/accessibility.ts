/** Move geometrically; skip locked/empty rails, never wrap across rows. */
export function nextRailFocus(index:number,key:string,available:readonly number[]):number|null {
  if(!Number.isInteger(index)||index<0||index>=25)return null;
  const step=key==='ArrowLeft'?-1:key==='ArrowRight'?1:key==='ArrowUp'?-5:key==='ArrowDown'?5:0;
  if(!step)return null;
  for(let n=index+step;n>=0&&n<25;n+=step){
    if(Math.abs(step)===1&&Math.floor(n/5)!==Math.floor(index/5))break;
    if(available.includes(n))return n;
  }
  return index; // consume arrow at edge, keep focus
}
/** A thrown POST may have committed on the server. Never claim success or failure of the write. */
export function requestFailure(error:unknown,write:boolean):string {
  const detail=error instanceof Error?error.message:'Connection problem.';
  return write?`Could not confirm the action. ${detail} Verify saved progress before retrying.`:`Could not load the relay. ${detail} Retry when connected.`;
}
