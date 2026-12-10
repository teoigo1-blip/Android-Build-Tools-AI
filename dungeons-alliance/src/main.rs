use dungeons_alliance::{adventure::Adventure, characters::roster, level_design::layout, physics::Body};
use std::io::{self, Write};

fn input() -> Option<String> {
    print!("> ");
    io::stdout().flush().ok()?;
    let mut line = String::new();
    if io::stdin().read_line(&mut line).ok()? == 0 { return None; }
    Some(line.trim().to_owned())
}
fn main() {
    println!("Dungeons Alliance — By Abolafio");
    let characters = roster();
    for (i,c) in characters.iter().enumerate() {
        println!("{}: {:?} {:?}", i+1,c.class,c.appearance);
    }
    println!("Elige personaje (1–16)");
    let Some(choice) = input() else { return };
    let Some(character) = choice.parse::<usize>().ok().and_then(|i| i.checked_sub(1)).and_then(|i| characters.get(i)) else { return };
    let mut game = Adventure::new(*character,42);
    let mut geometry = layout(&game.session().floor,game.session().seed);
    let mut body = Body{x:8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};
    loop {
        let session = game.session();
        let room = &session.floor.rooms[session.room];
        println!("Piso {} | Sala {} {:?} | Enemigos {} | Vida {}/{} | Nivel {} | x {:.0} y {:.0}",session.floor.depth,session.room+1,room.feature,session.enemies(),game.player.hp,game.player.max_hp,game.progress.level,body.x,body.y);
        if !game.player.alive() { println!("Fin de partida"); break; }
        println!("d/a: caminar | j: saltar derecha | k: atacar | p: palanca | n/b: avanzar/volver | f: bajar piso | i: inventario | e N: equipar | q: salir");
        let Some(command)=input() else { break };
        let mut reset=false;
        match command.as_str() {
            "d"|"a"|"j" => {
                let axis=if command=="a" {-1.0} else {1.0};
                for frame in 0..30 {
                    if game.step_movement(&mut body,axis,command=="j" && frame==0,&geometry) {println!("¡Secreto encontrado!");}
                }
            },
            "k"=>println!("{:?}",game.strike()),
            "p"=>println!("Palanca: {}",game.lever()),
            "n"=>match game.advance(){Ok(())=>reset=true,Err(e)=>println!("Bloqueado: {:?}",e)},
            "b"=>match game.retreat(){Ok(())=>reset=true,Err(e)=>println!("Bloqueado: {:?}",e)},
            "f"=>match game.descend(){Ok(())=>{geometry=layout(&game.session().floor,game.session().seed);reset=true;},Err(e)=>println!("Bloqueado: {:?}",e)},
            "i"=>{for (i,item) in game.inventory.iter().enumerate(){println!("{}: {:?}",i+1,item);} println!("Equipo: {:?}",game.equipment());},
            "q"=>break,
            _=>{if let Some(i)=command.strip_prefix("e ").and_then(|s|s.parse::<usize>().ok()).and_then(|i|i.checked_sub(1)){println!("Equipado: {}",game.equip(i));}}
        }
        if reset {body=Body{x:game.session().floor.rooms[game.session().room].x as f32+8.0,y:240.0,vx:0.0,vy:0.0,grounded:true};}
    }
}
