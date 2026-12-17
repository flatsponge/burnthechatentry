import type { Scene } from "@babylonjs/core/scene.js";
import { TransformNode } from "@babylonjs/core/Meshes/transformNode.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { CreateTorus } from "@babylonjs/core/Meshes/Builders/torusBuilder.js";
import { Model, TAU, type Point } from "../scene/model.js";
import { ink, sign, mural, plush, shade, print, colors as c } from "./art.js";
import { toys, chute, type Machine } from "./machine.js";

const bed = 2.57;
const gantry = 5.97;
const tilt = Math.PI / 2;

function screw(m: Model, x: number, y: number, z: number, size = .05) {
  m.cylinder([x,y,z],size,.036,c.brass,size,12,tilt);
  m.cylinder([x,y,z-.014],size*.8,.024,c.gold,size*.8,14,tilt);
  m.box([x,y,z-.03],[size*1.04,size*.19,.01],c.plum,0,.4);
}

function shell(scene: Scene) {
  const box = new Model();
  box.slab([0,.16,.03],[5.49,.23,3.54],.31,c.plum,.081);
  box.slab([0,1.22,0],[5.85,2.18,3.66],.36,c.red,.135);
  box.slab([0,.315,0],[5.902,.108,3.708],.329,c.cherry,.036);
  box.slab([0,.369,0],[5.878,.053,3.67],.338,c.gold,.015);
  box.slab([0,2.364,0],[5.932,.39,3.765],.321,c.shell,.074);
  box.slab([0,2.525,0],[5.9,.096,3.723],.32,c.edge,.028);
  box.slab([0,bed-.038,0],[5.42,.076,3.145],.2,"#FFBC73",.029);
  // Side louvers, chrome strips and the four rounded glass stays.
  for (const side of [-1,1]) {
    const x = 2.725 * side;
    box.box([2.938*side,1.19,.14],[.035,1.42,2.28],c.cherry);
    box.box([2.961*side,1.19,.14],[.035,1.33,2.17],c.red);
    for(let i=0;i<10;i++) box.box([2.984*side,1.19,-.64+i*.167],[.027,.61,.063],"#972525",0,0,.22);
    for(const z of [-1.592,1.592]){
      box.slab([x,4.353,z],[.304,3.93,.36],.148,c.shell,.025,9);
      box.slab([x,4.391,z-.023],[.327,3.54,.399],.15,c.red,.02);
      box.slab([x,4.391,z-.168],[.172,3.535,.15],.063,"#FF7546");
      box.box([x,4.391,z-.253],[.061,3.37,.024],"#FFD58D");
      for(const y of [2.67,6.055]){
        box.slab([x,y,z],[.389,.283,.459],.13,c.cherry,.041);
        box.slab([x,y+.039,z-.001],[.407,.227,.469],.13,"#FFD89B",.038);
        screw(box,x,y+.04,z-.245,.051);
      }
    }
    box.box([x*.905,4.36,1.56],[.071,3.63,.036],"#FFFBC6");
    box.box([x*.944,4.36,1.56],[.061,3.63,.038],c.lake);
    screw(box,x*.93,.53,-1.86,.058);
  }
  box.box([0,4.366,1.737],[5.41,3.82,.095],c.lake);
  ink(scene,"Sky silkscreen",[0,4.368,1.673],5.35,3.74,mural);
  box.slab([0,6.248,0],[5.989,.255,3.846],.382,c.cherry,.068);
  box.slab([0,6.62,0],[6.028,.821,3.88],.37,c.red,.171,10);
  box.slab([0,7.004,0],[5.829,.166,3.768],.36,"#FF6A37",.059,9);
  box.slab([0,7.086,0],[5.665,.062,3.64],.341,"#FFBE73",.02);
  box.slab([0,6.226,0],[6.06,.106,3.937],.391,"#FFD465",.033);
  box.slab([0,6.126,0],[5.85,.115,3.719],.308,c.milk,.042);
  // Perimeter lamps flank a printed enamel fascia.
  for (const side of [-1,1]) {
    for(let i=0;i<3;i++) {
      const p: Point = [2.569*side,.211*i + 6.449,-1.944];
      box.cylinder(p,.096,.073,"#AD3721",.096,16,tilt);
      box.ball([p[0],p[1],p[2]-.028],[.147,.151,.093],"#FFF7AD",7);
    }
    box.box([2.96*side,6.628,.134],[.12,.354,2.378],c.cherry);
    box.box([2.969*side,6.628,.134],[.12,.246,2.28],c.gold);
  }
  ink(scene,"One Button",[0,6.654,-1.953],4.84,.723,sign,0,264);
  for(let i=0;i<25;i++) box.ball([-2.431+i*.203,6.082,-1.881],[.16,.101,.1],"#FFFBA9",6);
  // Dotted pitch scale, brass prize aperture and a shallow bank of felt balls.
  for(let i=-20;i<=20;i++) {
    const h = i % 5 === 0 ? .145 : .071;
    box.box([i*.121,2.339+h*.5,-1.891],[i%5===0?.025:.014,h,.011],i===0?c.red:c.brass);
  }
  const { x, z } = chute;
  box.slab([x,bed+.033,z],[1.37,.053,1.15],.227,c.cherry,.016);
  box.slab([x,bed+.093,z],[1.3,.092,1.084],.212,c.gold,.028);
  box.slab([x,bed+.149,z],[1.186,.038,.99],.188,c.plum,.015);
  ink(scene,"Prize chute",[x,bed+.173,z],.979,.632,(ctx,w,h)=>{
    ctx.strokeStyle="#F4A73C"; ctx.lineWidth=w*.052;
    for(const n of [.15,.51]) {
      ctx.beginPath(); ctx.moveTo(w*.25,h*n); ctx.lineTo(w*.5,h*(n+.27)); ctx.lineTo(w*.75,h*n); ctx.stroke();
    }
  },tilt);
  const ballColors = ["#FDC676","#FF8161","#FFE89A","#F04938","#92E1C0","#FFA059","#FFF0BB"];
  for (let j=0;j<12;j++) for(let i=0;i<22;i++) {
    const x=(i-10.5)*.23 + Math.sin(j*47+i*15)*.055;
    const z=(j-5.5)*.25 + .042*Math.cos(i*13+j*46);
    if ((x < -1.14 && z < -.34) || toys.some(t=> Math.hypot(x-t.x,z-t.z)<.67)) continue;
    const r=.226+.032*Math.sin(i*31+j*6.93);
    box.ball([x,bed+.002+.066*Math.sin(i*22.38+j*59),z],[r,r,r],ballColors[(i*4+j*9+Math.floor(j*i*.28))%7],5);
  }
  // Mechanical drawers below the controls.
  box.box([0,.682,-1.855],[2.198,.61,.141],c.cherry);
  box.box([0,.694,-1.927],[2.092,.514,.089],c.plum);
  box.box([0,.69,-1.957],[1.99,.409,.04],"#71242E");
  box.box([0,.895,-1.994],[2.196,.09,.157],c.edge);
  ink(scene,"Collection slot",[0,.542,-1.992],1.687,.255,(ctx,w,h)=>{
    print(ctx,"▼   PRIZE   ▼",w*.5,h*.51,h*.61,"#FFF9D1",w);
  });
  for (const side of [-1,1]) {
    for(let i=0;i<6;i++) box.box([side*(1.39+i*.14),.68,-1.851],[.06,.297,.046],c.cherry,0,-.21);
    screw(box,2.452*side,.667,-1.877,.086);
  }
  const cabinet = box.mesh("Enamel, edge rolls and cabinet",scene);
  (cabinet.material as StandardMaterial).specularColor = new Color3(.13,.085,.037);
  const deck = new Model();
  deck.slab([0,.0,0],[5.717,.48,1.527],.298,c.cherry,.082,9);
  deck.slab([0,.164,0],[5.756,.237,1.616],.277,c.milk,.065,9);
  deck.slab([0,.289,0],[5.402,.083,1.434],.226,c.edge,.026);
  deck.slab([0,.336,0],[5.29,.08,1.383],.215,c.plum,.023);
  deck.slab([0,.37,0],[5.14,.056,1.247],.195,"#803E31",.022);
  for(const s of [-1,1]) for(const u of [-1,1]) {
    deck.cylinder([s*2.675,.294,.456*u],.048,.035,c.brass,.048,16);
    deck.cylinder([s*2.675,.316,.456*u],.038,.017,c.gold,.038,16);
  }
  const stand = deck.mesh("Lacquered control plinth", scene);
  stand.rotation.x = -1.074; stand.position.set(0,1.461,-1.878);
  // Glancing acrylic reflections; leave the central target unobstructed.
  ink(scene,"Acrylic door",[0,4.348,-1.781],5.208,3.508,(ctx,w,h)=>{
    const g = ctx.createLinearGradient(0,0,0,h);
    g.addColorStop(0,"#FFFDEF15");g.addColorStop(.31,"#FFE5E102");g.addColorStop(.85,"#FFF8F311");g.addColorStop(1,"#86BDD738");
    ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
    ctx.transform(1,0,-.386,1,0,0);
    for (const [x,v,a] of [[.06,.019,.19],[.11,.124,.145],[.26,.017,.23],[.952,.061,.061],[1.047,.015,.15],[1.147,.252,.146]]) {
      ctx.globalAlpha=a;ctx.fillStyle="#FFFDF8";ctx.fillRect(x*w,0,v*w,h);
    }
  });
  return cabinet;
}

