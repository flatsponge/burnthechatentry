import type { Scene } from "@babylonjs/core/scene.js";
import { CreatePlane } from "@babylonjs/core/Meshes/Builders/planeBuilder.js";
import { DynamicTexture } from "@babylonjs/core/Materials/Textures/dynamicTexture.js";
import { Color3 } from "@babylonjs/core/Maths/math.color.js";
import { StandardMaterial } from "@babylonjs/core/Materials/standardMaterial.js";
import { Model, TAU, type Point } from "../scene/model.js";
import type { Toy } from "./machine.js";

export const colors = {
  red: "#DF3825", cherry: "#AB211D", plum: "#481F2A", shell: "#FFEDD0",
  milk: "#FFF7DC", edge: "#E6AE79", gold: "#FFBB44", brass: "#BB6632",
  mint: "#51CBC2", lake: "#227276", glass: "#B5EDDE", violet: "#884658"
};

type Ctx = CanvasRenderingContext2D;

export function ink(scene: Scene, name: string, p: Point, w: number, h: number, draw: (ctx: Ctx, w: number, h: number) => void, tilt = 0, quality = 180) {
  const mesh = CreatePlane(name, { width: w, height: h }, scene);
  mesh.position.set(...p); mesh.isPickable = false; mesh.rotation.x = tilt;
  const mat = new StandardMaterial(name, scene);
  const x = Math.round(w * quality), y = Math.round(h * quality);
  const texture = new DynamicTexture(name, { width: x, height: y }, scene, true);
  texture.hasAlpha = true;
  draw(texture.getContext() as Ctx, x, y);
  texture.update();
  mat.diffuseTexture = texture; mat.useAlphaFromDiffuseTexture = true;
  mat.emissiveColor = Color3.White(); mat.disableLighting = true;
  mat.specularColor = Color3.Black();
  mesh.material = mat;
  return mesh;
}

export function print(c: Ctx, text: string, x: number, y: number, size: number, color: string, limit: number, font = "'Manrope Variable', sans-serif") {
  c.textAlign = "center"; c.textBaseline = "middle";
  c.fillStyle = color; c.font = "900 " + size + "px " + font;
  c.fillText(text, x, y, limit);
}
function star(ctx: Ctx, x: number, y: number, s: number, paint: string) {
  ctx.save(); ctx.translate(x, y); ctx.fillStyle = paint;
  ctx.beginPath(); ctx.moveTo(0, -s);
  for (let i = 0; i < 4; i++) {
    ctx.quadraticCurveTo(s * .05, -s * .06, s * .75, 0);
    ctx.rotate(Math.PI / 2);
  }
  ctx.fill(); ctx.restore();
}

export function sign(c: Ctx, w: number, h: number) {
  const shine = c.createLinearGradient(0, 0, 0, h);
  shine.addColorStop(0, "#FF7951"); shine.addColorStop(.35, "#F4451F");
  shine.addColorStop(1, "#D43116"); c.fillStyle = shine;
  c.fillRect(0, 0, w, h);
  // Lettered, screen-printed nameplate. Original mandarin mark.
  const unit = h * .71;
  const center = w * .182;
  c.save();
  c.translate(center, h * .532);
  c.fillStyle = "#981720";
  c.beginPath(); c.ellipse(0, 5, unit * .48, unit * .445, 0, 0, TAU); c.fill();
  c.fillStyle = "#FFBF32"; c.strokeStyle = "#FFF5CB"; c.lineWidth = unit * .061;
  c.beginPath(); c.ellipse(0, 0, unit * .475, unit * .439, 0, 0, TAU); c.fill(); c.stroke();
  c.fillStyle = "#095D54";
  c.beginPath(); c.ellipse(unit * .145, -unit * .437, unit * .209, unit * .083, -.4, 0, TAU); c.fill();
  c.fillStyle = "#632423";
  for (const x of [-.155, .14]) {
    c.beginPath(); c.ellipse(unit * x, -.015 * unit, unit * .038, unit * .061, 0, 0, TAU); c.fill();
  }
  c.strokeStyle = "#632423"; c.lineWidth = unit * .035; c.lineCap = "round";
  c.beginPath(); c.arc(0, unit * .045, unit * .069, .26, Math.PI - .26); c.stroke();
  c.restore();
  c.save(); c.translate(w * .562, h * .48); c.transform(1, 0, -.09, 1, 0, 0);
  c.scale(.89, 1);
  c.lineWidth = h * .045; c.lineJoin = "round";
  c.strokeStyle = "#A11B19";
  const family = "'Arial Black', 'Manrope Variable', Arial, sans-serif";
  print(c, "ONE BUTTON", 0, h * .055, h * .89, "#971B22", w * .665, family);
  c.strokeText("ONE BUTTON", 0, h * .045, w * .665);
  print(c, "ONE BUTTON", 0, -.01 * h, h * .89, "#FFF6CC", w * .665, family);
  c.strokeStyle = "#FFF6CC"; c.lineWidth = h * .023;
  c.strokeText("ONE BUTTON", 0, -.01 * h, w * .665);
  c.restore();
  for (const s of [-1, 1]) {
    star(c, w * (.5 + s * .415), h * .47, h * .32, "#FFD550");
    star(c, w * (.5 + s * .452), h * .67, h * .126, "#FFF6CE");
  }
}

