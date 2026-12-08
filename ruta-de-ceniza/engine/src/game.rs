const LEG: f32 = 1250.0;
const VIEW: f32 = 260.0;
const CAMPAIGN: usize = 4;
const MAX_TURRET: u8 = 2;
const MAX_ENGINE: u8 = 2;
pub const HEADER: usize = 38;
pub const OBJECT_SIZE: usize = 6;
pub const PACKET_SIZE: usize = HEADER + 64 * OBJECT_SIZE;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Mode {
    Ready = 0,
    Driving = 1,
    Market = 2,
    Lost = 3,
    Won = 4,
    Paused = 5,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Kind {
    Scrap = 1,
    Wreck = 2,
    Raider = 3,
    Cell = 4,
    Alloy = 5,
    Drone = 6,
    Bolt = 7,
    Chief = 8,
    Credits = 9,
}

impl Kind {
    fn enemy(self) -> bool {
        matches!(self, Self::Raider | Self::Drone | Self::Chief)
    }
}

#[derive(Clone)]
struct Object {
    id: u32,
    kind: Kind,
    at: f32,
    lane: f32,
    target_lane: f32,
    hp: u8,
    clock: f32,
    used: bool,
}

#[derive(Clone, Debug)]
pub struct Inventory {
    scrap: u32,
    alloy: u32,
    cells: u32,
    credits: u32,
    tier: usize,
    turret: u8,
    engine: u8,
    contract: bool,
    completed: u32,
    kills: u32,
    circuits: u32,
    seals: u32,
    cores: u32,
}
impl Default for Inventory {
    fn default() -> Self {
        Self {
            scrap: 0,
            alloy: 0,
            cells: 0,
            credits: 12,
            tier: 0,
            turret: 0,
            engine: 0,
            contract: false,
            completed: 0,
            kills: 0,
            circuits: 0,
            seals: 0,
            cores: 0,
        }
    }
}

const HULL: [f32; 6] = [100., 120., 145., 173., 205., 250.];
const SPEED: [f32; 6] = [31., 34., 37., 40., 44., 48.];
const RECIPES: [(u32, u32, u32); 5] = [(9, 0, 1), (10, 1, 1), (13, 2, 1), (21, 4, 2), (29, 6, 3)];
const TECH: [(u32, u32); 6] = [(0, 0), (0, 0), (1, 0), (1, 0), (2, 0), (0, 1)];

#[derive(Clone)]
pub struct Game {
    pub mode: Mode,
    pub inventory: Inventory,
    pub leg: usize,
    distance: f32,
    speed: f32,
    fog: f32,
    hull: f32,
    energy: f32,
    lane: f32,
    lateral_speed: f32,
    surface: f32,
    boost_locked: bool,
    target: i32,
    elapsed: f32,
    boost: bool,
    fire: bool,
    cooldown: f32,
    hit: f32,
    muzzle: f32,
    notice: u32,
    notice_for: f32,
    flash_lane: f32,
    objects: Vec<Object>,
    pub seed: u64,
    rng: u64,
    next_row: f32,
    next_id: u32,
    row: u32,
    checkpoint: Inventory,
    checkpoint_leg: usize,
    boss_spawned: bool,
}

impl Game {
    pub fn new(seed: u64) -> Self {
        let inventory = Inventory::default();
        Self {
            mode: Mode::Ready,
            checkpoint: inventory.clone(),
            inventory,
            leg: 0,
            checkpoint_leg: 0,
            distance: 0.,
            speed: 31.,
            fog: 170.,
            hull: 100.,
            energy: 100.,
            lane: 0.,
            lateral_speed: 0.,
            surface: 1.,
            boost_locked: false,
            target: 0,
            elapsed: 0.,
            boost: false,
            fire: false,
            cooldown: 0.,
            hit: 0.,
            muzzle: 0.,
            notice: 0,
            notice_for: 0.,
            flash_lane: 0.,
            objects: Vec::new(),
            seed,
            rng: seed ^ 0x85eb_ca6b_u64,
            next_row: 48.,
            next_id: 0,
            row: 0,
            boss_spawned: false,
        }
    }

    fn random(&mut self) -> u32 {
        self.rng = self.rng.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.rng >> 32) as u32
    }

    fn notice(&mut self, message: u32) {
        self.notice = message;
        self.notice_for = 2.5;
    }

    fn start_leg(&mut self) {
        self.mode = Mode::Driving;
        self.distance = 0.;
        self.speed = SPEED[self.inventory.tier];
        self.fog = 170.;
        self.energy = 100.;
        self.hull = HULL[self.inventory.tier];
        self.elapsed = 0.;
        self.lane = 0.;
        self.lateral_speed = 0.;
        self.surface = 1.;
        self.boost_locked = false;
        self.target = 0;
        self.cooldown = 0.;
        self.hit = 0.;
        self.muzzle = 0.;
        self.notice_for = 0.;
        self.fire = false;
        self.boost = false;
        self.objects.clear();
        self.next_row = 48.;
        self.row = 0;
        self.boss_spawned = false;
        self.rng = self.seed ^ ((self.leg as u64 + 1).wrapping_mul(0x9e3779b97f4a7c15));
        self.populate();
    }

    fn add(&mut self, kind: Kind, at: f32, lane: f32, hp: u8, clock: f32) {
        self.next_id = self.next_id.wrapping_add(1);
        self.objects.push(Object {
            id: self.next_id,
            kind,
            at,
            lane,
            target_lane: lane,
            hp,
            clock,
            used: false,
        });
    }

    fn populate(&mut self) {
        while self.next_row < (self.distance + VIEW + 25.).min(LEG - 24.) {
            let at = self.next_row;
            let good = (self.random() % 3) as i32 - 1;
            let loot = match self.row % 7 {
                2 | 6 => Kind::Cell,
                4 => Kind::Alloy,
                _ => Kind::Scrap,
            };
            self.add(loot, at, good as f32, 0, 0.);
            let mut other = [-1, 0, 1].into_iter().filter(|lane| *lane != good);
            let one = other.next().unwrap();
            let two = other.next().unwrap();
            let (danger, optional) = if self.random() % 2 == 0 {
                (one, two)
            } else {
                (two, one)
            };
            if at > 100. {
                if self.row % 4 == 2 || (self.leg > 0 && self.row % 5 == 4) {
                    let drone = self.leg > 0 && self.row % 2 == 0;
                    self.add(
                        if drone { Kind::Drone } else { Kind::Raider },
                        at,
                        danger as f32,
                        if drone { 3 } else { 2 + self.leg as u8 / 2 },
                        1.05,
                    );
                } else {
                    self.add(Kind::Wreck, at, danger as f32, 0, 0.);
                }
            }
            if self.row % 4 == 1 {
                self.add(Kind::Scrap, at, optional as f32, 0, 0.);
            } else if self.row % 5 == 0 {
                self.add(Kind::Alloy, at, optional as f32, 0, 0.);
            } else if self.row % 9 == 6 {
                self.add(Kind::Credits, at, optional as f32, 0, 0.);
            }
            self.next_row += 58. + (self.random() % 16) as f32;
            self.row += 1;
        }
        if self.leg == CAMPAIGN - 1 && self.distance > 890. && !self.boss_spawned {
            self.add(Kind::Chief, 1110., 0., 12, 0.85);
            self.boss_spawned = true;
            self.notice(16);
        }
    }

    fn hurt(&mut self, amount: f32) {
        if self.hit > 0. {
            return;
        }
        self.hit = 0.48;
        self.hull = (self.hull - amount).max(0.);
        self.fog -= amount * 0.7;
        let impact = (amount / 45.).min(0.52);
        self.speed *= 1. - impact;
        self.lateral_speed *= -0.29;
        self.notice(4);
    }

    fn shoot(&mut self) {
        self.cooldown = 0.27 - self.inventory.turret as f32 * 0.035;
        self.muzzle = 0.17;
        self.flash_lane = self.lane;
        let candidate = self
            .objects
            .iter_mut()
            .filter(|o| {
                o.kind.enemy()
                    && o.hp > 0
                    && o.at - self.distance > 10.
                    && o.at - self.distance < 177.
                    && (o.lane - self.lane).abs() < 0.48
            })
            .min_by(|a, b| a.at.total_cmp(&b.at));
        let Some(enemy) = candidate else {
            return;
        };
        enemy.hp = enemy.hp.saturating_sub(1 + self.inventory.turret);
        if enemy.hp == 0 {
            self.inventory.kills += 1;
            let notice = match enemy.kind {
                Kind::Raider => {
                    self.inventory.scrap += 3;
                    self.inventory.alloy += 1;
                    self.inventory.credits += 7;
                    self.inventory.seals += 1;
                    17
                }
                Kind::Drone => {
                    self.inventory.cells += 2;
                    self.inventory.circuits += 1;
                    self.inventory.credits += 5;
                    18
                }
                Kind::Chief => {
                    self.inventory.alloy += 6;
                    self.inventory.cores += 1;
                    self.inventory.credits += 32;
                    19
                }
                _ => return,
            };
            self.notice(notice);
        }
    }

    pub fn tick(&mut self, delta: f32) {
        if self.mode != Mode::Driving || !delta.is_finite() {
            return;
        }
        let dt = delta.clamp(0., 0.12);
        if dt == 0. {
            return;
        }
        let frames = (dt / (1. / 90.)).ceil() as u32;
        for _ in 0..frames {
            if self.mode != Mode::Driving {
                break;
            }
            self.advance(dt / frames as f32);
        }
    }

    fn advance(&mut self, dt: f32) {
        self.elapsed += dt;
        self.notice_for = (self.notice_for - dt).max(0.);
        self.hit = (self.hit - dt).max(0.);
        self.muzzle = (self.muzzle - dt).max(0.);
        self.cooldown = (self.cooldown - dt).max(0.);
        let previous_lane = self.lane;
        let rough = self.leg > 0 && (self.distance + self.leg as f32 * 61.) % 470. > 361.;
        let grip = if rough { 0.72 } else { 1. };
        self.surface += (grip - self.surface) * (1. - (-5. * dt).exp());
        let response =
            (self.target as f32 - self.lane) * 114. * self.surface - self.lateral_speed * 18.;
        self.lateral_speed = (self.lateral_speed + response * dt).clamp(-5.4, 5.4);
        self.lane = (self.lane + self.lateral_speed * dt).clamp(-1.12, 1.12);
        if !self.boost || self.energy >= 20. {
            self.boost_locked = false;
        }
        if self.energy <= 2. && self.boost {
            self.boost_locked = true;
        }
        let turbo = self.boost && !self.boost_locked;
        self.energy = (self.energy + if turbo { -31. * dt } else { 10. * dt }).clamp(0., 100.);
        let wanted = SPEED[self.inventory.tier]
            + 3. * self.inventory.engine as f32
            + if turbo { 20. } else { 0. }
            - if self.hit > 0. { 8. } else { 0. };
        let desired = wanted * (0.90 + 0.10 * self.surface);
        self.speed += ((desired - self.speed) * 3.8 * dt).clamp(-30. * dt, 28. * dt);
        let previous = self.distance;
        self.distance = (self.distance + self.speed * dt).min(LEG);
        let pressure = 27. + self.leg as f32 * 2.0 + self.distance / LEG * 7.;
        self.fog = (self.fog + (self.speed - pressure) * dt).min(265.);
        self.populate();
        if self.fire && self.cooldown <= 0. {
            self.shoot();
        }
        let mut bolts = Vec::new();
        let mut loot = [0, 0, 0, 0];
        let mut damage: f32 = 0.;
        for item in &mut self.objects {
            if item.kind == Kind::Bolt {
                let from = item.at - previous - 9.;
                item.at -= 74. * dt;
                let to = item.at - self.distance - 9.;
                if let Some(touch) = crossing(from, to) {
                    let lane = previous_lane + (self.lane - previous_lane) * touch;
                    if (item.lane - lane).abs() < 0.28 {
                        damage = damage.max(11.);
                    }
                    item.used = true;
                }
                continue;
            }
            let object_before = item.at;
            let lane_before = item.lane;
            if item.kind.enemy() && item.hp > 0 {
                let z = item.at - self.distance;
                if item.kind == Kind::Chief && z > 22. && z < 94. {
                    item.at = (item.at + self.speed * dt * 0.73).min(LEG + 55.);
                }
                if z > 20. && z < 144. {
                    item.clock -= dt;
                    if item.clock <= 0. {
                        bolts.push((item.at - 5., self.lane.round()));
                        item.clock = if item.kind == Kind::Chief { 0.71 } else { 1.61 };
                        if item.kind == Kind::Chief || item.kind == Kind::Drone {
                            item.target_lane = (item.lane.round()
                                + if item.id % 2 == 0 { 1. } else { -1. })
                            .clamp(-1., 1.);
                            if (item.target_lane - item.lane).abs() < 0.1 {
                                item.target_lane = 0.;
                            }
                        }
                    }
                    item.lane += (item.target_lane - item.lane) * (1. - (-3. * dt).exp());
                }
            }
            if item.used || (item.kind.enemy() && item.hp == 0) {
                continue;
            }
            if let Some(touch) =
                crossing(object_before - previous - 9., item.at - self.distance - 9.)
            {
                item.used = true;
                let player = previous_lane + (self.lane - previous_lane) * touch;
                let object_lane = lane_before + (item.lane - lane_before) * touch;
                let half_width = if matches!(item.kind, Kind::Wreck | Kind::Raider | Kind::Chief) {
                    0.30 + self.inventory.tier as f32 * 0.021
                } else {
                    0.44
                };
                if (object_lane - player).abs() >= half_width {
                    continue;
                }
                match item.kind {
                    Kind::Scrap => loot[0] += 3,
                    Kind::Alloy => loot[1] += 1,
                    Kind::Cell => loot[2] += 1,
                    Kind::Credits => loot[3] += 6,
                    Kind::Wreck => damage = damage.max(24.),
                    _ => damage = damage.max(19.),
                }
            }
        }
        for (at, lane) in bolts {
            self.add(Kind::Bolt, at, lane, 0, 0.);
        }
        self.objects
            .retain(|o| !o.used && o.at >= self.distance - 8. && (!o.kind.enemy() || o.hp > 0));
        self.inventory.scrap += loot[0];
        self.inventory.alloy += loot[1];
        self.inventory.cells += loot[2];
        self.inventory.credits += loot[3];
        if loot.iter().any(|quantity| *quantity > 0) {
            self.notice(2);
        }
        if damage > 0. {
            self.hurt(damage);
        }
        if self.hull <= 0. || self.fog <= 0. {
            self.mode = Mode::Lost;
            self.notice(if self.hull <= 0. { 8 } else { 9 });
        } else if self.distance >= LEG {
            if self.inventory.contract && self.inventory.cells > 0 {
                self.inventory.cells -= 1;
                self.inventory.credits += 20;
                self.inventory.alloy += 1;
                self.inventory.completed += 1;
                self.inventory.contract = false;
                self.notice(15);
            }
            self.leg += 1;
            self.checkpoint_leg = self.leg;
            self.checkpoint = self.inventory.clone();
            self.mode = if self.leg >= CAMPAIGN {
                Mode::Won
            } else {
                Mode::Market
            };
            self.boost = false;
            self.fire = false;
        }
    }

    fn synthesis(&mut self) {
        if let Some(&(scrap, alloy, cells)) = RECIPES.get(self.inventory.tier) {
            let (circuit, core) = TECH[self.inventory.tier + 1];
            if self.inventory.circuits >= circuit
                && self.inventory.cores >= core
                && self.inventory.scrap >= scrap
                && self.inventory.alloy >= alloy
                && self.inventory.cells >= cells
            {
                self.inventory.scrap -= scrap;
                self.inventory.alloy -= alloy;
                self.inventory.cells -= cells;
                self.inventory.circuits -= circuit;
                self.inventory.cores -= core;
                self.inventory.tier += 1;
                self.hull = (self.hull + 38.).min(HULL[self.inventory.tier]);
                self.notice(1);
                return;
            }
        }
        self.notice(5);
    }

    pub fn command(&mut self, action: i32) {
        match (self.mode, action) {
            (Mode::Ready, 1) => self.start_leg(),
            (Mode::Driving, 10..=12) => self.target = action - 11,
            (Mode::Driving, 13) => self.target = (self.target - 1).max(-1),
            (Mode::Driving, 14) => self.target = (self.target + 1).min(1),
            (Mode::Driving, 20) => self.boost = true,
            (_, 21) => self.boost = false,
            (Mode::Driving, 22) => self.fire = true,
            (_, 23) => self.fire = false,
            (Mode::Driving | Mode::Market, 24) => self.synthesis(),
            (Mode::Driving, 25) => {
                self.mode = Mode::Paused;
                self.boost = false;
                self.fire = false;
            }
            (Mode::Paused, 25) => self.mode = Mode::Driving,
            (Mode::Market, 30) => self.start_leg(),
            (Mode::Market, 31..=39) => self.trade(action),
            (Mode::Lost, 2) => {
                self.inventory = self.checkpoint.clone();
                self.leg = self.checkpoint_leg;
                if self.leg == 0 {
                    self.start_leg();
                } else {
                    self.mode = Mode::Market;
                }
            }
            (Mode::Lost | Mode::Won | Mode::Paused, 3) => {
                *self = Self::new(self.seed.wrapping_add(11));
                self.start_leg();
            }
            _ => {}
        }
        if self.mode == Mode::Market {
            self.checkpoint = self.inventory.clone();
        }
    }

    fn trade(&mut self, action: i32) {
        let i = &mut self.inventory;
        let price = 7 + self.leg as u32;
        let ok = match action {
            31 if i.credits >= price => {
                i.credits -= price;
                i.cells += 2;
                true
            }
            32 if i.credits >= 8 => {
                i.credits -= 8;
                i.scrap += 6;
                true
            }
            33 if i.scrap >= 6 => {
                i.scrap -= 6;
                i.alloy += 2;
                true
            }
            34 if i.alloy >= 2 => {
                i.alloy -= 2;
                i.credits += 9;
                true
            }
            35 if i.turret < MAX_TURRET && i.credits >= 13 && i.alloy >= 2 => {
                i.credits -= 13;
                i.alloy -= 2;
                i.turret += 1;
                true
            }
            36 if i.engine < MAX_ENGINE && i.credits >= 14 && i.cells >= 2 => {
                i.credits -= 14;
                i.cells -= 2;
                i.engine += 1;
                true
            }
            37 if !i.contract => {
                i.contract = true;
                true
            }
            38 if self.leg == 1 && i.seals > 0 => {
                i.seals -= 1;
                i.circuits += 1;
                true
            }
            38 if self.leg == 2 && i.seals > 0 => {
                i.seals -= 1;
                i.alloy += 3;
                true
            }
            38 if self.leg == 3 && i.seals > 0 => {
                i.seals -= 1;
                i.credits += 13;
                true
            }
            39 if self.leg == 1 && i.credits >= 11 => {
                i.credits -= 11;
                i.circuits += 1;
                true
            }
            39 if self.leg == 2 && i.credits >= 10 => {
                i.credits -= 10;
                i.circuits += 2;
                true
            }
            39 if self.leg == 3 && i.credits >= 22 && i.circuits >= 2 => {
                i.credits -= 22;
                i.circuits -= 2;
                i.cores += 1;
                true
            }
            _ => false,
        };
        self.notice(if ok {
            if action == 37 {
                14
            } else {
                12
            }
        } else {
            13
        });
    }

    pub fn packet(&self) -> [f32; PACKET_SIZE] {
        let i = &self.inventory;
        let mut out = [0.; PACKET_SIZE];
        let elements = self
            .objects
            .iter()
            .filter(|o| o.at > self.distance - 2. && o.at < self.distance + VIEW);
        let mut count = 0;
        for o in elements.take(64) {
            let n = HEADER + count * OBJECT_SIZE;
            out[n..n + OBJECT_SIZE].copy_from_slice(&[
                o.kind as u8 as f32,
                o.at - self.distance,
                o.lane,
                o.hp as f32,
                o.id as f32,
                o.clock,
            ]);
            count += 1;
        }
        let need = RECIPES.get(i.tier).copied().unwrap_or_default();
        out[..HEADER].copy_from_slice(&[
            self.mode as u8 as f32,
            self.leg as f32,
            self.distance,
            self.speed,
            self.fog.max(0.),
            self.hull,
            HULL[i.tier],
            self.energy,
            self.lane,
            i.scrap as f32,
            i.alloy as f32,
            i.cells as f32,
            i.credits as f32,
            i.tier as f32,
            i.turret as f32,
            i.engine as f32,
            self.elapsed,
            self.hit,
            self.muzzle,
            if self.notice_for > 0. || self.mode == Mode::Lost {
                self.notice as f32
            } else {
                0.
            },
            i.kills as f32,
            i.completed as f32,
            i.contract as u8 as f32,
            need.0 as f32,
            need.1 as f32,
            need.2 as f32,
            count as f32,
            self.flash_lane,
            (self.boost && !self.boost_locked) as u8 as f32,
            self.lateral_speed,
            self.surface,
            i.circuits as f32,
            i.seals as f32,
            i.cores as f32,
            TECH.get(i.tier + 1).map(|p| p.0).unwrap_or_default() as f32,
            TECH.get(i.tier + 1).map(|p| p.1).unwrap_or_default() as f32,
            self.target as f32,
            self.speed * 3.6,
        ]);
        out
    }

    pub fn save(&self) -> String {
        if self.checkpoint_leg == 0 {
            return String::new();
        }
        let i = &self.checkpoint;
        format!(
            "2,{},{},{},{},{},{},{},{},{},{},{},{},{},{},{}",
            self.seed,
            self.checkpoint_leg,
            i.scrap,
            i.alloy,
            i.cells,
            i.credits,
            i.tier,
            i.turret,
            i.engine,
            i.contract as u8,
            i.completed,
            i.kills,
            i.circuits,
            i.seals,
            i.cores
        )
    }

    pub fn load(text: &str) -> Option<Self> {
        let numbers = text
            .split(',')
            .map(str::parse::<u64>)
            .collect::<Result<Vec<_>, _>>()
            .ok()?;
        let (
            &[version, seed, leg, scrap, alloy, cells, credits, mut tier, turret, engine, contract, completed, kills],
            tail,
        ) = numbers.split_first_chunk::<13>()?;
        let (circuits, seals, cores) = match (version, tail) {
            (1, []) if tier <= 4 => {
                if tier >= 2 {
                    tier += 1;
                }
                (0, 0, 0)
            }
            (2, [circuits, seals, cores]) => (*circuits, *seals, *cores),
            _ => return None,
        };
        if leg == 0
            || leg > CAMPAIGN as u64
            || tier > 5
            || turret > 2
            || engine > 2
            || contract > 1
            || [
                scrap, alloy, cells, credits, completed, kills, circuits, seals, cores,
            ]
            .iter()
            .any(|&v| v > 100_000)
        {
            return None;
        }
        let mut game = Self::new(seed);
        game.leg = leg as usize;
        game.checkpoint_leg = game.leg;
        game.inventory = Inventory {
            scrap: scrap as u32,
            alloy: alloy as u32,
            cells: cells as u32,
            credits: credits as u32,
            tier: tier as usize,
            turret: turret as u8,
            engine: engine as u8,
            contract: contract == 1,
            completed: completed as u32,
            kills: kills as u32,
            circuits: circuits as u32,
            seals: seals as u32,
            cores: cores as u32,
        };
        game.checkpoint = game.inventory.clone();
        game.mode = if game.leg == CAMPAIGN {
            Mode::Won
        } else {
            Mode::Market
        };
        Some(game)
    }
}