function hook(scene: Scene, game: Machine) {
  const head = new Model();
  head.cylinder([0,.117,0],.149,.319,c.brass,.107,26);
  head.cylinder([0,0,0],.307,.166,c.cherry,.259,36);
  head.cylinder([0,.023,0],.298,.105,c.red,.267,36);
  head.cylinder([0,-.142,0],.281,.119,c.milk,.321,32);
  head.cylinder([0,-.234,0],.219,.071,c.plum,.277,32);
  head.cylinder([0,-.282,0],.191,.062,c.gold,.241,32);
  head.ball([0,.014,-.296],[.105,.105,.05],"#FFFFA5",7);
  const claw = head.mesh("Claw motor",scene);
  const arms: typeof claw[] = [];
  for(let i=0;i<3;i++) {
    const pivot = new TransformNode("Pivot "+i,scene);
    pivot.rotation.y=TAU*i/3-.259; pivot.parent=claw;
    const jaw = new Model();
    // A continuous three-link crook, with tapering brass tips.
    const curve: Point[] = [];
    for(let j=0;j<=16;j++) {
      const t=j/16, u=1-t;
      curve.push([0,-1.106*t-.087*Math.sin(t*Math.PI),-.225 - .674*3*t*u*u - .651*3*t*t*u-.408*t*t*t]);
    }
    for (let j=1;j<curve.length;j++) {
      const taper = 1-j*.023;
      jaw.beam(curve[j-1],curve[j],.102*taper,.097*taper,j>12?c.gold:"#F6E2BC");
      jaw.ball(curve[j],[.105*taper,.106*taper,.106*taper],j>12?c.gold:"#F6E2BC",4);
    }
    jaw.cylinder([0,-.002,-.251],.112,.125,c.red,.112,22,0,tilt);
    jaw.cylinder([0,-.002,-.251],.062,.162,c.gold,.062,22,0,tilt);
    const arm=jaw.mesh("Forged finger "+i,scene);
    arm.parent=pivot;arm.position.y=-.12;arms.push(arm);
  }
  const grate = new Model();
  for(const x of [-2.32,2.32]) grate.cylinder([x,gantry,0],.061,3.05,c.edge,.063,10,tilt);
  grate.mesh("Depth rails",scene);
  const bridge = new Model();
  bridge.cylinder([0,0,0],.087,4.98,c.plum,.087,18,0,tilt);
  bridge.cylinder([0,.04,-.03],.061,4.893,c.gold,.061,18,0,tilt);
  const carriage=bridge.mesh("Sliding rail",scene);
  const stop = new Model();
  stop.slab([0,0,0],[.594,.255,.529],.078,c.plum,.052);
  stop.slab([0,-.102,0],[.601,.16,.561],.1,c.cherry,.036);
  stop.cylinder([0,-.249,0],.113,.129,c.edge,.189,24);
  const reel=stop.mesh("Reel",scene);
  const wire=new Model(); wire.cylinder([0,-.5,0],.036,1,c.plum,.036,10);
  const cable=wire.mesh("Steel cable",scene);
  return ()=>{
    carriage.position.set(0,gantry,game.z);
    reel.position.set(game.x,gantry,game.z);
    const top=5.35-game.descent;
    cable.position.set(game.x,gantry-.254,game.z);
    cable.scaling.y=gantry-top-.42;
    claw.position.set(game.x,top,game.z);
    for (const [i,arm] of arms.entries()) {
      arm.rotation.x=.203 - game.grip*.266;
      arm.rotation.z=game.pass ? Math.sin(game.pass.clock*9+i*.1)*.025 : 0;
    }
  };
}

