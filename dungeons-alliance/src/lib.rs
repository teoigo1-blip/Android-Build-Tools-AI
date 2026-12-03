pub mod combat;
pub mod physics;
pub mod characters;
use num_bigint::BigUint;

#[derive(Clone, Debug)]
pub struct Progress { pub level: BigUint, pub xp: BigUint, pub points: BigUint }
impl Default for Progress {
 fn default()->Self { Self { level:1u32.into(), xp:0u32.into(), points:0u32.into() } }
}
impl Progress {
 pub fn required(&self)->BigUint { &self.level * &self.level * 100u32 }
 pub fn award(&mut self, xp:BigUint) {
  self.xp += xp;
  loop { let cost=self.required(); if self.xp<cost {break;} self.xp-=cost; self.level+=1u32; self.points+=3u32; }
 }
}
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Feature { Entry, Combat, Bridge, Trap, Lever, MovingPlatform, Boss, Exit }
#[derive(Clone, Debug)]
pub struct Room { pub feature:Feature, pub x:u32, pub width:u32, pub enemies:u32 }
#[derive(Clone, Debug)]
pub struct Floor { pub depth:BigUint, pub rooms:Vec<Room> }
pub fn generate(depth:BigUint, seed:u64)->Floor {
 let mut state=seed ^ 0x9e3779b97f4a7c15;
 for digit in depth.to_u64_digits() { state=state.rotate_left(17)^digit; }
 let mut rooms=Vec::new(); let mut x=0;
 let mut add=|feature,width,enemies| { rooms.push(Room{feature,x,width,enemies}); x+=width; };
 add(Feature::Entry,320,0);
 for _ in 0..8 {
  state=state.wrapping_mul(6364136223846793005).wrapping_add(1);
  add(Feature::Combat,640,2+((state>>32)%5) as u32);
  match (state>>40)%3 {
   0=>add(Feature::Bridge,320,0),
   1=>add(Feature::Trap,320,0),
   _=>{add(Feature::Lever,160,0);add(Feature::MovingPlatform,320,0);}
  }
 }
 add(Feature::Boss,960,1);add(Feature::Exit,320,0);
 Floor{depth,rooms}
}
#[cfg(test)]
mod tests {
 use super::*;
 #[test] fn no_level_cap(){let mut p=Progress{level:10000u32.into(),..Default::default()};p.award(p.required());assert_eq!(p.level,10001u32.into());}
 #[test] fn layout_order(){for seed in 0..100 {let f=generate(1u32.into(),seed);assert_eq!(f.rooms.first().unwrap().feature,Feature::Entry);assert_eq!(f.rooms[f.rooms.len()-2].feature,Feature::Boss);assert_eq!(f.rooms.last().unwrap().feature,Feature::Exit);for (i,r) in f.rooms.iter().enumerate(){if r.feature==Feature::MovingPlatform{assert_eq!(f.rooms[i-1].feature,Feature::Lever);}}}}
}

// Biome-specific room modules, deterministic for a floor seed.
pub mod level_design {
 use super::{Floor,Feature};
 use crate::physics::{Body,Platform};
 #[derive(Clone,Copy,Debug,PartialEq,Eq)]
 pub enum Biome { Crypt, Cavern, Volcano, Temple, Castle, Forest }
 pub fn biome(seed:u64)->Biome {
 [Biome::Crypt,Biome::Cavern,Biome::Volcano,Biome::Temple,Biome::Castle,Biome::Forest][(seed%6) as usize]
 }
 #[derive(Clone,Debug)]
 pub struct Layout {pub biome:Biome,pub platforms:Vec<Platform>,pub secrets:Vec<Platform>}
 pub fn layout(floor:&Floor,seed:u64)->Layout {
 let theme=biome(seed);
 let mut platforms=Vec::new();let mut secrets=Vec::new();
 for (i,r) in floor.rooms.iter().enumerate(){
 let x=r.x as f32;let w=r.width as f32;
 if r.feature==Feature::Bridge {
 let gap=48.0+((seed.rotate_left((i%64) as u32)%4) as f32)*8.0;
 platforms.push(Platform{x,y:240.0,width:(w-gap)/2.0});
 platforms.push(Platform{x:x+(w+gap)/2.0,y:240.0,width:(w-gap)/2.0});
 }else{platforms.push(Platform{x,y:240.0,width:w});}
 if r.feature==Feature::Combat {
 let rise=match theme{Biome::Crypt=>48.0,Biome::Cavern=>56.0,Biome::Volcano=>64.0,Biome::Temple=>40.0,Biome::Castle=>56.0,Biome::Forest=>48.0};
 secrets.push(Platform{x:x+w*0.4,y:240.0-rise,width:96.0});
 }
 }
 Layout{biome:theme,platforms,secrets}
 }
 // Exercise the actual fixed-step physics rather than an analytical jump estimate.
 pub fn can_cross(a:Platform,b:Platform)->bool{
 if b.x<=a.x+a.width && b.y==a.y{return true;}
 let mut body=Body{x:a.x+a.width-4.0,y:a.y,vx:0.0,vy:0.0,grounded:true};
 for frame in 0..120{
 body.step(1.0,frame==0,&[a,b]);
 if body.grounded && body.x>=b.x && body.x<=b.x+b.width && body.y==b.y{return true;}
 }
 false
 }
 pub fn main_route_valid(l:&Layout)->bool{!l.platforms.is_empty() && l.platforms.windows(2).all(|p|can_cross(p[0],p[1]))}
 #[test] fn generated_routes_are_crossable(){
 for seed in 0..256 {let f=super::generate(1u32.into(),seed);assert!(main_route_valid(&layout(&f,seed)),"seed {}",seed);}
 }
 #[test] fn impossible_gap_rejected(){
 assert!(!can_cross(Platform{x:0.0,y:240.0,width:100.0},Platform{x:500.0,y:240.0,width:100.0}));
 }
}
