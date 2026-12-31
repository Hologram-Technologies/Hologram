#![forbid(unsafe_code)]
use core::cmp::Ordering;

use core::sync::atomic::{AtomicU64, Ordering as Memory};

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Overflow;

pub type R<T> = Result<T, Overflow>;

static WORK: AtomicU64 = AtomicU64::new(0);

pub fn tick(units: u64) { WORK.fetch_add(units, Memory::Relaxed); }

pub fn work() -> u64 { WORK.load(Memory::Relaxed) }

pub trait Same {
    fn same(&self, other: &Self) -> bool;
}

pub trait Key {
    fn key(&self, other: &Self) -> Ordering;
}

impl Same for bool {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for bool {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for u8 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for u8 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for u16 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for u16 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for u32 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for u32 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for u64 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for u64 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for i8 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for i8 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for i16 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for i16 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for i32 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for i32 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for i64 {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl Key for i64 {
    fn key(&self, other: &Self) -> Ordering { self.cmp(other) }
}

impl Same for Ordering {
    fn same(&self, other: &Self) -> bool { self == other }
}

impl<A: Key, B: Key> Key for (A, B) {
    fn key(&self, other: &Self) -> Ordering { match self.0.key(&other.0) { Ordering::Equal => self.1.key(&other.1), decided => decided, } }
}

pub fn equal<T: Same>(a: T, b: T) -> bool { a.same(&b) }

pub fn compare<T: Key>(a: T, b: T) -> Ordering { a.key(&b) }

pub fn nat_add(p0: u64, p1: u64) -> R<u64> {
    match u64::checked_add(p0, p1) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<u64, Overflow>(Overflow)
        }
    }
}

pub fn nat_sub(p0: u64, p1: u64) -> u64 {
    u64::saturating_sub(p0, p1)
}

pub fn nat_mul(p0: u64, p1: u64) -> R<u64> {
    match u64::checked_mul(p0, p1) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<u64, Overflow>(Overflow)
        }
    }
}

pub fn nat_quot(p0: u64, p1: u64, p2: u64) -> u64 {
    u64::checked_div(p0, p1).unwrap_or(p2)
}

pub fn nat_rem(p0: u64, p1: u64, p2: u64) -> u64 {
    u64::checked_rem(p0, p1).unwrap_or(p2)
}

pub fn nat_eq(p0: u64, p1: u64) -> bool {
    core::cmp::PartialEq::eq(&p0, &p1)
}

pub fn nat_le(p0: u64, p1: u64) -> bool {
    core::cmp::PartialOrd::le(&p0, &p1)
}

pub fn nat_lt(p0: u64, p1: u64) -> bool {
    core::cmp::PartialOrd::lt(&p0, &p1)
}

pub fn nat_succ(p0: u64) -> R<u64> {
    match u64::checked_add(p0, 1u64) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<u64, Overflow>(Overflow)
        }
    }
}

pub fn int_add(p0: i64, p1: i64) -> R<i64> {
    match i64::checked_add(p0, p1) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<i64, Overflow>(Overflow)
        }
    }
}

pub fn int_sub(p0: i64, p1: i64) -> R<i64> {
    match i64::checked_sub(p0, p1) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<i64, Overflow>(Overflow)
        }
    }
}

pub fn int_mul(p0: i64, p1: i64) -> R<i64> {
    match i64::checked_mul(p0, p1) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<i64, Overflow>(Overflow)
        }
    }
}

pub fn int_neg(p0: i64) -> R<i64> {
    match i64::checked_neg(p0) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<i64, Overflow>(Overflow)
        }
    }
}

pub fn int_quot(p0: i64, p1: i64, p2: i64) -> R<i64> {
    { let value = { let (a, b, z): (i64, i64, i64) = (p0, p1, p2); if b == 0 { Some(z) } else { a.checked_div(b) } }; match value {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<i64, Overflow>(Overflow)
        }
    } }
}

pub fn int_rem(p0: i64, p1: i64, p2: i64) -> i64 {
    { let (a, b, z): (i64, i64, i64) = (p0, p1, p2); if b == 0 { z } else { a.wrapping_rem(b) } }
}

pub fn bool_not(p0: bool) -> bool {
    !p0
}

pub fn bool_and(p0: bool, p1: bool) -> bool {
    if p0 {
        p1
    } else {
        false
    }
}

pub fn bool_or(p0: bool, p1: bool) -> bool {
    if p0 {
        true
    } else {
        p1
    }
}

pub mod fixed_u8 {
    pub fn checked_add(p0: u8, p1: u8) -> Option<u8> {
        u8::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: u8, p1: u8) -> Option<u8> {
        u8::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: u8, p1: u8) -> Option<u8> {
        u8::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: u8, p1: u8) -> Option<u8> {
        u8::checked_div(p0, p1)
    }

    pub fn bit_and(p0: u8, p1: u8) -> u8 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: u8, p1: u8) -> u8 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: u8, p1: u8) -> u8 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: u8) -> u8 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: u8, p1: u32) -> Option<u8> {
        u8::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: u8, p1: u32) -> Option<u8> {
        u8::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<u8> {
        u8::try_from(p0).ok()
    }
}

pub mod fixed_u16 {
    pub fn checked_add(p0: u16, p1: u16) -> Option<u16> {
        u16::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: u16, p1: u16) -> Option<u16> {
        u16::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: u16, p1: u16) -> Option<u16> {
        u16::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: u16, p1: u16) -> Option<u16> {
        u16::checked_div(p0, p1)
    }

    pub fn bit_and(p0: u16, p1: u16) -> u16 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: u16, p1: u16) -> u16 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: u16, p1: u16) -> u16 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: u16) -> u16 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: u16, p1: u32) -> Option<u16> {
        u16::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: u16, p1: u32) -> Option<u16> {
        u16::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<u16> {
        u16::try_from(p0).ok()
    }
}

pub mod fixed_u32 {
    pub fn checked_add(p0: u32, p1: u32) -> Option<u32> {
        u32::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: u32, p1: u32) -> Option<u32> {
        u32::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: u32, p1: u32) -> Option<u32> {
        u32::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: u32, p1: u32) -> Option<u32> {
        u32::checked_div(p0, p1)
    }

    pub fn bit_and(p0: u32, p1: u32) -> u32 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: u32, p1: u32) -> u32 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: u32, p1: u32) -> u32 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: u32) -> u32 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: u32, p1: u32) -> Option<u32> {
        u32::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: u32, p1: u32) -> Option<u32> {
        u32::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<u32> {
        u32::try_from(p0).ok()
    }
}

pub mod fixed_u64 {
    pub fn checked_add(p0: u64, p1: u64) -> Option<u64> {
        u64::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: u64, p1: u64) -> Option<u64> {
        u64::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: u64, p1: u64) -> Option<u64> {
        u64::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: u64, p1: u64) -> Option<u64> {
        u64::checked_div(p0, p1)
    }

    pub fn bit_and(p0: u64, p1: u64) -> u64 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: u64, p1: u64) -> u64 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: u64, p1: u64) -> u64 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: u64) -> u64 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: u64, p1: u32) -> Option<u64> {
        u64::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: u64, p1: u32) -> Option<u64> {
        u64::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<u64> {
        u64::try_from(p0).ok()
    }
}

pub mod fixed_i8 {
    pub fn checked_add(p0: i8, p1: i8) -> Option<i8> {
        i8::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: i8, p1: i8) -> Option<i8> {
        i8::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: i8, p1: i8) -> Option<i8> {
        i8::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: i8, p1: i8) -> Option<i8> {
        i8::checked_div(p0, p1)
    }

    pub fn bit_and(p0: i8, p1: i8) -> i8 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: i8, p1: i8) -> i8 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: i8, p1: i8) -> i8 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: i8) -> i8 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: i8, p1: u32) -> Option<i8> {
        i8::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: i8, p1: u32) -> Option<i8> {
        i8::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<i8> {
        i8::try_from(p0).ok()
    }
}

pub fn checked_neg_i8(p0: i8) -> Option<i8> {
    i8::checked_neg(p0)
}

pub mod fixed_i16 {
    pub fn checked_add(p0: i16, p1: i16) -> Option<i16> {
        i16::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: i16, p1: i16) -> Option<i16> {
        i16::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: i16, p1: i16) -> Option<i16> {
        i16::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: i16, p1: i16) -> Option<i16> {
        i16::checked_div(p0, p1)
    }

    pub fn bit_and(p0: i16, p1: i16) -> i16 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: i16, p1: i16) -> i16 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: i16, p1: i16) -> i16 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: i16) -> i16 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: i16, p1: u32) -> Option<i16> {
        i16::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: i16, p1: u32) -> Option<i16> {
        i16::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<i16> {
        i16::try_from(p0).ok()
    }
}

pub fn checked_neg_i16(p0: i16) -> Option<i16> {
    i16::checked_neg(p0)
}

pub mod fixed_i32 {
    pub fn checked_add(p0: i32, p1: i32) -> Option<i32> {
        i32::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: i32, p1: i32) -> Option<i32> {
        i32::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: i32, p1: i32) -> Option<i32> {
        i32::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: i32, p1: i32) -> Option<i32> {
        i32::checked_div(p0, p1)
    }

    pub fn bit_and(p0: i32, p1: i32) -> i32 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: i32, p1: i32) -> i32 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: i32, p1: i32) -> i32 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: i32) -> i32 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: i32, p1: u32) -> Option<i32> {
        i32::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: i32, p1: u32) -> Option<i32> {
        i32::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<i32> {
        i32::try_from(p0).ok()
    }
}

pub fn checked_neg_i32(p0: i32) -> Option<i32> {
    i32::checked_neg(p0)
}

pub mod fixed_i64 {
    pub fn checked_add(p0: i64, p1: i64) -> Option<i64> {
        i64::checked_add(p0, p1)
    }

    pub fn checked_sub(p0: i64, p1: i64) -> Option<i64> {
        i64::checked_sub(p0, p1)
    }

    pub fn checked_mul(p0: i64, p1: i64) -> Option<i64> {
        i64::checked_mul(p0, p1)
    }

    pub fn checked_quot(p0: i64, p1: i64) -> Option<i64> {
        i64::checked_div(p0, p1)
    }

    pub fn bit_and(p0: i64, p1: i64) -> i64 {
        core::ops::BitAnd::bitand(p0, p1)
    }

    pub fn bit_or(p0: i64, p1: i64) -> i64 {
        core::ops::BitOr::bitor(p0, p1)
    }

    pub fn bit_xor(p0: i64, p1: i64) -> i64 {
        core::ops::BitXor::bitxor(p0, p1)
    }

    pub fn bit_not(p0: i64) -> i64 {
        core::ops::Not::not(p0)
    }

    pub fn shift_left(p0: i64, p1: u32) -> Option<i64> {
        i64::checked_shl(p0, p1)
    }

    pub fn shift_right(p0: i64, p1: u32) -> Option<i64> {
        i64::checked_shr(p0, p1)
    }

    pub fn convert(p0: i128) -> Option<i64> {
        i64::try_from(p0).ok()
    }
}

pub fn checked_neg_i64(p0: i64) -> Option<i64> {
    i64::checked_neg(p0)
}
use core::str;

use std::mem;

use std::rc::Rc;

#[derive(Clone)]
pub struct Str(Rc<str>);