export function mural(c: Ctx, w: number, h: number) {
  const sky = c.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, "#135158"); sky.addColorStop(.2, "#289C97");
  sky.addColorStop(.69, "#79E2CC"); sky.addColorStop(1, "#368E86");
  c.fillStyle = sky; c.fillRect(0, 0, w, h);
  const shade = c.createLinearGradient(0, 0, w, 0);
  shade.addColorStop(0, "#0D333CA2"); shade.addColorStop(.17, "#0D333C00");
  shade.addColorStop(.83, "#0D333C00"); shade.addColorStop(1, "#0D333CA2");
  for (const [x, y, s] of [[.14,.42,.042],[.35,.27,.026],[.72,.38,.034],[.92,.58,.04],[.55,.51,.027],[.81,.16,.018],[.23,.65,.023]]) {
    star(c, w * x, h * y, s * h, "#FFF6CA");
  }
  for (let i = 0; i < 57; i++) {
    const x = (1 + Math.sin(i * 19.7)) * w / 2;
    const y = (.45 + Math.sin(i * 43.5) * .34) * h;
    c.fillStyle = "#FDFFDC75"; c.beginPath(); c.arc(x, y, i % 4 + 1, 0, TAU); c.fill();
  }
  for (const [x, y, s] of [[.04,.63,.18],[.31,.57,.086],[.816,.525,.096],[.99,.29,.118]]) {
    c.save(); c.translate(w * x, h * y); c.scale(s * w, s * w);
    c.fillStyle = "#D6F6DCE5";
    for (const [dx, dy, r] of [[-.62,0,.32],[.36,-.04,.43],[0,-.18,.48],[.79,.069,.235]]) {
      c.beginPath(); c.arc(dx, dy, r, 0, TAU); c.fill();
    }
    c.fillRect(-.71,0,1.56,.228); c.restore();
  }
  for (let j = 0; j < 3; j++) {
    c.fillStyle = ["#AAEADA", "#4BB0A9", "#257579"][j];
    c.beginPath(); c.moveTo(-2, h);
    for (let i = 0; i <= 160; i++) c.lineTo(w * i / 160, h * (.71 + .09 * j + .09 * Math.sin(i * .072 + j * 2)));
    c.lineTo(w, h); c.fill();
  }
  c.fillStyle = shade; c.fillRect(0, 0, w, h);
}

export function shade(c: Ctx, w: number, h: number) {
  c.save(); c.scale(w / 2, h / 2);
  const g = c.createRadialGradient(1, 1, 0, 1, 1, 1);
  g.addColorStop(0, "#462023BB"); g.addColorStop(.55, "#5022297B");
  g.addColorStop(.76, "#45272B2D"); g.addColorStop(1, "#59172000");
  c.fillStyle = g; c.fillRect(0, 0, 2, 2);
  c.restore();
}

