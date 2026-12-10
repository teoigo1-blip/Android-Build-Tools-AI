// Portable SVG frame exporter for inspecting actual procedural geometry.
// This is a renderer diagnostic, not an interactive GPU frontend.
use dungeons_alliance::{generate,level_design::{layout,Biome},Feature};
use std::fmt::Write;
fn main(){
 let seed=std::env::args().nth(1).and_then(|s|s.parse().ok()).unwrap_or(42u64);
 let floor=generate(1u32.into(),seed);
 let geometry=layout(&floor,seed);
 let room=&floor.rooms[1];
 let left=room.x as f32;
 let width=room.width;
 let (bg,stone,light)=match geometry.biome{
 Biome::Crypt=>("#171322","#49405b","#b5a3d8"),
 Biome::Cavern=>("#10242b","#34545c","#8ce4db"),
 Biome::Volcano=>("#29141a","#61312d","#ff994a"),
 Biome::Temple=>("#24231c","#71684c","#e5d19b"),
 Biome::Castle=>("#171e2b","#48566c","#c1d5ed"),
 Biome::Forest=>("#10251d","#345841","#a9d77c")};
 let mut svg=format!(r##"<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {width} 320"><rect width="100%" height="100%" fill="{bg}"/>"##);
 for x in (0..width).step_by(48){
 write!(svg,r##"<path d="M{x} 220 V80 Q{} 12 {} 80 V220" fill="none" stroke="{stone}" stroke-width="8" opacity=".45"/>"##,x+24,x+48).unwrap();
 }
 for p in geometry.platforms.iter().chain(geometry.secrets.iter()).filter(|p|p.x>=left && p.x+p.width<=left+width as f32){
 let x=p.x-left;let y=p.y;let w=p.width;
 write!(svg,r##"<rect x="{x}" y="{y}" width="{w}" height="16" fill="{stone}"/><path d="M{x} {y} h{w}" stroke="{light}" stroke-width="2"/>"##).unwrap();
 }
 if room.feature==Feature::Combat {
 for i in 0..room.enemies{
 let x=80.0+(i+1) as f32*(width as f32-120.0)/(room.enemies+1) as f32;
 write!(svg,r##"<path d="M{x} 240 l-9 -18 3 -12 12 0 3 12 -9 18" fill="#a34e50" stroke="{light}"/>"##).unwrap();
 }}
 svg.push_str(r##"<path d="M24 240 l-5 -14 2 -12 -3 -8 12 0 -3 8 2 12 -5 14" fill="#c6a36a"/><text x="12" y="24" fill="white" font-size="12">Dungeons Alliance — By Abolafio</text></svg>"##);
 println!("{svg}");
}
