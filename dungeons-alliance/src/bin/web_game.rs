//! Shared interactive frame driver for future GPU and WASM frontends.
use dungeons_alliance::{adventure::Adventure, characters::roster, level_design::{layout,Layout}, physics::Body};
use std::cell::RefCell;
struct Game { adventure:Adventure, geometry:Layout, body:Body }
impl Game {
 fn new(index:usize,seed:u64)->Option<Self>{
  let adventure=Adventure::new(*roster().get(index)?,seed);
  let geometry=layout(&adventure.session().floor,seed);
  Some(Self{adventure,geometry,body:Body{x:8.,y:240.,vx:0.,vy:0.,grounded:true}})
 }
 fn reset(&mut self){self.body=Body{x:self.adventure.session().floor.rooms[self.adventure.session().room].x as f32+8.,y:240.,vx:0.,vy:0.,grounded:true};}
 fn action(&mut self,code:u32)->bool{
  match code {
   1=>self.adventure.strike().is_ok(),
   2=>self.adventure.lever(),
   3=>{if self.adventure.advance().is_ok(){self.reset();true}else{false}},
   4=>{if self.adventure.retreat().is_ok(){self.reset();true}else{false}},
   5=>{if self.adventure.descend().is_ok(){self.geometry=layout(&self.adventure.session().floor,self.adventure.session().seed);self.reset();true}else{false}},
   _=>false
  }
 }
}
thread_local!{static GAME:RefCell<Option<Game>>=RefCell::new(None);}
#[no_mangle] pub extern "C" fn da_init(index:u32,seed:u32)->u32{
 GAME.with(|g|{let next=Game::new(index as usize,seed as u64);if next.is_none(){return 0;}*g.borrow_mut()=next;1})
}
#[no_mangle] pub extern "C" fn da_tick(axis:f32,jump:u32){
 GAME.with(|g|{if let Some(g)=g.borrow_mut().as_mut(){if axis.is_finite(){g.adventure.step_movement(&mut g.body,axis.clamp(-1.,1.),jump!=0,&g.geometry);}}});
}
#[no_mangle] pub extern "C" fn da_action(code:u32)->u32{GAME.with(|g|g.borrow_mut().as_mut().map_or(0,|g|g.action(code) as u32))}
#[no_mangle] pub extern "C" fn da_value(field:u32)->f32{
 GAME.with(|g|g.borrow().as_ref().map_or(0.,|g|{let s=g.adventure.session();let r=&s.floor.rooms[s.room];match field{0=>g.body.x,1=>g.body.y,2=>r.x as f32,3=>r.width as f32,4=>s.enemies() as f32,5=>s.room as f32,6=>g.adventure.player.alive() as u32 as f32,_=>0.}}))
}
#[no_mangle] pub extern "C" fn da_surface(index:u32,field:u32)->f32{
 GAME.with(|g|g.borrow().as_ref().map_or(-1.,|g|{
 let s=g.adventure.session();let r=&s.floor.rooms[s.room];let left=r.x as f32;let right=left+r.width as f32;
 let p=g.geometry.platforms.iter().chain(g.geometry.secrets.iter()).filter(|p|p.x>=left&&p.x+p.width<=right).nth(index as usize);
 match p{Some(p)=>match field{0=>p.x,1=>p.y,2=>p.width,_=>-1.},None=>-1.}
 }))
}
fn main(){}
#[cfg(test)] mod tests{
 use super::*;
 #[test] fn frontend_contract(){assert_eq!(da_init(16,42),0);assert_eq!(da_init(0,42),1);assert_eq!(da_value(0),8.);for _ in 0..10{da_tick(1.,0);}assert!(da_value(0)>8.);assert_eq!(da_surface(0,1),240.);assert_eq!(da_action(3),1);assert!(da_value(4)>0.);assert_eq!(da_action(3),0);}
}