impl Str {
    pub fn lit(text: &str) -> Str { Str(Rc::from(text)) }
    pub fn text(&self) -> &str { &self.0 }
    pub fn length(&self) -> u64 { chars(&self.0) }
    pub fn utf8_encode(&self) -> Bytes { tick(self.0.len() as u64); Bytes::lit(self.0.as_bytes()) }
    pub fn split_exact(&self, delimiter: &Str, maximum: u32) -> Option<List<Str>> { if delimiter.0.is_empty() { return None; }; chars(&self.0); let mut fields: Vec<Str> = Vec::new(); for piece in self.0.split(&*delimiter.0) { fields.push(Str::lit(piece)); }; if fields.len() as u128 > u128::from(maximum) { return None; }; Some(List::onto(fields, List::nil())) }
    pub fn join(texts: List<Str>, delimiter: &Str) -> Str { let mut out = String::new(); let mut first = true; let mut cursor = &texts; while let Repr::Cell(cell) = &cursor.0 { tick(1); if !first { chars(&delimiter.0); out.push_str(&delimiter.0); }; first = false; chars(&cell.head.0); out.push_str(&cell.head.0); cursor = &cell.tail; }; match &cursor.0 { Repr::Run { buffer, len } => { for text in buffer[..*len].iter().rev() { tick(1); if !first { chars(&delimiter.0); out.push_str(&delimiter.0); }; first = false; chars(&text.0); out.push_str(&text.0); } }, _ => { }, }; Str::lit(&out) }
    pub fn parse_int(text: &Str) -> Option<Option<i64>> { match canonical_decimal(&text.0) { None => Some(None), Some(Some(n)) => match i64::try_from(n) { Ok(value) => Some(Some(value)), Err(_) => None, }, Some(None) => None, } }
    pub fn format_u8(a: u8) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_u8(text: &Str) -> Option<u8> { match canonical_decimal(&text.0) { Some(Some(n)) => u8::try_from(n).ok(), _ => None, } }
    pub fn format_u16(a: u16) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_u16(text: &Str) -> Option<u16> { match canonical_decimal(&text.0) { Some(Some(n)) => u16::try_from(n).ok(), _ => None, } }
    pub fn format_u32(a: u32) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_u32(text: &Str) -> Option<u32> { match canonical_decimal(&text.0) { Some(Some(n)) => u32::try_from(n).ok(), _ => None, } }
    pub fn format_u64(a: u64) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_u64(text: &Str) -> Option<u64> { match canonical_decimal(&text.0) { Some(Some(n)) => u64::try_from(n).ok(), _ => None, } }
    pub fn format_i8(a: i8) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_i8(text: &Str) -> Option<i8> { match canonical_decimal(&text.0) { Some(Some(n)) => i8::try_from(n).ok(), _ => None, } }
    pub fn format_i16(a: i16) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_i16(text: &Str) -> Option<i16> { match canonical_decimal(&text.0) { Some(Some(n)) => i16::try_from(n).ok(), _ => None, } }
    pub fn format_i32(a: i32) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_i32(text: &Str) -> Option<i32> { match canonical_decimal(&text.0) { Some(Some(n)) => i32::try_from(n).ok(), _ => None, } }
    pub fn format_i64(a: i64) -> Str { let text = a.to_string(); tick(text.len() as u64); Str::lit(&text) }
    pub fn parse_i64(text: &Str) -> Option<i64> { match canonical_decimal(&text.0) { Some(Some(n)) => i64::try_from(n).ok(), _ => None, } }
}

#[derive(Clone)]
pub struct Bytes(Rc<[u8]>);

impl Bytes {
    pub fn lit(octets: &[u8]) -> Bytes { Bytes(Rc::from(octets)) }
    pub fn octets(&self) -> &[u8] { &self.0 }
    pub fn append(a: Bytes, b: Bytes) -> Bytes { tick((a.0.len() + b.0.len()) as u64); let mut out = Vec::with_capacity(a.0.len() + b.0.len()); out.extend_from_slice(&a.0); out.extend_from_slice(&b.0); Bytes(Rc::from(out)) }
    pub fn length(&self) -> u64 { self.0.len() as u64 }
    pub fn index(&self, i: u64) -> Option<u8> { match usize::try_from(i) { Ok(at) => self.0.get(at).copied(), Err(_) => None, } }
    pub fn slice(&self, start: u64, count: u64) -> Option<Bytes> { let end = u128::from(start) + u128::from(count); if end > self.0.len() as u128 { return None; }; tick(count); Some(Bytes::lit(&self.0[start as usize..end as usize])) }
    pub fn utf8_decode(&self) -> Option<Str> { tick(self.0.len() as u64); match str::from_utf8(&self.0) { Ok(text) => Some(Str::lit(text)), Err(_) => None, } }
    pub fn compare(&self, other: &Bytes) -> Ordering { tick(1 + self.0.len().min(other.0.len()) as u64); self.0.cmp(&other.0) }
}

pub struct Node<T> { head: T, tail: List<T> }

pub enum Repr<T> { Nil, Run { buffer: Rc<Vec<T>>, len: usize }, Cell(Rc<Node<T>>) }

pub struct List<T>(Repr<T>);

impl<T> Clone for List<T> {
    fn clone(&self) -> Self { List(match &self.0 { Repr::Nil => Repr::Nil, Repr::Run { buffer, len } => Repr::Run { buffer: buffer.clone(), len: *len }, Repr::Cell(cell) => Repr::Cell(cell.clone()), }) }
}

impl<T> List<T> {
    fn take(&mut self) -> Repr<T> { mem::replace(&mut self.0, Repr::Nil) }
}

impl<T> Drop for Node<T> {
    fn drop(&mut self) { let mut next = match self.tail.take() { Repr::Cell(cell) => Some(cell), _ => None, }; while let Some(cell) = next { match Rc::try_unwrap(cell) { Ok(mut node) => next = match node.tail.take() { Repr::Cell(cell) => Some(cell), _ => None, }, Err(_) => break, } } }
}

impl<T: Clone> List<T> {
    pub fn nil() -> Self { List(Repr::Nil) }
    pub fn cons(head: T, mut tail: List<T>) -> Self { List(match tail.take() { Repr::Nil => { let mut buffer = Vec::with_capacity(16); buffer.push(head); Repr::Run { buffer: Rc::new(buffer), len: 1 } }, Repr::Run { mut buffer, len } => { match Rc::get_mut(&mut buffer) { Some(cells) => { cells.truncate(len); cells.push(head); Repr::Run { buffer, len: len + 1 } }, None => Repr::Cell(Rc::new(Node { head, tail: List(Repr::Run { buffer, len }) })), } }, rest => Repr::Cell(Rc::new(Node { head, tail: List(rest) })), }) }
    pub fn uncons(&self) -> Option<(T, List<T>)> { match &self.0 { Repr::Nil => None, Repr::Run { buffer, len } => { let head = buffer[len - 1].clone(); Some((head, List(if *len == 1 { Repr::Nil } else { Repr::Run { buffer: buffer.clone(), len: len - 1 } }))) }, Repr::Cell(cell) => Some((cell.head.clone(), cell.tail.clone())), } }
    pub fn length(&self) -> u64 { let mut count = 0; let mut cursor = self; while let Repr::Cell(cell) = &cursor.0 { tick(1); count += 1; cursor = &cell.tail; }; match &cursor.0 { Repr::Run { buffer, len } => { for _ in buffer[..*len].iter().rev() { tick(1); count += 1; } }, _ => { }, }; count }
    pub fn append(a: List<T>, b: List<T>) -> List<T> { List::onto(a.items(), b) }
    pub fn index(&self, i: u64) -> Option<T> { let mut position = 0; let mut cursor = self; while let Repr::Cell(cell) = &cursor.0 { tick(1); if position == i { return Some(cell.head.clone()); }; position += 1; cursor = &cell.tail; }; match &cursor.0 { Repr::Run { buffer, len } => { for item in buffer[..*len].iter().rev() { tick(1); if position == i { return Some(item.clone()); }; position += 1; } }, _ => { }, }; None }
    pub fn slice(&self, start: u64, count: u64) -> Option<List<T>> { let end = u128::from(start) + u128::from(count); let mut part = Vec::new(); let mut position: u128 = 0; let mut cursor = self; while let Repr::Cell(cell) = &cursor.0 { tick(1); if position >= end { return Some(List::onto(part, List::nil())); }; if position >= u128::from(start) { part.push(cell.head.clone()); }; position += 1; cursor = &cell.tail; }; match &cursor.0 { Repr::Run { buffer, len } => { for item in buffer[..*len].iter().rev() { tick(1); if position >= end { return Some(List::onto(part, List::nil())); }; if position >= u128::from(start) { part.push(item.clone()); }; position += 1; } }, _ => { }, }; if position < end { None } else { Some(List::onto(part, List::nil())) } }
    fn items(&self) -> Vec<T> { let mut out = Vec::new(); let mut cursor = self; while let Repr::Cell(cell) = &cursor.0 { tick(1); out.push(cell.head.clone()); cursor = &cell.tail; }; match &cursor.0 { Repr::Run { buffer, len } => { for item in buffer[..*len].iter().rev() { tick(1); out.push(item.clone()); } }, _ => { }, }; out }
    fn onto(mut items: Vec<T>, tail: List<T>) -> List<T> { let mut out = tail; while let Some(item) = items.pop() { tick(1); out = List::cons(item, out); }; out }
}

pub fn chars(text: &str) -> u64 { let mut count = 0; for _ in text.chars() { tick(1); count += 1; }; count }

impl Same for Str {
    fn same(&self, other: &Self) -> bool { let mut left = self.0.chars(); let mut right = other.0.chars(); loop { tick(1); match (left.next(), right.next()) { (None, None) => return true, (a, b) if a != b => return false, _ => { }, } } }
}

impl Same for Bytes {
    fn same(&self, other: &Self) -> bool { tick(1 + self.0.len().min(other.0.len()) as u64); self.0 == other.0 }
}

impl Key for Str {
    fn key(&self, other: &Self) -> Ordering { let mut left = self.0.chars(); let mut right = other.0.chars(); loop { tick(1); match (left.next(), right.next()) { (None, None) => return Ordering::Equal, (None, Some(_)) => return Ordering::Less, (Some(_), None) => return Ordering::Greater, (Some(a), Some(b)) => match a.cmp(&b) { Ordering::Equal => { }, decided => return decided, }, } } }
}

pub fn canonical_decimal(text: &str) -> Option<Option<i128>> { let digits = match text.strip_prefix('-') { Some(rest) => rest, None => text, }; let mut canonical = !digits.is_empty() && (digits == "0" || !digits.starts_with('0')) && text != "-0"; for c in digits.chars() { tick(1); canonical = canonical && c.is_ascii_digit(); }; if !canonical { return None; }; Some(text.parse::<i128>().ok()) }

pub fn append_list<T: Clone>(p0: List<T>, p1: List<T>) -> List<T> {
    List::append(p0, p1)
}

pub fn length_list<T: Clone>(p0: List<T>) -> u64 {
    List::length(&p0)
}

pub fn index_list<T: Clone>(p0: List<T>, p1: u64) -> Option<T> {
    List::index(&p0, p1)
}

