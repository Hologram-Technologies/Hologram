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
    C0(u64, u64, Bytes, Bytes, Bytes),
}

#[derive(Clone)]
pub enum Adt1 {
    C0(u64, u64, u64, Bytes, Bytes, Bytes, Bytes),
}

#[derive(Clone)]
pub enum Adt2 {
    C0(u64, Bytes),
}

#[derive(Clone)]
pub enum Adt3 {
    C0(u64, u64, u64),
}

pub fn f0(v0: Adt0) -> R<Adt1> {
    let a2 = match v0.clone() {
        Adt0::C0(h1, _, _, _, _) => {
            h1
        }
    };
    let a3 = 1u64;
    if nat_eq(a2, a3) {
        Ok(f1(404u64, Bytes::lit(&[0x74, 0x68, 0x69, 0x73, 0x20, 0x61, 0x70, 0x70, 0x20, 0x63, 0x61, 0x72, 0x72, 0x69, 0x65, 0x73, 0x20, 0x6e, 0x6f, 0x20, 0x72, 0x65, 0x6c, 0x65, 0x61, 0x73, 0x65])))
    } else {
        let a5 = match v0.clone() {
            Adt0::C0(h4, _, _, _, _) => {
                h4
            }
        };
        let a6 = 2u64;
        if nat_eq(a5, a6) {
            Ok(f1(404u64, Bytes::lit(&[0x6e, 0x6f, 0x74, 0x20, 0x61, 0x20, 0x72, 0x65, 0x6c, 0x65, 0x61, 0x73, 0x65, 0x20, 0x70, 0x61, 0x74, 0x68])))
        } else {
            let a8 = match v0.clone() {
                Adt0::C0(h7, _, _, _, _) => {
                    h7
                }
            };
            let a9 = 3u64;
            if nat_eq(a8, a9) {
                Ok(f1(404u64, Bytes::lit(&[0x6e, 0x6f, 0x74, 0x20, 0x69, 0x6e, 0x20, 0x74, 0x68, 0x65, 0x20, 0x72, 0x65, 0x6c, 0x65, 0x61, 0x73, 0x65])))
            } else {
                let a11 = match v0.clone() {
                    Adt0::C0(h10, _, _, _, _) => {
                        h10
                    }
                };
                let a12 = 4u64;
                if nat_eq(a11, a12) {
                    Ok(f1(404u64, Bytes::lit(&[0x6e, 0x6f, 0x74, 0x20, 0x63, 0x61, 0x72, 0x72, 0x69, 0x65, 0x64])))
                } else {
                    let a14 = match v0.clone() {
                        Adt0::C0(h13, _, _, _, _) => {
                            h13
                        }
                    };
                    let a15 = 5u64;
                    if nat_eq(a14, a15) {
                        Ok(f1(500u64, Bytes::lit(&[0x61, 0x20, 0x72, 0x65, 0x6c, 0x65, 0x61, 0x73, 0x65, 0x20, 0x66, 0x69, 0x6c, 0x65, 0x27, 0x73, 0x20, 0x62, 0x79, 0x74, 0x65, 0x73, 0x20, 0x61, 0x72, 0x65, 0x20, 0x6e, 0x6f, 0x74, 0x20, 0x74, 0x68, 0x65, 0x20, 0x6f, 0x6e, 0x65, 0x73, 0x20, 0x69, 0x74, 0x73, 0x20, 0xce, 0xba, 0x20, 0x6e, 0x61, 0x6d, 0x65, 0x73])))
                    } else {
                        f2(v0)
                    }
                }
            }
        }
    }
}

pub fn f1(v0: u64, v1: Bytes) -> Adt1 {
    Adt1::C0(v0, 0u64, 0u64, Bytes::lit(&[0x74, 0x65, 0x78, 0x74, 0x2f, 0x70, 0x6c, 0x61, 0x69, 0x6e, 0x3b, 0x20, 0x63, 0x68, 0x61, 0x72, 0x73, 0x65, 0x74, 0x3d, 0x75, 0x74, 0x66, 0x2d, 0x38]), Bytes::lit(&[]), Bytes::lit(&[]), v1)
}

