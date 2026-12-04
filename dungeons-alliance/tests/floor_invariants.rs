use dungeons_alliance::{generate, level_design::{layout, main_route_valid, secret_reachable}, Feature};
use num_bigint::BigUint;

#[test]
fn deep_floors_preserve_routes_and_reproducibility() {
    let depths = [BigUint::from(1u32), BigUint::from(10000u32), (BigUint::from(1u32) << 130usize) + 17u32];
    for depth in depths {
        for seed in [0u64, 1, 42, 123456789, u64::MAX] {
            let a = generate(depth.clone(), seed);
            let b = generate(depth.clone(), seed);
            assert_eq!(a.depth, depth);
            assert_eq!(a.rooms.len(), b.rooms.len());
            for (x, y) in a.rooms.iter().zip(&b.rooms) {
                assert_eq!((x.feature, x.x, x.width, x.enemies), (y.feature, y.x, y.width, y.enemies));
            }
            assert_eq!(a.rooms.iter().filter(|r| r.feature == Feature::Boss).count(), 1);
            assert_eq!(a.rooms[a.rooms.len()-2].feature, Feature::Boss);
            assert!(a.rooms.windows(2).all(|p| p[0].x + p[0].width == p[1].x));
            let l = layout(&a, seed);
            let m = layout(&b, seed);
            assert_eq!(l.biome, m.biome);
            for (p, q) in l.platforms.iter().zip(&m.platforms) {
                assert_eq!((p.x,p.y,p.width), (q.x,q.y,q.width));
            }
            assert_eq!(l.platforms.len(), m.platforms.len());
            assert!(main_route_valid(&l));
            assert!(l.secrets.iter().all(|p| secret_reachable(&l, *p)));
        }
    }
}