fn crossing(from: f32, to: f32) -> Option<f32> {
    (from > 0. && to <= 0.).then(|| from / (from - to))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn evolves_with_exact_materials_and_repairs() {
        let mut game = Game::new(1);
        game.command(1);
        game.inventory.scrap = 8;
        game.command(24);
        assert_eq!(game.inventory.tier, 0);
        game.hull = 48.;
        game.inventory.scrap = 9;
        game.inventory.cells = 1;
        game.command(24);
        assert_eq!(game.inventory.tier, 1);
        assert_eq!(game.inventory.scrap, 0);
        assert_eq!(game.inventory.cells, 0);
        assert!(game.hull > 48.);
    }

    #[test]
    fn raider_can_shoot_and_yields_salvage() {
        let mut game = Game::new(2);
        game.command(1);
        game.objects.clear();
        game.add(Kind::Raider, 95., 0., 2, 0.);
        game.tick(0.01);
        assert!(game.objects.iter().any(|o| o.kind == Kind::Bolt));
        game.command(22);
        for _ in 0..15 {
            game.tick(0.05);
        }
        assert_eq!(game.inventory.kills, 1);
        assert_eq!(game.inventory.scrap, 3);
        assert_eq!(game.inventory.alloy, 1);
        assert_eq!(game.inventory.credits, 19);
    }

    #[test]
    fn commerce_is_atomic_and_survives_reload() {
        let mut game = Game::new(3);
        game.leg = 1;
        game.checkpoint_leg = 1;
        game.inventory.credits = 10;
        game.inventory.scrap = 6;
        game.mode = Mode::Market;
        game.command(31);
        assert_eq!((game.inventory.credits, game.inventory.cells), (2, 2));
        game.command(32);
        assert_eq!((game.inventory.credits, game.inventory.scrap), (2, 6));
        game.command(33);
        assert_eq!((game.inventory.scrap, game.inventory.alloy), (0, 2));
        game.command(34);
        assert_eq!((game.inventory.alloy, game.inventory.credits), (0, 11));
        game.command(37);
        let mut loaded = Game::load(&game.save()).unwrap();
        assert_eq!(loaded.leg, 1);
        assert!(loaded.inventory.contract);
        loaded.command(30);
        loaded.distance = LEG - 0.1;
        loaded.tick(0.05);
        assert_eq!(loaded.mode, Mode::Market);
        assert_eq!(loaded.inventory.credits, 31);
        assert_eq!(loaded.inventory.completed, 1);
        assert!(!loaded.inventory.contract);
    }

    #[test]
    fn losing_restores_checkpoint_without_duplicating_salvage() {
        let mut game = Game::new(4);
        game.leg = 1;
        game.checkpoint_leg = 1;
        game.mode = Mode::Market;
        game.inventory.scrap = 6;
        game.command(33);
        game.command(30);
        game.inventory.credits += 10;
        game.fog = -2.;
        game.tick(0.01);
        assert_eq!(game.mode, Mode::Lost);
        game.command(2);
        assert_eq!(game.mode, Mode::Market);
        assert_eq!(
            (
                game.inventory.scrap,
                game.inventory.alloy,
                game.inventory.credits
            ),
            (0, 2, 12)
        );
    }

    #[test]
    fn routes_have_reachable_endpoints_and_packet_stays_bounded() {
        for seed in 1..=16 {
            let mut game = Game::new(seed);
            game.command(1);
            for _ in 0..15_000 {
                if game.mode == Mode::Won || game.mode == Mode::Lost {
                    break;
                }
                if game.mode == Mode::Market {
                    game.command(38);
                    game.command(39);
                    game.command(31);
                    game.command(37);
                    game.command(24);
                    game.command(30);
                }
                let nearest = game.objects.iter().find(|o| {
                    !o.used
                        && o.at > game.distance + 9.
                        && matches!(o.kind, Kind::Scrap | Kind::Cell | Kind::Alloy)
                });
                if let Some(item) = nearest {
                    game.command(11 + item.lane as i32);
                }
                game.command(24);
                game.command(22);
                game.command(if game.fog < 135. && game.energy > 8. {
                    20
                } else {
                    21
                });
                game.tick(0.025);
                let packet = game.packet();
                assert!(packet[26] <= 64.);
                assert!(packet.iter().all(|value| value.is_finite()));
            }
            assert_eq!(
                game.mode,
                Mode::Won,
                "seed {seed}, leg {}, distance {}, fog {}, hull {}",
                game.leg,
                game.distance,
                game.fog,
                game.hull
            );
            assert!(game.inventory.tier >= 3);
            assert_eq!(Game::load(&game.save()).unwrap().mode, Mode::Won);
        }
    }

    #[test]
    fn loot_varies_by_npc_and_trader() {
        let cases = [
            (Kind::Raider, (3, 1, 0, 7, 0, 1, 0)),
            (Kind::Drone, (0, 0, 2, 5, 1, 0, 0)),
            (Kind::Chief, (0, 6, 0, 32, 0, 0, 1)),
        ];
        for (kind, expected) in cases {
            let mut game = Game::new(1);
            game.add(kind, 90., 0., 1, 0.);
            game.shoot();
            let i = &game.inventory;
            assert_eq!(
                (
                    i.scrap,
                    i.alloy,
                    i.cells,
                    i.credits - 12,
                    i.circuits,
                    i.seals,
                    i.cores
                ),
                expected
            );
        }
        let mut game = Game::new(2);
        game.mode = Mode::Market;
        game.leg = 1;
        game.inventory.seals = 3;
        game.command(38);
        assert_eq!(game.inventory.circuits, 1);
        game.leg = 2;
        game.command(38);
        assert_eq!(game.inventory.alloy, 3);
        game.leg = 3;
        game.command(38);
        assert_eq!(game.inventory.credits, 25);
        assert_eq!(game.inventory.seals, 0);
    }

    #[test]
    fn migrates_old_checkpoint_and_persists_parts() {
        let mut game = Game::load("1,42,2,9,7,4,50,2,1,2,0,1,5").unwrap();
        assert_eq!(game.inventory.tier, 3);
        game.command(39);
        let restored = Game::load(&game.save()).unwrap();
        assert_eq!(restored.inventory.circuits, 2);
        assert_eq!(restored.inventory.credits, 40);
    }

    #[test]
    fn fixed_steps_match_and_vehicle_does_not_teleport_between_lanes() {
        let mut slow = Game::new(5);
        slow.command(1);
        slow.command(14);
        let mut fast = slow.clone();
        slow.tick(0.10);
        for _ in 0..3 {
            fast.tick(0.10 / 3.);
        }
        assert!((slow.lane - fast.lane).abs() < 0.03);
        assert!(slow.lane > 0. && slow.lane < 0.7);
        assert_eq!(crossing(3., -1.), Some(0.75));
        assert_eq!(crossing(-1., -5.), None);
    }

    #[test]
    fn pause_stops_game_clock() {
        let mut game = Game::new(7);
        game.command(1);
        game.tick(0.05);
        game.command(25);
        let distance = game.distance;
        game.tick(0.05);
        assert_eq!(game.distance, distance);
        game.command(25);
        game.tick(0.05);
        assert!(game.distance > distance);
    }
}