pub fn f2(v0: Adt0) -> R<Adt1> {
    let a20 = {
        let m19 = f3(Adt2::C0(match v0.clone() {
            Adt0::C0(_, h17, _, _, _) => {
                h17
            }
        }, match v0.clone() {
            Adt0::C0(_, _, h18, _, _) => {
                h18
            }
        }))?;
        match m19 {
            Adt3::C0(h16, _, _) => {
                h16
            }
        }
    };
    let a21 = 1u64;
    if nat_eq(a20, a21) {
        Ok(Adt1::C0(206u64, {
            let m25 = f3(Adt2::C0(match v0.clone() {
                Adt0::C0(_, h23, _, _, _) => {
                    h23
                }
            }, match v0.clone() {
                Adt0::C0(_, _, h24, _, _) => {
                    h24
                }
            }))?;
            match m25 {
                Adt3::C0(_, h22, _) => {
                    h22
                }
            }
        }, {
            let m29 = f3(Adt2::C0(match v0.clone() {
                Adt0::C0(_, h27, _, _, _) => {
                    h27
                }
            }, match v0.clone() {
                Adt0::C0(_, _, h28, _, _) => {
                    h28
                }
            }))?;
            match m29 {
                Adt3::C0(_, _, h26) => {
                    h26
                }
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, h30) => {
                h30
            }
        }, f4({
            let m34 = f3(Adt2::C0(match v0.clone() {
                Adt0::C0(_, h32, _, _, _) => {
                    h32
                }
            }, match v0.clone() {
                Adt0::C0(_, _, h33, _, _) => {
                    h33
                }
            }))?;
            match m34 {
                Adt3::C0(_, h31, _) => {
                    h31
                }
            }
        }, {
            let m38 = f3(Adt2::C0(match v0.clone() {
                Adt0::C0(_, h36, _, _, _) => {
                    h36
                }
            }, match v0.clone() {
                Adt0::C0(_, _, h37, _, _) => {
                    h37
                }
            }))?;
            match m38 {
                Adt3::C0(_, _, h35) => {
                    h35
                }
            }
        }, match v0.clone() {
            Adt0::C0(_, h39, _, _, _) => {
                h39
            }
        }), Bytes::lit(&[0x6e, 0x6f, 0x73, 0x6e, 0x69, 0x66, 0x66]), f5(match v0.clone() {
            Adt0::C0(_, _, _, h40, _) => {
                h40
            }
        }, {
            let m44 = f3(Adt2::C0(match v0.clone() {
                Adt0::C0(_, h42, _, _, _) => {
                    h42
                }
            }, match v0.clone() {
                Adt0::C0(_, _, h43, _, _) => {
                    h43
                }
            }))?;
            match m44 {
                Adt3::C0(_, h41, _) => {
                    h41
                }
            }
        }, {
            let m48 = f3(Adt2::C0(match v0.clone() {
                Adt0::C0(_, h46, _, _, _) => {
                    h46
                }
            }, match v0 {
                Adt0::C0(_, _, h47, _, _) => {
                    h47
                }
            }))?;
            match m48 {
                Adt3::C0(_, _, h45) => {
                    h45
                }
            }
        })?))
    } else {
        let a53 = {
            let m52 = f3(Adt2::C0(match v0.clone() {
                Adt0::C0(_, h50, _, _, _) => {
                    h50
                }
            }, match v0.clone() {
                Adt0::C0(_, _, h51, _, _) => {
                    h51
                }
            }))?;
            match m52 {
                Adt3::C0(h49, _, _) => {
                    h49
                }
            }
        };
        let a54 = 2u64;
        if nat_eq(a53, a54) {
            Ok(Adt1::C0(416u64, 0u64, 0u64, match v0.clone() {
                Adt0::C0(_, _, _, _, h55) => {
                    h55
                }
            }, f6(match v0 {
                Adt0::C0(_, h56, _, _, _) => {
                    h56
                }
            }), Bytes::lit(&[]), Bytes::lit(&[])))
        } else {
            Ok(Adt1::C0(200u64, 0u64, {
                let a58 = match v0.clone() {
                    Adt0::C0(_, h57, _, _, _) => {
                        h57
                    }
                };
                let a59 = 1u64;
                nat_sub(a58, a59)
            }, match v0.clone() {
                Adt0::C0(_, _, _, _, h60) => {
                    h60
                }
            }, Bytes::lit(&[]), Bytes::lit(&[0x6e, 0x6f, 0x73, 0x6e, 0x69, 0x66, 0x66]), match v0 {
                Adt0::C0(_, _, _, h61, _) => {
                    h61
                }
            }))
        }
    }
}

