// The host's side of the projected app words: how a request reaches a crate LexLean exported, and how its answer comes
// back. Nothing here decides. Each crate exports one `run` (docs/prompts/TAURI-GPUI-PROMPT.md 6.3): a judge takes the
// word's request record (its labels, in the model's field order) and gives a reason's code; a dispatch takes the request
// line and gives the answer's bytes. Either may give its value directly or inside `Result<_, Overflow>`: an overflow is
// no answer, never a wrapped one.
//
// Included by gate-core, gate-std and wasm; each names the crates it links.

/// A judge's result: the code, or none when the crate refused by overflow.
pub trait Code {
    fn code(self) -> Option<u64>;
}
impl Code for u64 {
    fn code(self) -> Option<u64> {
        Some(self)
    }
}
impl<E> Code for Result<u64, E> {
    fn code(self) -> Option<u64> {
        self.ok()
    }
}

/// A dispatch's result: the answer's bytes, or none when the crate refused by overflow.
pub trait Octets {
    fn octets_vec(self) -> Option<Vec<u8>>;
}

/// `judge!(fn_name, crate, arity)`: the word's judge over its labels, in the model's field order.
#[macro_export]
macro_rules! judge {
    ($name:ident, $krate:ident, 1) => {
        pub fn $name(l: &[u64]) -> Option<u64> {
            if l.len() != 1 { return None; }
            $crate::Code::code($krate::run($krate::Adt0::C0(l[0])))
        }
    };
    ($name:ident, $krate:ident, 2) => {
        pub fn $name(l: &[u64]) -> Option<u64> {
            if l.len() != 2 { return None; }
            $crate::Code::code($krate::run($krate::Adt0::C0(l[0], l[1])))
        }
    };
}

/// `dispatch!(fn_name, crate)`: the word's dispatch over its request line (the fields after the word).
#[macro_export]
macro_rules! dispatch {
    ($name:ident, $krate:ident) => {
        impl $crate::Octets for $krate::Bytes {
            fn octets_vec(self) -> Option<Vec<u8>> {
                Some(self.octets().to_vec())
            }
        }
        impl<E> $crate::Octets for Result<$krate::Bytes, E> {
            fn octets_vec(self) -> Option<Vec<u8>> {
                self.ok().map(|b| b.octets().to_vec())
            }
        }
        pub fn $name(line: &[u8]) -> Option<Vec<u8>> {
            $crate::Octets::octets_vec($krate::run($krate::Bytes::lit(line)))
        }
    };
}

/// The cases tools/projections/vectors.py wrote, as (word, labels, line, reason).
pub fn cases(text: &str) -> Vec<(String, Option<Vec<u64>>, String, String)> {
    text.lines()
        .filter(|l| !l.is_empty())
        .map(|l| {
            let mut parts = l.splitn(4, '|');
            let word = parts.next().unwrap_or_default().to_owned();
            let labels = parts.next().unwrap_or_default();
            let labels = if labels == "-" { None } else { Some(labels.split(',').map(|n| n.parse().unwrap_or(u64::MAX)).collect()) };
            let line = parts.next().unwrap_or_default().to_owned();
            let reason = parts.next().unwrap_or_default().to_owned();
            (word, labels, line, reason)
        })
        .collect()
}

/// The reasons' codes, as HolospaceAppReasons.lex.tex numbers them.
pub const REASONS: [&str; 11] = ["allow", "undeclaredRoot", "pathEscapesRoot", "undeclaredOrigin", "undeclaredChannel", "dialogsNotDeclared", "externalNotDeclared", "tooManyWindows", "notSupported", "deniedRoot", "notGrantedToWindow"];
