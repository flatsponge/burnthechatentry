import type { Scene } from "@babylonjs/core/scene.js";
import type { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder.js";
import { ink, print } from "../crane/art.js";
import { Model } from "../scene/model.js";
import { BED, COIN, FLAP, TARGET, type CatchMachine, type Signal, type Vec } from "./machine.js";
import type { Part, PartKey } from "./program.js";

const screen: Record<Part,Vec> = {
  CoinSlot:{x:COIN.x,y:2.08,z:-1.818}, PrizeFlap:{x:FLAP.x,y:2.08,z:-1.818}
};
const mono="'IBM Plex Mono',ui-monospace,monospace";
type Sign="stop"|"step"|"grab";
const role:Record<PartKey["binding"],{text:string;color:string;sign:Sign}> = {
  brake:{text:"BRAKE",color:"#FFCA7C",sign:"stop"},
  pedal:{text:"STEP",color:"#7DDFCB",sign:"step"},
  grab:{text:"GRAB",color:"#FFE3B6",sign:"grab"}
};
const parts=["CoinSlot","PrizeFlap"] as const;
const glyph=(ctx:CanvasRenderingContext2D,x:number,y:number,n:number,kind:Sign,color:string)=>{
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=n*.138;
  ctx.lineCap="round";ctx.lineJoin="round";
  if(kind==="stop"){
    for(const j of [-.25,.25])ctx.fillRect(n*j-n*.1,-n*.46,n*.2,n*.92);
  }else{
    if(kind==="grab")ctx.rotate(Math.PI/2);
    ctx.beginPath();ctx.moveTo(-n*.49,0);ctx.lineTo(n*.48,0);ctx.lineTo(n*.13,-n*.38);
    ctx.moveTo(n*.48,0);ctx.lineTo(n*.13,n*.38);ctx.stroke();
  }
  ctx.restore();
};
const pulse=(mesh:Mesh,alpha:number)=>{(mesh.material as StandardMaterial).alpha=alpha;};

/** Presentation of game events only. None of these meshes can receive input. */
export function createFeedback(scene:Scene,game:CatchMachine){
  const reduced=window.matchMedia("(prefers-reduced-motion: reduce)");
  const wires={} as Record<Part,Mesh>, labels:Partial<Record<Part,Mesh>>={};
  const wiredAt:Record<Part,number>={CoinSlot:-Infinity,PrizeFlap:-Infinity};
  let bindings=new Map<Part,PartKey>();
  for (const id of parts) {
    const p=screen[id];
    wires[id]=ink(scene,id+" circuit spark",[p.x,p.y,p.z-.026],1.88,.59,(ctx,w,h)=>{
      ctx.strokeStyle="#D1FFDC";ctx.lineWidth=h*.035;ctx.setLineDash([h*.21,h*.10]);ctx.strokeRect(w*.028,h*.075,w*.944,h*.845);
    },0,190);
    wires[id].setEnabled(false);
  }
  function show(next:readonly PartKey[]){
    const previous=bindings;bindings=new Map(next.map(n=>[n.partId,n]));
    for(const id of parts){
      const p=screen[id],b=bindings.get(id),old=labels[id];
      if(old && previous.get(id)?.binding===b?.binding)continue;
      if(old)old.dispose(false,true);
      wiredAt[id]=b?performance.now():-Infinity;
      const r=b?role[b.binding]:undefined;
      const object=id==="CoinSlot"?"COIN SLOT":"PRIZE FLAP";
      labels[id]=ink(scene,id+" metal role plate",[p.x,p.y,p.z],1.77,.488,(ctx,w,h)=>{
        ctx.fillStyle="#101924";ctx.fillRect(0,0,w,h);
        ctx.strokeStyle=r?.color??"#9B7866";ctx.lineWidth=h*.042;
        ctx.strokeRect(w*.019,h*.062,w*.962,h*.876);
        if(r){
          glyph(ctx,w*.175,h*.53,h*.42,r.sign,r.color);
          print(ctx,r.text,w*.603,h*.57,h*.64,r.color,w*.64,mono);
        }else print(ctx,object,w*.5,h*.54,h*.43,"#E7C8A8",w*.86,mono);
      },0,218);
    }
  }
  show([]);
  const marks={} as Record<Sign,Mesh>;
  const markColors={stop:"#FFCC8F",step:"#94FFE1",grab:"#FFE5AA"};
  for(const [kind,color] of Object.entries(markColors) as [Sign,string][]){
    const mark=ink(scene,"Mechanical "+kind+" signal",[0,0,-1.62],1.04,.81,(ctx,w,h)=>{
      glyph(ctx,w*.5,h*.5,h*.66,kind,color);
    },0,154);
    mark.setEnabled(false);marks[kind]=mark;
  }
  const glint=CreateTorus("Lost key highlight",{diameter:1.04,thickness:.036,tessellation:40},scene);
  const gold=new StandardMaterial("Lost brass glow",scene);
  gold.disableLighting=true;gold.emissiveColor=Color3.FromHexString("#FFD078");gold.specularColor=Color3.Black();
  glint.material=gold;glint.isPickable=false;
  glint.position.set(TARGET.x,BED+.153,TARGET.z);glint.setEnabled(false);
  const chips:Mesh[]=[];
  for(let i=0;i<5;i++){
    const shape=new Model();shape.ball([0,0,0],[.083,.054,.054],"#FFE0A7",6);
    const chip=shape.mesh("Key toss streak "+i,scene);chip.material?.dispose();chip.material=gold;
    chip.setEnabled(false);chips.push(chip);
  }
  let signal:undefined|{kind:Sign;at:number;direction:1|-1;x:number};
  let trail:Vec[]=[];let lastChip=-Infinity;
  function action(event:Signal){
    if(event==="coin"){signal=undefined;trail=[];lastChip=-Infinity;}
    const kind=event==="pedal"?"step":event==="claw"?"grab":event==="brake"?"stop":undefined;
    if(kind)signal={kind,at:performance.now(),direction:game.direction,x:game.x};
  }
  const age=(now:number)=>signal?(now-signal.at)/1000:10;
  const isMoving=(now:number)=>age(now)<.8||parts.some(part=>now-wiredAt[part]<650);
  function paint(now:number,k:Vec){
    const moving=!reduced.matches, aiming=game.canWire;
    const flying=moving&&game.phase==="loss"&&game.keyState==="falling"&&game.time<.95;
    if(flying && game.time-lastChip>.047){trail.unshift({...k});trail=trail.slice(0,5);lastChip=game.time;}
    for(const [i,chip] of chips.entries()){
      const point=flying?trail[i]:undefined;
      chip.setEnabled(!!point);
      if(point){
        chip.position.set(point.x,point.y-.016,point.z);chip.scaling.setAll(1.05-i*.143);
      }
    }
    for(const id of parts){
      const t=Math.max(0,now-wiredAt[id]), b=moving&&aiming&&t<650, m=wires[id];
      m.setEnabled(b);
      if(b){
        pulse(m,Math.max(.08,1-t/650));m.scaling.set(1+.10*t/650,1+.29*t/650,1);
      }
    }
    glint.setEnabled((aiming&&!game.targeted) || (moving && game.phase==="loss" && game.time>.93));
    if(aiming){
      glint.scaling.setAll(1);gold.alpha=.81;
    }else if(game.phase==="loss"){
      const edge=Math.max(0,Math.min(1,(game.time-.93)/.45));
      glint.scaling.setAll(.57+.82*edge);gold.alpha=1-.74*edge;
    }
    const t=age(now);
    for(const kind of ["stop","step","grab"] as const){
      const icon=marks[kind],visible=signal?.kind===kind&&t<.8;
      icon.setEnabled(visible);
      if(visible && signal){
        const drift=moving?Math.min(1,t*1.65):0;
        icon.position.set(signal.x+(kind==="step"?signal.direction*(.33+.36*drift):kind==="grab"?-.56:0),
          kind==="grab"?4.06-.65*drift:kind==="stop"?5.31:5.30,-1.36);
        icon.scaling.x=kind==="step"?signal.direction:1;
        pulse(icon,Math.min(1,Math.max(0,3.8*(.8-t))));
      }
    }
  }
  return {show,action,paint,isMoving,screen};
}
