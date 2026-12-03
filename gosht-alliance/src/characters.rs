#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Class { Warrior, Dwarf, Mage, Elf, Assassin, Paladin, Necromancer, Barbarian }
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Appearance { Male, Female }
#[derive(Clone, Copy, Debug)]
pub struct Attributes { pub strength:u32, pub agility:u32, pub magic:u32, pub endurance:u32 }
#[derive(Clone, Copy, Debug)]
pub struct Character { pub class:Class, pub appearance:Appearance, pub stats:Attributes }
impl Character {
 pub fn new(class:Class,appearance:Appearance)->Self {
 let (strength,agility,magic,endurance)=match class {
 Class::Warrior=>(16,10,5,16),Class::Dwarf=>(18,7,5,18),
 Class::Mage=>(5,9,20,8),Class::Elf=>(9,20,10,9),
 Class::Assassin=>(10,19,6,10),Class::Paladin=>(15,8,12,15),
 Class::Necromancer=>(6,8,19,9),Class::Barbarian=>(20,12,3,12)};
 Self{class,appearance,stats:Attributes{strength,agility,magic,endurance}}
 }
}
pub fn roster()->Vec<Character>{
 let mut out=Vec::new();
 for class in [Class::Warrior,Class::Dwarf,Class::Mage,Class::Elf,Class::Assassin,Class::Paladin,Class::Necromancer,Class::Barbarian] {
 for appearance in [Appearance::Male,Appearance::Female] {out.push(Character::new(class,appearance));}
 } out
}
#[test] fn sixteen_variants(){assert_eq!(roster().len(),16);}
