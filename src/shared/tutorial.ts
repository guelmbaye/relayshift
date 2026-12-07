import { findRoute, createBoard, type Tile, type Direction, type Choice } from './game';
import { qualifiedSeed } from './quality';
export const TUTORIAL_KEY = 'relayshift:tutorial:v1';
export const TUTORIAL_ROTATABLE = [11, 7, 13] as const;
export function tutorialBoard(): Tile[] {
  const board: Tile[] = Array.from({length:25},()=>({ports:[],rotation:0,locked:true}));
  const place=(i:number,ports:Direction[],editable=false)=>{board[i]={ports,rotation:editable?3:0,locked:!editable};};
  place(10,[1]); place(11,[0,3],true); place(6,[1,2]); place(7,[1,3],true);
  place(8,[2,3]); place(13,[0,1],true); place(14,[3]);
  return board;
}
export function rotateTutorial(board:Tile[],index:number):Tile[] {
  if (!board[index] || board[index].locked || findRoute(board)) return board;
  return board.map((tile,i)=>i===index?{...tile,rotation:(tile.rotation+1)%4}:tile);
}
export function tutorialChild(choice:Choice):Tile[] {
  return createBoard(qualifiedSeed('relayshift:tutorial:v1:'+choice,choice,7),choice).tiles;
}
export function shouldOfferTutorial(seen:boolean,hasProgress:boolean):boolean { return !seen && !hasProgress; }
