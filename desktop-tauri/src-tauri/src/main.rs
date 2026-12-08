// Hologram's desktop app: the same core as its phones' (src/lib.rs `run`), started as a program.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    hologram_desktop_lib::run()
}
