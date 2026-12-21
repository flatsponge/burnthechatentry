import { Engine } from "@babylonjs/core/Engines/engine.js";
import { Scene } from "@babylonjs/core/scene.js";
import { CreatePickingRay, PickWithRay } from "@babylonjs/core/Culling/ray.core.js";
import { FreeCamera } from "@babylonjs/core/Cameras/freeCamera.js";
import { Camera } from "@babylonjs/core/Cameras/camera.js";
import { Matrix, Vector3 } from "@babylonjs/core/Maths/math.vector.js";
import { Plane } from "@babylonjs/core/Maths/math.plane.js";
import { Color3, Color4 } from "@babylonjs/core/Maths/math.color.js";
import { Mesh } from "@babylonjs/core/Meshes/mesh.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { HemisphericLight } from "@babylonjs/core/Lights/hemisphericLight.js";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight.js";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder.js";
import { Model, TAU, type Point } from "../scene/model.js";
import { ink, print, shade } from "../crane/art.js";
import { BED, COIN, FLAP, SLOT, TARGET, type CatchMachine, type Pose, type Vec } from "./machine.js";
import type { Part, PartKey } from "./program.js";

const C = {
  ink: "#1C2535", black: "#151D29", mint: "#6BD9CD", mintDark: "#354F67", pool: "#23414F",
  red: "#A7423C", vermilion: "#F36C4B", dark: "#3D2940", linen: "#FFF0CE", gold: "#FFBC66",
  bronze: "#AC6248", white: "#FFF8D6",
} as const;
const PLANE = new Plane(0,1,0,-BED);
const ID = Matrix.Identity();
const tilt = Math.PI / 2;
const manrope = "'Manrope Variable',system-ui,sans-serif";
const mono = "'IBM Plex Mono',ui-monospace,monospace";
type Pick = "slot" | Part;
const rotate = (t: number) => t*TAU;
function asVector(p: Vec) { return new Vector3(p.x,p.y,p.z); }

