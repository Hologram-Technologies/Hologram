// ---- Appended by CI to a patched copy of uor_turn (Surface.Stream.turn), with uor_prompt (Text.Template.prompt) beside
// ---- it as a dependency. The program behind the drop-in: it reads the model once and stays loaded. Its start reads the
// ---- GGUF file given as its argument; after that the host calls two functions:
// ----   ask   reads /data/ask, drops what was being answered, and gives the first piece of the new answer
// ----   more  gives the next piece
// ---- Each prints one line, "call: <code> <numbers>": code 0 and the piece's bytes (whole characters, possibly none), or
// ---- a refusal's code and its reason's letters. Each returns 1 while the answer goes on, else 0. /data/ask is lines of
// ---- whole numbers: the count; the options; their values; the template's opening, or nothing when the text goes in as
// ---- it is; the roles; then the text, or two lines a message, its content and its reasoning.
// ---- What is decided here: nothing. Every choice about the text, the prompt and the answer is LexLean's.
type Plan = (((u64, u64), (List<List<u64>>, List<u64>)), ((i64, i64), i64));
type Places = ((u64, (u64, u64)), List<u64>);
type State = ((u64, (i64, List<u64>)), (u64, List<List<List<i64>>>));

pub struct Held { file: Rc<[u8]>, kept: List<((Plan, Places), State)> }

// A reference has nothing to clean up, so what is held outlives the program's start.
thread_local! { static HELD: std::cell::Cell<Option<&'static std::cell::RefCell<Held>>> = const { std::cell::Cell::new(None) }; }

pub fn call_main() {
    use std::io::Read;
    let path = std::env::args().nth(1).expect("call: no model file was given");
    let mut f = std::fs::File::open(&path).expect("call: the model file could not be opened");
    // In 8 MB pieces: some hosts handle one read of 640 MB badly.
    let mut file = Vec::with_capacity(f.metadata().map(|m| m.len() as usize).unwrap_or(0));
    let mut piece = vec![0u8; 8 << 20];
    loop { let n = f.read(&mut piece).expect("call: the model file could not be read"); if n == 0 { break; } file.extend_from_slice(&piece[..n]); }
    println!("wasm: {} bytes read", file.len());
    HELD.set(Some(Box::leak(Box::new(std::cell::RefCell::new(Held { file: Rc::from(file), kept: List::nil() })))));
}

fn held() -> &'static std::cell::RefCell<Held> { HELD.get().expect("call: the program was not started") }

fn say(numbers: &[u64]) { println!("call: {}", numbers.iter().map(|n| n.to_string()).collect::<Vec<_>>().join(" ")); }

fn answer(text: List<u64>, count: u64, options: List<u64>, values: List<u64>, kept: List<((Plan, Places), State)>) -> i32 {
    let file = held().borrow().file.clone();
    let size = file.len() as u64;
    let (piece, kept) = run(Bytes(file), size, text, count, options, values, kept).expect("call: a number did not fit");
    let goes_on = !matches!(kept.0, Repr::Nil);
    held().borrow_mut().kept = kept;
    say(&piece.items());
    i32::from(goes_on)
}

#[no_mangle]
pub extern "C" fn ask() -> i32 {
    let asked = std::fs::read_to_string("/data/ask").expect("call: nothing was asked");
    let lines: Vec<Vec<u64>> = asked.split('\n').map(|l| l.split_whitespace().map(|n| n.parse().expect("call: not a whole number")).collect()).collect();
    let list = |v: &[u64]| List::onto(v.to_vec(), List::nil());
    held().borrow_mut().kept = List::nil();
    let text = match lines[3].first() {
        None => lines[5].clone(),
        Some(&how) => {
            let theirs = |v: &[u64]| v.iter().rev().fold(uor_prompt::List::nil(), |l, &x| uor_prompt::List::cons(x, l));
            let every_other = |from: usize| lines[from..].iter().step_by(2).rev().fold(uor_prompt::List::nil(), |l, t| uor_prompt::List::cons(theirs(t), l));
            assert_eq!(lines.len(), 5 + 2 * lines[4].len(), "call: a message is incomplete");
            let file = held().borrow().file.clone();
            let mut left = uor_prompt::run(uor_prompt::Bytes(file), how, theirs(&lines[4]), every_other(5), every_other(6)).ok().expect("call: a number did not fit");
            let mut prompt = Vec::new();
            while let Some((x, more)) = left.uncons() { prompt.push(x); left = more; }
            if prompt[0] != 0 { say(&prompt); return 0; }
            prompt.split_off(1)
        }
    };
    answer(list(&text), lines[0][0], list(&lines[1]), list(&lines[2]), List::nil())
}

#[no_mangle]
pub extern "C" fn more() -> i32 {
    let kept = std::mem::replace(&mut held().borrow_mut().kept, List::nil());
    assert!(!matches!(kept.0, Repr::Nil), "call: no answer is going on");
    answer(List::nil(), 0, List::nil(), List::nil(), kept)
}
