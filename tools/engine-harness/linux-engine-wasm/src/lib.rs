// SPDX-License-Identifier: Apache-2.0
// Written by hand, and thin: it holds the machine between calls and passes bytes in and out. It reads no ask and no
// answer; every rule is in the exported engine (Arm64Run.heldAsked). It asks its host for nothing.
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::RefCell;
use std::sync::atomic::{AtomicU32, Ordering};

// The export numbers its types. These two names may change with an export; a wrong one does not compile.
use engine::{Adt0 as Machine, Adt7 as Held};

/// Says afterwards whether the last call ended because the device refused memory, and not for another reason.
struct Noting;
static REFUSED: AtomicU32 = AtomicU32::new(0);
fn noted(at: *mut u8) -> *mut u8 {
    if at.is_null() {
        REFUSED.store(1, Ordering::Relaxed);
    }
    at
}
// Every request goes to the system's own allocator unchanged; only a refusal is written down.
unsafe impl GlobalAlloc for Noting {
    unsafe fn alloc(&self, l: Layout) -> *mut u8 {
        noted(System.alloc(l))
    }
    unsafe fn dealloc(&self, at: *mut u8, l: Layout) {
        System.dealloc(at, l)
    }
    unsafe fn realloc(&self, at: *mut u8, l: Layout, size: usize) -> *mut u8 {
        noted(System.realloc(at, l, size))
    }
}
#[global_allocator]
static MEMORY: Noting = Noting;

thread_local! {
    static HELD: RefCell<Option<Machine>> = const { RefCell::new(None) };
    static ASK: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static ANSWER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
}

/// Makes room for an ask of `size` bytes and gives its address; 0 when the device has no such room.
#[no_mangle]
pub extern "C" fn request_room(size: usize) -> *mut u8 {
    ASK.with(|a| {
        let mut room = Vec::new();
        if room.try_reserve_exact(size).is_err() {
            return std::ptr::null_mut();
        }
        room.resize(size, 0);
        let mut a = a.borrow_mut();
        *a = room;
        a.as_mut_ptr()
    })
}

/// Hands the held machine and the ask to the engine, once. 0: an answer is ready. 1: the engine answered Overflow; the
/// machine is then gone, and the page starts again from the saved one.
#[no_mangle]
pub extern "C" fn call() -> u32 {
    REFUSED.store(0, Ordering::Relaxed);
    let ask = ASK.with(|a| std::mem::take(&mut *a.borrow_mut()));
    let bytes = engine::Bytes::lit(&ask);
    drop(ask);
    let held = HELD.with(|h| h.borrow_mut().take());
    match engine::run(held, bytes) {
        Ok(Held::C0(machine, shown)) => {
            HELD.with(|h| *h.borrow_mut() = machine);
            ANSWER.with(|a| *a.borrow_mut() = shown.octets().to_vec());
            0
        }
        Err(_) => 1,
    }
}

#[no_mangle]
pub extern "C" fn answer_at() -> *const u8 {
    ANSWER.with(|a| a.borrow().as_ptr())
}

#[no_mangle]
pub extern "C" fn answer_size() -> usize {
    ANSWER.with(|a| a.borrow().len())
}

/// 1 when the device refused memory during the last call.
#[no_mangle]
pub extern "C" fn memory_refused() -> u32 {
    REFUSED.load(Ordering::Relaxed)
}