function arcade(scene: Scene) {
  const box=new Model();
  box.slab([0,.253,.03],[5.60,.48,3.59],.30,C.ink,.065);
  box.slab([0,1.187,.04],[5.78,1.71,3.60],.32,C.mintDark,.11,10);
  box.slab([0,.750,-.051],[5.91,.54,3.72],.311,C.dark,.082);
  box.slab([0,.820,-.077],[5.96,.14,3.75],.32,C.red,.022);
  box.slab([0,2.38,.043],[5.86,.42,3.62],.32,C.dark,.078);
  box.slab([0,2.509,.043],[5.91,.115,3.68],.32,C.linen,.038);
  box.slab([0,BED-.044,.052],[5.3,.086,3.29],.14,C.pool,.02);
  box.box([0,4.29,1.618],[5.45,3.665,.18],C.mintDark);
  box.box([0,4.321,1.514],[5.28,3.46,.04],C.pool);
  // Light lines and rivets are baked into the shell, not separate UI widgets.
  for(const x of [-2.71,2.71]){
    for (const z of [-1.48,1.55]) {
      box.slab([x,4.33,z],[.34,3.65,.33],.131,C.mintDark,.046,8);
      box.box([x,4.32,z-.174],[.082,3.43,.040],C.linen);
      for(const y of [2.67,5.98]) box.ball([x,y,z-.205],[.082,.082,.045],C.gold,8);
    }
    for(let i=0;i<9;i++) box.box([x*.875+i*.08,.995,-1.785],[.032,.22,.022],C.bronze,0,.32);
  }
  box.slab([0,6.27,0],[6.02,.52,3.82],.35,C.mintDark,.081);
  box.slab([0,6.645,0],[5.98,.49,3.779],.352,C.ink,.087);
  box.slab([0,6.887,0],[5.89,.093,3.731],.358,C.gold,.029);
  box.slab([0,6.051,0],[5.91,.15,3.728],.35,C.linen,.038);
  for(const x of [-2.57,2.57]) for(let i=0;i<3;i++)
    box.ball([x,6.38+.152*i,-1.921],[.102,.102,.107],i===0?C.vermilion:C.gold,10);
  for(let i=0;i<19;i++) box.ball([-2.36+i*.262,6.095,-1.881],[.086,.082,.121],C.linen,6);
  // Coin slot and two little front tray supports.
  box.slab([0,.80,-1.85],[1.556,.672,.203],.14,C.linen,.044);
  box.box([0,.80,-1.967],[1.262,.418,.09],C.ink);
  box.box([0,.955,-2.015],[1.3,.055,.041],C.bronze);
  const crate=box.mesh("Pier 03 repair cabinet",scene);
  const runway = new Model();
  runway.slab([0,1.306,-2.25],[5.54,.21,1.66],.243,C.red,.07,10);
  runway.slab([0,1.429,-2.268],[5.5,.075,1.66],.23,C.bronze,.026);
  for(const p of [COIN.x,FLAP.x]){
    runway.slab([p,1.477,-2.66],[1.67,.094,.92],.14,C.black,.023,7);
    runway.slab([p,1.294,-3.02],[1.65,.262,.111],.043,C.linen,.024);
  }
  runway.slab([SLOT.x,1.472,SLOT.z],[1.21,.19,.81],.155,C.dark,.047,8);
  runway.slab([SLOT.x,1.565,SLOT.z],[1.03,.095,.64],.127,"#130F1C",.028,8);
  runway.mesh("Prize tray and empty Grab socket",scene);
  ink(scene,"Brushed fascia",[0,6.865,.014],5.67,3.54,(ctx,w,h)=>{
    ctx.fillStyle="#a66d55";ctx.fillRect(0,0,w,h);
    ctx.strokeStyle="#b07559";ctx.lineWidth=1;
    for(let i=0;i<130;i++){
      const n=(i+.5)*h/130;ctx.beginPath();ctx.moveTo(0,n);ctx.lineTo(w,n);ctx.stroke();
    }
    ctx.strokeStyle="#f1bc86";ctx.lineWidth=2;ctx.strokeRect(w*.028,h*.058,w*.944,h*.882);
    print(ctx,"SERIAL 006",w*.86,h*.816,h*.082,"#704750",w*.2,mono);
  },tilt,125);
  ink(scene,"Title enamel",[0,6.525,-1.928],4.68,.64,(ctx,w,h)=>{
    ctx.fillStyle=C.ink;ctx.fillRect(0,0,w,h);
    ctx.strokeStyle=C.bronze;ctx.lineWidth=h*.035;ctx.strokeRect(w*.008,h*.045,w*.984,h*.91);
    const white=C.white;
    print(ctx,"CATCH YOUR CONTROLS",w*.5,h*.435,h*.48,white,w*.895,manrope);
    print(ctx,"PIER 03   /   SERVICE CIRCUIT",w*.5,h*.789,h*.168,C.gold,w*.717,mono);
  },0,188);
  ink(scene,"Chute stencil",[0,.785,-2.046],1.22,.334,(ctx,w,h)=>{
    print(ctx,"PRIZE  ↓",w*.5,h*.53,h*.42,C.linen,w*.92,mono);
  });
  ink(scene,"Backlit schematic",[0,4.324,1.468],5.19,3.38,(ctx,w,h)=>{
    const g=ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,"#163444");g.addColorStop(.67,"#28636C");g.addColorStop(1,"#86AD8E");
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.fillStyle="#FFE3A0";ctx.globalAlpha=.88;
    ctx.beginPath();ctx.arc(w*.81,h*.26,h*.126,Math.PI,0);ctx.fill();
    for(let j=0;j<8;j++){
      ctx.strokeStyle="#A1D9CD";ctx.globalAlpha=.18;ctx.lineWidth=Math.max(1,w/680);
      ctx.beginPath();ctx.moveTo(w*.068,h*(.14+j*.102));ctx.lineTo(w*.931,h*(.14+j*.102));ctx.stroke();
    }
    for(let j=0;j<15;j++){
      ctx.strokeStyle="#B6E9D1";ctx.globalAlpha=j%4===0?.37:.16;ctx.lineWidth=1;
      ctx.beginPath();ctx.moveTo(w*(.071+j*.061),h*.123);ctx.lineTo(w*(.071+j*.061),h*.867);ctx.stroke();
    }
    ctx.globalAlpha=.68;
    ctx.fillStyle="#C2E8DB";ctx.font="600 "+Math.round(h*.035)+"px "+mono;ctx.textAlign="left";
    ctx.fillText("01  /  CARRIAGE TRAVEL",w*.085,h*.198);
    ctx.fillText("02  /  CATCH BED",w*.085,h*.825);
    ctx.globalAlpha=.64;
    for(let i=0;i<25;i++){
      const x=w*(.04+((i*37)%95)/100),y=h*(.12+((i*43)%59)/100);
      ctx.beginPath();ctx.arc(x,y,h*(.003+(i%7===0?.004:0)),0,TAU);ctx.fill();
    }
  });
  ink(scene,"Carpet contact",[.07,.009,.057],8.31,6.53,shade,tilt,90);
  ink(scene,"Carpet occlusion",[0,.017,0],6.9,5.51,shade,tilt,90);
  const soft = new Model(), ball=["#AD6559","#C47D66","#DCAB7A","#719298","#637F8D","#496A76"];
  for(let j=0;j<8;j++)for(let i=0;i<18;i++){
    const x=(i-8.5)*.293 + Math.sin(j*47+i*15)*.058, z=(j-3.5)*.371;
    if((x < -1.36 && z < -.59)||Math.hypot(x-TARGET.x,z-TARGET.z) < .53)continue;
    const r=.26+.057*Math.cos(j*11+i*37);
    soft.ball([x,BED+.012+.034*Math.cos(i*31+j*6.93),z],[r,r,r],ball[(j*31+i*5+Math.floor(j*i*.25))%6],5);
  }
  soft.mesh("Felt ball pit",scene);
  const chute=new Model();
  chute.slab([-1.85,BED+.082,-.96],[1.28,.136,1.01],.17,C.bronze,.03);
  chute.slab([-1.85,BED+.149,-.96],[1.10,.046,.83],.156,C.ink,.012);
  chute.mesh("Prize chute",scene);
  return crate;
}
function gantry(scene:Scene){
  const rail=new Model();
  for(const x of [-2.316,2.316])rail.cylinder([x,5.93,.035],.045,2.91,C.bronze,.045,10,tilt);
  rail.mesh("Travel rails",scene);
  const bridge=new Model();
  bridge.cylinder([0,0,0],.068,4.93,C.ink,.068,16,0,tilt);
  bridge.cylinder([0,.025,-.03],.042,4.86,C.gold,.042,14,0,tilt);
  const bar=bridge.mesh("Sliding rail",scene);
  const lift=new Model();lift.slab([0,0,0],[.5,.27,.54],.091,C.dark,.03);
  lift.slab([0,-.106,0],[.449,.214,.45],.08,C.red,.026);
  const spool=lift.mesh("Motor spool",scene);
  const wire=new Model();wire.cylinder([0,-.5,0],.026,1,C.ink,.026,10);
  const cable=wire.mesh("Steel cable",scene);
  const head=new Model();
  head.cylinder([0,.141,0],.069,.156,C.bronze,.069,14);
  head.cylinder([0,0,0],.241,.236,C.red,.215,24);
  head.cylinder([0,-.087,0],.226,.114,C.linen,.26,22);
  head.cylinder([0,-.166,0],.192,.076,C.dark,.231,20);
  head.ball([0,.023,-.239],[.10,.087,.085],C.gold,8);
  const claw=head.mesh("Claw motor",scene);
  const arms: Mesh[]=[];
  for(let i=0;i<3;i++){
    const jaw=new Model();
    const curve: Point[]=[];
    for(let j=0;j<=13;j++){
      const t=j/13;
      curve.push([0,-1.106*t-.087*Math.sin(t*Math.PI),-.23-.44*Math.sin(t*Math.PI*.85)]);
    }
    for(let j=1;j<curve.length;j++){
      const n=1-j*.021;
      jaw.beam(curve[j-1],curve[j],.099*n,.101*n,j<10?C.linen:C.gold);
      jaw.ball(curve[j],[.103*n,.109*n,.105*n],j<10?C.linen:C.gold,5);
    }
    jaw.cylinder([0,0,-.225],.091,.108,C.bronze,.091,16,0,tilt);
    const pivot=new Mesh("Grip pivot "+i,scene);
    pivot.isPickable=false; pivot.parent=claw; pivot.rotation.y=rotate(i/3)-.272;
    const finger=jaw.mesh("Forged finger "+i,scene); finger.parent=pivot;finger.position.y=-.12;arms.push(finger);
  }
  return (g:ReturnType<CatchMachine["crane"]>)=>{
    const y=5.39-g.descent;
    bar.position.set(0,5.985,g.z);
    spool.position.set(g.x,5.972,g.z);
    cable.position.set(g.x,5.745,g.z);
    cable.scaling.y=5.79-y;
    claw.position.set(g.x,y,g.z);
    for(const arm of arms)arm.rotation.x=.177-g.grip*.34;
  };
}

