// The certified app words as one WebAssembly module for the tab: LexLean's rust-core judges and rust-std dispatches,
// linked unedited. A byte ABI, as services/mcp/shim's: the host writes the request line (`<word> <fields>`) at `alloc`'s room,
// `dispatch` answers 0 with the answer at `out_ptr`/`out_len`, 1 for no such word, 2 when the crate refused by
// overflow. `judge_<word>` takes the labels and gives the reason's code, or u64::MAX when refused. Decides nothing.
use std::cell::RefCell;

include!("../../words.rs");

judge!(by_judge_appwindow, holospace_appwindow_judge, 2);
judge!(by_judge_appdialog, holospace_appdialog_judge, 2);
judge!(by_judge_appfile, holospace_appfile_judge, 2);
judge!(by_judge_appfetch, holospace_appfetch_judge, 1);
judge!(by_judge_appexternal, holospace_appexternal_judge, 1);
judge!(by_judge_appipc, holospace_appipc_judge, 1);
judge!(by_judge_appapi, holospace_appapi_judge, 1);
dispatch!(by_dispatch_appwindow, holospace_appwindow_dispatch);
dispatch!(by_dispatch_appdialog, holospace_appdialog_dispatch);
dispatch!(by_dispatch_appfile, holospace_appfile_dispatch);
dispatch!(by_dispatch_appfetch, holospace_appfetch_dispatch);
dispatch!(by_dispatch_appexternal, holospace_appexternal_dispatch);
dispatch!(by_dispatch_appipc, holospace_appipc_dispatch);
dispatch!(by_dispatch_appapi, holospace_appapi_dispatch);

/// The judge for a word, by its name.
fn judge_by(word: &str, labels: &[u64]) -> Option<u64> {
    match word {
        "appwindow" => by_judge_appwindow(labels),
        "appdialog" => by_judge_appdialog(labels),
        "appfile" => by_judge_appfile(labels),
        "appfetch" => by_judge_appfetch(labels),
        "appexternal" => by_judge_appexternal(labels),
        "appipc" => by_judge_appipc(labels),
        "appapi" => by_judge_appapi(labels),
        _ => None,
    }
}

/// The dispatch for a word, by its name.
fn dispatch_by(word: &str, line: &[u8]) -> Option<Vec<u8>> {
    match word {
        "appwindow" => by_dispatch_appwindow(line),
        "appdialog" => by_dispatch_appdialog(line),
        "appfile" => by_dispatch_appfile(line),
        "appfetch" => by_dispatch_appfetch(line),
        "appexternal" => by_dispatch_appexternal(line),
        "appipc" => by_dispatch_appipc(line),
        "appapi" => by_dispatch_appapi(line),
        _ => None,
    }
}

thread_local! { static OUT: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) }; }

/// Room for `len` bytes; the host writes the request there and passes it to `dispatch`, which takes it back.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    let mut buffer = Vec::<u8>::with_capacity(len);
    let at = buffer.as_mut_ptr();
    std::mem::forget(buffer);
    at
}

/// The answer to the request line at `ptr`.
#[no_mangle]
pub extern "C" fn dispatch(ptr: *mut u8, len: usize) -> u32 {
    let input = unsafe { Vec::from_raw_parts(ptr, len, len) };
    let at = input.iter().position(|&b| b == b' ').unwrap_or(input.len());
    let word = match std::str::from_utf8(&input[..at]) { Ok(w) => w, Err(_) => return 1 };
    let rest = if at < input.len() { &input[at + 1..] } else { &input[at..] };
    if !matches!(word, "appwindow" | "appdialog" | "appfile" | "appfetch" | "appexternal" | "appipc" | "appapi") { return 1; }
    match dispatch_by(word, rest) {
        Some(out) => { OUT.with(|o| *o.borrow_mut() = out); 0 }
        None => 2,
    }
}

#[no_mangle]
pub extern "C" fn out_ptr() -> *const u8 { OUT.with(|o| o.borrow().as_ptr()) }

#[no_mangle]
pub extern "C" fn out_len() -> usize { OUT.with(|o| o.borrow().len()) }

#[no_mangle]
pub extern "C" fn judge_appwindow(l0: u64, l1: u64) -> u64 { judge_by("appwindow", &[l0, l1]).unwrap_or(u64::MAX) }

#[no_mangle]
pub extern "C" fn judge_appdialog(l0: u64, l1: u64) -> u64 { judge_by("appdialog", &[l0, l1]).unwrap_or(u64::MAX) }

#[no_mangle]
pub extern "C" fn judge_appfile(l0: u64, l1: u64) -> u64 { judge_by("appfile", &[l0, l1]).unwrap_or(u64::MAX) }

#[no_mangle]
pub extern "C" fn judge_appfetch(l0: u64) -> u64 { judge_by("appfetch", &[l0]).unwrap_or(u64::MAX) }

#[no_mangle]
pub extern "C" fn judge_appexternal(l0: u64) -> u64 { judge_by("appexternal", &[l0]).unwrap_or(u64::MAX) }

#[no_mangle]
pub extern "C" fn judge_appipc(l0: u64) -> u64 { judge_by("appipc", &[l0]).unwrap_or(u64::MAX) }

#[no_mangle]
pub extern "C" fn judge_appapi(l0: u64) -> u64 { judge_by("appapi", &[l0]).unwrap_or(u64::MAX) }
