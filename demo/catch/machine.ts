/** Mechanics contain no labels, bindings, pointer targets, or model logic. */
export type Phase = "ready" | "loss" | "rewire" | "grab" | "restored";
export type Vec = Readonly<{ x:number; y:number; z:number }>;
export type Pose = Vec & Readonly<{ roll?:number; yaw?:number }>;
export type Signal = "coin" | "spring" | "clank" | "brake" | "release" | "pedal" | "claw" | "miss" | "catch" | "win";
type Attempt = Readonly<{ x:number; z:number; hit:boolean }>;
type Ratchet = { from:number; to:number; time:number };
export const BED = 2.57;
export const TARGET = { x:1.04, y:BED+.21, z:.43 };
export const SLOT = { x:.20, y:1.64, z:-2.57 };
export const COIN = { x:-1.55, y:1.61, z:-2.58 };
export const FLAP = { x:1.57, y:1.48, z:-2.76 };
export const LOSS_TIME = 1.36;
export const X_LIMIT = 2.02;
export const STEP = .43;
const Z_LIMIT = 1.30;
const RANGE = .37;
const SPEED = .97;
const CHUTE = { x:-1.83, y:BED+.10, z:-.96 };
const TAU=Math.PI*2;
const mix=(a:number,b:number,n:number)=>a+(b-a)*n;
const clamp=(n:number,min:number,max:number)=>Math.min(max,Math.max(min,n));
const progress=(t:number,a:number,b:number)=>clamp((t-a)/(b-a),0,1);
const smooth=(n:number)=>n*n*(3-2*n);
const s=(t:number,a:number,b:number)=>smooth(progress(t,a,b));
const blend=(a:Vec,b:Vec,n:number)=>({x:mix(a.x,b.x,n),y:mix(a.y,b.y,n),z:mix(a.z,b.z,n)});
export class CatchMachine {
  phase:Phase="ready";
  time=0;
  epoch=0;
  receipt="";
  x=-.66;
  z=.16;
  braked=false;
  direction:1|-1=1;
  hold=0;
  trace:string[]=[];
  attempt?:Attempt;
  step?:Ratchet;
  onSignal?:(signal:Signal)=>void;
  get canWire(){return this.phase==="rewire";}
  get busy(){return this.phase==="loss"||this.phase==="grab";}
  get targeted(){return Math.hypot(this.x-TARGET.x,this.z-TARGET.z)<=RANGE;}
  get scanReason() { return this.braked ? "brake" : this.hold>0 ? "aim" : "free"; }
  get keyState(){
    if(this.phase==="restored")return "restored";
    if(this.phase==="ready"||(this.phase==="loss"&&this.time<.12))return "seated";
    if(this.phase==="loss"&&this.time<1.17)return "falling";
    if(this.phase==="grab"&&this.attempt?.hit&&this.time>=.67)return "carried";
    return "in-bin";
  }
  private signal(signal:Signal){
    this.trace.push(signal);if(this.trace.length>40)this.trace.shift();this.onSignal?.(signal);
  }
  reset(){
    this.epoch++;this.phase="ready";this.time=0;this.x=-.66;this.z=.16;
    this.braked=false;this.direction=1;this.hold=0;
    this.attempt=undefined;this.step=undefined;this.trace=[];this.receipt="";
  }
  start(){
    if(this.phase!=="ready")return false;
    this.phase="loss";this.time=0;this.epoch++;this.signal("coin");return true;
  }
  aim(x:number,z:number){
    if(!this.canWire||!Number.isFinite(x)||!Number.isFinite(z)||this.step)return false;
    const nx=this.braked?this.x:clamp(x,-X_LIMIT,X_LIMIT), nz=clamp(z,-Z_LIMIT,Z_LIMIT);
    // A brake is real: trying to aim in X while it is latched cannot move X.
    const changed=nx!==this.x||nz!==this.z||this.hold===0;
    if(!changed)return false;
    this.x=nx;this.z=nz;
    this.hold=6;this.receipt="";
    return true;
  }
  releaseAim(){
    if(!this.canWire||this.braked)return;
    this.hold=0;this.receipt="";
  }
  authorize=(kind:"query"|"mutation",name:string)=>kind==="mutation"&&(name==="brake"||name==="pedal"||name==="grab");
  private assertAction(args:Record<string,unknown>){
    if(!this.canWire||args===null||typeof args!=="object"||Array.isArray(args)||Object.keys(args).length)
      throw new Error("That cabinet action isn't available.");
  }
  readonly tools={
    brake:async(args:Record<string,unknown>)=>{
      this.assertAction(args);
      this.braked=!this.braked;
      this.hold=0;this.epoch++;
      this.receipt=this.braked?"Brake on. The rail is held.":"Brake off. Sweeping again.";
      this.signal(this.braked?"brake":"release");return {braked:this.braked};
    },
    pedal:async(args:Record<string,unknown>)=>{
      this.assertAction(args);
      if(this.step)throw new Error("The pedal is still moving.");
      if(this.x+STEP*this.direction > X_LIMIT || this.x+STEP*this.direction < -X_LIMIT)this.direction=this.direction===1?-1:1;
      this.step={from:this.x,to:clamp(this.x+STEP*this.direction,-X_LIMIT,X_LIMIT),time:0};
      this.hold=this.braked?0:1.45;this.epoch++;
      this.receipt="One tooth along the rail.";
      this.signal("pedal");return {stepped:true};
    },
    grab:async(args:Record<string,unknown>)=>{
      this.assertAction(args);
      if(this.step)throw new Error("Wait for the pedal step to finish.");
      this.attempt={x:this.x,z:this.z,hit:this.targeted};
      this.phase="grab";this.time=0;this.epoch++;this.receipt="";
      this.signal("claw");return {accepted:true};
    }
  };
  tick(dt:number){
    if(!Number.isFinite(dt)||dt<=0)return false;
    if(this.canWire){
      let changed=false;
      if(this.step){
        this.step.time+=dt;
        this.x=mix(this.step.from,this.step.to,s(this.step.time,0,.19));
        if(this.step.time>=.19)this.step=undefined;
        changed=true;
      }else if(!this.braked&&this.hold===0) {
        this.x+=SPEED*dt*this.direction;
        if(this.x >= X_LIMIT){this.x=2*X_LIMIT-this.x;this.direction=-1;}
        else if(this.x <=-X_LIMIT){this.x=-2*X_LIMIT-this.x;this.direction=1;}
        changed=true;
      }
      if(this.hold>0){
        this.hold=Math.max(0,this.hold-dt);
        if(this.hold===0)changed=true;
      }
      return changed;
    }
    if(!this.busy)return false;
    const t0=this.time;
    this.time+=dt;
    const at=(t:number)=>t0<t&&this.time>=t;
    if(this.phase==="loss"){
      if(at(.12))this.signal("spring");
      if(at(.94))this.signal("clank");
      if(this.time>=LOSS_TIME){this.phase="rewire";this.time=0;this.epoch++;}
    }else{
      const hit=this.attempt?.hit;
      if(at(.67)&&hit)this.signal("catch");
      if(this.time>=(hit?2.54:1.35)){
        this.phase=hit?"restored":"rewire";this.attempt=undefined;this.time=0;this.epoch++;
        this.braked=false;this.hold=hit?0:1.5;
        this.receipt=hit?"The original Grab key is back.":"Miss. Line up over the brass key.";
        this.signal(hit?"win":"miss");
      }
    }
    return true;
  }
  crane(){
    const t=this.time;
    if(this.phase==="grab"&&this.attempt){
      const a=this.attempt;
      return {
        x:mix(mix(a.x,a.hit?TARGET.x:a.x,s(t,.08,.51)),a.hit?CHUTE.x:a.x,s(t,1.08,1.63)),
        z:mix(mix(a.z,a.hit?TARGET.z:a.z,s(t,.08,.51)),a.hit?CHUTE.z:a.z,s(t,1.08,1.63)),
        descent:1.62*(s(t,.03,.57)-s(t,.70,1.13)),
        grip:s(t,.54,.73)-s(t,a.hit?1.64:1.04,a.hit?1.81:1.2)
      };
    }
    return {x:this.phase==="restored"?CHUTE.x:this.x,z:this.phase==="restored"?CHUTE.z:this.z,descent:0,grip:0};
  }
  keyPose():Pose{
    const t=this.time;
    if(this.keyState==="seated"||this.keyState==="restored")return {...SLOT,yaw:0,roll:0};
    if(this.phase==="loss"){
      if(t>=.94){
        const f=clamp((t-.94)/.23,0,1);
        return {...TARGET,y:TARGET.y+.145*Math.sin(Math.PI*f)*(1-f),roll:.19*(1-f),yaw:-.6};
      }
      const f=progress(t,.12,.94);
      return {...blend(SLOT,TARGET,smooth(f)),y:mix(SLOT.y,TARGET.y,f)+2.58*Math.sin(Math.PI*f),roll:TAU*f,yaw:-.60*f};
    }
    if(this.phase==="grab"&&this.attempt?.hit&&t>=.67) {
      if(t<1.73){
        const k=this.crane();
        return {x:k.x,y:TARGET.y+1.63*s(t,.68,1.10),z:k.z,roll:.13*Math.sin(t*8),yaw:-.6};
      }
      const f=s(t,1.73,2.54);
      return {...blend({x:CHUTE.x,y:TARGET.y+1.63,z:CHUTE.z},SLOT,f),
        y:mix(TARGET.y+1.63,SLOT.y,f)+.32*Math.sin(Math.PI*f),yaw:mix(-.6,0,f),roll:-.18*Math.sin(Math.PI*f)};
    }
    return {...TARGET,yaw:-.6,roll:0};
  }
  snapshot(){
    return { phase:this.phase,keyState:this.keyState,time:this.time,x:this.x,z:this.z,
      braked:this.braked,scanReason:this.scanReason,direction:this.direction,stepping:!!this.step,
      trace:[...this.trace],targeted:this.targeted,epoch:this.epoch };
  }
}
