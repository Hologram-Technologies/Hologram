# Instruments a generated rust-std crate: counts List::index calls, the Cell steps they walk, and the Run reads,
# and adds a test (zz_cells) that prints them. Run it with --test-threads=1 after the forward test, in one process.
import sys, re, pathlib
p = pathlib.Path(sys.argv[1]) / "src" / "lib.rs"; t = p.read_text()
a = "pub fn index(&self, i: u64) -> Option<T> { let mut position = 0; let mut cursor = self; while let Repr::Cell(cell) = &cursor.0 { tick(1);"
assert t.count(a) == 1, "List::index not found as expected"
t = t.replace(a, "pub fn index(&self, i: u64) -> Option<T> { INDEX_CALLS.fetch_add(1, Memory::Relaxed); let mut position = 0; let mut cursor = self; while let Repr::Cell(cell) = &cursor.0 { tick(1); CELL_STEPS.fetch_add(1, Memory::Relaxed);")
a = "pub fn cons(head: T, mut tail: List<T>) -> Self {"
assert t.count(a) == 1
t = t.replace(a, a + r''' CONS_CALLS.fetch_add(1, Memory::Relaxed); if let Repr::Run { buffer, .. } = &tail.0 { if Rc::strong_count(buffer) > 1 { if CONS_SHARED.fetch_add(1, Memory::Relaxed) < 6 { let b = std::backtrace::Backtrace::force_capture().to_string(); let frames: Vec<String> = b.lines().filter(|l| l.contains("uor_generate_q8::f") || l.contains("uor_cells::f")).take(8).map(|l| l.trim().to_string()).collect(); SHARED_TRACES.lock().unwrap().push(frames.join(" <- ")); } } } if let Repr::Cell(_) = &tail.0 { CONS_ONTO_CELL.fetch_add(1, Memory::Relaxed); }''')
t += '''
pub static INDEX_CALLS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
pub static CELL_STEPS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
pub static SHARED_TRACES: std::sync::Mutex<Vec<String>> = std::sync::Mutex::new(Vec::new());
pub static CONS_CALLS: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
pub static CONS_SHARED: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
pub static CONS_ONTO_CELL: std::sync::atomic::AtomicU64 = std::sync::atomic::AtomicU64::new(0);
#[cfg(test)]
mod zz_cells {
    use super::*;
    #[test]
    fn zz_cells() {
        let g = |a: &std::sync::atomic::AtomicU64| a.load(Memory::Relaxed);
        println!("cells: index calls {}, cell steps walked {}, cons {}, cons onto a shared run {}, cons onto a cell {}",
            g(&INDEX_CALLS), g(&CELL_STEPS), g(&CONS_CALLS), g(&CONS_SHARED), g(&CONS_ONTO_CELL));
        for (n, t) in SHARED_TRACES.lock().unwrap().iter().enumerate() { println!("cells: shared cons {} from {}", n + 1, t); }
    }
}
'''
p.write_text(t)
print("count_cells: instrumented", p)