export function cabinet(scene: Scene, game: Machine) {
  shell(scene);
  ink(scene,"Floor contact",[.07,.009,.057],8.31,6.53,shade,tilt);
  ink(scene,"Floor occlusion",[0,.017,0],6.9,5.51,shade,tilt);
  const move = hook(scene,game);
  const prizes = toys.map(toy => ({
    toy, mesh: plush(toy,scene),
    shadow: ink(scene,"Contact "+toy.id,[toy.x,bed+.021,toy.z],1.921,1.596,shade,tilt),
  }));
  const ring = CreateTorus("Aim ring", {diameter: 1.362, thickness:.061,tessellation:54},scene);
  ring.material = new StandardMaterial("Ring glow",scene);
  const light=ring.material as StandardMaterial; light.disableLighting=true;
  const guide=ink(scene,"Optical guide",[0,0,0],.026,2.243,(ctx,w,h)=>{
    ctx.fillStyle="#FFF7AB89";for(let i=0;i<12;i++)ctx.fillRect(0,i*h/12,w,h/24);
  });
  return ()=>{
    move();
    for(const {toy,mesh,shadow} of prizes) {
      const pose=game.pose(toy);
      mesh.position.set(pose.x,bed+.064+pose.y,pose.z);
      mesh.rotation.z = pose.roll;
      const visible=!game.won.has(toy.id);
      mesh.setEnabled(visible);
      shadow.setEnabled(visible && pose.y < .28);
    }
    const aiming = !game.pass && game.scanning;
    ring.setEnabled(aiming); guide.setEnabled(aiming);
    if (aiming) {
      ring.position.set(game.x,bed+.181,game.z);
      guide.position.set(game.x,3.803,game.z);
      light.emissiveColor = Color3.FromHexString(game.target ? "#E9FF6E" : "#FFFADD");
    }
  };
}