function face(m: Model, x: number, y: number, z: number, s: number) {
  m.ball([x, y, z], [s * .89, s, s * .72], "#311925", 10);
  m.ball([x - .017, y + .021, z - s * .31], [s * .245, s * .245, s * .17], "#FFF8EE", 5);
}
function stitch(m: Model, a: Point, b: Point, color = "#4D2222", size = .024) {
  m.beam(a, b, size, size, color);
  m.ball(a, [size, size, size], color, 3);
  m.ball(b, [size, size, size], color, 3);
}
function torso(m: Model, hide: string, paw: string, belly: string, z = 0) {
  m.ball([0,.442,z], [1.124,.895,.90], hide, 12);
  m.ball([0,.352,z-.288], [.792,.641,.391], belly, 10);
  for (const s of [-1,1]) {
    m.ball([s*.315,.141,z-.298],[.396,.282,.431],paw,9);
    m.ball([s*.495,.429,z-.24],[.258,.352,.304],hide,8);
  }
}
function capy(m: Model) {
  torso(m,"#BF713D","#874325","#FBB870");
  const tan = "#D98846";
  m.ball([0,.955,.008],[1.51,1.112,1.217],tan,18);
  m.ball([0,.854,-.081],[1.55,.89,1.14],tan,15);
  for (const s of [-1,1]) {
    m.ball([s*.472,1.39,.025],[.34,.36,.25],"#9A542D",12);
    m.ball([s*.472,1.405,-.052],[.211,.219,.122],"#70402C",9);
    m.ball([s*.436,.908,-.55],[.231,.124,.044],"#FF8665",9);
    face(m,s*.412,1.063,-.516,.121);
  }
  // Flat-fronted muzzle: four overlapping wool cushions, a satin nose and a Y seam.
  for (const s of [-1,1]) for (const d of [-1,1])
    m.ball([s*.124,.808+d*.078,-.58],[.405,.352,.345],"#935330",12);
  m.ball([0,.811,-.619],[.604,.467,.316],"#935330",14);
  m.ball([0,.916,-.773],[.186,.104,.074],"#31181C",9);
  stitch(m,[0,.9,-.802],[0,.786,-.791],"#36171C",.028);
  for (const s of [-1,1]) {
    stitch(m,[0,.786,-.791],[s*.075,.749,-.775],"#351B1D",.029);
    stitch(m,[s*.075,.749,-.775],[s*.13,.773,-.764],"#351B1D",.026);
    for(let i=0;i<2;i++) m.ball([s*(.184+.04*i),.845-.06*i,-.752],[.018,.018,.02],"#69321E",4);
  }
  m.ball([-.018,1.661,-.065],[.526,.402,.486],"#FF7314",12);
  m.cylinder([-.018,1.871,-.065],.029,.085,"#555424",.024,8,.18,-.21);
  m.ball([.107,1.888,-.058],[.277,.081,.143],"#3D9845",9);
  m.ball([-.136,1.754,-.238],[.086,.046,.048],"#FFD87B",6);
  for(let i=0;i<4;i++) stitch(m,[-.3+.11*i,1.429,-.25],[-.241+.11*i,1.44,-.25],"#BE7535",.012);
}
function frog(m: Model) {
  torso(m,"#63AD4D","#488F41","#F7EC95");
  m.ball([0,.784,0],[1.365,.958,1.08],"#85CA55",16);
  m.ball([0,.661,-.334],[.928,.594,.501],"#D1E982",11);
  for (const s of [-1,1]) {
    m.ball([.375*s,1.135,-.153],[.571,.568,.54],"#84C951",11);
    m.ball([.375*s,1.145,-.321],[.452,.444,.297],"#FFF9D1",12);
    face(m,.365*s,1.143,-.456,.197);
    m.ball([.405*s,.771,-.441],[.214,.111,.058],"#F9826C",9);
    stitch(m,[0,.751,-.589],[s*.123,.767,-.586]);
    stitch(m,[s*.123,.767,-.586],[s*.226,.828,-.543]);
  }
  m.ball([0,.386,-.465],[.505,.139,.114],"#EE5635",8);
  m.ball([0,.392,-.519],[.135,.144,.086],"#BD2B26",7);
}
function bun(m: Model) {
  torso(m,"#FFD5C6","#F5AAA7","#FFF8DE");
  for (const s of [-1,1]) {
    m.ball([s*.294,1.343,.009],[.431,1.018,.425],"#FFF0D6",12);
    m.ball([s*.294,1.377,-.101],[.279,.836,.287],"#FF9B92",10);
  }
  m.ball([0,.897,-.038],[1.347,1.012,1.052],"#FFF0D6",15);
  for (const s of [-1,1]) {
    face(m,s*.29,.94,-.512,.124);
    m.ball([s*.38,.793,-.459],[.208,.133,.067],"#FA9A90",9);
    stitch(m,[0,.794,-.567],[s*.067,.758,-.552]);
  }
  m.ball([0,.83,-.565],[.139,.081,.048],"#DB6B67",6);
  m.ball([0,.433,-.399],[.484,.162,.204],"#6C8CE4",9);
  m.ball([0,.422,-.489],[.147,.167,.121],"#425391",8);
}

export function plush(toy: Toy, scene: Scene) {
  const m = new Model();
  ({ Capy: capy, Frog: frog, Bun: bun })[toy.id](m);
  const mesh = m.mesh(toy.label, scene);
  mesh.rotation.y = ({ Capy: -.055, Frog: -.29, Bun: .12 })[toy.id];
  return mesh;
}
