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
