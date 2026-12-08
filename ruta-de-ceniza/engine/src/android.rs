use crate::game::{Game, PACKET_SIZE};
use jni::objects::{JClass, JFloatArray, JString};
use jni::sys::{jfloat, jint, jlong, jstring};
use jni::JNIEnv;
use std::cell::RefCell;

thread_local! { static GAME: RefCell<Game> = RefCell::new(Game::new(1)); }

#[no_mangle]
pub extern "system" fn Java_com_abolafio_rutadeceniza_MainActivity_initialize(
    mut env: JNIEnv,
    _: JClass,
    seed: jlong,
    save: JString,
) {
    let save: String = env.get_string(&save).map(Into::into).unwrap_or_default();
    GAME.with(|g| *g.borrow_mut() = Game::load(&save).unwrap_or_else(|| Game::new(seed as u64)));
}

#[no_mangle]
pub extern "system" fn Java_com_abolafio_rutadeceniza_MainActivity_advance(
    env: JNIEnv,
    _: JClass,
    dt: jfloat,
    target: JFloatArray,
) {
    if env.get_array_length(&target).unwrap_or(0) < PACKET_SIZE as i32 {
        return;
    }
    GAME.with(|g| {
        let mut game = g.borrow_mut();
        game.tick(dt);
        let _ = env.set_float_array_region(&target, 0, &game.packet());
    });
}

#[no_mangle]
pub extern "system" fn Java_com_abolafio_rutadeceniza_MainActivity_action(
    _: JNIEnv,
    _: JClass,
    command: jint,
) {
    GAME.with(|g| g.borrow_mut().command(command));
}

#[no_mangle]
pub extern "system" fn Java_com_abolafio_rutadeceniza_MainActivity_checkpoint(
    env: JNIEnv,
    _: JClass,
) -> jstring {
    let text = GAME.with(|g| g.borrow().save());
    env.new_string(text)
        .map(JString::into_raw)
        .unwrap_or(std::ptr::null_mut())
}