function surfaceMaterial(scene:Scene,name:string,hex:string) {
  const mat=new StandardMaterial(name,scene);mat.disableLighting=true;
  mat.emissiveColor=Color3.FromHexString(hex);mat.specularColor=Color3.Black();return mat;
}

export function buildScene(canvas:HTMLCanvasElement,game:CatchMachine){
  const engine=new Engine(canvas,true,{alpha:true,premultipliedAlpha:false, stencil:false, doNotHandleContextLost:false});
  // The full island is crisp at at most 1.6x backing density; no post-processing pass.
  engine.setHardwareScalingLevel(1/Math.min(1.6,window.devicePixelRatio || 1));
  const scene=new Scene(engine);
  scene.clearColor=new Color4(0,0,0,0);
  scene.ambientColor=Color3.FromHexString("#373141");
  // The host handles exactly one real, bounded ray per interaction.
  scene.skipPointerMovePicking=true;
  scene.skipPointerDownPicking=true;
  scene.skipPointerUpPicking=true;
  const cam=new FreeCamera("Repair bay",new Vector3(3.12,8.48,-20.3),scene);
  cam.mode=Camera.ORTHOGRAPHIC_CAMERA;cam.inputs.clear();cam.minZ=.1;cam.maxZ=62;
  cam.setTarget(new Vector3(0,3.36,.03));
  const ambient=new HemisphericLight("Frosted canopy",new Vector3(-.2,.89,-.39),scene);
  ambient.intensity=.80;ambient.diffuse=new Color3(1,.991,.976);ambient.groundColor=new Color3(.661,.562,.616);
  const main=new DirectionalLight("Counter light",new Vector3(.651,-1,.495).normalize(),scene);
  main.intensity=.48;main.diffuse=new Color3(1,.93,.84);
  const fill=new DirectionalLight("Tidepool light",new Vector3(-1,-.28,-.85).normalize(),scene);
  fill.intensity=.38;fill.diffuse=new Color3(.65,.94,1);
  arcade(scene);
  const move=gantry(scene);
  // The actual solid shapes below receive Babylon pointer rays. Neither path is a DOM
  // overlay or a generic button; unbound surfaces remain physically present but inert.
  const metal=new Model();
  metal.slab([0,.057,0],[1.39,.24,.68],.105,"#704654",.071,9);
  metal.slab([0,.151,0],[1.33,.16,.63],.088,C.gold,.048,9);
  metal.slab([0,.23,0],[1.225,.041,.533],.081,"#E7A761",.011,9);
  metal.slab([0,.259,.004],[.745,.022,.121],.040,"#211D2B",.009,8);
  metal.box([0,.265,-.066],[.730,.015,.022],"#FFD796");
  for(const x of [-.50,.50]){
    metal.cylinder([x,.268,0],.064,.024,"#956452",.055,16);
    metal.box([x,.286,0],[.071,.009,.012],"#5B4249",-.32);
  }
  const coin=metal.mesh("Brass coin slot",scene);
  const pedal=new Model();
  pedal.slab([0,0,-.055],[1.47,.097,.638],.119,C.red,.033,10);
  pedal.slab([0,.044,-.061],[1.371,.079,.562],.090,"#DD6E5B",.019,8);
  pedal.slab([0,.09,-.206],[1.0,.037,.093],.044,C.linen,.012,8);
  for(const x of [-.52,.52])
    pedal.cylinder([x,.024,.263],.058,.214,C.bronze,.058,16,0,tilt);
  pedal.cylinder([0,.024,.255],.077,1.42,C.dark,.077,18,0,tilt);
  const flap=pedal.mesh("Hinged coral prize flap",scene);
  flap.setPivotPoint(new Vector3(0,0,.26));
  const parts:Record<Part,Mesh>={CoinSlot:coin,PrizeFlap:flap};
  const anchors:Record<Part,Vec>={CoinSlot:COIN,PrizeFlap:FLAP};
  for(const [id,m] of Object.entries(parts) as [Part,Mesh][]){
    const p=anchors[id];m.position.set(p.x,p.y,p.z);m.isPickable=true;
  }
  const copper = new Model();
  copper.beam([-1.55,1.58,-2.13],[-.65,1.58,-2.28],.036,.022,C.bronze);
  copper.beam([.82,1.58,-2.28],[1.57,1.58,-2.29],.036,.022,C.bronze);
  copper.mesh("Cabinet wiring contacts",scene);
  const keyModel=new Model();
  keyModel.slab([0,.035,0],[.899,.205,.604],.124,C.ink,.039,9);
  keyModel.slab([0,.125,0],[.851,.165,.546],.116,C.gold,.038,9);
  keyModel.slab([0,.182,0],[.76,.054,.473],.109,"#FFD68F",.016,9);
  for(const x of [-.237,-.079,.079,.237])keyModel.cylinder([x,-.097,.05],.022,.123,C.bronze,.023,12);
  const key=keyModel.mesh("The physical Grab switch",scene);
  const stamp=ink(scene,"Grab legend",[0,.211,0],.74,.423,(ctx,w,h)=>{
    print(ctx,"GRAB",w*.5,h*.52,h*.54,C.ink,w*.89,mono);
  },tilt,230);stamp.parent=key;
  const cavity=ink(scene,"Empty socket stencil",[SLOT.x,1.620,SLOT.z],.97,.588,(ctx,w,h)=>{
    ctx.strokeStyle="#F69478";ctx.lineWidth=h*.023;ctx.setLineDash([h*.078,h*.045]);
    ctx.strokeRect(w*.08,h*.12,w*.84,h*.76);ctx.setLineDash([]);
    print(ctx,"EMPTY",w*.5,h*.526,h*.39,"#F69478",w*.65,mono);
  },tilt,190);
  const ring=CreateTorus("Aim indicator",{diameter:.81,thickness:.039,tessellation:48},scene);
  ring.isPickable=false;const ringMat=surfaceMaterial(scene,"Aim glow",C.linen);ring.material=ringMat;
  const marker=new Model();
  for(const i of [0,1,2,3]){
    const a=rotate(i/4), pt=(r:number):Point=>[r*Math.cos(a),0,r*Math.sin(a)];
    marker.beam(pt(.49),pt(.621),.025,.018,"#FFF9D1");
  }
  const marks=marker.mesh("Aim tick marks",scene);
  const guard=new Model();
  guard.slab([TARGET.x,BED+.05,TARGET.z],[.866,.067,.709],.155,C.pool,.019);
  guard.mesh("Felt relief at lost switch",scene);
  const socketMat=surfaceMaterial(scene,"Wiring glow",C.mint);
  const rings={} as Record<Part,Mesh>;
  for(const id of ["CoinSlot","PrizeFlap"] as const){
    const p=anchors[id], r=CreateTorus(id+" circuit lit",{diameter:1.55,thickness:.025,tessellation:40},scene);
    rings[id]=r;r.material=socketMat;r.isPickable=false;
    r.position.set(p.x,p.y-.047,p.z);r.scaling.z=.55;
  }
  const sparks: Mesh[]=[];
  const flare=surfaceMaterial(scene,"Hot brass particles","#FFD78A");
  for(let i=0;i<8;i++){
    const shard=new Model();shard.ball([0,0,0],[.040,.049,.040],"#FFE3A0",6);
    const mesh=shard.mesh("Key impact "+i,scene);mesh.material?.dispose();mesh.material=flare;mesh.setEnabled(false);sparks.push(mesh);
  }
  const screenLabels: Partial<Record<Part,Mesh>>={};
  let bindings=new Map<Part,PartKey>();
  function syncWires(next: readonly PartKey[]){
    bindings=new Map(next.map(n=>[n.partId,n]));
    for(const id of ["CoinSlot","PrizeFlap"] as const){
      const p=anchors[id],b=bindings.get(id);
      const old=screenLabels[id];
      if(old){old.dispose(false,true);delete screenLabels[id];}
      const object=id==="CoinSlot"?"COIN SLOT":"PRIZE FLAP";
      const role=b?b.binding.toUpperCase():object;
      screenLabels[id]=ink(scene,id+" plaque",[p.x,1.293,-3.09],1.43,.197,(ctx,w,h)=>{
        print(ctx,b?object:role,w*.5,h*(b ? .25 : .51),h*(b ? .335 : .66),C.ink,w*.93,mono);
        if(b) print(ctx,role,w*.5,h*.76,h*.48,"#166357",w*.92,mono);
      },0,250);
    }
  }
  syncWires([]);
  function fit(){
    engine.resize();
    const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
    const aspect=w/h, span=Math.max(8.36,6.95/aspect);
    const shift=aspect>1.47?Math.min(1.25,Math.max(0,(aspect-1.42)*2.12)):0;
    const lift=aspect<.90?-.185:0;
    cam.orthoBottom=-span/2+lift;cam.orthoTop=span/2+lift;
    cam.orthoLeft=-span*aspect/2-shift;cam.orthoRight=span*aspect/2-shift;
    cam.getProjectionMatrix(true);
  }
  fit();
  const resize=new ResizeObserver(()=>{fit();});
  resize.observe(canvas);
  function placeKey(mesh:Mesh,p:Pose){
    mesh.position.set(p.x,p.y,p.z);mesh.rotation.z=p.roll??0;mesh.rotation.y=p.yaw??0;
  }
  const clickAt:{part?:Part; until:number}={until:0};
  function tap(id:Part){clickAt.part=id;clickAt.until=performance.now()+240;}
  let dirty=true, startup=true, motionLast=true, hue="";
  function invalidate(){dirty=true;}
  // StandardMaterial loads shaders lazily in the small browser bundle. An idle
  // cabinet still draws until ready, then wakes once more for the settled frame.
  scene.executeWhenReady(()=>{startup=false;invalidate();});
  engine.onContextRestoredObservable.add(invalidate);
  window.addEventListener("resize",invalidate);
  const layoutDirty=new ResizeObserver(invalidate);layoutDirty.observe(canvas);
  function draw(now:number,animated:boolean) {
    const fraction=Math.max(0,Math.min(1,1-(clickAt.until-now)/240));
    const press= Math.sin(Math.PI*fraction)*(1-.28*fraction);
    const pushed=clickAt.until>now;
    const motion=animated||startup||pushed;
    if(!dirty&&!motion&&!motionLast)return;
    motionLast=motion;dirty=false;
    move(game.crane());
    coin.position.y=COIN.y-(clickAt.part==="CoinSlot"?press*.124:0);
    flap.rotation.x=clickAt.part==="PrizeFlap"?press*.49:0;
    placeKey(key,game.keyPose());
    const lost=game.keyState!=="seated"&&game.keyState!=="restored";
    const aiming=game.canWire && lost;
    key.isPickable=true;
    cavity.setEnabled(lost);
    for(const id of ["CoinSlot","PrizeFlap"] as const)rings[id].setEnabled(aiming&&bindings.has(id));
    const sparkT=game.phase==="loss" ? (game.time-.91)/.31 : -1;
    for(const [i,spark] of sparks.entries()){
      spark.setEnabled(sparkT>=0&&sparkT<1);
      if(spark.isEnabled()){
        const a=i/8*TAU,n=.38+.21*(i%3);
        spark.position.set(TARGET.x+Math.cos(a)*sparkT*n,TARGET.y+.32*Math.sin(Math.PI*sparkT)+.045,TARGET.z+Math.sin(a)*sparkT*n);
        spark.scaling.setAll(1.05-.89*sparkT);
      }
    }
    ring.setEnabled(aiming);marks.setEnabled(aiming);
    if(aiming){
      ring.position.set(game.x,BED+.158,game.z); marks.position.set(game.x,BED+.160,game.z);
      const color=game.targeted?"#B6FFD1":game.braked?"#FFB279":C.linen;
      if(hue!==color){ringMat.emissiveColor=Color3.FromHexString(color);hue=color;}
    }
    scene.render();
  }
  function world(e:PointerEvent){
    const r=canvas.getBoundingClientRect();
    return CreatePickingRay(scene,e.clientX-r.left,e.clientY-r.top,ID,cam);
  }
  function pick(e:PointerEvent):Pick|undefined{
    const ray=world(e);
    const target=PickWithRay(scene,ray,m=>m===key||m===coin||m===flap);
    const hit=target?.pickedMesh;
    if(hit===coin)return "CoinSlot";
    if(hit===flap)return "PrizeFlap";
    if(hit===key && (game.keyState==="seated"||game.keyState==="restored"))return "slot";
    // The vacant slot is inert but must not accidentally aim through into the bin.
    if(game.canWire){
      const v=ray.intersectsPlane(new Plane(0,1,0,-SLOT.y));
      if(v!=null){const p=ray.origin.add(ray.direction.scale(v));
        if(Math.abs(p.x-SLOT.x)<.61 && Math.abs(p.z-SLOT.z)<.43)return "slot";}
    }
    return undefined;
  }
  function aim(e:PointerEvent,dragging:boolean){
    const ray=world(e);
    // A click on the visible key uses that mesh's world X/Z rather than
    // extrapolating through it to a farther point on the sloped-camera bed.
    if(!dragging&&game.keyState==="in-bin"&&PickWithRay(scene,ray,m=>m===key)?.hit)
      return game.aim(key.position.x,key.position.z);
    const distance=ray.intersectsPlane(PLANE);
    if(distance==null)return false;
    const p=ray.origin.add(ray.direction.scale(distance));
    if(!dragging&&(Math.abs(p.x)>2.57||Math.abs(p.z)>1.49))return false;
    return game.aim(p.x,p.z);
  }
  function project(p:Vec){
    const u=Vector3.Project(asVector(p),ID,scene.getTransformMatrix(),cam.viewport.toGlobal(engine.getRenderWidth(),engine.getRenderHeight()));
    const b=canvas.getBoundingClientRect();return {x:b.left+u.x*(b.width/engine.getRenderWidth()),y:b.top+u.y*(b.height/engine.getRenderHeight())};
  }
  function points() {
    return {
      slot:project({...SLOT,y:SLOT.y+.215}),
      key:project({...game.keyPose(),y:game.keyPose().y+.188}),
      target:project({...TARGET,y:BED}),
      coin:project({...COIN,y:COIN.y+.25,z:COIN.z-.08}),
      flap:project({...FLAP,y:FLAP.y+.077,z:FLAP.z-.10})
    };
  }
  function wires(keys:readonly PartKey[]){syncWires(keys);invalidate();}
  function dispose() { resize.disconnect();layoutDirty.disconnect();window.removeEventListener("resize",invalidate);scene.dispose();engine.dispose(); }
  return {draw,engine,aim,pick,points,invalidate,wires,dispose,tap};
}
export type Station=ReturnType<typeof buildScene>;
