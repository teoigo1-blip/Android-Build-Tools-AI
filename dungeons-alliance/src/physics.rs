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