pub fn f3(v0: Adt2) -> R<Adt3> {
    let m63 = f7(match v0.clone() {
        Adt2::C0(_, h62) => {
            h62
        }
    }, 0u64)?;
    match m63 {
        None => {
            Ok(f8())
        }
        Some(_) => {
            let a65 = f9(match v0.clone() {
                Adt2::C0(_, h64) => {
                    h64
                }
            })?;
            if bool_not(a65) {
                Ok(f8())
            } else {
                if f10(f11(), match v0.clone() {
                    Adt2::C0(_, h66) => {
                        h66
                    }
                }, 0u64)? {
                    Ok(f8())
                } else {
                    let m68 = f12(f11(), match v0.clone() {
                        Adt2::C0(_, h67) => {
                            h67
                        }
                    }, 6u64)?;
                    match m68 {
                        None => {
                            Ok(f8())
                        }
                        Some(v2) => {
                            f13(match v0.clone() {
                                Adt2::C0(h69, _) => {
                                    h69
                                }
                            }, match v0 {
                                Adt2::C0(_, h70) => {
                                    h70
                                }
                            }, v2)
                        }
                    }
                }
            }
        }
    }
}

pub fn f4(v0: u64, v1: u64, v2: u64) -> Bytes {
    let a79 = Bytes::lit(&[0x62, 0x79, 0x74, 0x65, 0x73, 0x20]);
    let a80 = {
        let a77 = f14(v0);
        let a78 = {
            let a75 = Bytes::lit(&[0x2d]);
            let a76 = {
                let a73 = f14(v1);
                let a74 = {
                    let a71 = Bytes::lit(&[0x2f]);
                    let a72 = f14(v2);
                    append_bytes(a71, a72)
                };
                append_bytes(a73, a74)
            };
            append_bytes(a75, a76)
        };
        append_bytes(a77, a78)
    };
    append_bytes(a79, a80)
}

pub fn f5(v0: Bytes, v1: u64, v2: u64) -> R<Bytes> {
    let m88 = {
        let a85 = v0;
        let a86 = v1;
        let a87 = {
            let a83 = {
                let a81 = v2;
                let a82 = v1;
                nat_sub(a81, a82)
            };
            let a84 = 1u64;
            nat_add(a83, a84)?
        };
        slice_bytes(a85, a86, a87)
    };
    match m88 {
        None => {
            Ok(Bytes::lit(&[]))
        }
        Some(v3) => {
            Ok(v3)
        }
    }
}

pub fn f6(v0: u64) -> Bytes {
    let a89 = Bytes::lit(&[0x62, 0x79, 0x74, 0x65, 0x73, 0x20, 0x2a, 0x2f]);
    let a90 = f14(v0);
    append_bytes(a89, a90)
}

