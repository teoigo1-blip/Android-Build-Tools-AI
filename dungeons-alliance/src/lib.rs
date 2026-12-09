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
  // Sum squared level costs exactly, then find the affordable level count.
  // Exponential bracketing and binary search avoid one iteration per level.
  let cost = |n: &BigUint| -> BigUint {
   let end = &self.level + n;
   let prefix = |x: &BigUint| -> BigUint {
    if *x == BigUint::from(0u32) { return 0u32.into(); }
    x * (x - 1u32) * (x * 2u32 - 1u32) / 6u32
   };
   (prefix(&end) - prefix(&self.level)) * 100u32
  };
  let mut lo = BigUint::from(0u32);
  let mut hi = BigUint::from(1u32);
  while cost(&hi) <= self.xp { lo = hi.clone(); hi *= 2u32; }
  while &hi - &lo > BigUint::from(1u32) {
   let mid = (&hi + &lo) / 2u32;
   if cost(&mid) <= self.xp { lo = mid; } else { hi = mid; }
  }
  self.xp -= cost(&lo);
  self.level += &lo;
  self.points += lo * 3u32;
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
 let sections=6+((state ^ (state>>32))%5) as usize;
 for _ in 0..sections {
  state=state.wrapping_mul(6364136223846793005).wrapping_add(1);
  let width=[576,640,704,768][((state>>24)&3) as usize];
  add(Feature::Combat,width,2+((state>>32)%5) as u32);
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
 #[test] fn floor_shapes_vary(){
  let mut counts=std::collections::BTreeSet::new();
  let mut widths=std::collections::BTreeSet::new();
  for seed in 0..256 {
   let f=generate(1u32.into(),seed);
   let combat:Vec<_>=f.rooms.iter().filter(|r|r.feature==Feature::Combat).collect();
   assert!((6..=10).contains(&combat.len()));
   counts.insert(combat.len());
   widths.extend(combat.iter().map(|r|r.width));
  }
  assert_eq!(counts.len(),5);assert_eq!(widths.len(),4);
 }
 #[test] fn bulk_xp_matches_incremental_costs(){
  for start in [1u32, 7, 10000] {
   for count in [0u32, 1, 2, 17, 100] {
    let mut p=Progress{level:start.into(),..Default::default()};
    let xp:BigUint=(start..start+count).map(|l| BigUint::from(l)*l*100u32).sum();
    p.award(xp+37u32);
    assert_eq!(p.level,BigUint::from(start+count));
    assert_eq!(p.points,BigUint::from(count*3));
    assert_eq!(p.xp,BigUint::from(37u32));
   }
  }
 }
 #[test] fn bulk_xp_handles_billion_levels(){
  let n=BigUint::from(1_000_000_000u32);
  let xp=&n*(&n+1u32)*(&n*2u32+1u32)/6u32*100u32;
  let mut p=Progress::default();p.award(xp);
  assert_eq!(p.level,&n+1u32);assert_eq!(p.points,&n*3u32);assert_eq!(p.xp,0u32.into());
 }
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
 // Mix the full arbitrary-precision depth into the layout seed.
 let seed=floor.depth.to_u64_digits().iter().fold(seed,|acc,d|acc.rotate_left(17)^d);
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
 // Optional side ledges use separate spans so each jump and return can be validated.
 let modules:&[(f32,f32,f32)]=match theme {
  Biome::Crypt=>&[(0.12,32.0,72.0),(0.76,48.0,64.0)],
  Biome::Cavern=>&[(0.08,56.0,80.0)],
  Biome::Volcano=>&[(0.76,64.0,64.0)],
  Biome::Temple=>&[(0.12,40.0,96.0),(0.76,40.0,80.0)],
  Biome::Castle=>&[(0.10,48.0,80.0),(0.76,56.0,72.0)],
  Biome::Forest=>&[(0.12,32.0,88.0)],
 };
 for &(offset,height,width) in modules {
  secrets.push(Platform{x:x+w*offset,y:240.0-height,width});
 }
 }
 }
 Layout{biome:theme,platforms,secrets}
 }
 // Exercise the actual fixed-step physics rather than an analytical jump estimate.
 pub fn can_cross(a:Platform,b:Platform)->bool{
 if b.x+b.width<a.x || b.x<a.x{return false;}
 if b.x<=a.x+a.width && b.y==a.y{return true;}
 let mut body=Body{x:a.x+a.width-4.0,y:a.y,vx:0.0,vy:0.0,grounded:true};
 for frame in 0..120{
 body.step(1.0,frame==0,&[a,b]);
 if body.grounded && body.x>=b.x && body.x<=b.x+b.width && body.y==b.y{return true;}
 }
 false
 }
 pub fn main_route_valid(l:&Layout)->bool{!l.platforms.is_empty() && l.platforms.windows(2).all(|p|can_cross(p[0],p[1]))}
 // Mirror horizontal coordinates to exercise the same physics for return routes.
 pub fn can_return(a:Platform,b:Platform)->bool {
  let mirror=|p:Platform| Platform{x:-p.x-p.width,y:p.y,width:p.width};
  can_cross(mirror(a),mirror(b))
 }
 pub fn return_route_valid(l:&Layout)->bool {
  !l.platforms.is_empty() && l.platforms.windows(2).all(|p|can_return(p[1],p[0]))
 }
 #[test] fn generated_bridge_routes_allow_backtracking(){
  for depth in 1..=6u32 {for seed in 0..256 {
   let f=super::generate(depth.into(),seed);
   assert!(return_route_valid(&layout(&f,seed)),"depth {} seed {}",depth,seed);
  }}
 }
 #[test] fn return_validator_rejects_impossible_gap(){
  let a=Platform{x:500.0,y:240.0,width:100.0};
  let b=Platform{x:0.0,y:240.0,width:100.0};
  assert!(!can_return(a,b));
  assert!(!can_return(b,a));
 }

 // Validate both the jump onto a secret ledge and the return to its base.
 pub fn secret_reachable(l:&Layout,secret:Platform)->bool{
  l.platforms.iter().any(|base|{
   if secret.x<base.x+8.0 || secret.x+secret.width+16.0>base.x+base.width{return false;}
   let mut body=Body{x:secret.x-8.0,y:base.y,vx:0.0,vy:0.0,grounded:true};
   for frame in 0..120{
    let direction=if body.x<secret.x+secret.width*0.5{1.0}else{0.0};
    body.step(direction,frame==0,&[*base,secret]);
    if body.grounded && body.y==secret.y && body.x>=secret.x && body.x<=secret.x+secret.width{
     for _ in 0..120{
      let axis=if body.x<secret.x+secret.width+12.0{1.0}else{0.0};
      body.step(axis,false,&[*base,secret]);
      if body.grounded && body.y==base.y{return true;}
     }
     return false;
    }
   }
   false
  })
 }
 #[test] fn secret_ledges_are_reachable(){
  for depth in 1..=6u32 {for seed in 0..64 {
   let f=super::generate(depth.into(),seed);let l=layout(&f,seed);
   assert!(l.secrets.iter().all(|s|secret_reachable(&l,*s)),"depth {} seed {}",depth,seed);
  }}
 }
 #[test] fn unreachable_secret_is_rejected(){
  let l=Layout{biome:Biome::Crypt,platforms:vec![Platform{x:0.0,y:240.0,width:640.0}],secrets:vec![]};
  assert!(!secret_reachable(&l,Platform{x:200.0,y:20.0,width:96.0}));
 }
 #[test] fn generated_routes_are_crossable(){
 for seed in 0..256 {let f=super::generate(1u32.into(),seed);assert!(main_route_valid(&layout(&f,seed)),"seed {}",seed);}
 }
 #[test] fn biomes_change_with_depth_and_are_reproducible(){
  let mut seen=Vec::new();
  for depth in 1..=12u32 {
   let f=super::generate(depth.into(),42);
   let a=layout(&f,42);let b=layout(&f,42);
   assert_eq!(a.biome,b.biome);
   assert!(main_route_valid(&a));
   if !seen.contains(&a.biome){seen.push(a.biome);}
  }
  assert_eq!(seen.len(),6);
 }
 #[test] fn reversed_route_is_rejected(){
 let a=Platform{x:500.0,y:240.0,width:100.0};
 let b=Platform{x:0.0,y:240.0,width:100.0};
 assert!(!can_cross(a,b));
 }
 #[test] fn impossible_gap_rejected(){
 assert!(!can_cross(Platform{x:0.0,y:240.0,width:100.0},Platform{x:500.0,y:240.0,width:100.0}));
 }
}

