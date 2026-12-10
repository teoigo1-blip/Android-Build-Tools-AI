use dungeons_alliance::{generate, Feature, level_design::{layout, main_route_valid, return_route_valid, secret_reachable}, session::{Session, MoveError}};
use num_bigint::BigUint;

#[test]
fn deep_floor_contract() {
    for depth in [BigUint::from(1u32), (BigUint::from(1u32) << 96usize) + 17u32] {
        for seed in [0, 1, 42, u64::MAX] {
            let floor = generate(depth.clone(), seed);
            let repeat = generate(depth.clone(), seed);
            assert_eq!(floor.rooms.len(), repeat.rooms.len());
            for (a, b) in floor.rooms.iter().zip(&repeat.rooms) {
                assert_eq!((a.feature, a.x, a.width, a.enemies), (b.feature, b.x, b.width, b.enemies));
            }
            assert!(floor.rooms.windows(2).all(|p| p[0].x + p[0].width == p[1].x));
            assert_eq!(floor.rooms.iter().filter(|r| r.feature == Feature::Boss).count(), 1);
            let geometry = layout(&floor, seed);
            assert!(main_route_valid(&geometry));
            assert!(return_route_valid(&geometry));
            assert!(geometry.secrets.iter().all(|p| secret_reachable(&geometry, *p)));
            let mut session = Session::new(depth.clone(), seed);
            while session.floor.rooms[session.room].feature != Feature::Boss {
                while session.defeat_enemy() {}
                session.activate_lever();
                session.advance().unwrap();
            }
            assert_eq!(session.advance(), Err(MoveError::Enemies));
            assert_eq!(session.descend(), Err(MoveError::NotExit));
            assert!(session.defeat_enemy());
            session.advance().unwrap();
            session.descend().unwrap();
            assert_eq!(session.floor.depth, &depth + 1u32);
        }
    }
}