pub fn slice_list<T: Clone>(p0: List<T>, p1: u64, p2: u64) -> Option<List<T>> {
    List::slice(&p0, p1, p2)
}

pub fn append_bytes(p0: Bytes, p1: Bytes) -> Bytes {
    Bytes::append(p0, p1)
}

pub fn length_bytes(p0: Bytes) -> u64 {
    Bytes::length(&p0)
}

pub fn length_string(p0: Str) -> u64 {
    Str::length(&p0)
}

pub fn index_bytes(p0: Bytes, p1: u64) -> Option<u8> {
    Bytes::index(&p0, p1)
}

pub fn slice_bytes(p0: Bytes, p1: u64, p2: u64) -> Option<Bytes> {
    Bytes::slice(&p0, p1, p2)
}

pub fn utf8_encode(p0: Str) -> Bytes {
    Str::utf8_encode(&p0)
}

pub fn utf8_decode(p0: Bytes) -> Option<Str> {
    Bytes::utf8_decode(&p0)
}

pub fn compare_bytes(p0: Bytes, p1: Bytes) -> Ordering {
    Bytes::compare(&p0, &p1)
}

pub fn split_exact(p0: Str, p1: Str, p2: u32) -> Option<List<Str>> {
    Str::split_exact(&p0, &p1, p2)
}

pub fn join(p0: List<Str>, p1: Str) -> Str {
    Str::join(p0, &p1)
}

pub fn format_u8(p0: u8) -> Str {
    Str::format_u8(p0)
}

pub fn parse_u8(p0: Str) -> Option<u8> {
    Str::parse_u8(&p0)
}

pub fn format_u16(p0: u16) -> Str {
    Str::format_u16(p0)
}

pub fn parse_u16(p0: Str) -> Option<u16> {
    Str::parse_u16(&p0)
}

pub fn format_u32(p0: u32) -> Str {
    Str::format_u32(p0)
}

pub fn parse_u32(p0: Str) -> Option<u32> {
    Str::parse_u32(&p0)
}

pub fn format_u64(p0: u64) -> Str {
    Str::format_u64(p0)
}

pub fn parse_u64(p0: Str) -> Option<u64> {
    Str::parse_u64(&p0)
}

pub fn format_i8(p0: i8) -> Str {
    Str::format_i8(p0)
}

pub fn parse_i8(p0: Str) -> Option<i8> {
    Str::parse_i8(&p0)
}

pub fn format_i16(p0: i16) -> Str {
    Str::format_i16(p0)
}

pub fn parse_i16(p0: Str) -> Option<i16> {
    Str::parse_i16(&p0)
}

pub fn format_i32(p0: i32) -> Str {
    Str::format_i32(p0)
}

pub fn parse_i32(p0: Str) -> Option<i32> {
    Str::parse_i32(&p0)
}

pub fn format_i64(p0: i64) -> Str {
    Str::format_i64(p0)
}

pub fn parse_i64(p0: Str) -> Option<i64> {
    Str::parse_i64(&p0)
}

pub fn parse_int(p0: Str) -> R<Option<i64>> {
    match Str::parse_int(&p0) {
        Some(v0) => {
            Ok(v0)
        }
        None => {
            Err::<Option<i64>, Overflow>(Overflow)
        }
    }
}

pub fn format_int(p0: i64) -> Str {
    Str::format_i64(p0)
}

#[derive(Clone)]
pub enum Adt0 {
    C0(Bytes, Bytes, Bytes, Option<Bytes>, Option<Bytes>),
    C1(List<Bytes>),
    C2(Bytes),
    C3(Bytes),
    C4(Bytes),
    C5(Bytes),
    C6(Bytes),
    C7(Bytes),
    C8(Bytes),
    C9(Bytes),
    C10(Bytes),
}

#[derive(Clone)]
pub enum Adt1 {
    C0,
    C1,
    C2(Bytes),
}

#[derive(Clone)]
pub enum Adt2 {
    C0(Bytes, Adt3, Bytes, Adt4, Adt5, Adt6),
}

#[derive(Clone)]
pub enum Adt3 {
    C0,
    C1,
    C2,
}

#[derive(Clone)]
pub enum Adt4 {
    C0,
    C1,
    C2,
    C3,
}

#[derive(Clone)]
pub enum Adt5 {
    C0,
    C1,
}

#[derive(Clone)]
pub enum Adt6 {
    C0,
    C1,
}

#[derive(Clone)]
pub enum Adt7 {
    C0,
    C1,
    C2,
}

pub fn f0(v0: Adt0) -> R<Adt1> {
    let m1 = v0;
    match m1 {
        Adt0::C0(v1, v2, v3, v4, v5) => {
            Ok(f1(f2(v1, v2, v3, v4, v5)?))
        }
        Adt0::C1(v6) => {
            Ok(f1(f3(v6)?))
        }
        Adt0::C2(v7) => {
            Ok(f1(f4(v7)?))
        }
        Adt0::C3(v8) => {
            Ok(f5(f6(v8)?))
        }
        Adt0::C4(v9) => {
            Ok(Adt1::C2(f7(v9)?))
        }
        Adt0::C5(v10) => {
            Ok(f5(f8(v10)?))
        }
        Adt0::C6(v11) => {
            Ok(f5(f9(v11)?))
        }
        Adt0::C7(v12) => {
            Ok(f5(f10(v12)?))
        }
        Adt0::C8(v13) => {
            Ok(f5(f11(v13)?))
        }
        Adt0::C9(v14) => {
            Ok(f1(f12(v14)?))
        }
        Adt0::C10(v15) => {
            Ok(f5(f13(v15)?))
        }
    }
}

pub fn f1(v0: Option<Bytes>) -> Adt1 {
    let m2 = v0;
    match m2 {
        None => {
            Adt1::C0
        }
        Some(v1) => {
            Adt1::C2(v1)
        }
    }
}

pub fn f2(v0: Bytes, v1: Bytes, v2: Bytes, v3: Option<Bytes>, v4: Option<Bytes>) -> R<Option<Bytes>> {
    if f14(v0, Bytes::lit(&[0x68, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d]))? {
        Ok(Some({
            let a5 = {
                let a3 = f15(v1, v2)?;
                let a4 = f16(Bytes::lit(&[0x3f]), v3);
                append_bytes(a3, a4)
            };
            let a6 = f16(Bytes::lit(&[0x23]), v4);
            append_bytes(a5, a6)
        }))
    } else {
        Ok(None::<Bytes>)
    }
}