pub mod session {
 use super::{generate,Floor,Feature};
 use num_bigint::BigUint;
 #[derive(Clone,Debug)]
 pub struct Session { pub floor:Floor, pub seed:u64, pub room:usize, remaining:Vec<u32>, levers:Vec<bool> }
 #[derive(Clone,Copy,Debug,PartialEq,Eq)]
 pub enum MoveError { Enemies, Lever, Boundary, NotExit, Obstacle }
 impl Session {
  pub fn new(depth:BigUint,seed:u64)->Self {
   let floor=generate(depth,seed);
   let remaining=floor.rooms.iter().map(|r|r.enemies).collect();
   let levers=vec![false;floor.rooms.len()];
   Self{floor,seed,room:0,remaining,levers}
  }
  pub fn enemies(&self)->u32 {self.remaining[self.room]}
  pub fn defeat_enemy(&mut self)->bool {
   if self.remaining[self.room]==0{return false;}
   self.remaining[self.room]-=1;true
  }
  pub fn lever_active(&self)->bool {
   self.floor.rooms[self.room].feature==Feature::Lever && self.levers[self.room]
  }
  // Renderer-facing state for a platform, including when revisiting its room.
  pub fn platform_unlocked(&self, room:usize)->bool {
   room.checked_sub(1).map_or(false, |previous| {
    self.floor.rooms.get(room).map_or(false, |r|r.feature==Feature::MovingPlatform)
     && self.floor.rooms.get(previous).map_or(false, |r|r.feature==Feature::Lever)
     && self.levers.get(previous).copied().unwrap_or(false)
   })
  }
  pub fn activate_lever(&mut self)->bool {
   if self.floor.rooms[self.room].feature!=Feature::Lever{return false;}
   self.levers[self.room]=true;true
  }
  pub fn advance(&mut self)->Result<(),MoveError>{
   if self.enemies()>0{return Err(MoveError::Enemies);}
   if self.room+1>=self.floor.rooms.len(){return Err(MoveError::Boundary);}
   if self.floor.rooms[self.room+1].feature==Feature::MovingPlatform && !self.platform_unlocked(self.room+1){return Err(MoveError::Lever);}
   self.room+=1;Ok(())
  }
  pub fn retreat(&mut self)->Result<(),MoveError>{
   if self.room==0{return Err(MoveError::Boundary);}
   self.room-=1;Ok(())
  }
  pub fn descend(&mut self)->Result<(),MoveError>{
   if self.floor.rooms[self.room].feature!=Feature::Exit{return Err(MoveError::NotExit);}
   *self=Self::new(&self.floor.depth+1u32,self.seed);Ok(())
  }
 }
 #[test] fn lever_state_survives_backtracking(){
  let mut s=(0..128).map(|seed|Session::new(1u32.into(),seed)).find(|s|s.floor.rooms.iter().any(|r|r.feature==Feature::Lever)).unwrap();
  while s.floor.rooms[s.room].feature!=Feature::Lever {
   while s.defeat_enemy(){}
   s.advance().unwrap();
  }
  assert!(!s.lever_active());
  assert!(!s.platform_unlocked(s.room+1));
  assert!(!s.platform_unlocked(0));
  assert!(!s.platform_unlocked(usize::MAX));
  assert_eq!(s.advance(),Err(MoveError::Lever));
  assert!(s.activate_lever());
  assert!(s.lever_active());
  assert!(s.platform_unlocked(s.room+1));
  s.advance().unwrap();
  assert!(s.platform_unlocked(s.room));
  assert!(!s.lever_active());
  s.retreat().unwrap();
  assert!(s.lever_active());
  s.advance().unwrap();
 }
 #[test] fn boss_and_levers_gate_progress(){
  for seed in 0..128 {
   let mut s=Session::new(1u32.into(),seed);
   assert_eq!(s.descend(),Err(MoveError::NotExit));
   while s.floor.rooms[s.room].feature!=Feature::Exit {
    if s.enemies()>0 {assert_eq!(s.advance(),Err(MoveError::Enemies));while s.defeat_enemy(){}}
    if s.floor.rooms[s.room].feature==Feature::Lever {assert_eq!(s.advance(),Err(MoveError::Lever));assert!(s.activate_lever());}
    s.advance().unwrap();
   }
   s.descend().unwrap();assert_eq!(s.floor.depth,2u32.into());assert_eq!(s.room,0);
  }
 }
}