pub fn f7(v0: Bytes, v1: u64) -> R<Option<u64>> {
    let m93 = {
        let a91 = v0;
        let a92 = v1;
        index_bytes(a91, a92)
    };
    match m93 {
        None => {
            Ok(None::<u64>)
        }
        Some(v2) => {
            Ok(Some({
                let v3: u8 = v2;
                let a138 = {
                    let a114 = {
                        let a102 = {
                            let a96 = {
                                let a94 = v3;
                                let a95 = 128u8;
                                fixed_u8::bit_and(a94, a95)
                            };
                            let a97 = 128u8;
                            if equal(a96, a97) {
                                128u64
                            } else {
                                0u64
                            }
                        };
                        let a103 = {
                            let a100 = {
                                let a98 = v3;
                                let a99 = 64u8;
                                fixed_u8::bit_and(a98, a99)
                            };
                            let a101 = 64u8;
                            if equal(a100, a101) {
                                64u64
                            } else {
                                0u64
                            }
                        };
                        nat_add(a102, a103)?
                    };
                    let a115 = {
                        let a112 = {
                            let a106 = {
                                let a104 = v3;
                                let a105 = 32u8;
                                fixed_u8::bit_and(a104, a105)
                            };
                            let a107 = 32u8;
                            if equal(a106, a107) {
                                32u64
                            } else {
                                0u64
                            }
                        };
                        let a113 = {
                            let a110 = {
                                let a108 = v3;
                                let a109 = 16u8;
                                fixed_u8::bit_and(a108, a109)
                            };
                            let a111 = 16u8;
                            if equal(a110, a111) {
                                16u64
                            } else {
                                0u64
                            }
                        };
                        nat_add(a112, a113)?
                    };
                    nat_add(a114, a115)?
                };
                let a139 = {
                    let a136 = {
                        let a124 = {
                            let a118 = {
                                let a116 = v3;
                                let a117 = 8u8;
                                fixed_u8::bit_and(a116, a117)
                            };
                            let a119 = 8u8;
                            if equal(a118, a119) {
                                8u64
                            } else {
                                0u64
                            }
                        };
                        let a125 = {
                            let a122 = {
                                let a120 = v3;
                                let a121 = 4u8;
                                fixed_u8::bit_and(a120, a121)
                            };
                            let a123 = 4u8;
                            if equal(a122, a123) {
                                4u64
                            } else {
                                0u64
                            }
                        };
                        nat_add(a124, a125)?
                    };
                    let a137 = {
                        let a134 = {
                            let a128 = {
                                let a126 = v3;
                                let a127 = 2u8;
                                fixed_u8::bit_and(a126, a127)
                            };
                            let a129 = 2u8;
                            if equal(a128, a129) {
                                2u64
                            } else {
                                0u64
                            }
                        };
                        let a135 = {
                            let a132 = {
                                let a130 = v3;
                                let a131 = 1u8;
                                fixed_u8::bit_and(a130, a131)
                            };
                            let a133 = 1u8;
                            if equal(a132, a133) {
                                1u64
                            } else {
                                0u64
                            }
                        };
                        nat_add(a134, a135)?
                    };
                    nat_add(a136, a137)?
                };
                nat_add(a138, a139)?
            }))
        }
    }
}

pub fn f8() -> Adt3 {
    Adt3::C0(f15(), 0u64, 0u64)
}

pub fn f9(v0: Bytes) -> R<bool> {
    if f16(v0.clone(), 0u64, 98u64)? {
        if f16(v0.clone(), 1u64, 121u64)? {
            if f16(v0.clone(), 2u64, 116u64)? {
                if f16(v0.clone(), 3u64, 101u64)? {
                    if f16(v0.clone(), 4u64, 115u64)? {
                        f16(v0, 5u64, 61u64)
                    } else {
                        Ok(false)
                    }
                } else {
                    Ok(false)
                }
            } else {
                Ok(false)
            }
        } else {
            Ok(false)
        }
    } else {
        Ok(false)
    }
}

