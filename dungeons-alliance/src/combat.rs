use num_bigint::BigUint;
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum Rarity { Common, Uncommon, Rare, Epic, Legendary, Mythic, Divine }
#[derive(Clone,Copy,Debug,PartialEq,Eq)]
pub enum Slot { Weapon, Shield, Helmet, Chest, Gloves, Boots, Ring, Amulet }
#[derive(Clone,Debug)]
pub struct Item {pub slot:Slot,pub rarity:Rarity,pub level:BigUint,pub power:BigUint,pub sprite:String}
#[derive(Clone,Debug)]
pub struct Fighter {pub hp:BigUint,pub max_hp:BigUint,pub attack:BigUint,pub defense:BigUint}
impl Fighter {
 pub fn enemy(level:&BigUint,boss:bool)->Self {
 let hp=level*level*if boss{120u32}else{20u32};
 Self{hp:hp.clone(),max_hp:hp,attack:level*if boss{12u32}else{4u32},defense:level*2u32}
 }
 pub fn hit(&mut self,attack:&BigUint)->BigUint {
 let damage=if attack>&self.defense {attack-&self.defense}else{1u32.into()};
 let applied=damage.min(self.hp.clone());self.hp-=&applied;applied
 }
 pub fn alive(&self)->bool {self.hp!=BigUint::from(0u32)}
}
pub fn loot(level:&BigUint,seed:u64,boss:bool)->Item {
 let roll=seed%10000;
 let rarity=match roll {0..=4=>Rarity::Divine,5..=24=>Rarity::Mythic,25..=149=>Rarity::Legendary,150..=799=>Rarity::Epic,800..=2499=>Rarity::Rare,2500..=5499=>Rarity::Uncommon,_ if boss=>Rarity::Rare,_=>Rarity::Common};
 let slot=[Slot::Weapon,Slot::Shield,Slot::Helmet,Slot::Chest,Slot::Gloves,Slot::Boots,Slot::Ring,Slot::Amulet][((seed>>16)%8) as usize];
 Item{slot,rarity,level:level.clone(),power:level*(rarity as u32+1)*3u32,sprite:format!("{:?}_{:?}",slot,rarity)}
}
#[test] fn damage_saturates(){let mut f=Fighter::enemy(&1u32.into(),false);f.hit(&1000u32.into());assert!(!f.alive());}
#[test] fn bosses_scale(){let l=100000u32.into();assert!(Fighter::enemy(&l,true).hp>Fighter::enemy(&l,false).hp);}
