#[derive(Clone,Copy,Debug)]
pub struct Body {pub x:f32,pub y:f32,pub vx:f32,pub vy:f32,pub grounded:bool}
#[derive(Clone,Copy,Debug)]
pub struct Platform {pub x:f32,pub y:f32,pub width:f32}
impl Body {
 pub fn step(&mut self,axis:f32,jump:bool,platforms:&[Platform]){
 self.step_surfaces(axis,jump,platforms.iter());
 }
 pub fn step_surfaces<'a>(&mut self,axis:f32,jump:bool,platforms:impl Iterator<Item=&'a Platform>){
 let dt=1.0/60.0;
 self.vx=axis.clamp(-1.0,1.0)*220.0;
 if jump && self.grounded {self.vy=-420.0;}
 self.vy=(self.vy+980.0*dt).min(900.0);
 let old_y=self.y;
 self.x+=self.vx*dt;self.y+=self.vy*dt;self.grounded=false;
 if self.vy>=0.0 {
 let landing=platforms.filter(|p|self.x>=p.x && self.x<=p.x+p.width && old_y<=p.y && self.y>=p.y).min_by(|a,b|a.y.total_cmp(&b.y));
 if let Some(p)=landing {self.y=p.y;self.vy=0.0;self.grounded=true;}
 }
 }
}
#[derive(Clone,Copy,Debug)]
pub struct Lift {pub platform:Platform,pub low:f32,pub high:f32,pub enabled:bool}
impl Lift {
 pub fn toggle(&mut self){self.enabled=!self.enabled;}
 pub fn step(&mut self){let target=if self.enabled{self.high}else{self.low};self.platform.y+=(target-self.platform.y).clamp(-2.0,2.0);}
}
#[test] fn lands(){let mut b=Body{x:10.0,y:0.0,vx:0.0,vy:0.0,grounded:false};for _ in 0..120{b.step(0.0,false,&[Platform{x:0.0,y:100.0,width:100.0}]);}assert!(b.grounded);assert_eq!(b.y,100.0);}

impl Lift {
 /// Advance the lift and carry a grounded rider before the next physics tick.
 pub fn step_with_rider(&mut self, body: &mut Body) {
  let old = self.platform;
  let riding = body.grounded && (body.y-old.y).abs()<0.01
   && body.x>=old.x && body.x<=old.x+old.width;
  self.step();
  if riding { body.y += self.platform.y-old.y; }
 }
}
#[test]
fn lift_carries_rider_in_both_directions() {
 let mut lift=Lift{platform:Platform{x:0.0,y:240.0,width:96.0},low:240.0,high:144.0,enabled:true};
 let mut body=Body{x:48.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
 for _ in 0..60 {
  lift.step_with_rider(&mut body);
  body.step(0.0,false,&[lift.platform]);
  assert!(body.grounded);
  assert_eq!(body.y,lift.platform.y);
 }
 assert_eq!(body.y,144.0);
 lift.toggle();
 for _ in 0..60 {
  lift.step_with_rider(&mut body);
  body.step(0.0,false,&[lift.platform]);
  assert!(body.grounded);
 }
 assert_eq!(body.y,240.0);
}
#[test]
fn lift_does_not_carry_airborne_or_external_body() {
 let mut lift=Lift{platform:Platform{x:0.0,y:240.0,width:96.0},low:240.0,high:144.0,enabled:true};
 let mut body=Body{x:48.0,y:240.0,vx:0.0,vy:0.0,grounded:false};
 lift.step_with_rider(&mut body);
 assert_eq!(body.y,240.0);
 body.x=120.0;body.y=lift.platform.y;body.grounded=true;
 lift.step_with_rider(&mut body);
 assert_eq!(body.y,238.0);
}