pub mod adventure {
 use super::{Progress,Feature,session::{Session,MoveError},combat::{Fighter,Item,loot},characters::Character};
 use num_bigint::BigUint;
 #[derive(Clone,Debug)]
 pub struct Adventure { session:Session, pub progress:Progress, pub player:Fighter, pub inventory:Vec<Item>, enemy:Option<Fighter>, rng:u64, equipment:Vec<Item>, claimed_secrets:Vec<usize>, lift:Option<(usize,super::physics::Lift)>, trap_cooldown:u32, bridge_crossed:bool }
 #[derive(Clone,Copy,Debug,PartialEq,Eq)]
 pub enum ActionError { Dead, NoEnemy, Blocked(MoveError) }
 #[derive(Clone,Copy,Debug,PartialEq,Eq)]
 pub enum Attribute { Attack, Defense, Vitality }
 impl Adventure {
  pub fn new(character:Character,seed:u64)->Self {
   let s=character.stats;
   let hp=BigUint::from(s.endurance*20);
   Self{session:Session::new(1u32.into(),seed),progress:Progress::default(),player:Fighter{hp:hp.clone(),max_hp:hp,attack:(s.strength.max(s.magic)*3).into(),defense:s.endurance.into()},inventory:Vec::new(),enemy:None,rng:seed,equipment:Vec::new(),claimed_secrets:Vec::new(),lift:None,trap_cooldown:0,bridge_crossed:false}
  }
  pub fn equipment(&self)->&[Item]{&self.equipment}
  fn apply_item(&mut self,item:&Item,add:bool){
   use super::combat::Slot;
   let stat=match item.slot {Slot::Weapon|Slot::Ring|Slot::Amulet=>&mut self.player.attack,_=>&mut self.player.defense};
   if add{*stat+=&item.power;}else{*stat-= &item.power;}
  }
  pub fn equip(&mut self,index:usize)->bool{
   if !self.player.alive() || index>=self.inventory.len(){return false;}
   if self.inventory[index].level>self.progress.level{return false;}
   let item=self.inventory.remove(index);
   if let Some(i)=self.equipment.iter().position(|old|old.slot==item.slot){
    let old=self.equipment.remove(i);self.apply_item(&old,false);self.inventory.push(old);
   }
   self.apply_item(&item,true);self.equipment.push(item);true
  }
  pub fn unequip(&mut self,slot:super::combat::Slot)->bool{
   if !self.player.alive(){return false;}
   if let Some(i)=self.equipment.iter().position(|old|old.slot==slot){
    let item=self.equipment.remove(i);self.apply_item(&item,false);self.inventory.push(item);true
   }else{false}
  }
  /// Spend one earned attribute point; invalid or dead characters cannot spend.
  pub fn spend_point(&mut self, attribute:Attribute)->bool {
   if !self.player.alive() || self.progress.points==BigUint::from(0u32){return false;}
   self.progress.points-=1u32;
   match attribute {
    Attribute::Attack=>self.player.attack+=2u32,
    Attribute::Defense=>self.player.defense+=1u32,
    Attribute::Vitality=>{self.player.max_hp+=10u32;self.player.hp+=10u32;}
   }
   true
  }
  pub fn session(&self)->&Session{&self.session}
  pub fn enemy(&self)->Option<&Fighter>{self.enemy.as_ref()}
  fn spawn(&mut self){
   if self.session.enemies()>0 && self.enemy.is_none(){
    self.enemy=Some(Fighter::enemy(&self.session.floor.depth,self.session.floor.rooms[self.session.room].feature==Feature::Boss));
   }
  }
  pub fn strike(&mut self)->Result<bool,ActionError>{
   if !self.player.alive(){return Err(ActionError::Dead);}
   self.spawn();
   let enemy=self.enemy.as_mut().ok_or(ActionError::NoEnemy)?;
   enemy.hit(&self.player.attack);
   if enemy.alive(){self.player.hit(&enemy.attack);return Ok(false);}
   self.enemy=None;
   self.session.defeat_enemy();
   let boss=self.session.floor.rooms[self.session.room].feature==Feature::Boss;
   let old=self.progress.level.clone();
   self.progress.award(&self.session.floor.depth*if boss{100u32}else{20u32});
   let gained=&self.progress.level-&old;
   self.player.attack+=&gained*3u32;
   self.player.defense+=&gained;
   self.player.max_hp+=&gained*10u32;
   self.player.hp=(&self.player.hp+&gained*10u32).min(self.player.max_hp.clone());
   self.rng=self.rng.wrapping_mul(6364136223846793005).wrapping_add(1);
   self.inventory.push(loot(&self.session.floor.depth,self.rng,boss));
   self.spawn();Ok(true)
  }
  pub fn active_lift(&self)->Option<super::physics::Platform>{
   self.lift.filter(|(room,_)|*room==self.session.room).map(|(_,lift)|lift.platform)
  }
  /// World-space hazard bounds and active phase for the renderer.
  pub fn active_trap(&self)->Option<(f32,f32,bool)>{
   let room=&self.session.floor.rooms[self.session.room];
   if room.feature!=Feature::Trap{return None;}
   Some((room.x as f32+112.0,room.x as f32+208.0,self.trap_cooldown==0))
  }
  // Fixed-step movement; cache geometry in the caller for the lifetime of a floor.
  pub fn step_movement(&mut self, body:&mut super::physics::Body, axis:f32, jump:bool, layout:&super::level_design::Layout)->bool {
   if !self.player.alive() || !axis.is_finite(){return false;}
   let room=&self.session.floor.rooms[self.session.room];
   let left=room.x as f32;
   let right=(room.x+room.width) as f32;
   let surfaces=layout.platforms.iter().chain(layout.secrets.iter()).filter(|p|p.x>=left && p.x+p.width<=right);
   if room.feature==Feature::MovingPlatform {
    let index=self.session.room;
    if self.lift.as_ref().map(|(i,_)|*i)!=Some(index){
     self.lift=Some((index,super::physics::Lift{platform:super::physics::Platform{x:left+112.0,y:240.0,width:96.0},low:240.0,high:144.0,enabled:false}));
    }
    let (_,lift)=self.lift.as_mut().unwrap();
    lift.enabled=self.session.platform_unlocked(index);
    lift.step_with_rider(body);
    body.step_surfaces(axis,jump,surfaces.chain(std::iter::once(&lift.platform)));
   }else{
    self.lift=None;
    body.step_surfaces(axis,jump,surfaces);
   }
   body.x=body.x.clamp(left,right);
   // Recover from a missed bridge jump at the room entrance.
   if body.y>480.0 {
    self.bridge_crossed=false;
    *body=super::physics::Body{x:left+8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
    return false;
   }
   if room.feature==Feature::Bridge && body.grounded && body.y==240.0 {
    if body.x>=right-16.0 {self.bridge_crossed=true;}
    else if body.x<=left+16.0 {self.bridge_crossed=false;}
   }
   self.trap_cooldown=self.trap_cooldown.saturating_sub(1);
   if let Some((start,end,true))=self.active_trap(){
    if body.grounded && body.y>=239.0 && body.x>=start && body.x<=end {
     let damage=(&self.player.max_hp/10u32).max(BigUint::from(1u32));
     self.player.hp=if self.player.hp>damage{&self.player.hp-&damage}else{0u32.into()};
     self.trap_cooldown=60;
    }
   }
   self.claim_secret_with_layout(body,layout)
  }
  // Called by the movement layer after reaching a secret platform.
  pub fn claim_secret(&mut self, body:&super::physics::Body)->bool {
   let layout=super::level_design::layout(&self.session.floor,self.session.seed);
   self.claim_secret_with_layout(body,&layout)
  }
  fn claim_secret_with_layout(&mut self,body:&super::physics::Body,layout:&super::level_design::Layout)->bool {
   if !self.player.alive() || !body.grounded || self.claimed_secrets.contains(&self.session.room){return false;}
   let room=&self.session.floor.rooms[self.session.room];
   if room.feature!=Feature::Combat{return false;}
   if !layout.secrets.iter().any(|p|p.x>=room.x as f32 && p.x+p.width<=(room.x+room.width) as f32 && body.x>=p.x && body.x<=p.x+p.width && (body.y-p.y).abs()<0.01){return false;}
   self.claimed_secrets.push(self.session.room);
   self.rng=self.rng.wrapping_mul(6364136223846793005).wrapping_add(1);
   self.inventory.push(loot(&self.session.floor.depth,self.rng,false));
   true
  }
  pub fn lever(&mut self)->bool{self.player.alive() && self.session.activate_lever()}
  pub fn advance(&mut self)->Result<(),ActionError>{
   if !self.player.alive(){return Err(ActionError::Dead);}
   if self.session.floor.rooms[self.session.room].feature==Feature::Bridge && !self.bridge_crossed{return Err(ActionError::Blocked(MoveError::Obstacle));}
   self.session.advance().map_err(ActionError::Blocked)?;self.bridge_crossed=false;self.enemy=None;self.lift=None;self.trap_cooldown=0;self.spawn();Ok(())
  }
  pub fn retreat(&mut self)->Result<(),ActionError>{
   if !self.player.alive(){return Err(ActionError::Dead);}
   // Prevent resetting a wounded enemy by leaving an unfinished encounter.
   if self.session.enemies()>0{return Err(ActionError::Blocked(MoveError::Enemies));}
   self.session.retreat().map_err(ActionError::Blocked)?;self.bridge_crossed=false;self.enemy=None;self.lift=None;self.trap_cooldown=0;self.spawn();Ok(())
  }
  pub fn descend(&mut self)->Result<(),ActionError>{
   if !self.player.alive(){return Err(ActionError::Dead);}
   self.session.descend().map_err(ActionError::Blocked)?;self.bridge_crossed=false;self.enemy=None;self.lift=None;self.trap_cooldown=0;self.claimed_secrets.clear();self.player.hp=self.player.max_hp.clone();Ok(())
  }
 }
 #[test] fn earned_attribute_points_are_spendable(){
  use crate::characters::{Class,Appearance};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  assert!(!a.spend_point(Attribute::Attack));
  a.progress.award(100u32.into());
  let attack=a.player.attack.clone();let defense=a.player.defense.clone();let hp=a.player.max_hp.clone();
  assert!(a.spend_point(Attribute::Attack));assert!(a.spend_point(Attribute::Defense));assert!(a.spend_point(Attribute::Vitality));
  assert_eq!(a.player.attack,attack+2u32);assert_eq!(a.player.defense,defense+1u32);assert_eq!(a.player.max_hp,hp+10u32);
  assert!(!a.spend_point(Attribute::Vitality));
 }
 #[test] fn combat_controls_room_progress(){
  use crate::characters::{Class,Appearance};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  a.advance().unwrap();
  assert_eq!(a.advance(),Err(ActionError::Blocked(MoveError::Enemies)));
  let count=a.session().enemies();
  while a.session().enemies()>0{a.strike().unwrap();}
  assert_eq!(a.inventory.len(),count as usize);
  assert!(a.enemy().is_none());a.advance().unwrap();
 }
 #[test] fn equipment_requires_character_level(){
  use crate::{characters::{Class,Appearance},combat::{Slot,Rarity}};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  let base=a.player.attack.clone();
  a.inventory.push(Item{slot:Slot::Weapon,rarity:Rarity::Common,level:2u32.into(),power:10u32.into(),sprite:"weapon".into()});
  assert!(!a.equip(0));assert_eq!(a.inventory.len(),1);assert!(a.equipment().is_empty());assert_eq!(a.player.attack,base);
  a.progress.award(100u32.into());
  assert!(a.equip(0));assert_eq!(a.player.attack,base+10u32);
 }
 #[test] fn equipment_swap_preserves_stats_and_items(){
  use crate::{characters::{Class,Appearance},combat::{Slot,Rarity}};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  let base=a.player.attack.clone();
  for power in [10u32,20]{a.inventory.push(Item{slot:Slot::Weapon,rarity:Rarity::Common,level:1u32.into(),power:power.into(),sprite:"weapon".into()});}
  assert!(a.equip(0));assert_eq!(a.player.attack,&base+10u32);
  assert!(a.equip(0));assert_eq!(a.player.attack,&base+20u32);
  assert_eq!(a.equipment().len(),1);assert_eq!(a.inventory.len(),1);
  assert!(a.unequip(Slot::Weapon));assert_eq!(a.player.attack,base);
  assert_eq!(a.inventory.len(),2);assert!(!a.equip(99));
 }
 #[test] fn retreat_preserves_cleared_encounters(){
  use crate::characters::{Class,Appearance};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  assert_eq!(a.retreat(),Err(ActionError::Blocked(MoveError::Boundary)));
  a.advance().unwrap();
  assert_eq!(a.retreat(),Err(ActionError::Blocked(MoveError::Enemies)));
  while a.session().enemies()>0{a.strike().unwrap();}
  let items=a.inventory.len();let xp=a.progress.xp.clone();
  a.retreat().unwrap();assert_eq!(a.session().room,0);
  a.advance().unwrap();assert_eq!(a.session().enemies(),0);
  assert!(a.enemy().is_none());assert_eq!(a.inventory.len(),items);assert_eq!(a.progress.xp,xp);
 }
 #[test] fn secret_reward_requires_landing_and_is_unique(){
  use crate::{characters::{Class,Appearance},physics::Body};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  a.advance().unwrap();
  let layout=super::level_design::layout(&a.session.floor,a.session.seed);
  let p=layout.secrets[0];
  let mut body=Body{x:p.x+10.0,y:p.y,vx:0.0,vy:0.0,grounded:false};
  assert!(!a.claim_secret(&body));
  body.grounded=true;body.y=240.0;
  assert!(!a.claim_secret(&body));
  body.y=p.y;
  assert!(a.claim_secret(&body));assert_eq!(a.inventory.len(),1);
  assert!(!a.claim_secret(&body));assert_eq!(a.inventory.len(),1);
  while a.session().enemies()>0{a.strike().unwrap();}
  a.retreat().unwrap();a.advance().unwrap();
  assert!(!a.claim_secret(&body));
 }
 #[test] fn movement_collects_secret_after_real_jump(){
  use crate::{characters::{Class,Appearance},physics::Body};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  a.advance().unwrap();
  let layout=super::level_design::layout(&a.session.floor,a.session.seed);
  let p=layout.secrets[0];
  let mut body=Body{x:p.x-8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
  let mut rewards=0;
  for frame in 0..120 {
   let axis=if body.x<p.x+p.width*0.5{1.0}else{0.0};
   if a.step_movement(&mut body,axis,frame==0,&layout){rewards+=1;}
  }
  assert_eq!(rewards,1);assert_eq!(a.inventory.len(),1);
  assert!(body.grounded);assert_eq!(body.y,p.y);
 }
 #[test] fn unlocked_room_lift_carries_player(){
  use crate::{characters::{Class,Appearance},physics::Body};
  let mut a=(0..128).map(|seed|Adventure::new(Character::new(Class::Warrior,Appearance::Male),seed)).find(|a|a.session.floor.rooms.iter().any(|r|r.feature==Feature::Lever)).unwrap();
  while a.session.floor.rooms[a.session.room].feature!=Feature::Lever {while a.session.defeat_enemy(){} a.session.advance().unwrap();}
  assert!(a.lever());a.session.advance().unwrap();
  let layout=super::level_design::layout(&a.session.floor,a.session.seed);
  let mut body=Body{x:a.session.floor.rooms[a.session.room].x as f32+160.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
  for _ in 0..60 {a.step_movement(&mut body,0.0,false,&layout);}
  assert_eq!(body.y,144.0);assert!(body.grounded);assert_eq!(a.active_lift().unwrap().y,144.0);
 }
 #[test] fn trap_damage_has_cooldown_and_airborne_safety(){
  use crate::{characters::{Class,Appearance},physics::Body};
  let mut a=(0..128).map(|seed|Adventure::new(Character::new(Class::Warrior,Appearance::Male),seed)).find(|a|a.session.floor.rooms.iter().any(|r|r.feature==Feature::Trap)).unwrap();
  a.session.room=a.session.floor.rooms.iter().position(|r|r.feature==Feature::Trap).unwrap();
  let layout=super::level_design::layout(&a.session.floor,a.session.seed);
  let (start,end,_)=a.active_trap().unwrap();
  let mut body=Body{x:(start+end)/2.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
  let hp=a.player.hp.clone();
  a.step_movement(&mut body,0.0,true,&layout);assert_eq!(a.player.hp,hp);
  body.y=240.0;body.vy=0.0;body.grounded=true;
  a.step_movement(&mut body,0.0,false,&layout);assert!(a.player.hp<hp);
  let after=a.player.hp.clone();
  for _ in 0..59{a.step_movement(&mut body,0.0,false,&layout);}
  assert_eq!(a.player.hp,after);
  a.step_movement(&mut body,0.0,false,&layout);assert!(a.player.hp<after);
 }
 #[test] fn movement_supports_complex_room_geometry(){
  use crate::{characters::{Class,Appearance},physics::{Body,Platform}};
  let mut a=Adventure::new(Character::new(Class::Warrior,Appearance::Male),42);
  let mut layout=super::level_design::layout(&a.session.floor,a.session.seed);
  for x in [40.0,80.0,120.0,160.0] {layout.platforms.push(Platform{x,y:180.0,width:24.0});}
  let mut body=Body{x:8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
  for _ in 0..10 {a.step_movement(&mut body,1.0,false,&layout);}
  assert!(body.x>8.0);assert!(body.grounded);
 }
 #[test] fn room_geometry_has_valid_surfaces(){
  for depth in 1..=6u32 {for seed in 0..64 {
   let f=super::generate(depth.into(),seed);let l=super::level_design::layout(&f,seed);
   for r in &f.rooms {let left=r.x as f32;let right=(r.x+r.width) as f32;
    let n=l.platforms.iter().chain(l.secrets.iter()).filter(|p|p.x>=left && p.x+p.width<=right).count();
    assert!(n>=1);
    if r.feature==Feature::Combat {assert!(n>=3);}
    assert!(l.platforms.iter().chain(l.secrets.iter()).filter(|p|p.x>=left && p.x+p.width<=right).all(|p|p.width>0.0 && p.y.is_finite()));
   }
  }}
 }
 #[test] fn bridge_requires_physical_crossing(){
  use crate::{characters::{Class,Appearance},physics::Body};
  let mut a=(0..128).map(|seed|Adventure::new(Character::new(Class::Warrior,Appearance::Male),seed)).find(|a|a.session.floor.rooms.iter().any(|r|r.feature==Feature::Bridge)).unwrap();
  a.session.room=a.session.floor.rooms.iter().position(|r|r.feature==Feature::Bridge).unwrap();
  let room=a.session.floor.rooms[a.session.room].clone();
  let layout=super::level_design::layout(&a.session.floor,a.session.seed);
  let left=room.x as f32;let right=(room.x+room.width) as f32;
  assert_eq!(a.advance(),Err(ActionError::Blocked(MoveError::Obstacle)));
  let mut body=Body{x:left+8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
  let edge=layout.platforms.iter().find(|p|p.x==left).unwrap();
  let jump_at=edge.x+edge.width-8.0;
  let mut jumped=false;
  for _ in 0..180 {
   let jump=!jumped && body.x>=jump_at && body.grounded;
   jumped|=jump;
   let direction=if body.x<right-8.0{1.0}else{0.0};
   a.step_movement(&mut body,direction,jump,&layout);
  }
  assert!(jumped && body.grounded && body.x>=right-16.0);
  assert!(a.advance().is_ok());
  // Retreat is intentionally blocked until the next room's encounter is cleared.
  if a.session.enemies()>0 {
   assert_eq!(a.retreat(),Err(ActionError::Blocked(MoveError::Enemies)));
   while a.session.defeat_enemy(){}
  }
  a.retreat().unwrap();
  assert_eq!(a.advance(),Err(ActionError::Blocked(MoveError::Obstacle)));
 }
 #[test] fn falling_after_crossing_requires_crossing_again(){
  use crate::{characters::{Class,Appearance},physics::Body};
  let mut a=(0..128).map(|seed|Adventure::new(Character::new(Class::Warrior,Appearance::Male),seed)).find(|a|a.session.floor.rooms.iter().any(|r|r.feature==Feature::Bridge)).unwrap();
  a.session.room=a.session.floor.rooms.iter().position(|r|r.feature==Feature::Bridge).unwrap();
  let room=a.session.floor.rooms[a.session.room].clone();
  let layout=super::level_design::layout(&a.session.floor,a.session.seed);
  let mut body=Body{x:(room.x+room.width) as f32-8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
  a.step_movement(&mut body,0.0,false,&layout);
  assert!(a.bridge_crossed);
  body.y=500.0;body.grounded=false;
  a.step_movement(&mut body,0.0,false,&layout);
  assert_eq!(a.advance(),Err(ActionError::Blocked(MoveError::Obstacle)));
 }
 #[test] fn returning_to_bridge_entrance_revokes_clearance(){
  use crate::{characters::{Class,Appearance},physics::Body};
  let mut a=(0..128).map(|seed|Adventure::new(Character::new(Class::Warrior,Appearance::Male),seed)).find(|a|a.session.floor.rooms.iter().any(|r|r.feature==Feature::Bridge)).unwrap();
  a.session.room=a.session.floor.rooms.iter().position(|r|r.feature==Feature::Bridge).unwrap();
  let room=a.session.floor.rooms[a.session.room].clone();
  let layout=super::level_design::layout(&a.session.floor,a.session.seed);
  let mut body=Body{x:(room.x+room.width) as f32-8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
  a.step_movement(&mut body,0.0,false,&layout);
  assert!(a.bridge_crossed);
  body.x=room.x as f32+8.0;
  a.step_movement(&mut body,0.0,false,&layout);
  assert_eq!(a.advance(),Err(ActionError::Blocked(MoveError::Obstacle)));
 }
 #[test] fn dead_player_cannot_progress(){
  use crate::characters::{Class,Appearance};
  let mut a=Adventure::new(Character::new(Class::Mage,Appearance::Female),0);
  a.player.hp=0u32.into();assert_eq!(a.advance(),Err(ActionError::Dead));assert_eq!(a.strike(),Err(ActionError::Dead));
 }
}