pub fn f3(p9: List<Bytes>) -> R<Option<Bytes>> {
    let m8 = p9;
    {
        let mut m8 = m8;
        loop {
            let step = {
                let v0 = m8;
                let m7 = v0;
                match m7.uncons() {
                    None => {
                        Err::<List<Bytes>, R<Option<Bytes>>>(Ok(None::<Bytes>))
                    }
                    Some((v1, v2)) => {
                        if f17(v1.clone(), Bytes::lit(&[0x68, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x3a]))? {
                            Err::<List<Bytes>, R<Option<Bytes>>>(Ok(Some(v1)))
                        } else {
                            Ok::<List<Bytes>, R<Option<Bytes>>>(v2)
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m8 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f4(v0: Bytes) -> R<Option<Bytes>> {
    let v1: u64 = f18(v0.clone())?;
    let v2: Bytes = f19(v0.clone(), v1, {
        let a11 = {
            let a10 = v0;
            length_bytes(a10)
        };
        let a12 = v1;
        nat_sub(a11, a12)
    });
    let m14 = f20({
        let a13 = v2.clone();
        length_bytes(a13)
    }, v2, 0u64, Bytes::lit(&[]))?;
    match m14 {
        None => {
            Ok(None::<Bytes>)
        }
        Some(v3) => {
            let v4: Bytes = if f14(v3.clone(), Bytes::lit(&[]))? {
                Bytes::lit(&[0x69, 0x6e, 0x64, 0x65, 0x78, 0x2e, 0x68, 0x74, 0x6d, 0x6c])
            } else {
                v3
            };
            if f6(v4.clone())? {
                Ok(Some(v4))
            } else {
                Ok(None::<Bytes>)
            }
        }
    }
}

pub fn f5(v0: bool) -> Adt1 {
    if v0 {
        Adt1::C1
    } else {
        Adt1::C0
    }
}

pub fn f6(v0: Bytes) -> R<bool> {
    f21({
        let a16 = {
            let a15 = v0.clone();
            length_bytes(a15)
        };
        let a17 = 1u64;
        nat_add(a16, a17)?
    }, v0, 0u64, 0u64)
}

pub fn f7(v0: Bytes) -> R<Bytes> {
    let v1: u64 = {
        let a18 = v0.clone();
        length_bytes(a18)
    };
    let v2: u64 = f22(v1, v0.clone(), 0u64, 0u64)?;
    f23(f19(v0, v2, {
        let a19 = v1;
        let a20 = v2;
        nat_sub(a19, a20)
    }))
}

pub fn f8(v0: Bytes) -> R<bool> {
    let v1: u64 = {
        let a21 = v0.clone();
        length_bytes(a21)
    };
    if f17(v0.clone(), Bytes::lit(&[0x62, 0x6c, 0x61, 0x6b, 0x65, 0x33, 0x3a]))? {
        f9(f19(v0, 7u64, {
            let a22 = v1;
            let a23 = 7u64;
            nat_sub(a22, a23)
        }))
    } else {
        Ok(false)
    }
}

pub fn f9(v0: Bytes) -> R<bool> {
    let v1: u64 = {
        let a24 = v0.clone();
        length_bytes(a24)
    };
    let a25 = v1;
    let a26 = 64u64;
    if nat_eq(a25, a26) {
        f24(v1, v0, 0u64)
    } else {
        Ok(false)
    }
}

pub fn f10(v0: Bytes) -> R<bool> {
    let v1: u64 = {
        let a27 = v0.clone();
        length_bytes(a27)
    };
    let a28 = 1u64;
    let a29 = v1;
    if if nat_le(a28, a29) {
        let a30 = v1;
        let a31 = 64u64;
        nat_le(a30, a31)
    } else {
        false
    } {
        f25(v1, v0, 0u64)
    } else {
        Ok(false)
    }
}

pub fn f11(v0: Bytes) -> R<bool> {
    if f17(v0.clone(), Bytes::lit(&[0x68, 0x74, 0x74, 0x70, 0x73, 0x3a, 0x2f, 0x2f, 0x67, 0x69, 0x74, 0x68, 0x75, 0x62, 0x2e, 0x63, 0x6f, 0x6d, 0x2f, 0x48, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x2d, 0x54, 0x65, 0x63, 0x68, 0x6e, 0x6f, 0x6c, 0x6f, 0x67, 0x69, 0x65, 0x73, 0x2f, 0x48, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x2f, 0x72, 0x65, 0x6c, 0x65, 0x61, 0x73, 0x65, 0x73, 0x2f, 0x64, 0x6f, 0x77, 0x6e, 0x6c, 0x6f, 0x61, 0x64, 0x2f]))? {
        f26({
            let a32 = v0.clone();
            length_bytes(a32)
        }, v0, 0u64)
    } else {
        Ok(false)
    }
}

pub fn f12(v0: Bytes) -> R<Option<Bytes>> {
    if f14(v0.clone(), Bytes::lit(&[0x63, 0x61, 0x6c, 0x6c, 0x73]))? {
        Ok(Some(f27(f28(), Bytes::lit(&[]))))
    } else {
        f29(v0)
    }
}

pub fn f13(v0: Bytes) -> R<bool> {
    if f14(v0.clone(), Bytes::lit(&[0x68, 0x74, 0x74, 0x70]))? {
        Ok(true)
    } else {
        f14(v0, Bytes::lit(&[0x68, 0x74, 0x74, 0x70, 0x73]))
    }
}

pub fn f14(v0: Bytes, v1: Bytes) -> R<bool> {
    let a35 = {
        let a33 = v0.clone();
        length_bytes(a33)
    };
    let a36 = {
        let a34 = v1.clone();
        length_bytes(a34)
    };
    if nat_eq(a35, a36) {
        f30({
            let a37 = v0.clone();
            length_bytes(a37)
        }, v0, v1, 0u64)
    } else {
        Ok(false)
    }
}

pub fn f15(v0: Bytes, v1: Bytes) -> R<Bytes> {
    let v2: Bytes = {
        let a40 = if if f14(v0.clone(), Bytes::lit(&[0x6f, 0x70, 0x65, 0x6e]))? {
            true
        } else {
            f14(v0.clone(), Bytes::lit(&[]))?
        } {
            Bytes::lit(&[])
        } else {
            let a38 = Bytes::lit(&[0x2f]);
            let a39 = v0;
            append_bytes(a38, a39)
        };
        let a41 = v1;
        append_bytes(a40, a41)
    };
    let v3: u64 = f18(v2.clone())?;
    let v4: Bytes = f19(v2.clone(), v3, {
        let a43 = {
            let a42 = v2;
            length_bytes(a42)
        };
        let a44 = v3;
        nat_sub(a43, a44)
    });
    if f14(v4.clone(), Bytes::lit(&[]))? {
        Ok(Bytes::lit(&[0x2f, 0x69, 0x6e, 0x64, 0x65, 0x78, 0x2e, 0x68, 0x74, 0x6d, 0x6c]))
    } else {
        let a45 = Bytes::lit(&[0x2f]);
        let a46 = v4;
        Ok(append_bytes(a45, a46))
    }
}

pub fn f16(v0: Bytes, v1: Option<Bytes>) -> Bytes {
    let m47 = v1;
    match m47 {
        None => {
            Bytes::lit(&[])
        }
        Some(v2) => {
            let a48 = v0;
            let a49 = v2;
            append_bytes(a48, a49)
        }
    }
}

pub fn f17(v0: Bytes, v1: Bytes) -> R<bool> {
    let m54 = {
        let a51 = v0;
        let a52 = 0u64;
        let a53 = {
            let a50 = v1.clone();
            length_bytes(a50)
        };
        slice_bytes(a51, a52, a53)
    };
    match m54 {
        None => {
            Ok(false)
        }
        Some(v2) => {
            f14(v2, v1)
        }
    }
}

pub fn f18(v0: Bytes) -> R<u64> {
    f31({
        let a55 = v0.clone();
        length_bytes(a55)
    }, v0, 0u64)
}

pub fn f19(v0: Bytes, v1: u64, v2: u64) -> Bytes {
    let m59 = {
        let a56 = v0;
        let a57 = v1;
        let a58 = v2;
        slice_bytes(a56, a57, a58)
    };
    match m59 {
        None => {
            Bytes::lit(&[])
        }
        Some(v3) => {
            v3
        }
    }
}

pub fn f20(p71: u64, v1: Bytes, p72: u64, p73: Bytes) -> R<Option<Bytes>> {
    let m70 = (p71, (p72, p73));
    {
        let mut m70 = m70;
        loop {
            let step = {
                let (v0, (v2, v3)) = m70;
                let m60 = v0;
                if m60 == 0 {
                    Err::<(u64, (u64, Bytes)), R<Option<Bytes>>>(Ok(Some(v3)))
                } else {
                    let v4 = m60 - 1;
                    let v5: Bytes = f19(v1.clone(), v2, 1u64);
                    if f14(v5.clone(), Bytes::lit(&[]))? {
                        Err::<(u64, (u64, Bytes)), R<Option<Bytes>>>(Ok(Some(v3)))
                    } else {
                        if f14(v5.clone(), Bytes::lit(&[0x25]))? {
                            let m61 = f32(v1.clone(), v2)?;
                            match m61 {
                                None => {
                                    Err::<(u64, (u64, Bytes)), R<Option<Bytes>>>(Ok(None::<Bytes>))
                                }
                                Some(v6) => {
                                    Ok::<(u64, (u64, Bytes)), R<Option<Bytes>>>((v4, ({
                                        let a62 = v2;
                                        let a63 = 3u64;
                                        nat_add(a62, a63)?
                                    }, {
                                        let a64 = v3;
                                        let a65 = v6;
                                        append_bytes(a64, a65)
                                    })))
                                }
                            }
                        } else {
                            Ok::<(u64, (u64, Bytes)), R<Option<Bytes>>>((v4, ({
                                let a66 = v2;
                                let a67 = 1u64;
                                nat_add(a66, a67)?
                            }, {
                                let a68 = v3;
                                let a69 = v5;
                                append_bytes(a68, a69)
                            })))
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m70 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f21(p84: u64, v1: Bytes, p85: u64, p86: u64) -> R<bool> {
    let m83 = (p84, (p85, p86));
    {
        let mut m83 = m83;
        loop {
            let step = {
                let (v0, (v2, v3)) = m83;
                let m74 = v0;
                if m74 == 0 {
                    Err::<(u64, (u64, u64)), R<bool>>(Ok(false))
                } else {
                    let v4 = m74 - 1;
                    let v5: Bytes = f19(v1.clone(), v3, 1u64);
                    if if f14(v5.clone(), Bytes::lit(&[0x5c]))? {
                        true
                    } else {
                        f14(v5.clone(), Bytes::lit(&[0x3a]))?
                    } {
                        Err::<(u64, (u64, u64)), R<bool>>(Ok(false))
                    } else {
                        if if f14(v5.clone(), Bytes::lit(&[]))? {
                            true
                        } else {
                            f14(v5.clone(), Bytes::lit(&[0x2f]))?
                        } {
                            if f33(f19(v1.clone(), v2, {
                                let a75 = v3;
                                let a76 = v2;
                                nat_sub(a75, a76)
                            }))? {
                                if f14(v5, Bytes::lit(&[]))? {
                                    Err::<(u64, (u64, u64)), R<bool>>(Ok(true))
                                } else {
                                    Ok::<(u64, (u64, u64)), R<bool>>((v4, ({
                                        let a77 = v3;
                                        let a78 = 1u64;
                                        nat_add(a77, a78)?
                                    }, {
                                        let a79 = v3;
                                        let a80 = 1u64;
                                        nat_add(a79, a80)?
                                    })))
                                }
                            } else {
                                Err::<(u64, (u64, u64)), R<bool>>(Ok(false))
                            }
                        } else {
                            Ok::<(u64, (u64, u64)), R<bool>>((v4, (v2, {
                                let a81 = v3;
                                let a82 = 1u64;
                                nat_add(a81, a82)?
                            })))
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m83 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f22(p95: u64, v1: Bytes, p96: u64, p97: u64) -> R<u64> {
    let m94 = (p95, (p96, p97));
    {
        let mut m94 = m94;
        loop {
            let step = {
                let (v0, (v2, v3)) = m94;
                let m87 = v0;
                if m87 == 0 {
                    Err::<(u64, (u64, u64)), R<u64>>(Ok(v3))
                } else {
                    let v4 = m87 - 1;
                    if f14(f19(v1.clone(), v2, 1u64), Bytes::lit(&[0x2e]))? {
                        Ok::<(u64, (u64, u64)), R<u64>>((v4, ({
                            let a88 = v2;
                            let a89 = 1u64;
                            nat_add(a88, a89)?
                        }, {
                            let a90 = v2;
                            let a91 = 1u64;
                            nat_add(a90, a91)?
                        })))
                    } else {
                        Ok::<(u64, (u64, u64)), R<u64>>((v4, ({
                            let a92 = v2;
                            let a93 = 1u64;
                            nat_add(a92, a93)?
                        }, v3)))
                    }
                }
            };
            match step {
                Ok(next) => { m94 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f23(v0: Bytes) -> R<Bytes> {
    if f14(v0.clone(), Bytes::lit(&[0x68, 0x74, 0x6d, 0x6c]))? {
        Ok(Bytes::lit(&[0x74, 0x65, 0x78, 0x74, 0x2f, 0x68, 0x74, 0x6d, 0x6c, 0x3b, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x75, 0x74, 0x66, 0x2d, 0x38]))
    } else {
        if f14(v0.clone(), Bytes::lit(&[0x6d, 0x6a, 0x73]))? {
            Ok(Bytes::lit(&[0x74, 0x65, 0x78, 0x74, 0x2f, 0x6a, 0x61, 0x76, 0x61, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3b, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x75, 0x74, 0x66, 0x2d, 0x38]))
        } else {
            if f14(v0.clone(), Bytes::lit(&[0x6a, 0x73]))? {
                Ok(Bytes::lit(&[0x74, 0x65, 0x78, 0x74, 0x2f, 0x6a, 0x61, 0x76, 0x61, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3b, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x75, 0x74, 0x66, 0x2d, 0x38]))
            } else {
                if f14(v0.clone(), Bytes::lit(&[0x63, 0x73, 0x73]))? {
                    Ok(Bytes::lit(&[0x74, 0x65, 0x78, 0x74, 0x2f, 0x63, 0x73, 0x73, 0x3b, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x75, 0x74, 0x66, 0x2d, 0x38]))
                } else {
                    if f14(v0.clone(), Bytes::lit(&[0x6a, 0x73, 0x6f, 0x6e]))? {
                        Ok(Bytes::lit(&[0x61, 0x70, 0x70, 0x6c, 0x69, 0x63, 0x61, 0x74, 0x69, 0x6f, 0x6e, 0x2f, 0x6a, 0x73, 0x6f, 0x6e]))
                    } else {
                        if f14(v0.clone(), Bytes::lit(&[0x77, 0x61, 0x73, 0x6d]))? {
                            Ok(Bytes::lit(&[0x61, 0x70, 0x70, 0x6c, 0x69, 0x63, 0x61, 0x74, 0x69, 0x6f, 0x6e, 0x2f, 0x77, 0x61, 0x73, 0x6d]))
                        } else {
                            if f14(v0.clone(), Bytes::lit(&[0x73, 0x76, 0x67]))? {
                                Ok(Bytes::lit(&[0x69, 0x6d, 0x61, 0x67, 0x65, 0x2f, 0x73, 0x76, 0x67, 0x2b, 0x78, 0x6d, 0x6c]))
                            } else {
                                if f14(v0.clone(), Bytes::lit(&[0x77, 0x65, 0x62, 0x70]))? {
                                    Ok(Bytes::lit(&[0x69, 0x6d, 0x61, 0x67, 0x65, 0x2f, 0x77, 0x65, 0x62, 0x70]))
                                } else {
                                    if f14(v0.clone(), Bytes::lit(&[0x70, 0x6e, 0x67]))? {
                                        Ok(Bytes::lit(&[0x69, 0x6d, 0x61, 0x67, 0x65, 0x2f, 0x70, 0x6e, 0x67]))
                                    } else {
                                        if f14(v0.clone(), Bytes::lit(&[0x74, 0x78, 0x74]))? {
                                            Ok(Bytes::lit(&[0x74, 0x65, 0x78, 0x74, 0x2f, 0x70, 0x6c, 0x61, 0x69, 0x6e, 0x3b, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x75, 0x74, 0x66, 0x2d, 0x38]))
                                        } else {
                                            if f14(v0, Bytes::lit(&[0x77, 0x6f, 0x66, 0x66, 0x32]))? {
                                                Ok(Bytes::lit(&[0x66, 0x6f, 0x6e, 0x74, 0x2f, 0x77, 0x6f, 0x66, 0x66, 0x32]))
                                            } else {
                                                Ok(Bytes::lit(&[0x61, 0x70, 0x70, 0x6c, 0x69, 0x63, 0x61, 0x74, 0x69, 0x6f, 0x6e, 0x2f, 0x6f, 0x63, 0x74, 0x65, 0x74, 0x2d, 0x73, 0x74, 0x72, 0x65, 0x61, 0x6d]))
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

pub fn f24(p105: u64, v1: Bytes, p106: u64) -> R<bool> {
    let m104 = (p105, p106);
    {
        let mut m104 = m104;
        loop {
            let step = {
                let (v0, v2) = m104;
                let m98 = v0;
                if m98 == 0 {
                    Err::<(u64, u64), R<bool>>(Ok(true))
                } else {
                    let v3 = m98 - 1;
                    let m101 = {
                        let a99 = v1.clone();
                        let a100 = v2;
                        index_bytes(a99, a100)
                    };
                    match m101 {
                        None => {
                            Err::<(u64, u64), R<bool>>(Ok(true))
                        }
                        Some(v4) => {
                            if f34(v4)? {
                                Ok::<(u64, u64), R<bool>>((v3, {
                                    let a102 = v2;
                                    let a103 = 1u64;
                                    nat_add(a102, a103)?
                                }))
                            } else {
                                Err::<(u64, u64), R<bool>>(Ok(false))
                            }
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m104 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f25(p114: u64, v1: Bytes, p115: u64) -> R<bool> {
    let m113 = (p114, p115);
    {
        let mut m113 = m113;
        loop {
            let step = {
                let (v0, v2) = m113;
                let m107 = v0;
                if m107 == 0 {
                    Err::<(u64, u64), R<bool>>(Ok(true))
                } else {
                    let v3 = m107 - 1;
                    let m110 = {
                        let a108 = v1.clone();
                        let a109 = v2;
                        index_bytes(a108, a109)
                    };
                    match m110 {
                        None => {
                            Err::<(u64, u64), R<bool>>(Ok(true))
                        }
                        Some(v4) => {
                            if f35(v4)? {
                                Ok::<(u64, u64), R<bool>>((v3, {
                                    let a111 = v2;
                                    let a112 = 1u64;
                                    nat_add(a111, a112)?
                                }))
                            } else {
                                Err::<(u64, u64), R<bool>>(Ok(false))
                            }
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m113 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f26(p120: u64, v1: Bytes, p121: u64) -> R<bool> {
    let m119 = (p120, p121);
    {
        let mut m119 = m119;
        loop {
            let step = {
                let (v0, v2) = m119;
                let m116 = v0;
                if m116 == 0 {
                    Err::<(u64, u64), R<bool>>(Ok(true))
                } else {
                    let v3 = m116 - 1;
                    let v4: Bytes = f19(v1.clone(), v2, 1u64);
                    if if f14(v4.clone(), Bytes::lit(&[0x3f]))? {
                        true
                    } else {
                        if f14(v4, Bytes::lit(&[0x23]))? {
                            true
                        } else {
                            f14(f19(v1.clone(), v2, 2u64), Bytes::lit(&[0x2e, 0x2e]))?
                        }
                    } {
                        Err::<(u64, u64), R<bool>>(Ok(false))
                    } else {
                        Ok::<(u64, u64), R<bool>>((v3, {
                            let a117 = v2;
                            let a118 = 1u64;
                            nat_add(a117, a118)?
                        }))
                    }
                }
            };
            match step {
                Ok(next) => { m119 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f27(p126: List<Adt2>, p127: Bytes) -> Bytes {
    let m125 = (p126, p127);
    {
        let mut m125 = m125;
        loop {
            let step = {
                let (v0, v1) = m125;
                let m122 = v0;
                match m122.uncons() {
                    None => {
                        Err::<(List<Adt2>, Bytes), Bytes>(v1)
                    }
                    Some((v2, v3)) => {
                        Ok::<(List<Adt2>, Bytes), Bytes>((v3, {
                            let a123 = v1;
                            let a124 = f36(v2);
                            append_bytes(a123, a124)
                        }))
                    }
                }
            };
            match step {
                Ok(next) => { m125 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f28() -> List<Adt2> {
    List::cons(Adt2::C0(Bytes::lit(&[0x67, 0x6f, 0x5f, 0x74, 0x6f]), Adt3::C0, Bytes::lit(&[0x6e, 0x61, 0x76, 0x69, 0x67, 0x61, 0x74, 0x65]), Adt4::C1, Adt5::C0, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x72, 0x65, 0x6c, 0x6f, 0x61, 0x64]), Adt3::C0, Bytes::lit(&[0x72, 0x65, 0x6c, 0x6f, 0x61, 0x64]), Adt4::C0, Adt5::C0, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x72, 0x65, 0x76, 0x65, 0x61, 0x6c]), Adt3::C0, Bytes::lit(&[0x73, 0x68, 0x6f, 0x77]), Adt4::C0, Adt5::C0, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x68, 0x69, 0x64, 0x65]), Adt3::C0, Bytes::lit(&[0x68, 0x69, 0x64, 0x65]), Adt4::C0, Adt5::C1, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x63, 0x6c, 0x6f, 0x73, 0x65]), Adt3::C0, Bytes::lit(&[0x63, 0x6c, 0x6f, 0x73, 0x65]), Adt4::C0, Adt5::C1, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x72, 0x75, 0x6e]), Adt3::C0, Bytes::lit(&[0x65, 0x76, 0x61, 0x6c]), Adt4::C3, Adt5::C1, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x6f, 0x70, 0x65, 0x6e, 0x5f, 0x70, 0x61, 0x67, 0x65]), Adt3::C1, Bytes::lit(&[0x6e, 0x61, 0x76, 0x69, 0x67, 0x61, 0x74, 0x65]), Adt4::C1, Adt5::C1, Adt6::C1), List::cons(Adt2::C0(Bytes::lit(&[0x72, 0x65, 0x73, 0x74, 0x6f, 0x72, 0x65]), Adt3::C1, Bytes::lit(&[0x75, 0x6e, 0x6d, 0x69, 0x6e, 0x69, 0x6d, 0x69, 0x7a, 0x65]), Adt4::C0, Adt5::C1, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x62, 0x72, 0x69, 0x6e, 0x67]), Adt3::C1, Bytes::lit(&[0x73, 0x68, 0x6f, 0x77]), Adt4::C0, Adt5::C1, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x66, 0x6f, 0x63, 0x75, 0x73]), Adt3::C1, Bytes::lit(&[0x73, 0x65, 0x74, 0x5f, 0x66, 0x6f, 0x63, 0x75, 0x73]), Adt4::C0, Adt5::C1, Adt6::C0), List::cons(Adt2::C0(Bytes::lit(&[0x6f, 0x70, 0x65, 0x6e, 0x5f, 0x6f, 0x75, 0x74, 0x73, 0x69, 0x64, 0x65]), Adt3::C2, Bytes::lit(&[0x6f, 0x70, 0x65, 0x6e, 0x5f, 0x75, 0x72, 0x6c]), Adt4::C2, Adt5::C1, Adt6::C1), List::<Adt2>::nil())))))))))))
}

pub fn f29(v0: Bytes) -> R<Option<Bytes>> {
    if f14(v0.clone(), Bytes::lit(&[0x63, 0x6f, 0x6d, 0x6d, 0x61, 0x6e, 0x64, 0x73]))? {
        Ok(Some(f37(Adt7::C0, Bytes::lit(&[0x0a]))?))
    } else {
        if f14(v0.clone(), Bytes::lit(&[0x68, 0x61, 0x6e, 0x64, 0x6c, 0x65, 0x72]))? {
            Ok(Some(f38()?))
        } else {
            if f14(v0.clone(), Bytes::lit(&[0x68, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x2e, 0x6a, 0x73, 0x6f, 0x6e]))? {
                Ok(Some(f39()?))
            } else {
                if f14(v0, Bytes::lit(&[0x6d, 0x61, 0x63, 0x68, 0x69, 0x6e, 0x65, 0x2e, 0x6a, 0x73, 0x6f, 0x6e]))? {
                    Ok(Some(f40()?))
                } else {
                    Ok(None::<Bytes>)
                }
            }
        }
    }
}

pub fn f30(p132: u64, v1: Bytes, v2: Bytes, p133: u64) -> R<bool> {
    let m131 = (p132, p133);
    {
        let mut m131 = m131;
        loop {
            let step = {
                let (v0, v3) = m131;
                let m128 = v0;
                if m128 == 0 {
                    Err::<(u64, u64), R<bool>>(Ok(true))
                } else {
                    let v4 = m128 - 1;
                    if f41(v1.clone(), v2.clone(), v3) {
                        Ok::<(u64, u64), R<bool>>((v4, {
                            let a129 = v3;
                            let a130 = 1u64;
                            nat_add(a129, a130)?
                        }))
                    } else {
                        Err::<(u64, u64), R<bool>>(Ok(false))
                    }
                }
            };
            match step {
                Ok(next) => { m131 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f31(p138: u64, v1: Bytes, p139: u64) -> R<u64> {
    let m137 = (p138, p139);
    {
        let mut m137 = m137;
        loop {
            let step = {
                let (v0, v2) = m137;
                let m134 = v0;
                if m134 == 0 {
                    Err::<(u64, u64), R<u64>>(Ok(v2))
                } else {
                    let v3 = m134 - 1;
                    if f17(f19(v1.clone(), v2, 1u64), Bytes::lit(&[0x2f]))? {
                        Ok::<(u64, u64), R<u64>>((v3, {
                            let a135 = v2;
                            let a136 = 1u64;
                            nat_add(a135, a136)?
                        }))
                    } else {
                        Err::<(u64, u64), R<u64>>(Ok(v2))
                    }
                }
            };
            match step {
                Ok(next) => { m137 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f32(v0: Bytes, v1: u64) -> R<Option<Bytes>> {
    let m142 = f42(v0.clone(), {
        let a140 = v1;
        let a141 = 1u64;
        nat_add(a140, a141)?
    })?;
    match m142 {
        None => {
            Ok(None::<Bytes>)
        }
        Some(v2) => {
            let m145 = f42(v0, {
                let a143 = v1;
                let a144 = 2u64;
                nat_add(a143, a144)?
            })?;
            match m145 {
                None => {
                    Ok(None::<Bytes>)
                }
                Some(v3) => {
                    let a150 = f43();
                    let a151 = {
                        let a148 = {
                            let a146 = v2;
                            let a147 = 16u64;
                            nat_mul(a146, a147)?
                        };
                        let a149 = v3;
                        nat_add(a148, a149)?
                    };
                    let a152 = 1u64;
                    Ok(slice_bytes(a150, a151, a152))
                }
            }
        }
    }
}

pub fn f33(v0: Bytes) -> R<bool> {
    Ok(!if f14(v0.clone(), Bytes::lit(&[]))? {
        true
    } else {
        if f14(v0.clone(), Bytes::lit(&[0x2e]))? {
            true
        } else {
            f14(v0, Bytes::lit(&[0x2e, 0x2e]))?
        }
    })
}

pub fn f34(v0: u8) -> R<bool> {
    f44(Bytes::lit(&[0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66]), v0)
}

pub fn f35(v0: u8) -> R<bool> {
    f44(Bytes::lit(&[0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x4b, 0x4c, 0x4d, 0x4e, 0x4f, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x6f, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x2d, 0x5f]), v0)
}

pub fn f36(v0: Adt2) -> Bytes {
    let a178 = f45(match v0.clone() {
        Adt2::C0(_, _, _, _, _, h153) => {
            h153
        }
    });
    let a179 = {
        let a176 = Bytes::lit(&[0x70, 0x75, 0x62, 0x20, 0x66, 0x6e, 0x20]);
        let a177 = {
            let a174 = match v0.clone() {
                Adt2::C0(h154, _, _, _, _, _) => {
                    h154
                }
            };
            let a175 = {
                let a172 = Bytes::lit(&[0x3c, 0x52, 0x3a, 0x20, 0x74, 0x61, 0x75, 0x72, 0x69, 0x3a, 0x3a, 0x52, 0x75, 0x6e, 0x74, 0x69, 0x6d, 0x65, 0x3e, 0x28, 0x6f, 0x6e, 0x3a, 0x20, 0x26, 0x74, 0x61, 0x75, 0x72, 0x69, 0x3a, 0x3a]);
                let a173 = {
                    let a170 = f46(match v0.clone() {
                        Adt2::C0(_, h155, _, _, _, _) => {
                            h155
                        }
                    });
                    let a171 = {
                        let a168 = Bytes::lit(&[0x3c, 0x52, 0x3e]);
                        let a169 = {
                            let a166 = f47(match v0.clone() {
                                Adt2::C0(_, _, _, h156, _, _) => {
                                    h156
                                }
                            });
                            let a167 = {
                                let a164 = Bytes::lit(&[0x29]);
                                let a165 = f48(match v0.clone() {
                                    Adt2::C0(_, _, _, _, h157, _) => {
                                        h157
                                    }
                                }, {
                                    let a162 = f49(match v0.clone() {
                                        Adt2::C0(_, _, _, h158, _, _) => {
                                            h158
                                        }
                                    });
                                    let a163 = {
                                        let a160 = f50(match v0.clone() {
                                            Adt2::C0(_, _, _, _, h159, _) => {
                                                h159
                                            }
                                        });
                                        let a161 = f51(v0);
                                        append_bytes(a160, a161)
                                    };
                                    append_bytes(a162, a163)
                                });
                                append_bytes(a164, a165)
                            };
                            append_bytes(a166, a167)
                        };
                        append_bytes(a168, a169)
                    };
                    append_bytes(a170, a171)
                };
                append_bytes(a172, a173)
            };
            append_bytes(a174, a175)
        };
        append_bytes(a176, a177)
    };
    append_bytes(a178, a179)
}

pub fn f37(v0: Adt7, v1: Bytes) -> R<Bytes> {
    f52(f53(), v0.clone(), Bytes::lit(&[0x6d, 0x61, 0x63, 0x68, 0x69, 0x6e, 0x65]), v1.clone(), v1.clone(), f52(f54(), v0, Bytes::lit(&[0x62, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72]), Bytes::lit(&[]), v1, Bytes::lit(&[]))?)
}

pub fn f38() -> R<Bytes> {
    let a182 = Bytes::lit(&[0x74, 0x61, 0x75, 0x72, 0x69, 0x3a, 0x3a, 0x67, 0x65, 0x6e, 0x65, 0x72, 0x61, 0x74, 0x65, 0x5f, 0x68, 0x61, 0x6e, 0x64, 0x6c, 0x65, 0x72, 0x21, 0x5b]);
    let a183 = {
        let a180 = f37(Adt7::C1, Bytes::lit(&[0x2c, 0x20]))?;
        let a181 = Bytes::lit(&[0x5d]);
        append_bytes(a180, a181)
    };
    Ok(append_bytes(a182, a183))
}

pub fn f39() -> R<Bytes> {
    let a186 = Bytes::lit(&[0x7b, 0x0a, 0x20, 0x20, 0x22, 0x24, 0x73, 0x63, 0x68, 0x65, 0x6d, 0x61, 0x22, 0x3a, 0x20, 0x22, 0x2e, 0x2e, 0x2f, 0x67, 0x65, 0x6e, 0x2f, 0x73, 0x63, 0x68, 0x65, 0x6d, 0x61, 0x73, 0x2f, 0x64, 0x65, 0x73, 0x6b, 0x74, 0x6f, 0x70, 0x2d, 0x73, 0x63, 0x68, 0x65, 0x6d, 0x61, 0x2e, 0x6a, 0x73, 0x6f, 0x6e, 0x22, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x69, 0x64, 0x65, 0x6e, 0x74, 0x69, 0x66, 0x69, 0x65, 0x72, 0x22, 0x3a, 0x20, 0x22, 0x68, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x2d, 0x62, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72, 0x22, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x64, 0x65, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x69, 0x6f, 0x6e, 0x22, 0x3a, 0x20, 0x22, 0x48, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x27, 0x73, 0x20, 0x6f, 0x77, 0x6e, 0x20, 0x70, 0x61, 0x67, 0x65, 0x2c, 0x20, 0x74, 0x68, 0x65, 0x20, 0x72, 0x65, 0x6c, 0x65, 0x61, 0x73, 0x65, 0x20, 0x69, 0x74, 0x20, 0x63, 0x61, 0x72, 0x72, 0x69, 0x65, 0x73, 0x20, 0x6f, 0x6e, 0x20, 0x69, 0x74, 0x73, 0x20, 0x6c, 0x6f, 0x63, 0x61, 0x6c, 0x20, 0x6f, 0x72, 0x69, 0x67, 0x69, 0x6e, 0x2c, 0x20, 0x64, 0x72, 0x69, 0x76, 0x65, 0x73, 0x20, 0x69, 0x74, 0x73, 0x20, 0x42, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72, 0x20, 0x28, 0x73, 0x72, 0x63, 0x2f, 0x62, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72, 0x2e, 0x72, 0x73, 0x29, 0x2e, 0x20, 0x4e, 0x6f, 0x20, 0x6f, 0x74, 0x68, 0x65, 0x72, 0x20, 0x77, 0x65, 0x62, 0x76, 0x69, 0x65, 0x77, 0x20, 0x68, 0x61, 0x73, 0x20, 0x69, 0x74, 0x3a, 0x20, 0x6e, 0x6f, 0x74, 0x20, 0x61, 0x20, 0x42, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72, 0x20, 0x74, 0x61, 0x62, 0x2c, 0x20, 0x6e, 0x6f, 0x74, 0x20, 0x74, 0x68, 0x65, 0x20, 0x73, 0x69, 0x74, 0x65, 0x2e, 0x22, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x6c, 0x6f, 0x63, 0x61, 0x6c, 0x22, 0x3a, 0x20, 0x74, 0x72, 0x75, 0x65, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x77, 0x65, 0x62, 0x76, 0x69, 0x65, 0x77, 0x73, 0x22, 0x3a, 0x20, 0x5b, 0x0a, 0x20, 0x20, 0x20, 0x20, 0x22, 0x6d, 0x61, 0x69, 0x6e, 0x22, 0x0a, 0x20, 0x20, 0x5d, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x70, 0x65, 0x72, 0x6d, 0x69, 0x73, 0x73, 0x69, 0x6f, 0x6e, 0x73, 0x22, 0x3a, 0x20, 0x5b, 0x0a, 0x20, 0x20, 0x20, 0x20]);
    let a187 = {
        let a184 = f52(f54(), Adt7::C2, Bytes::lit(&[0x62, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72]), Bytes::lit(&[]), Bytes::lit(&[0x2c, 0x0a, 0x20, 0x20, 0x20, 0x20]), Bytes::lit(&[]))?;
        let a185 = Bytes::lit(&[0x0a, 0x20, 0x20, 0x5d, 0x0a, 0x7d, 0x0a]);
        append_bytes(a184, a185)
    };
    Ok(append_bytes(a186, a187))
}

pub fn f40() -> R<Bytes> {
    let a190 = Bytes::lit(&[0x7b, 0x0a, 0x20, 0x20, 0x22, 0x24, 0x73, 0x63, 0x68, 0x65, 0x6d, 0x61, 0x22, 0x3a, 0x20, 0x22, 0x2e, 0x2e, 0x2f, 0x67, 0x65, 0x6e, 0x2f, 0x73, 0x63, 0x68, 0x65, 0x6d, 0x61, 0x73, 0x2f, 0x64, 0x65, 0x73, 0x6b, 0x74, 0x6f, 0x70, 0x2d, 0x73, 0x63, 0x68, 0x65, 0x6d, 0x61, 0x2e, 0x6a, 0x73, 0x6f, 0x6e, 0x22, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x69, 0x64, 0x65, 0x6e, 0x74, 0x69, 0x66, 0x69, 0x65, 0x72, 0x22, 0x3a, 0x20, 0x22, 0x68, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x2d, 0x6d, 0x61, 0x63, 0x68, 0x69, 0x6e, 0x65, 0x22, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x64, 0x65, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x69, 0x6f, 0x6e, 0x22, 0x3a, 0x20, 0x22, 0x48, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x27, 0x73, 0x20, 0x6f, 0x77, 0x6e, 0x20, 0x70, 0x61, 0x67, 0x65, 0x2c, 0x20, 0x74, 0x68, 0x65, 0x20, 0x72, 0x65, 0x6c, 0x65, 0x61, 0x73, 0x65, 0x20, 0x69, 0x74, 0x20, 0x63, 0x61, 0x72, 0x72, 0x69, 0x65, 0x73, 0x20, 0x6f, 0x6e, 0x20, 0x69, 0x74, 0x73, 0x20, 0x6c, 0x6f, 0x63, 0x61, 0x6c, 0x20, 0x6f, 0x72, 0x69, 0x67, 0x69, 0x6e, 0x2c, 0x20, 0x68, 0x6f, 0x6c, 0x64, 0x73, 0x20, 0x69, 0x74, 0x73, 0x20, 0x4c, 0x69, 0x6e, 0x75, 0x78, 0x20, 0x6d, 0x61, 0x63, 0x68, 0x69, 0x6e, 0x65, 0x20, 0x28, 0x73, 0x72, 0x63, 0x2f, 0x6d, 0x61, 0x63, 0x68, 0x69, 0x6e, 0x65, 0x2e, 0x72, 0x73, 0x20, 0x6f, 0x76, 0x65, 0x72, 0x20, 0x68, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x2d, 0x68, 0x76, 0x29, 0x2e, 0x20, 0x4e, 0x6f, 0x20, 0x6f, 0x74, 0x68, 0x65, 0x72, 0x20, 0x77, 0x65, 0x62, 0x76, 0x69, 0x65, 0x77, 0x20, 0x68, 0x61, 0x73, 0x20, 0x69, 0x74, 0x3b, 0x20, 0x68, 0x6f, 0x6c, 0x6f, 0x67, 0x72, 0x61, 0x6d, 0x2d, 0x68, 0x76, 0x27, 0x73, 0x20, 0x70, 0x6f, 0x6c, 0x69, 0x63, 0x79, 0x20, 0x61, 0x6c, 0x73, 0x6f, 0x20, 0x72, 0x65, 0x66, 0x75, 0x73, 0x65, 0x73, 0x20, 0x61, 0x6e, 0x79, 0x20, 0x6f, 0x74, 0x68, 0x65, 0x72, 0x20, 0x77, 0x69, 0x6e, 0x64, 0x6f, 0x77, 0x20, 0x62, 0x79, 0x20, 0x6e, 0x61, 0x6d, 0x65, 0x20, 0x28, 0x6d, 0x61, 0x63, 0x68, 0x69, 0x6e, 0x65, 0x2e, 0x67, 0x72, 0x61, 0x6e, 0x74, 0x29, 0x2e, 0x22, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x6c, 0x6f, 0x63, 0x61, 0x6c, 0x22, 0x3a, 0x20, 0x74, 0x72, 0x75, 0x65, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x77, 0x65, 0x62, 0x76, 0x69, 0x65, 0x77, 0x73, 0x22, 0x3a, 0x20, 0x5b, 0x0a, 0x20, 0x20, 0x20, 0x20, 0x22, 0x6d, 0x61, 0x69, 0x6e, 0x22, 0x0a, 0x20, 0x20, 0x5d, 0x2c, 0x0a, 0x20, 0x20, 0x22, 0x70, 0x65, 0x72, 0x6d, 0x69, 0x73, 0x73, 0x69, 0x6f, 0x6e, 0x73, 0x22, 0x3a, 0x20, 0x5b, 0x0a, 0x20, 0x20, 0x20, 0x20]);
    let a191 = {
        let a188 = f52(f53(), Adt7::C2, Bytes::lit(&[0x6d, 0x61, 0x63, 0x68, 0x69, 0x6e, 0x65]), Bytes::lit(&[]), Bytes::lit(&[0x2c, 0x0a, 0x20, 0x20, 0x20, 0x20]), Bytes::lit(&[]))?;
        let a189 = Bytes::lit(&[0x0a, 0x20, 0x20, 0x5d, 0x0a, 0x7d, 0x0a]);
        append_bytes(a188, a189)
    };
    Ok(append_bytes(a190, a191))
}

pub fn f41(v0: Bytes, v1: Bytes, v2: u64) -> bool {
    let m194 = {
        let a192 = v0;
        let a193 = v2;
        index_bytes(a192, a193)
    };
    match m194 {
        None => {
            false
        }
        Some(v3) => {
            let m197 = {
                let a195 = v1;
                let a196 = v2;
                index_bytes(a195, a196)
            };
            match m197 {
                None => {
                    false
                }
                Some(v4) => {
                    let a198 = v3;
                    let a199 = v4;
                    equal(a198, a199)
                }
            }
        }
    }
}

pub fn f42(v0: Bytes, v1: u64) -> R<Option<u64>> {
    let m202 = {
        let a200 = v0;
        let a201 = v1;
        index_bytes(a200, a201)
    };
    match m202 {
        None => {
            Ok(None::<u64>)
        }
        Some(v2) => {
            f55(v2)
        }
    }
}

pub fn f43() -> Bytes {
    Bytes::lit(&[0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x4b, 0x4c, 0x4d, 0x4e, 0x4f, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x5b, 0x5c, 0x5d, 0x5e, 0x5f, 0x60, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x6f, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x7b, 0x7c, 0x7d, 0x7e, 0x7f, 0x80, 0x81, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x8b, 0x8c, 0x8d, 0x8e, 0x8f, 0x90, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0x9b, 0x9c, 0x9d, 0x9e, 0x9f, 0xa0, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xab, 0xac, 0xad, 0xae, 0xaf, 0xb0, 0xb1, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xbb, 0xbc, 0xbd, 0xbe, 0xbf, 0xc0, 0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb, 0xcc, 0xcd, 0xce, 0xcf, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xdb, 0xdc, 0xdd, 0xde, 0xdf, 0xe0, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xeb, 0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff])
}

pub fn f44(v0: Bytes, v1: u8) -> R<bool> {
    let m204 = f56({
        let a203 = v0.clone();
        length_bytes(a203)
    }, v0, v1, 0u64)?;
    match m204 {
        None => {
            Ok(false)
        }
        Some(_) => {
            Ok(true)
        }
    }
}

pub fn f45(v0: Adt6) -> Bytes {
    let m205 = v0;
    match m205 {
        Adt6::C0 => {
            Bytes::lit(&[0x23, 0x5b, 0x63, 0x66, 0x67, 0x28, 0x64, 0x65, 0x73, 0x6b, 0x74, 0x6f, 0x70, 0x29, 0x5d, 0x0a])
        }
        Adt6::C1 => {
            Bytes::lit(&[])
        }
    }
}

pub fn f46(v0: Adt3) -> Bytes {
    let m206 = v0;
    match m206 {
        Adt3::C0 => {
            Bytes::lit(&[0x57, 0x65, 0x62, 0x76, 0x69, 0x65, 0x77])
        }
        Adt3::C1 => {
            Bytes::lit(&[0x57, 0x65, 0x62, 0x76, 0x69, 0x65, 0x77, 0x57, 0x69, 0x6e, 0x64, 0x6f, 0x77])
        }
        Adt3::C2 => {
            Bytes::lit(&[0x41, 0x70, 0x70, 0x48, 0x61, 0x6e, 0x64, 0x6c, 0x65])
        }
    }
}

pub fn f47(v0: Adt4) -> Bytes {
    let m207 = v0;
    match m207 {
        Adt4::C0 => {
            Bytes::lit(&[])
        }
        Adt4::C1 => {
            Bytes::lit(&[0x2c, 0x20, 0x61, 0x64, 0x64, 0x72, 0x65, 0x73, 0x73, 0x3a, 0x20, 0x26, 0x74, 0x61, 0x75, 0x72, 0x69, 0x3a, 0x3a, 0x55, 0x72, 0x6c])
        }
        Adt4::C2 => {
            Bytes::lit(&[0x2c, 0x20, 0x61, 0x64, 0x64, 0x72, 0x65, 0x73, 0x73, 0x3a, 0x20, 0x26, 0x74, 0x61, 0x75, 0x72, 0x69, 0x3a, 0x3a, 0x55, 0x72, 0x6c])
        }
        Adt4::C3 => {
            Bytes::lit(&[0x2c, 0x20, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3a, 0x20, 0x26, 0x73, 0x74, 0x72])
        }
    }
}

pub fn f48(v0: Adt5, v1: Bytes) -> Bytes {
    let m208 = v0;
    match m208 {
        Adt5::C0 => {
            let a211 = Bytes::lit(&[0x20, 0x2d, 0x3e, 0x20, 0x52, 0x65, 0x73, 0x75, 0x6c, 0x74, 0x3c, 0x28, 0x29, 0x2c, 0x20, 0x63, 0x72, 0x61, 0x74, 0x65, 0x3a, 0x3a, 0x62, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72, 0x3a, 0x3a, 0x46, 0x61, 0x69, 0x6c, 0x75, 0x72, 0x65, 0x3e, 0x20, 0x7b, 0x0a, 0x20, 0x20, 0x20, 0x20]);
            let a212 = {
                let a209 = v1;
                let a210 = Bytes::lit(&[0x2e, 0x6d, 0x61, 0x70, 0x5f, 0x65, 0x72, 0x72, 0x28, 0x7c, 0x65, 0x7c, 0x20, 0x63, 0x72, 0x61, 0x74, 0x65, 0x3a, 0x3a, 0x62, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72, 0x3a, 0x3a, 0x66, 0x61, 0x69, 0x6c, 0x28, 0x22, 0x62, 0x72, 0x6f, 0x77, 0x73, 0x65, 0x72, 0x2e, 0x74, 0x61, 0x62, 0x22, 0x2c, 0x20, 0x65, 0x2e, 0x74, 0x6f, 0x5f, 0x73, 0x74, 0x72, 0x69, 0x6e, 0x67, 0x28, 0x29, 0x29, 0x29, 0x0a, 0x7d, 0x0a]);
                append_bytes(a209, a210)
            };
            append_bytes(a211, a212)
        }
        Adt5::C1 => {
            let a215 = Bytes::lit(&[0x20, 0x7b, 0x0a, 0x20, 0x20, 0x20, 0x20]);
            let a216 = {
                let a213 = v1;
                let a214 = Bytes::lit(&[0x3b, 0x0a, 0x7d, 0x0a]);
                append_bytes(a213, a214)
            };
            append_bytes(a215, a216)
        }
    }
}

pub fn f49(v0: Adt4) -> Bytes {
    let m217 = v0;
    match m217 {
        Adt4::C0 => {
            Bytes::lit(&[])
        }
        Adt4::C1 => {
            Bytes::lit(&[])
        }
        Adt4::C2 => {
            Bytes::lit(&[0x69, 0x66, 0x20, 0x21, 0x63, 0x72, 0x61, 0x74, 0x65, 0x3a, 0x3a, 0x74, 0x65, 0x78, 0x74, 0x5f, 0x6d, 0x6f, 0x64, 0x65, 0x6c, 0x3a, 0x3a, 0x77, 0x65, 0x62, 0x28, 0x61, 0x64, 0x64, 0x72, 0x65, 0x73, 0x73, 0x2e, 0x73, 0x63, 0x68, 0x65, 0x6d, 0x65, 0x28, 0x29, 0x29, 0x2e, 0x61, 0x63, 0x63, 0x65, 0x70, 0x74, 0x65, 0x64, 0x28, 0x29, 0x20, 0x7b, 0x20, 0x72, 0x65, 0x74, 0x75, 0x72, 0x6e, 0x3b, 0x20, 0x7d, 0x0a, 0x20, 0x20, 0x20, 0x20])
        }
        Adt4::C3 => {
            Bytes::lit(&[])
        }
    }
}

pub fn f50(v0: Adt5) -> Bytes {
    let m218 = v0;
    match m218 {
        Adt5::C0 => {
            Bytes::lit(&[])
        }
        Adt5::C1 => {
            Bytes::lit(&[0x6c, 0x65, 0x74, 0x20, 0x5f, 0x20, 0x3d, 0x20])
        }
    }
}

pub fn f51(v0: Adt2) -> Bytes {
    let a230 = f57(match v0.clone() {
        Adt2::C0(_, h219, _, _, _, _) => {
            h219
        }
    });
    let a231 = {
        let a228 = Bytes::lit(&[0x2e]);
        let a229 = {
            let a226 = match v0.clone() {
                Adt2::C0(_, _, h220, _, _, _) => {
                    h220
                }
            };
            let a227 = {
                let a224 = Bytes::lit(&[0x28]);
                let a225 = {
                    let a222 = f58(match v0 {
                        Adt2::C0(_, _, _, h221, _, _) => {
                            h221
                        }
                    });
                    let a223 = Bytes::lit(&[0x29]);
                    append_bytes(a222, a223)
                };
                append_bytes(a224, a225)
            };
            append_bytes(a226, a227)
        };
        append_bytes(a228, a229)
    };
    append_bytes(a230, a231)
}

pub fn f52(p238: List<Bytes>, v1: Adt7, v2: Bytes, p239: Bytes, v4: Bytes, p240: Bytes) -> R<Bytes> {
    let m237 = (p238, (p239, p240));
    {
        let mut m237 = m237;
        loop {
            let step = {
                let (v0, (v3, v5)) = m237;
                let m232 = v0;
                match m232.uncons() {
                    None => {
                        Err::<(List<Bytes>, (Bytes, Bytes)), R<Bytes>>(Ok(v5))
                    }
                    Some((v6, v7)) => {
                        Ok::<(List<Bytes>, (Bytes, Bytes)), R<Bytes>>((v7, (v4.clone(), {
                            let a235 = v5;
                            let a236 = {
                                let a233 = v3;
                                let a234 = f59(v1.clone(), v2.clone(), v6)?;
                                append_bytes(a233, a234)
                            };
                            append_bytes(a235, a236)
                        })))
                    }
                }
            };
            match step {
                Ok(next) => { m237 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f53() -> List<Bytes> {
    List::cons(Bytes::lit(&[0x6c, 0x69, 0x73, 0x74]), List::cons(Bytes::lit(&[0x73, 0x74, 0x61, 0x74, 0x65]), List::cons(Bytes::lit(&[0x77, 0x61, 0x6b, 0x65]), List::cons(Bytes::lit(&[0x73, 0x6c, 0x65, 0x65, 0x70]), List::cons(Bytes::lit(&[0x73, 0x74, 0x6f, 0x70]), List::cons(Bytes::lit(&[0x72, 0x75, 0x6e]), List::cons(Bytes::lit(&[0x74, 0x79, 0x70, 0x65]), List::cons(Bytes::lit(&[0x63, 0x6f, 0x6e, 0x73, 0x6f, 0x6c, 0x65]), List::cons(Bytes::lit(&[0x66, 0x69, 0x6c, 0x65, 0x73]), List::cons(Bytes::lit(&[0x72, 0x65, 0x61, 0x64]), List::cons(Bytes::lit(&[0x77, 0x72, 0x69, 0x74, 0x65]), List::cons(Bytes::lit(&[0x72, 0x65, 0x6d, 0x6f, 0x76, 0x65]), List::cons(Bytes::lit(&[0x6c, 0x6f, 0x6f, 0x6b]), List::cons(Bytes::lit(&[0x70, 0x6f, 0x69, 0x6e, 0x74, 0x65, 0x72]), List::cons(Bytes::lit(&[0x73, 0x63, 0x72, 0x65, 0x65, 0x6e]), List::cons(Bytes::lit(&[0x69, 0x6e, 0x70, 0x75, 0x74]), List::cons(Bytes::lit(&[0x66, 0x6f, 0x72, 0x77, 0x61, 0x72, 0x64]), List::cons(Bytes::lit(&[0x75, 0x6e, 0x66, 0x6f, 0x72, 0x77, 0x61, 0x72, 0x64]), List::cons(Bytes::lit(&[0x70, 0x72, 0x65, 0x70, 0x61, 0x72, 0x65]), List::cons(Bytes::lit(&[0x77, 0x61, 0x74, 0x63, 0x68]), List::cons(Bytes::lit(&[0x77, 0x61, 0x74, 0x63, 0x68, 0x65, 0x64]), List::cons(Bytes::lit(&[0x75, 0x6e, 0x77, 0x61, 0x74, 0x63, 0x68]), List::cons(Bytes::lit(&[0x73, 0x74, 0x61, 0x72, 0x74, 0x5f, 0x77, 0x69, 0x74, 0x68, 0x6f, 0x75, 0x74, 0x5f, 0x73, 0x6c, 0x65, 0x65, 0x70]), List::<Bytes>::nil())))))))))))))))))))))))
}

pub fn f54() -> List<Bytes> {
    List::cons(Bytes::lit(&[0x6f, 0x70, 0x65, 0x6e]), List::cons(Bytes::lit(&[0x6e, 0x61, 0x76, 0x69, 0x67, 0x61, 0x74, 0x65]), List::cons(Bytes::lit(&[0x73, 0x68, 0x6f, 0x77]), List::cons(Bytes::lit(&[0x68, 0x69, 0x64, 0x65]), List::cons(Bytes::lit(&[0x62, 0x61, 0x63, 0x6b]), List::cons(Bytes::lit(&[0x66, 0x6f, 0x72, 0x77, 0x61, 0x72, 0x64]), List::cons(Bytes::lit(&[0x72, 0x65, 0x6c, 0x6f, 0x61, 0x64]), List::cons(Bytes::lit(&[0x63, 0x6c, 0x6f, 0x73, 0x65]), List::cons(Bytes::lit(&[0x73, 0x6e, 0x61, 0x70, 0x73, 0x68, 0x6f, 0x74]), List::cons(Bytes::lit(&[0x61, 0x63, 0x74]), List::<Bytes>::nil()))))))))))
}

pub fn f55(v0: u8) -> R<Option<u64>> {
    let m241 = f56(16u64, Bytes::lit(&[0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66]), v0, 0u64)?;
    match m241 {
        None => {
            f56(16u64, Bytes::lit(&[0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46]), v0, 0u64)
        }
        Some(v1) => {
            Ok(Some(v1))
        }
    }
}

pub fn f56(p251: u64, v1: Bytes, v2: u8, p252: u64) -> R<Option<u64>> {
    let m250 = (p251, p252);
    {
        let mut m250 = m250;
        loop {
            let step = {
                let (v0, v3) = m250;
                let m242 = v0;
                if m242 == 0 {
                    Err::<(u64, u64), R<Option<u64>>>(Ok(None::<u64>))
                } else {
                    let v4 = m242 - 1;
                    let m245 = {
                        let a243 = v1.clone();
                        let a244 = v3;
                        index_bytes(a243, a244)
                    };
                    match m245 {
                        None => {
                            Err::<(u64, u64), R<Option<u64>>>(Ok(None::<u64>))
                        }
                        Some(v5) => {
                            let a246 = v2;
                            let a247 = v5;
                            if equal(a246, a247) {
                                Err::<(u64, u64), R<Option<u64>>>(Ok(Some(v3)))
                            } else {
                                Ok::<(u64, u64), R<Option<u64>>>((v4, {
                                    let a248 = v3;
                                    let a249 = 1u64;
                                    nat_add(a248, a249)?
                                }))
                            }
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m250 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f57(v0: Adt3) -> Bytes {
    let m253 = v0;
    match m253 {
        Adt3::C0 => {
            Bytes::lit(&[0x6f, 0x6e])
        }
        Adt3::C1 => {
            Bytes::lit(&[0x6f, 0x6e])
        }
        Adt3::C2 => {
            Bytes::lit(&[0x74, 0x61, 0x75, 0x72, 0x69, 0x5f, 0x70, 0x6c, 0x75, 0x67, 0x69, 0x6e, 0x5f, 0x6f, 0x70, 0x65, 0x6e, 0x65, 0x72, 0x3a, 0x3a, 0x4f, 0x70, 0x65, 0x6e, 0x65, 0x72, 0x45, 0x78, 0x74, 0x3a, 0x3a, 0x6f, 0x70, 0x65, 0x6e, 0x65, 0x72, 0x28, 0x6f, 0x6e, 0x29])
        }
    }
}

pub fn f58(v0: Adt4) -> Bytes {
    let m254 = v0;
    match m254 {
        Adt4::C0 => {
            Bytes::lit(&[])
        }
        Adt4::C1 => {
            Bytes::lit(&[0x61, 0x64, 0x64, 0x72, 0x65, 0x73, 0x73, 0x2e, 0x63, 0x6c, 0x6f, 0x6e, 0x65, 0x28, 0x29])
        }
        Adt4::C2 => {
            Bytes::lit(&[0x61, 0x64, 0x64, 0x72, 0x65, 0x73, 0x73, 0x2e, 0x61, 0x73, 0x5f, 0x73, 0x74, 0x72, 0x28, 0x29, 0x2c, 0x20, 0x4e, 0x6f, 0x6e, 0x65, 0x3a, 0x3a, 0x3c, 0x26, 0x73, 0x74, 0x72, 0x3e])
        }
        Adt4::C3 => {
            Bytes::lit(&[0x73, 0x63, 0x72, 0x69, 0x70, 0x74])
        }
    }
}

pub fn f59(v0: Adt7, v1: Bytes, v2: Bytes) -> R<Bytes> {
    let m255 = v0;
    match m255 {
        Adt7::C0 => {
            let a258 = v1;
            let a259 = {
                let a256 = Bytes::lit(&[0x5f]);
                let a257 = v2;
                append_bytes(a256, a257)
            };
            Ok(append_bytes(a258, a259))
        }
        Adt7::C1 => {
            let a266 = v1.clone();
            let a267 = {
                let a264 = Bytes::lit(&[0x3a, 0x3a]);
                let a265 = {
                    let a262 = v1;
                    let a263 = {
                        let a260 = Bytes::lit(&[0x5f]);
                        let a261 = v2;
                        append_bytes(a260, a261)
                    };
                    append_bytes(a262, a263)
                };
                append_bytes(a264, a265)
            };
            Ok(append_bytes(a266, a267))
        }
        Adt7::C2 => {
            let a275 = Bytes::lit(&[0x22, 0x61, 0x6c, 0x6c, 0x6f, 0x77, 0x2d]);
            let a276 = {
                let a273 = v1;
                let a274 = {
                    let a271 = Bytes::lit(&[0x2d]);
                    let a272 = {
                        let a269 = f60({
                            let a268 = v2.clone();
                            length_bytes(a268)
                        }, v2, 0u64, Bytes::lit(&[]))?;
                        let a270 = Bytes::lit(&[0x22]);
                        append_bytes(a269, a270)
                    };
                    append_bytes(a271, a272)
                };
                append_bytes(a273, a274)
            };
            Ok(append_bytes(a275, a276))
        }
    }
}

pub fn f60(p283: u64, v1: Bytes, p284: u64, p285: Bytes) -> R<Bytes> {
    let m282 = (p283, (p284, p285));
    {
        let mut m282 = m282;
        loop {
            let step = {
                let (v0, (v2, v3)) = m282;
                let m277 = v0;
                if m277 == 0 {
                    Err::<(u64, (u64, Bytes)), R<Bytes>>(Ok(v3))
                } else {
                    let v4 = m277 - 1;
                    let v5: Bytes = f19(v1.clone(), v2, 1u64);
                    Ok::<(u64, (u64, Bytes)), R<Bytes>>((v4, ({
                        let a278 = v2;
                        let a279 = 1u64;
                        nat_add(a278, a279)?
                    }, {
                        let a280 = v3;
                        let a281 = if f14(v5.clone(), Bytes::lit(&[0x5f]))? {
                            Bytes::lit(&[0x2d])
                        } else {
                            v5
                        };
                        append_bytes(a280, a281)
                    })))
                }
            };
            match step {
                Ok(next) => { m282 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn run(p0: Adt0) -> R<Adt1> {
    f0(p0)
}