pub fn f10(p147: u64, v1: Bytes, p148: u64) -> R<bool> {
    let m146 = (p147, p148);
    {
        let mut m146 = m146;
        loop {
            let step = {
                let (v0, v2) = m146;
                let m140 = v0;
                if m140 == 0 {
                    Err::<(u64, u64), R<bool>>(Ok(false))
                } else {
                    let v3 = m140 - 1;
                    let m141 = f7(v1.clone(), v2)?;
                    match m141 {
                        None => {
                            Err::<(u64, u64), R<bool>>(Ok(false))
                        }
                        Some(v4) => {
                            let a142 = v4;
                            let a143 = 44u64;
                            if nat_eq(a142, a143) {
                                Err::<(u64, u64), R<bool>>(Ok(true))
                            } else {
                                Ok::<(u64, u64), R<bool>>((v3, {
                                    let a144 = v2;
                                    let a145 = 1u64;
                                    nat_add(a144, a145)?
                                }))
                            }
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m146 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f11() -> u64 {
    128u64
}

pub fn f12(p156: u64, v1: Bytes, p157: u64) -> R<Option<u64>> {
    let m155 = (p156, p157);
    {
        let mut m155 = m155;
        loop {
            let step = {
                let (v0, v2) = m155;
                let m149 = v0;
                if m149 == 0 {
                    Err::<(u64, u64), R<Option<u64>>>(Ok(None::<u64>))
                } else {
                    let v3 = m149 - 1;
                    let m150 = f7(v1.clone(), v2)?;
                    match m150 {
                        None => {
                            Err::<(u64, u64), R<Option<u64>>>(Ok(None::<u64>))
                        }
                        Some(v4) => {
                            let a151 = v4;
                            let a152 = 45u64;
                            if nat_eq(a151, a152) {
                                Err::<(u64, u64), R<Option<u64>>>(Ok(Some(v2)))
                            } else {
                                Ok::<(u64, u64), R<Option<u64>>>((v3, {
                                    let a153 = v2;
                                    let a154 = 1u64;
                                    nat_add(a153, a154)?
                                }))
                            }
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m155 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f13(v0: u64, v1: Bytes, v2: u64) -> R<Adt3> {
    let m158 = f17(f11(), v1.clone(), 6u64, v2, 0u64, false)?;
    match m158 {
        None => {
            let a159 = v2;
            let a160 = 6u64;
            if nat_eq(a159, a160) {
                let m163 = f17(f11(), v1, {
                    let a161 = v2;
                    let a162 = 1u64;
                    nat_add(a161, a162)?
                }, f11(), 0u64, false)?;
                match m163 {
                    None => {
                        Ok(f8())
                    }
                    Some(v3) => {
                        Ok(f18(v0, v3))
                    }
                }
            } else {
                Ok(f8())
            }
        }
        Some(v4) => {
            let m166 = f7(v1.clone(), {
                let a164 = v2;
                let a165 = 1u64;
                nat_add(a164, a165)?
            })?;
            match m166 {
                None => {
                    Ok(f19(v0, v4))
                }
                Some(_) => {
                    let m169 = f17(f11(), v1, {
                        let a167 = v2;
                        let a168 = 1u64;
                        nat_add(a167, a168)?
                    }, f11(), 0u64, false)?;
                    match m169 {
                        None => {
                            Ok(f8())
                        }
                        Some(v6) => {
                            Ok(f20(v0, v4, v6))
                        }
                    }
                }
            }
        }
    }
}

pub fn f14(v0: u64) -> Bytes {
    f21(20u64, v0)
}

pub fn f15() -> u64 {
    0u64
}

pub fn f16(v0: Bytes, v1: u64, v2: u64) -> R<bool> {
    let m170 = f7(v0, v1)?;
    match m170 {
        None => {
            Ok(false)
        }
        Some(v3) => {
            let a171 = v3;
            let a172 = v2;
            Ok(nat_eq(a171, a172))
        }
    }
}

pub fn f17(p186: u64, v1: Bytes, p187: u64, v3: u64, p188: u64, p189: bool) -> R<Option<u64>> {
    let m185 = (p186, (p187, (p188, p189)));
    {
        let mut m185 = m185;
        loop {
            let step = {
                let (v0, (v2, (v4, v5))) = m185;
                let m173 = v0;
                if m173 == 0 {
                    if v5 {
                        Err::<(u64, (u64, (u64, bool))), R<Option<u64>>>(Ok(Some(v4)))
                    } else {
                        Err::<(u64, (u64, (u64, bool))), R<Option<u64>>>(Ok(None::<u64>))
                    }
                } else {
                    let v6 = m173 - 1;
                    let a174 = v3;
                    let a175 = v2;
                    if nat_le(a174, a175) {
                        if v5 {
                            Err::<(u64, (u64, (u64, bool))), R<Option<u64>>>(Ok(Some(v4)))
                        } else {
                            Err::<(u64, (u64, (u64, bool))), R<Option<u64>>>(Ok(None::<u64>))
                        }
                    } else {
                        let m176 = f7(v1.clone(), v2)?;
                        match m176 {
                            None => {
                                if v5 {
                                    Err::<(u64, (u64, (u64, bool))), R<Option<u64>>>(Ok(Some(v4)))
                                } else {
                                    Err::<(u64, (u64, (u64, bool))), R<Option<u64>>>(Ok(None::<u64>))
                                }
                            }
                            Some(v7) => {
                                if f22(v7) {
                                    Ok::<(u64, (u64, (u64, bool))), R<Option<u64>>>((v6, ({
                                        let a177 = v2;
                                        let a178 = 1u64;
                                        nat_add(a177, a178)?
                                    }, ({
                                        let a183 = {
                                            let a179 = v4;
                                            let a180 = 10u64;
                                            nat_mul(a179, a180)?
                                        };
                                        let a184 = {
                                            let a181 = v7;
                                            let a182 = 48u64;
                                            nat_sub(a181, a182)
                                        };
                                        nat_add(a183, a184)?
                                    }, true))))
                                } else {
                                    Err::<(u64, (u64, (u64, bool))), R<Option<u64>>>(Ok(None::<u64>))
                                }
                            }
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m185 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f18(v0: u64, v1: u64) -> Adt3 {
    let a190 = v1;
    let a191 = 0u64;
    if if nat_eq(a190, a191) {
        true
    } else {
        let a192 = v0;
        let a193 = 0u64;
        nat_eq(a192, a193)
    } {
        f23()
    } else {
        let a194 = v0;
        let a195 = v1;
        if nat_le(a194, a195) {
            f24(0u64, {
                let a196 = v0;
                let a197 = 1u64;
                nat_sub(a196, a197)
            })
        } else {
            f24({
                let a198 = v0;
                let a199 = v1;
                nat_sub(a198, a199)
            }, {
                let a200 = v0;
                let a201 = 1u64;
                nat_sub(a200, a201)
            })
        }
    }
}

pub fn f19(v0: u64, v1: u64) -> Adt3 {
    let a202 = v0;
    let a203 = 0u64;
    if if nat_eq(a202, a203) {
        true
    } else {
        let a204 = v0;
        let a205 = v1;
        nat_le(a204, a205)
    } {
        f23()
    } else {
        f24(v1, {
            let a206 = v0;
            let a207 = 1u64;
            nat_sub(a206, a207)
        })
    }
}

pub fn f20(v0: u64, v1: u64, v2: u64) -> Adt3 {
    let a208 = v2;
    let a209 = v1;
    if nat_lt(a208, a209) {
        f8()
    } else {
        let a210 = v0;
        let a211 = 0u64;
        if if nat_eq(a210, a211) {
            true
        } else {
            let a212 = v0;
            let a213 = v1;
            nat_le(a212, a213)
        } {
            f23()
        } else {
            f24(v1, {
                let a214 = v2;
                let a215 = v0;
                if nat_lt(a214, a215) {
                    v2
                } else {
                    let a216 = v0;
                    let a217 = 1u64;
                    nat_sub(a216, a217)
                }
            })
        }
    }
}

pub fn f21(v0: u64, v1: u64) -> Bytes {
    let m218 = v0;
    if m218 == 0 {
        f25({
            let a219 = v1;
            let a220 = 10u64;
            let a221 = 0u64;
            nat_rem(a219, a220, a221)
        })
    } else {
        let v2 = m218 - 1;
        let a222 = v1;
        let a223 = 10u64;
        if nat_lt(a222, a223) {
            f25(v1)
        } else {
            let a230 = f21(v2, {
                let a224 = v1;
                let a225 = 10u64;
                let a226 = 0u64;
                nat_quot(a224, a225, a226)
            });
            let a231 = f25({
                let a227 = v1;
                let a228 = 10u64;
                let a229 = 0u64;
                nat_rem(a227, a228, a229)
            });
            append_bytes(a230, a231)
        }
    }
}

pub fn f22(v0: u64) -> bool {
    let a232 = 48u64;
    let a233 = v0;
    if nat_le(a232, a233) {
        let a234 = v0;
        let a235 = 57u64;
        nat_le(a234, a235)
    } else {
        false
    }
}

pub fn f23() -> Adt3 {
    Adt3::C0(f26(), 0u64, 0u64)
}

pub fn f24(v0: u64, v1: u64) -> Adt3 {
    Adt3::C0(f27(), v0, v1)
}

pub fn f25(v0: u64) -> Bytes {
    let m239 = {
        let a236 = Bytes::lit(&[0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39]);
        let a237 = v0;
        let a238 = 1u64;
        slice_bytes(a236, a237, a238)
    };
    match m239 {
        None => {
            Bytes::lit(&[0x30])
        }
        Some(v1) => {
            v1
        }
    }
}

pub fn f26() -> u64 {
    2u64
}

pub fn f27() -> u64 {
    1u64
}

pub fn run(p0: Adt0) -> R<Adt1> {
    f0(p0)
}
