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
    C0(u64, Str, Bytes, Str, Str, Bytes),
}

#[derive(Clone)]
pub enum Adt1 {
    C0(Adt2),
    C1(Result<Bytes, Adt3>),
    C2(Result<(), Adt3>),
    C3(Result<List<Bytes>, Adt3>),
    C4(Result<Adt5, Adt3>),
    C5(Result<Bytes, Adt3>),
    C6(Result<(u64, u64), Adt3>),
    C7(Result<Adt7, Adt3>),
}

#[derive(Clone)]
pub enum Adt2 {
    C0(List<Bytes>, Result<Bytes, Adt3>, Result<Bytes, Adt3>, List<(Bytes, Bytes)>, bool),
}

#[derive(Clone)]
pub enum Adt3 {
    C0(Adt4, Bytes),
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
    C0(Adt6, u64, Option<(u64, u64)>),
}

#[derive(Clone)]
pub enum Adt6 {
    C0,
    C1,
    C2,
    C3,
}

#[derive(Clone)]
pub enum Adt7 {
    C0(List<(u64, Option<i32>)>, u64),
}

#[derive(Clone)]
pub enum Adt8 {
    C0(Str),
    C1(Str, Bytes),
    C2(Str),
    C3(Str),
    C4(Str),
    C5(Str),
    C6(Str),
    C7(Str, Str),
    C8(Str),
    C9(Str),
    C10(Adt9),
    C11(List<u64>, u64),
    C12(u64),
    C13(u8, Bytes, Bytes),
}

#[derive(Clone)]
pub enum Adt9 {
    C0(Str, List<Str>, Str, List<(Str, Str)>, Str, Str),
}

#[derive(Clone)]
pub enum Adt10 {
    C0(u32, u32, u32, u32, u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Adt11 {
    C0(u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Adt12 {
    C0(u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Adt13 {
    C0(Adt10, u64, List<Adt10>),
}

#[derive(Clone)]
pub enum Adt14 {
    C0(u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Fn0 {
    F33(Bytes),
}

impl Fn0 {
    pub fn apply(&self, p0: (u64, Option<Bytes>)) -> R<Option<(u64, Option<Bytes>)>> {
        match self {
            Fn0::F33(k0) => f33(k0.clone(), p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn1 {
    F45,
}

impl Fn1 {
    pub fn apply(&self, p0: (List<Adt10>, Adt10)) -> (List<Adt10>, Adt10) {
        match self {
            Fn1::F45 => f45(p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn2 {
    F48(Bytes, u64),
}

impl Fn2 {
    pub fn apply(&self, p0: (u64, List<Adt10>)) -> R<(u64, List<Adt10>)> {
        match self {
            Fn2::F48(k0, k1) => f48(k0.clone(), *k1, p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn3 {
    F60,
}

impl Fn3 {
    pub fn apply(&self, p0: (Adt12, Adt11)) -> (Adt12, Adt11) {
        match self {
            Fn3::F60 => f60(p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn4 {
    F62(u64, Bytes, u64),
}

impl Fn4 {
    pub fn apply(&self, p0: (u64, Adt10)) -> R<(u64, Adt10)> {
        match self {
            Fn4::F62(k0, k1, k2) => f62(*k0, k1.clone(), *k2, p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn5 {
    F66,
}

impl Fn5 {
    pub fn apply(&self, p0: (u64, (u32, u32))) -> (u64, (u32, u32)) {
        match self {
            Fn5::F66 => f66(p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn6 {
    F69,
}

impl Fn6 {
    pub fn apply(&self, p0: Adt13) -> Adt13 {
        match self {
            Fn6::F69 => f69(p0),
        }
    }
}

pub fn f0(v0: Option<Adt0>, v1: Adt1) -> R<(Adt0, Adt8)> {
    let m1 = v0;
    match m1 {
        None => {
            f1(v1)
        }
        Some(v2) => {
            let a3 = match v2.clone() {
                Adt0::C0(h2, _, _, _, _, _) => {
                    h2
                }
            };
            let a4 = 10u64;
            if nat_eq(a3, a4) {
                f2(v2, v1)
            } else {
                let a6 = match v2.clone() {
                    Adt0::C0(h5, _, _, _, _, _) => {
                        h5
                    }
                };
                let a7 = 20u64;
                if nat_eq(a6, a7) {
                    f3(v2, v1)
                } else {
                    let a9 = match v2.clone() {
                        Adt0::C0(h8, _, _, _, _, _) => {
                            h8
                        }
                    };
                    let a10 = 30u64;
                    if nat_eq(a9, a10) {
                        f4(v2, v1)
                    } else {
                        let a12 = match v2.clone() {
                            Adt0::C0(h11, _, _, _, _, _) => {
                                h11
                            }
                        };
                        let a13 = 31u64;
                        if nat_eq(a12, a13) {
                            Ok(f5(v2, v1))
                        } else {
                            let a15 = match v2.clone() {
                                Adt0::C0(h14, _, _, _, _, _) => {
                                    h14
                                }
                            };
                            let a16 = 32u64;
                            if nat_eq(a15, a16) {
                                Ok(f6(v2, v1))
                            } else {
                                let a18 = match v2.clone() {
                                    Adt0::C0(h17, _, _, _, _, _) => {
                                        h17
                                    }
                                };
                                let a19 = 33u64;
                                if nat_eq(a18, a19) {
                                    Ok(f7(v2, v1))
                                } else {
                                    let a21 = match v2.clone() {
                                        Adt0::C0(h20, _, _, _, _, _) => {
                                            h20
                                        }
                                    };
                                    let a22 = 34u64;
                                    if nat_eq(a21, a22) {
                                        Ok(f8(v2, v1))
                                    } else {
                                        Ok(f9(v2, 3u64, Bytes::lit(&[0x6d, 0x61, 0x6c, 0x66, 0x6f, 0x72, 0x6d, 0x65, 0x64])))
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

pub fn f1(v0: Adt1) -> R<(Adt0, Adt8)> {
    let v1: Adt0 = Adt0::C0(0u64, Str::lit(""), Bytes::lit(&[]), Str::lit(""), Str::lit(""), Bytes::lit(&[]));
    let a23 = f10(v0.clone(), 0u64);
    let a24 = Bytes::lit(&[0x68, 0x61, 0x73, 0x68]);
    if equal(a23, a24) {
        Ok((Adt0::C0(10u64, Str::lit(""), Bytes::lit(&[]), f11(f10(v0.clone(), 1u64)), Str::lit(""), Bytes::lit(&[])), Adt8::C0(f11(f10(v0, 1u64)))))
    } else {
        let a25 = f10(v0.clone(), 0u64);
        let a26 = Bytes::lit(&[0x66, 0x65, 0x74, 0x63, 0x68]);
        if equal(a25, a26) {
            let a27 = f12(f10(v0.clone(), 2u64))?;
            if bool_not(a27) {
                Ok(f9(v1, f13(), Bytes::lit(&[0x6d, 0x61, 0x6c, 0x66, 0x6f, 0x72, 0x6d, 0x65, 0x64])))
            } else {
                Ok((Adt0::C0(20u64, f11(f10(v0.clone(), 1u64)), f10(v0.clone(), 2u64), f14(f11(f10(v0.clone(), 1u64)), f10(v0.clone(), 2u64)), Str::lit(""), Bytes::lit(&[])), Adt8::C0(f14(f11(f10(v0.clone(), 1u64)), f10(v0, 2u64)))))
            }
        } else {
            let a28 = f10(v0.clone(), 0u64);
            let a29 = Bytes::lit(&[0x72, 0x65, 0x63, 0x6f, 0x72, 0x64]);
            if equal(a28, a29) {
                Ok((Adt0::C0(30u64, f11(f10(v0.clone(), 1u64)), Bytes::lit(&[]), f11(f10(v0.clone(), 2u64)), Str::lit(""), Bytes::lit(&[])), Adt8::C0(f11(f10(v0, 2u64)))))
            } else {
                Ok(f9(v1, 3u64, Bytes::lit(&[0x6d, 0x61, 0x6c, 0x66, 0x6f, 0x72, 0x6d, 0x65, 0x64])))
            }
        }
    }
}

pub fn f2(v0: Adt0, v1: Adt1) -> R<(Adt0, Adt8)> {
    let m30 = f15(v1);
    match m30 {
        Ok(v2) => {
            Ok(f16(v0, 0u8, {
                let a31 = f17(v2)?;
                let a32 = Bytes::lit(&[0x0a]);
                append_bytes(a31, a32)
            }))
        }
        Err(_) => {
            Ok(f9(v0, f18(), Bytes::lit(&[0x6d, 0x69, 0x73, 0x73, 0x69, 0x6e, 0x67])))
        }
    }
}

pub fn f3(v0: Adt0, v1: Adt1) -> R<(Adt0, Adt8)> {
    let m33 = f15(v1.clone());
    match m33 {
        Ok(v2) => {
            if f19(match v0.clone() {
                Adt0::C0(_, _, h34, _, _, _) => {
                    h34
                }
            }, v2.clone())? {
                Ok(f16(v0, 0u8, v2))
            } else {
                Ok(f9(v0, f20(), Bytes::lit(&[0x63, 0x68, 0x61, 0x6e, 0x67, 0x65, 0x64])))
            }
        }
        Err(_) => {
            let _ = f21(v1);
            Ok(f9(v0, f18(), Bytes::lit(&[0x6d, 0x69, 0x73, 0x73, 0x69, 0x6e, 0x67])))
        }
    }
}

pub fn f4(v0: Adt0, v1: Adt1) -> R<(Adt0, Adt8)> {
    let m35 = f15(v1);
    match m35 {
        Ok(v2) => {
            let v3: Bytes = f17(v2.clone())?;
            let v4: Adt0 = Adt0::C0(31u64, match v0.clone() {
                Adt0::C0(_, h36, _, _, _, _) => {
                    h36
                }
            }, v3.clone(), f14(match v0.clone() {
                Adt0::C0(_, h37, _, _, _, _) => {
                    h37
                }
            }, v3.clone()), f22(match v0.clone() {
                Adt0::C0(_, h38, _, _, _, _) => {
                    h38
                }
            }, f11({
                let a39 = Bytes::lit(&[0x2e, 0x74, 0x6d, 0x70]);
                let a40 = f23(v3);
                append_bytes(a39, a40)
            })), v2);
            Ok((v4, Adt8::C9(f22(match v0 {
                Adt0::C0(_, h41, _, _, _, _) => {
                    h41
                }
            }, Str::lit("lock")))))
        }
        Err(_) => {
            Ok(f9(v0, f18(), Bytes::lit(&[0x6d, 0x69, 0x73, 0x73, 0x69, 0x6e, 0x67])))
        }
    }
}

pub fn f5(v0: Adt0, v1: Adt1) -> (Adt0, Adt8) {
    if f24(v1) {
        (Adt0::C0(32u64, match v0.clone() {
            Adt0::C0(_, h42, _, _, _, _) => {
                h42
            }
        }, match v0.clone() {
            Adt0::C0(_, _, h43, _, _, _) => {
                h43
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, h44, _, _) => {
                h44
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, h45, _) => {
                h45
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, _, h46) => {
                h46
            }
        }), Adt8::C0(match v0 {
            Adt0::C0(_, _, _, h47, _, _) => {
                h47
            }
        }))
    } else {
        f9(v0, 4u64, Bytes::lit(&[0x6f, 0x63, 0x63, 0x75, 0x70, 0x69, 0x65, 0x64]))
    }
}

pub fn f6(v0: Adt0, v1: Adt1) -> (Adt0, Adt8) {
    let m48 = f15(v1.clone());
    match m48 {
        Ok(v2) => {
            let a50 = v2;
            let a51 = match v0.clone() {
                Adt0::C0(_, _, _, _, _, h49) => {
                    h49
                }
            };
            if equal(a50, a51) {
                f16(v0.clone(), 0u8, {
                    let a53 = match v0 {
                        Adt0::C0(_, _, h52, _, _, _) => {
                            h52
                        }
                    };
                    let a54 = Bytes::lit(&[0x0a]);
                    append_bytes(a53, a54)
                })
            } else {
                f9(v0, f25(), Bytes::lit(&[0x6f, 0x63, 0x63, 0x75, 0x70, 0x69, 0x65, 0x64]))
            }
        }
        Err(_) => {
            if f21(v1) {
                (Adt0::C0(33u64, match v0.clone() {
                    Adt0::C0(_, h55, _, _, _, _) => {
                        h55
                    }
                }, match v0.clone() {
                    Adt0::C0(_, _, h56, _, _, _) => {
                        h56
                    }
                }, match v0.clone() {
                    Adt0::C0(_, _, _, h57, _, _) => {
                        h57
                    }
                }, match v0.clone() {
                    Adt0::C0(_, _, _, _, h58, _) => {
                        h58
                    }
                }, match v0.clone() {
                    Adt0::C0(_, _, _, _, _, h59) => {
                        h59
                    }
                }), Adt8::C1(match v0.clone() {
                    Adt0::C0(_, _, _, _, h60, _) => {
                        h60
                    }
                }, match v0 {
                    Adt0::C0(_, _, _, _, _, h61) => {
                        h61
                    }
                }))
            } else {
                f9(v0, f25(), Bytes::lit(&[0x6f, 0x63, 0x63, 0x75, 0x70, 0x69, 0x65, 0x64]))
            }
        }
    }
}

pub fn f7(v0: Adt0, v1: Adt1) -> (Adt0, Adt8) {
    if f24(v1) {
        (Adt0::C0(34u64, match v0.clone() {
            Adt0::C0(_, h62, _, _, _, _) => {
                h62
            }
        }, match v0.clone() {
            Adt0::C0(_, _, h63, _, _, _) => {
                h63
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, h64, _, _) => {
                h64
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, h65, _) => {
                h65
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, _, h66) => {
                h66
            }
        }), Adt8::C7(match v0.clone() {
            Adt0::C0(_, _, _, _, h67, _) => {
                h67
            }
        }, match v0 {
            Adt0::C0(_, _, _, h68, _, _) => {
                h68
            }
        }))
    } else {
        f9(v0, f25(), Bytes::lit(&[0x6f, 0x63, 0x63, 0x75, 0x70, 0x69, 0x65, 0x64]))
    }
}

pub fn f8(v0: Adt0, v1: Adt1) -> (Adt0, Adt8) {
    if f24(v1) {
        f16(v0.clone(), 0u8, {
            let a70 = match v0 {
                Adt0::C0(_, _, h69, _, _, _) => {
                    h69
                }
            };
            let a71 = Bytes::lit(&[0x0a]);
            append_bytes(a70, a71)
        })
    } else {
        f9(v0, f25(), Bytes::lit(&[0x6f, 0x63, 0x63, 0x75, 0x70, 0x69, 0x65, 0x64]))
    }
}

pub fn f9(v0: Adt0, v1: u64, v2: Bytes) -> (Adt0, Adt8) {
    f16(v0, {
        let m72 = v1;
        if m72 == 0 {
            0u8
        } else {
            let v3 = m72 - 1;
            let m73 = v3;
            if m73 == 0 {
                1u8
            } else {
                let v4 = m73 - 1;
                let m74 = v4;
                if m74 == 0 {
                    2u8
                } else {
                    let v5 = m74 - 1;
                    let m75 = v5;
                    if m75 == 0 {
                        3u8
                    } else {
                        4u8
                    }
                }
            }
        }
    }, {
        let a76 = v2;
        let a77 = Bytes::lit(&[0x0a]);
        append_bytes(a76, a77)
    })
}

pub fn f10(v0: Adt1, v1: u64) -> Bytes {
    let m78 = v0;
    match m78 {
        Adt1::C0(v2) => {
            f26(match v2 {
                Adt2::C0(h79, _, _, _, _) => {
                    h79
                }
            }, v1)
        }
        Adt1::C1(_) => {
            Bytes::lit(&[])
        }
        Adt1::C2(_) => {
            Bytes::lit(&[])
        }
        Adt1::C3(_) => {
            Bytes::lit(&[])
        }
        Adt1::C4(_) => {
            Bytes::lit(&[])
        }
        Adt1::C5(_) => {
            Bytes::lit(&[])
        }
        Adt1::C6(_) => {
            Bytes::lit(&[])
        }
        Adt1::C7(_) => {
            Bytes::lit(&[])
        }
    }
}

pub fn f11(v0: Bytes) -> Str {
    let m81 = {
        let a80 = v0;
        utf8_decode(a80)
    };
    match m81 {
        None => {
            Str::lit("")
        }
        Some(v1) => {
            v1
        }
    }
}

pub fn f12(v0: Bytes) -> R<bool> {
    let a83 = {
        let a82 = v0.clone();
        length_bytes(a82)
    };
    let a84 = 71u64;
    if nat_eq(a83, a84) {
        if f27(v0.clone(), f28()) {
            let m85 = f29(f23(v0))?;
            match m85 {
                None => {
                    Ok(false)
                }
                Some(v1) => {
                    let a87 = {
                        let a86 = v1;
                        length_bytes(a86)
                    };
                    let a88 = 32u64;
                    Ok(nat_eq(a87, a88))
                }
            }
        } else {
            Ok(false)
        }
    } else {
        Ok(false)
    }
}

pub fn f13() -> u64 {
    3u64
}

pub fn f14(v0: Str, v1: Bytes) -> Str {
    f22(v0, f11(f23(v1)))
}

pub fn f15(v0: Adt1) -> Result<Bytes, Adt3> {
    let m89 = v0;
    match m89 {
        Adt1::C0(_) => {
            Err::<Bytes, Adt3>(Adt3::C0(Adt4::C3, Bytes::lit(&[])))
        }
        Adt1::C1(v2) => {
            v2
        }
        Adt1::C2(_) => {
            Err::<Bytes, Adt3>(Adt3::C0(Adt4::C3, Bytes::lit(&[])))
        }
        Adt1::C3(_) => {
            Err::<Bytes, Adt3>(Adt3::C0(Adt4::C3, Bytes::lit(&[])))
        }
        Adt1::C4(_) => {
            Err::<Bytes, Adt3>(Adt3::C0(Adt4::C3, Bytes::lit(&[])))
        }
        Adt1::C5(_) => {
            Err::<Bytes, Adt3>(Adt3::C0(Adt4::C3, Bytes::lit(&[])))
        }
        Adt1::C6(_) => {
            Err::<Bytes, Adt3>(Adt3::C0(Adt4::C3, Bytes::lit(&[])))
        }
        Adt1::C7(_) => {
            Err::<Bytes, Adt3>(Adt3::C0(Adt4::C3, Bytes::lit(&[])))
        }
    }
}

pub fn f16(v0: Adt0, v1: u8, v2: Bytes) -> (Adt0, Adt8) {
    (v0, Adt8::C13(v1, v2, Bytes::lit(&[])))
}

pub fn f17(v0: Bytes) -> R<Bytes> {
    f30(v0)
}

pub fn f18() -> u64 {
    1u64
}

pub fn f19(v0: Bytes, v1: Bytes) -> R<bool> {
    if f12(v0.clone())? {
        let a90 = f17(v1)?;
        let a91 = v0;
        Ok(equal(a90, a91))
    } else {
        Ok(false)
    }
}

pub fn f20() -> u64 {
    2u64
}

pub fn f21(v0: Adt1) -> bool {
    let m92 = f15(v0);
    match m92 {
        Ok(_) => {
            false
        }
        Err(v2) => {
            let m94 = match v2 {
                Adt3::C0(h93, _) => {
                    h93
                }
            };
            match m94 {
                Adt4::C0 => {
                    true
                }
                Adt4::C1 => {
                    false
                }
                Adt4::C2 => {
                    false
                }
                Adt4::C3 => {
                    false
                }
            }
        }
    }
}

pub fn f22(v0: Str, v1: Str) -> Str {
    let a95 = List::cons(v0, List::cons(Str::lit("/"), List::cons(v1, List::<Str>::nil())));
    let a96 = Str::lit("");
    join(a95, a96)
}

pub fn f23(v0: Bytes) -> Bytes {
    f31(v0.clone(), 7u64, {
        let a98 = {
            let a97 = v0;
            length_bytes(a97)
        };
        let a99 = 7u64;
        nat_sub(a98, a99)
    })
}

pub fn f24(v0: Adt1) -> bool {
    let m100 = v0;
    match m100 {
        Adt1::C0(_) => {
            false
        }
        Adt1::C1(_) => {
            false
        }
        Adt1::C2(v3) => {
            let m101 = v3;
            match m101 {
                Ok(_) => {
                    true
                }
                Err(_) => {
                    false
                }
            }
        }
        Adt1::C3(_) => {
            false
        }
        Adt1::C4(_) => {
            false
        }
        Adt1::C5(_) => {
            false
        }
        Adt1::C6(_) => {
            false
        }
        Adt1::C7(_) => {
            false
        }
    }
}

pub fn f25() -> u64 {
    4u64
}

pub fn f26(p108: List<Bytes>, p109: u64) -> Bytes {
    let m107 = (p108, p109);
    {
        let mut m107 = m107;
        loop {
            let step = {
                let (v0, v1) = m107;
                let m102 = v0;
                match m102.uncons() {
                    None => {
                        Err::<(List<Bytes>, u64), Bytes>(Bytes::lit(&[]))
                    }
                    Some((v2, v3)) => {
                        let a103 = v1;
                        let a104 = 0u64;
                        if nat_eq(a103, a104) {
                            Err::<(List<Bytes>, u64), Bytes>(v2)
                        } else {
                            Ok::<(List<Bytes>, u64), Bytes>((v3, {
                                let a105 = v1;
                                let a106 = 1u64;
                                nat_sub(a105, a106)
                            }))
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m107 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f27(v0: Bytes, v1: Bytes) -> bool {
    let m114 = {
        let a111 = v0;
        let a112 = 0u64;
        let a113 = {
            let a110 = v1.clone();
            length_bytes(a110)
        };
        slice_bytes(a111, a112, a113)
    };
    match m114 {
        None => {
            false
        }
        Some(v2) => {
            let a115 = v2;
            let a116 = v1;
            equal(a115, a116)
        }
    }
}

pub fn f28() -> Bytes {
    let a117 = Str::lit("blake3:");
    utf8_encode(a117)
}

pub fn f29(v0: Bytes) -> R<Option<Bytes>> {
    let v1: u64 = {
        let a118 = v0.clone();
        length_bytes(a118)
    };
    let a122 = {
        let a119 = v1;
        let a120 = 2u64;
        let a121 = 0u64;
        nat_rem(a119, a120, a121)
    };
    let a123 = 0u64;
    if nat_eq(a122, a123) {
        let (_, h124) = {
            let (h125, _) = f32(Fn0::F33(v0), v1, (0u64, Some(Bytes::lit(&[]))))?;
            h125
        };
        Ok(h124)
    } else {
        Ok(None::<Bytes>)
    }
}

pub fn f30(v0: Bytes) -> R<Bytes> {
    let a127 = {
        let a126 = Str::lit("blake3:");
        utf8_encode(a126)
    };
    let a128 = f34(v0)?;
    Ok(append_bytes(a127, a128))
}

pub fn f31(v0: Bytes, v1: u64, v2: u64) -> Bytes {
    let m132 = {
        let a129 = v0;
        let a130 = v1;
        let a131 = v2;
        slice_bytes(a129, a130, a131)
    };
    match m132 {
        None => {
            Bytes::lit(&[])
        }
        Some(v3) => {
            v3
        }
    }
}

pub fn f32(v0: Fn0, p137: u64, p138: (u64, Option<Bytes>)) -> R<((u64, Option<Bytes>), bool)> {
    let m136 = (p137, p138);
    {
        let mut m136 = m136;
        loop {
            let step = {
                let (v1, v2) = m136;
                let m133 = v1;
                if m133 == 0 {
                    Err::<(u64, (u64, Option<Bytes>)), R<((u64, Option<Bytes>), bool)>>(Ok((v2, false)))
                } else {
                    let v3 = m133 - 1;
                    let m135 = {
                        let c134: Fn0 = v0.clone();
                        c134.apply(v2.clone())?
                    };
                    match m135 {
                        None => {
                            Err::<(u64, (u64, Option<Bytes>)), R<((u64, Option<Bytes>), bool)>>(Ok((v2, true)))
                        }
                        Some(v4) => {
                            Ok::<(u64, (u64, Option<Bytes>)), R<((u64, Option<Bytes>), bool)>>((v3, v4))
                        }
                    }
                }
            };
            match step {
                Ok(next) => { m136 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f33(v0: Bytes, v1: (u64, Option<Bytes>)) -> R<Option<(u64, Option<Bytes>)>> {
    f35(v0, v1)
}

pub fn f34(v0: Bytes) -> R<Bytes> {
    let v1: Adt10 = f36(v0)?;
    let a159 = f37(match v1.clone() {
        Adt10::C0(h139, _, _, _, _, _, _, _) => {
            h139
        }
    });
    let a160 = {
        let a157 = f37(match v1.clone() {
            Adt10::C0(_, h140, _, _, _, _, _, _) => {
                h140
            }
        });
        let a158 = {
            let a155 = f37(match v1.clone() {
                Adt10::C0(_, _, h141, _, _, _, _, _) => {
                    h141
                }
            });
            let a156 = {
                let a153 = f37(match v1.clone() {
                    Adt10::C0(_, _, _, h142, _, _, _, _) => {
                        h142
                    }
                });
                let a154 = {
                    let a151 = f37(match v1.clone() {
                        Adt10::C0(_, _, _, _, h143, _, _, _) => {
                            h143
                        }
                    });
                    let a152 = {
                        let a149 = f37(match v1.clone() {
                            Adt10::C0(_, _, _, _, _, h144, _, _) => {
                                h144
                            }
                        });
                        let a150 = {
                            let a147 = f37(match v1.clone() {
                                Adt10::C0(_, _, _, _, _, _, h145, _) => {
                                    h145
                                }
                            });
                            let a148 = f37(match v1 {
                                Adt10::C0(_, _, _, _, _, _, _, h146) => {
                                    h146
                                }
                            });
                            append_bytes(a147, a148)
                        };
                        append_bytes(a149, a150)
                    };
                    append_bytes(a151, a152)
                };
                append_bytes(a153, a154)
            };
            append_bytes(a155, a156)
        };
        append_bytes(a157, a158)
    };
    Ok(append_bytes(a159, a160))
}

pub fn f35(v0: Bytes, v1: (u64, Option<Bytes>)) -> R<Option<(u64, Option<Bytes>)>> {
    let v2: u64 = {
        let (h161, _) = v1;
        h161
    };
    let m163 = {
        let (_, h162) = v1;
        h162
    };
    match m163 {
        None => {
            Ok(None::<(u64, Option<Bytes>)>)
        }
        Some(v3) => {
            let m166 = {
                let a164 = v0.clone();
                let a165 = v2;
                index_bytes(a164, a165)
            };
            match m166 {
                None => {
                    Ok(None::<(u64, Option<Bytes>)>)
                }
                Some(v4) => {
                    let m171 = {
                        let a169 = v0;
                        let a170 = {
                            let a167 = v2;
                            let a168 = 1u64;
                            nat_add(a167, a168)?
                        };
                        index_bytes(a169, a170)
                    };
                    match m171 {
                        None => {
                            Ok(Some((v2, None::<Bytes>)))
                        }
                        Some(v5) => {
                            if if f38(v4)? {
                                f38(v5)?
                            } else {
                                false
                            } {
                                Ok(Some(({
                                    let a172 = v2;
                                    let a173 = 2u64;
                                    nat_add(a172, a173)?
                                }, Some({
                                    let a178 = v3;
                                    let a179 = f39(f40(), {
                                        let a176 = {
                                            let a174 = f41(v4)?;
                                            let a175 = 16u64;
                                            nat_mul(a174, a175)?
                                        };
                                        let a177 = f41(v5)?;
                                        nat_add(a176, a177)?
                                    });
                                    append_bytes(a178, a179)
                                }))))
                            } else {
                                Ok(Some((v2, None::<Bytes>)))
                            }
                        }
                    }
                }
            }
        }
    }
}

pub fn f36(v0: Bytes) -> R<Adt10> {
    let v1: u64 = {
        let a180 = v0.clone();
        length_bytes(a180)
    };
    let v2: u64 = {
        let a181 = v1;
        let a182 = 0u64;
        if nat_eq(a181, a182) {
            1u64
        } else {
            let a185 = {
                let a183 = v1;
                let a184 = 1023u64;
                nat_add(a183, a184)?
            };
            let a186 = 1024u64;
            let a187 = 0u64;
            nat_quot(a185, a186, a187)
        }
    };
    let v3: u64 = {
        let a188 = v2;
        let a189 = 1u64;
        nat_sub(a188, a189)
    };
    let m191 = {
        let (_, h190) = f42(v0.clone(), v1, v3)?;
        h190
    };
    match m191.uncons() {
        None => {
            f43(v0, v1, v3, true)
        }
        Some((v4, v5)) => {
            let (_, h192) = f44(Fn1::F45, 64u64, (List::cons(v4, v5), f43(v0, v1, v3, false)?));
            Ok(h192)
        }
    }
}

pub fn f37(v0: u32) -> Bytes {
    let a205 = {
        let a193 = f46(v0, 4u32);
        let a194 = f46(v0, 0u32);
        append_bytes(a193, a194)
    };
    let a206 = {
        let a203 = {
            let a195 = f46(v0, 12u32);
            let a196 = f46(v0, 8u32);
            append_bytes(a195, a196)
        };
        let a204 = {
            let a201 = {
                let a197 = f46(v0, 20u32);
                let a198 = f46(v0, 16u32);
                append_bytes(a197, a198)
            };
            let a202 = {
                let a199 = f46(v0, 28u32);
                let a200 = f46(v0, 24u32);
                append_bytes(a199, a200)
            };
            append_bytes(a201, a202)
        };
        append_bytes(a203, a204)
    };
    append_bytes(a205, a206)
}

pub fn f38(v0: u8) -> R<bool> {
    let v2: u64 = {
        let v1: u8 = v0;
        let a251 = {
            let a227 = {
                let a215 = {
                    let a209 = {
                        let a207 = v1;
                        let a208 = 128u8;
                        fixed_u8::bit_and(a207, a208)
                    };
                    let a210 = 128u8;
                    if equal(a209, a210) {
                        128u64
                    } else {
                        0u64
                    }
                };
                let a216 = {
                    let a213 = {
                        let a211 = v1;
                        let a212 = 64u8;
                        fixed_u8::bit_and(a211, a212)
                    };
                    let a214 = 64u8;
                    if equal(a213, a214) {
                        64u64
                    } else {
                        0u64
                    }
                };
                nat_add(a215, a216)?
            };
            let a228 = {
                let a225 = {
                    let a219 = {
                        let a217 = v1;
                        let a218 = 32u8;
                        fixed_u8::bit_and(a217, a218)
                    };
                    let a220 = 32u8;
                    if equal(a219, a220) {
                        32u64
                    } else {
                        0u64
                    }
                };
                let a226 = {
                    let a223 = {
                        let a221 = v1;
                        let a222 = 16u8;
                        fixed_u8::bit_and(a221, a222)
                    };
                    let a224 = 16u8;
                    if equal(a223, a224) {
                        16u64
                    } else {
                        0u64
                    }
                };
                nat_add(a225, a226)?
            };
            nat_add(a227, a228)?
        };
        let a252 = {
            let a249 = {
                let a237 = {
                    let a231 = {
                        let a229 = v1;
                        let a230 = 8u8;
                        fixed_u8::bit_and(a229, a230)
                    };
                    let a232 = 8u8;
                    if equal(a231, a232) {
                        8u64
                    } else {
                        0u64
                    }
                };
                let a238 = {
                    let a235 = {
                        let a233 = v1;
                        let a234 = 4u8;
                        fixed_u8::bit_and(a233, a234)
                    };
                    let a236 = 4u8;
                    if equal(a235, a236) {
                        4u64
                    } else {
                        0u64
                    }
                };
                nat_add(a237, a238)?
            };
            let a250 = {
                let a247 = {
                    let a241 = {
                        let a239 = v1;
                        let a240 = 2u8;
                        fixed_u8::bit_and(a239, a240)
                    };
                    let a242 = 2u8;
                    if equal(a241, a242) {
                        2u64
                    } else {
                        0u64
                    }
                };
                let a248 = {
                    let a245 = {
                        let a243 = v1;
                        let a244 = 1u8;
                        fixed_u8::bit_and(a243, a244)
                    };
                    let a246 = 1u8;
                    if equal(a245, a246) {
                        1u64
                    } else {
                        0u64
                    }
                };
                nat_add(a247, a248)?
            };
            nat_add(a249, a250)?
        };
        nat_add(a251, a252)?
    };
    let a253 = 48u64;
    let a254 = v2;
    if if nat_le(a253, a254) {
        let a255 = v2;
        let a256 = 57u64;
        nat_le(a255, a256)
    } else {
        false
    } {
        Ok(true)
    } else {
        let a257 = 97u64;
        let a258 = v2;
        if nat_le(a257, a258) {
            let a259 = v2;
            let a260 = 102u64;
            Ok(nat_le(a259, a260))
        } else {
            Ok(false)
        }
    }
}

pub fn f39(v0: Bytes, v1: u64) -> Bytes {
    let m264 = {
        let a261 = v0;
        let a262 = v1;
        let a263 = 1u64;
        slice_bytes(a261, a262, a263)
    };
    match m264 {
        None => {
            Bytes::lit(&[])
        }
        Some(v2) => {
            v2
        }
    }
}

pub fn f40() -> Bytes {
    Bytes::lit(&[0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x4b, 0x4c, 0x4d, 0x4e, 0x4f, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x5b, 0x5c, 0x5d, 0x5e, 0x5f, 0x60, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x6f, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x7b, 0x7c, 0x7d, 0x7e, 0x7f, 0x80, 0x81, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x8b, 0x8c, 0x8d, 0x8e, 0x8f, 0x90, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0x9b, 0x9c, 0x9d, 0x9e, 0x9f, 0xa0, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xab, 0xac, 0xad, 0xae, 0xaf, 0xb0, 0xb1, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xbb, 0xbc, 0xbd, 0xbe, 0xbf, 0xc0, 0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb, 0xcc, 0xcd, 0xce, 0xcf, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xdb, 0xdc, 0xdd, 0xde, 0xdf, 0xe0, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xeb, 0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff])
}

pub fn f41(v0: u8) -> R<u64> {
    let v2: u64 = {
        let v1: u8 = v0;
        let a309 = {
            let a285 = {
                let a273 = {
                    let a267 = {
                        let a265 = v1;
                        let a266 = 128u8;
                        fixed_u8::bit_and(a265, a266)
                    };
                    let a268 = 128u8;
                    if equal(a267, a268) {
                        128u64
                    } else {
                        0u64
                    }
                };
                let a274 = {
                    let a271 = {
                        let a269 = v1;
                        let a270 = 64u8;
                        fixed_u8::bit_and(a269, a270)
                    };
                    let a272 = 64u8;
                    if equal(a271, a272) {
                        64u64
                    } else {
                        0u64
                    }
                };
                nat_add(a273, a274)?
            };
            let a286 = {
                let a283 = {
                    let a277 = {
                        let a275 = v1;
                        let a276 = 32u8;
                        fixed_u8::bit_and(a275, a276)
                    };
                    let a278 = 32u8;
                    if equal(a277, a278) {
                        32u64
                    } else {
                        0u64
                    }
                };
                let a284 = {
                    let a281 = {
                        let a279 = v1;
                        let a280 = 16u8;
                        fixed_u8::bit_and(a279, a280)
                    };
                    let a282 = 16u8;
                    if equal(a281, a282) {
                        16u64
                    } else {
                        0u64
                    }
                };
                nat_add(a283, a284)?
            };
            nat_add(a285, a286)?
        };
        let a310 = {
            let a307 = {
                let a295 = {
                    let a289 = {
                        let a287 = v1;
                        let a288 = 8u8;
                        fixed_u8::bit_and(a287, a288)
                    };
                    let a290 = 8u8;
                    if equal(a289, a290) {
                        8u64
                    } else {
                        0u64
                    }
                };
                let a296 = {
                    let a293 = {
                        let a291 = v1;
                        let a292 = 4u8;
                        fixed_u8::bit_and(a291, a292)
                    };
                    let a294 = 4u8;
                    if equal(a293, a294) {
                        4u64
                    } else {
                        0u64
                    }
                };
                nat_add(a295, a296)?
            };
            let a308 = {
                let a305 = {
                    let a299 = {
                        let a297 = v1;
                        let a298 = 2u8;
                        fixed_u8::bit_and(a297, a298)
                    };
                    let a300 = 2u8;
                    if equal(a299, a300) {
                        2u64
                    } else {
                        0u64
                    }
                };
                let a306 = {
                    let a303 = {
                        let a301 = v1;
                        let a302 = 1u8;
                        fixed_u8::bit_and(a301, a302)
                    };
                    let a304 = 1u8;
                    if equal(a303, a304) {
                        1u64
                    } else {
                        0u64
                    }
                };
                nat_add(a305, a306)?
            };
            nat_add(a307, a308)?
        };
        nat_add(a309, a310)?
    };
    let a311 = v2;
    let a312 = 57u64;
    if nat_le(a311, a312) {
        let a313 = v2;
        let a314 = 48u64;
        Ok(nat_sub(a313, a314))
    } else {
        let a315 = v2;
        let a316 = 87u64;
        Ok(nat_sub(a315, a316))
    }
}

pub fn f42(v0: Bytes, v1: u64, v2: u64) -> R<(u64, List<Adt10>)> {
    f47(Fn2::F48(v0, v1), v2, (0u64, List::<Adt10>::nil()))
}

pub fn f43(v0: Bytes, v1: u64, v2: u64, v3: bool) -> R<Adt10> {
    let v4: u64 = {
        let a317 = 1024u64;
        let a318 = v2;
        nat_mul(a317, a318)?
    };
    let v5: u64 = f49(v1, v4);
    let v6: u64 = f50(v5)?;
    let v7: u64 = {
        let a319 = v6;
        let a320 = 1u64;
        nat_sub(a319, a320)
    };
    Ok(f51(f52(v0.clone(), v4, v2, v7)?, f53(v0, {
        let a323 = v4;
        let a324 = {
            let a321 = 64u64;
            let a322 = v7;
            nat_mul(a321, a322)?
        };
        nat_add(a323, a324)?
    })?, v2, f54({
        let a327 = v5;
        let a328 = {
            let a325 = 64u64;
            let a326 = v7;
            nat_mul(a325, a326)?
        };
        nat_sub(a327, a328)
    }), {
        let a331 = {
            let a329 = v7;
            let a330 = 0u64;
            if nat_eq(a329, a330) {
                3u32
            } else {
                2u32
            }
        };
        let a332 = if v3 {
            8u32
        } else {
            0u32
        };
        fixed_u32::bit_or(a331, a332)
    }))
}

pub fn f44(v0: Fn1, p336: u64, p337: (List<Adt10>, Adt10)) -> (List<Adt10>, Adt10) {
    let m335 = (p336, p337);
    {
        let mut m335 = m335;
        loop {
            let step = {
                let (v1, v2) = m335;
                let m333 = v1;
                if m333 == 0 {
                    Err::<(u64, (List<Adt10>, Adt10)), (List<Adt10>, Adt10)>(v2)
                } else {
                    let v3 = m333 - 1;
                    Ok::<(u64, (List<Adt10>, Adt10)), (List<Adt10>, Adt10)>((v3, {
                        let c334: Fn1 = v0.clone();
                        c334.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m335 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f45(v0: (List<Adt10>, Adt10)) -> (List<Adt10>, Adt10) {
    f55(v0)
}

pub fn f46(v0: u32, v1: u32) -> Bytes {
    f56(f57(v0, v1))
}

pub fn f47(v0: Fn2, p341: u64, p342: (u64, List<Adt10>)) -> R<(u64, List<Adt10>)> {
    let m340 = (p341, p342);
    {
        let mut m340 = m340;
        loop {
            let step = {
                let (v1, v2) = m340;
                let m338 = v1;
                if m338 == 0 {
                    Err::<(u64, (u64, List<Adt10>)), R<(u64, List<Adt10>)>>(Ok(v2))
                } else {
                    let v3 = m338 - 1;
                    Ok::<(u64, (u64, List<Adt10>)), R<(u64, List<Adt10>)>>((v3, {
                        let c339: Fn2 = v0.clone();
                        c339.apply(v2)?
                    }))
                }
            };
            match step {
                Ok(next) => { m340 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f48(v0: Bytes, v1: u64, v2: (u64, List<Adt10>)) -> R<(u64, List<Adt10>)> {
    f58(v2.clone(), f43(v0, v1, {
        let (h343, _) = v2;
        h343
    }, false)?)
}

pub fn f49(v0: u64, v1: u64) -> u64 {
    let a346 = 1024u64;
    let a347 = {
        let a344 = v0;
        let a345 = v1;
        nat_sub(a344, a345)
    };
    if nat_lt(a346, a347) {
        1024u64
    } else {
        let a348 = v0;
        let a349 = v1;
        nat_sub(a348, a349)
    }
}

pub fn f50(v0: u64) -> R<u64> {
    let a350 = v0;
    let a351 = 0u64;
    if nat_eq(a350, a351) {
        Ok(1u64)
    } else {
        let a354 = {
            let a352 = v0;
            let a353 = 63u64;
            nat_add(a352, a353)?
        };
        let a355 = 64u64;
        let a356 = 0u64;
        Ok(nat_quot(a354, a355, a356))
    }
}

pub fn f51(v0: Adt10, v1: Adt11, v2: u64, v3: u32, v4: u32) -> Adt10 {
    let v5: Adt12 = {
        let (h357, _) = f59(Fn3::F60, 7u64, (Adt12::C0(match v0.clone() {
            Adt10::C0(h358, _, _, _, _, _, _, _) => {
                h358
            }
        }, match v0.clone() {
            Adt10::C0(_, h359, _, _, _, _, _, _) => {
                h359
            }
        }, match v0.clone() {
            Adt10::C0(_, _, h360, _, _, _, _, _) => {
                h360
            }
        }, match v0.clone() {
            Adt10::C0(_, _, _, h361, _, _, _, _) => {
                h361
            }
        }, match v0.clone() {
            Adt10::C0(_, _, _, _, h362, _, _, _) => {
                h362
            }
        }, match v0.clone() {
            Adt10::C0(_, _, _, _, _, h363, _, _) => {
                h363
            }
        }, match v0.clone() {
            Adt10::C0(_, _, _, _, _, _, h364, _) => {
                h364
            }
        }, match v0 {
            Adt10::C0(_, _, _, _, _, _, _, h365) => {
                h365
            }
        }, 1779033703u32, 3144134277u32, 1013904242u32, 2773480762u32, f54({
            let a366 = v2;
            let a367 = 4294967296u64;
            let a368 = 0u64;
            nat_rem(a366, a367, a368)
        }), f54({
            let a369 = v2;
            let a370 = 4294967296u64;
            let a371 = 0u64;
            nat_quot(a369, a370, a371)
        }), v3, v4), v1));
        h357
    };
    Adt10::C0({
        let a374 = match v5.clone() {
            Adt12::C0(h372, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h372
            }
        };
        let a375 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, _, h373, _, _, _, _, _, _, _) => {
                h373
            }
        };
        fixed_u32::bit_xor(a374, a375)
    }, {
        let a378 = match v5.clone() {
            Adt12::C0(_, h376, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h376
            }
        };
        let a379 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, _, _, h377, _, _, _, _, _, _) => {
                h377
            }
        };
        fixed_u32::bit_xor(a378, a379)
    }, {
        let a382 = match v5.clone() {
            Adt12::C0(_, _, h380, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h380
            }
        };
        let a383 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, _, _, _, h381, _, _, _, _, _) => {
                h381
            }
        };
        fixed_u32::bit_xor(a382, a383)
    }, {
        let a386 = match v5.clone() {
            Adt12::C0(_, _, _, h384, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h384
            }
        };
        let a387 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, h385, _, _, _, _) => {
                h385
            }
        };
        fixed_u32::bit_xor(a386, a387)
    }, {
        let a390 = match v5.clone() {
            Adt12::C0(_, _, _, _, h388, _, _, _, _, _, _, _, _, _, _, _) => {
                h388
            }
        };
        let a391 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, h389, _, _, _) => {
                h389
            }
        };
        fixed_u32::bit_xor(a390, a391)
    }, {
        let a394 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, h392, _, _, _, _, _, _, _, _, _, _) => {
                h392
            }
        };
        let a395 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h393, _, _) => {
                h393
            }
        };
        fixed_u32::bit_xor(a394, a395)
    }, {
        let a398 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, h396, _, _, _, _, _, _, _, _, _) => {
                h396
            }
        };
        let a399 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h397, _) => {
                h397
            }
        };
        fixed_u32::bit_xor(a398, a399)
    }, {
        let a402 = match v5.clone() {
            Adt12::C0(_, _, _, _, _, _, _, h400, _, _, _, _, _, _, _, _) => {
                h400
            }
        };
        let a403 = match v5 {
            Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h401) => {
                h401
            }
        };
        fixed_u32::bit_xor(a402, a403)
    })
}

pub fn f52(v0: Bytes, v1: u64, v2: u64, v3: u64) -> R<Adt10> {
    let (_, h404) = f61(Fn4::F62(v2, v0, v1), v3, (0u64, f63()))?;
    Ok(h404)
}

pub fn f53(v0: Bytes, v1: u64) -> R<Adt11> {
    Ok(Adt11::C0(f64(v0.clone(), {
        let a405 = v1;
        let a406 = 0u64;
        nat_add(a405, a406)?
    })?, f64(v0.clone(), {
        let a407 = v1;
        let a408 = 4u64;
        nat_add(a407, a408)?
    })?, f64(v0.clone(), {
        let a409 = v1;
        let a410 = 8u64;
        nat_add(a409, a410)?
    })?, f64(v0.clone(), {
        let a411 = v1;
        let a412 = 12u64;
        nat_add(a411, a412)?
    })?, f64(v0.clone(), {
        let a413 = v1;
        let a414 = 16u64;
        nat_add(a413, a414)?
    })?, f64(v0.clone(), {
        let a415 = v1;
        let a416 = 20u64;
        nat_add(a415, a416)?
    })?, f64(v0.clone(), {
        let a417 = v1;
        let a418 = 24u64;
        nat_add(a417, a418)?
    })?, f64(v0.clone(), {
        let a419 = v1;
        let a420 = 28u64;
        nat_add(a419, a420)?
    })?, f64(v0.clone(), {
        let a421 = v1;
        let a422 = 32u64;
        nat_add(a421, a422)?
    })?, f64(v0.clone(), {
        let a423 = v1;
        let a424 = 36u64;
        nat_add(a423, a424)?
    })?, f64(v0.clone(), {
        let a425 = v1;
        let a426 = 40u64;
        nat_add(a425, a426)?
    })?, f64(v0.clone(), {
        let a427 = v1;
        let a428 = 44u64;
        nat_add(a427, a428)?
    })?, f64(v0.clone(), {
        let a429 = v1;
        let a430 = 48u64;
        nat_add(a429, a430)?
    })?, f64(v0.clone(), {
        let a431 = v1;
        let a432 = 52u64;
        nat_add(a431, a432)?
    })?, f64(v0.clone(), {
        let a433 = v1;
        let a434 = 56u64;
        nat_add(a433, a434)?
    })?, f64(v0, {
        let a435 = v1;
        let a436 = 60u64;
        nat_add(a435, a436)?
    })?))
}

pub fn f54(v0: u64) -> u32 {
    let (_, h437) = {
        let (_, h438) = f65(Fn5::F66, 32u64, (v0, (1u32, 0u32)));
        h438
    };
    h437
}

pub fn f55(v0: (List<Adt10>, Adt10)) -> (List<Adt10>, Adt10) {
    let m440 = {
        let (h439, _) = v0.clone();
        h439
    };
    match m440.uncons() {
        None => {
            v0
        }
        Some((v1, v2)) => {
            (v2.clone(), f67(v1, {
                let (_, h441) = v0;
                h441
            }, {
                let m442 = v2;
                match m442.uncons() {
                    None => {
                        true
                    }
                    Some((_, _)) => {
                        false
                    }
                }
            }))
        }
    }
}

pub fn f56(v0: u32) -> Bytes {
    let a445 = {
        let a443 = v0;
        let a444 = 8u32;
        fixed_u32::bit_and(a443, a444)
    };
    let a446 = 0u32;
    if equal(a445, a446) {
        let a449 = {
            let a447 = v0;
            let a448 = 4u32;
            fixed_u32::bit_and(a447, a448)
        };
        let a450 = 0u32;
        if equal(a449, a450) {
            let a453 = {
                let a451 = v0;
                let a452 = 2u32;
                fixed_u32::bit_and(a451, a452)
            };
            let a454 = 0u32;
            if equal(a453, a454) {
                let a457 = {
                    let a455 = v0;
                    let a456 = 1u32;
                    fixed_u32::bit_and(a455, a456)
                };
                let a458 = 0u32;
                if equal(a457, a458) {
                    Bytes::lit(&[0x30])
                } else {
                    Bytes::lit(&[0x31])
                }
            } else {
                let a461 = {
                    let a459 = v0;
                    let a460 = 1u32;
                    fixed_u32::bit_and(a459, a460)
                };
                let a462 = 0u32;
                if equal(a461, a462) {
                    Bytes::lit(&[0x32])
                } else {
                    Bytes::lit(&[0x33])
                }
            }
        } else {
            let a465 = {
                let a463 = v0;
                let a464 = 2u32;
                fixed_u32::bit_and(a463, a464)
            };
            let a466 = 0u32;
            if equal(a465, a466) {
                let a469 = {
                    let a467 = v0;
                    let a468 = 1u32;
                    fixed_u32::bit_and(a467, a468)
                };
                let a470 = 0u32;
                if equal(a469, a470) {
                    Bytes::lit(&[0x34])
                } else {
                    Bytes::lit(&[0x35])
                }
            } else {
                let a473 = {
                    let a471 = v0;
                    let a472 = 1u32;
                    fixed_u32::bit_and(a471, a472)
                };
                let a474 = 0u32;
                if equal(a473, a474) {
                    Bytes::lit(&[0x36])
                } else {
                    Bytes::lit(&[0x37])
                }
            }
        }
    } else {
        let a477 = {
            let a475 = v0;
            let a476 = 4u32;
            fixed_u32::bit_and(a475, a476)
        };
        let a478 = 0u32;
        if equal(a477, a478) {
            let a481 = {
                let a479 = v0;
                let a480 = 2u32;
                fixed_u32::bit_and(a479, a480)
            };
            let a482 = 0u32;
            if equal(a481, a482) {
                let a485 = {
                    let a483 = v0;
                    let a484 = 1u32;
                    fixed_u32::bit_and(a483, a484)
                };
                let a486 = 0u32;
                if equal(a485, a486) {
                    Bytes::lit(&[0x38])
                } else {
                    Bytes::lit(&[0x39])
                }
            } else {
                let a489 = {
                    let a487 = v0;
                    let a488 = 1u32;
                    fixed_u32::bit_and(a487, a488)
                };
                let a490 = 0u32;
                if equal(a489, a490) {
                    Bytes::lit(&[0x61])
                } else {
                    Bytes::lit(&[0x62])
                }
            }
        } else {
            let a493 = {
                let a491 = v0;
                let a492 = 2u32;
                fixed_u32::bit_and(a491, a492)
            };
            let a494 = 0u32;
            if equal(a493, a494) {
                let a497 = {
                    let a495 = v0;
                    let a496 = 1u32;
                    fixed_u32::bit_and(a495, a496)
                };
                let a498 = 0u32;
                if equal(a497, a498) {
                    Bytes::lit(&[0x63])
                } else {
                    Bytes::lit(&[0x64])
                }
            } else {
                let a501 = {
                    let a499 = v0;
                    let a500 = 1u32;
                    fixed_u32::bit_and(a499, a500)
                };
                let a502 = 0u32;
                if equal(a501, a502) {
                    Bytes::lit(&[0x65])
                } else {
                    Bytes::lit(&[0x66])
                }
            }
        }
    }
}

pub fn f57(v0: u32, v1: u32) -> u32 {
    let m505 = {
        let a503 = v0;
        let a504 = v1;
        fixed_u32::shift_right(a503, a504)
    };
    match m505 {
        None => {
            0u32
        }
        Some(v2) => {
            v2
        }
    }
}

pub fn f58(v0: (u64, List<Adt10>), v1: Adt10) -> R<(u64, List<Adt10>)> {
    let v2: Adt13 = f68(Fn6::F69, 40u64, Adt13::C0(v1, {
        let a507 = {
            let (h506, _) = v0.clone();
            h506
        };
        let a508 = 1u64;
        nat_add(a507, a508)?
    }, {
        let (_, h509) = v0;
        h509
    }));
    Ok(({
        let a511 = {
            let (h510, _) = v0;
            h510
        };
        let a512 = 1u64;
        nat_add(a511, a512)?
    }, List::cons(match v2.clone() {
        Adt13::C0(h513, _, _) => {
            h513
        }
    }, match v2 {
        Adt13::C0(_, _, h514) => {
            h514
        }
    })))
}

pub fn f59(v0: Fn3, p518: u64, p519: (Adt12, Adt11)) -> (Adt12, Adt11) {
    let m517 = (p518, p519);
    {
        let mut m517 = m517;
        loop {
            let step = {
                let (v1, v2) = m517;
                let m515 = v1;
                if m515 == 0 {
                    Err::<(u64, (Adt12, Adt11)), (Adt12, Adt11)>(v2)
                } else {
                    let v3 = m515 - 1;
                    Ok::<(u64, (Adt12, Adt11)), (Adt12, Adt11)>((v3, {
                        let c516: Fn3 = v0.clone();
                        c516.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m517 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f60(v0: (Adt12, Adt11)) -> (Adt12, Adt11) {
    f70(v0)
}

pub fn f61(v0: Fn4, p523: u64, p524: (u64, Adt10)) -> R<(u64, Adt10)> {
    let m522 = (p523, p524);
    {
        let mut m522 = m522;
        loop {
            let step = {
                let (v1, v2) = m522;
                let m520 = v1;
                if m520 == 0 {
                    Err::<(u64, (u64, Adt10)), R<(u64, Adt10)>>(Ok(v2))
                } else {
                    let v3 = m520 - 1;
                    Ok::<(u64, (u64, Adt10)), R<(u64, Adt10)>>((v3, {
                        let c521: Fn4 = v0.clone();
                        c521.apply(v2)?
                    }))
                }
            };
            match step {
                Ok(next) => { m522 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f62(v0: u64, v1: Bytes, v2: u64, v3: (u64, Adt10)) -> R<(u64, Adt10)> {
    Ok(({
        let a526 = {
            let (h525, _) = v3.clone();
            h525
        };
        let a527 = 1u64;
        nat_add(a526, a527)?
    }, f51({
        let (_, h528) = v3.clone();
        h528
    }, f53(v1, {
        let a532 = v2;
        let a533 = {
            let a530 = 64u64;
            let a531 = {
                let (h529, _) = v3.clone();
                h529
            };
            nat_mul(a530, a531)?
        };
        nat_add(a532, a533)?
    })?, v0, 64u32, {
        let a535 = {
            let (h534, _) = v3;
            h534
        };
        let a536 = 0u64;
        if nat_eq(a535, a536) {
            1u32
        } else {
            0u32
        }
    })))
}

pub fn f63() -> Adt10 {
    Adt10::C0(1779033703u32, 3144134277u32, 1013904242u32, 2773480762u32, 1359893119u32, 2600822924u32, 528734635u32, 1541459225u32)
}

pub fn f64(v0: Bytes, v1: u64) -> R<u32> {
    let a547 = f71(v0.clone(), v1);
    let a548 = {
        let a545 = f72(f71(v0.clone(), {
            let a537 = v1;
            let a538 = 1u64;
            nat_add(a537, a538)?
        }), 8u32);
        let a546 = {
            let a543 = f72(f71(v0.clone(), {
                let a539 = v1;
                let a540 = 2u64;
                nat_add(a539, a540)?
            }), 16u32);
            let a544 = f72(f71(v0, {
                let a541 = v1;
                let a542 = 3u64;
                nat_add(a541, a542)?
            }), 24u32);
            fixed_u32::bit_or(a543, a544)
        };
        fixed_u32::bit_or(a545, a546)
    };
    Ok(fixed_u32::bit_or(a547, a548))
}

pub fn f65(v0: Fn5, p552: u64, p553: (u64, (u32, u32))) -> (u64, (u32, u32)) {
    let m551 = (p552, p553);
    {
        let mut m551 = m551;
        loop {
            let step = {
                let (v1, v2) = m551;
                let m549 = v1;
                if m549 == 0 {
                    Err::<(u64, (u64, (u32, u32))), (u64, (u32, u32))>(v2)
                } else {
                    let v3 = m549 - 1;
                    Ok::<(u64, (u64, (u32, u32))), (u64, (u32, u32))>((v3, {
                        let c550: Fn5 = v0.clone();
                        c550.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m551 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f66(v0: (u64, (u32, u32))) -> (u64, (u32, u32)) {
    let v1: u64 = {
        let (h554, _) = v0;
        h554
    };
    let v2: u32 = {
        let (h555, _) = {
            let (_, h556) = v0;
            h556
        };
        h555
    };
    let v3: u32 = {
        let (_, h557) = {
            let (_, h558) = v0;
            h558
        };
        h557
    };
    ({
        let a559 = v1;
        let a560 = 2u64;
        let a561 = 0u64;
        nat_quot(a559, a560, a561)
    }, (f72(v2, 1u32), {
        let a565 = {
            let a562 = v1;
            let a563 = 2u64;
            let a564 = 0u64;
            nat_rem(a562, a563, a564)
        };
        let a566 = 1u64;
        if nat_eq(a565, a566) {
            let a567 = v3;
            let a568 = v2;
            fixed_u32::bit_or(a567, a568)
        } else {
            v3
        }
    }))
}

pub fn f67(v0: Adt10, v1: Adt10, v2: bool) -> Adt10 {
    f51(f63(), f73(v0, v1), 0u64, 64u32, {
        let a569 = 4u32;
        let a570 = if v2 {
            8u32
        } else {
            0u32
        };
        fixed_u32::bit_or(a569, a570)
    })
}

pub fn f68(v0: Fn6, p574: u64, p575: Adt13) -> Adt13 {
    let m573 = (p574, p575);
    {
        let mut m573 = m573;
        loop {
            let step = {
                let (v1, v2) = m573;
                let m571 = v1;
                if m571 == 0 {
                    Err::<(u64, Adt13), Adt13>(v2)
                } else {
                    let v3 = m571 - 1;
                    Ok::<(u64, Adt13), Adt13>((v3, {
                        let c572: Fn6 = v0.clone();
                        c572.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m573 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f69(v0: Adt13) -> Adt13 {
    f74(v0)
}

pub fn f70(v0: (Adt12, Adt11)) -> (Adt12, Adt11) {
    (f75(f76({
        let (h576, _) = v0.clone();
        h576
    }, {
        let (_, h577) = v0.clone();
        h577
    }), {
        let (_, h578) = v0.clone();
        h578
    }), f77({
        let (_, h579) = v0;
        h579
    }))
}

pub fn f71(v0: Bytes, v1: u64) -> u32 {
    let m582 = {
        let a580 = v0;
        let a581 = v1;
        index_bytes(a580, a581)
    };
    match m582 {
        None => {
            0u32
        }
        Some(v2) => {
            let m584 = {
                let a583 = v2;
                fixed_u32::convert(i128::from(a583))
            };
            match m584 {
                None => {
                    0u32
                }
                Some(v3) => {
                    v3
                }
            }
        }
    }
}

pub fn f72(v0: u32, v1: u32) -> u32 {
    let m587 = {
        let a585 = v0;
        let a586 = v1;
        fixed_u32::shift_left(a585, a586)
    };
    match m587 {
        None => {
            0u32
        }
        Some(v2) => {
            v2
        }
    }
}

pub fn f73(v0: Adt10, v1: Adt10) -> Adt11 {
    Adt11::C0(match v0.clone() {
        Adt10::C0(h588, _, _, _, _, _, _, _) => {
            h588
        }
    }, match v0.clone() {
        Adt10::C0(_, h589, _, _, _, _, _, _) => {
            h589
        }
    }, match v0.clone() {
        Adt10::C0(_, _, h590, _, _, _, _, _) => {
            h590
        }
    }, match v0.clone() {
        Adt10::C0(_, _, _, h591, _, _, _, _) => {
            h591
        }
    }, match v0.clone() {
        Adt10::C0(_, _, _, _, h592, _, _, _) => {
            h592
        }
    }, match v0.clone() {
        Adt10::C0(_, _, _, _, _, h593, _, _) => {
            h593
        }
    }, match v0.clone() {
        Adt10::C0(_, _, _, _, _, _, h594, _) => {
            h594
        }
    }, match v0 {
        Adt10::C0(_, _, _, _, _, _, _, h595) => {
            h595
        }
    }, match v1.clone() {
        Adt10::C0(h596, _, _, _, _, _, _, _) => {
            h596
        }
    }, match v1.clone() {
        Adt10::C0(_, h597, _, _, _, _, _, _) => {
            h597
        }
    }, match v1.clone() {
        Adt10::C0(_, _, h598, _, _, _, _, _) => {
            h598
        }
    }, match v1.clone() {
        Adt10::C0(_, _, _, h599, _, _, _, _) => {
            h599
        }
    }, match v1.clone() {
        Adt10::C0(_, _, _, _, h600, _, _, _) => {
            h600
        }
    }, match v1.clone() {
        Adt10::C0(_, _, _, _, _, h601, _, _) => {
            h601
        }
    }, match v1.clone() {
        Adt10::C0(_, _, _, _, _, _, h602, _) => {
            h602
        }
    }, match v1 {
        Adt10::C0(_, _, _, _, _, _, _, h603) => {
            h603
        }
    })
}

pub fn f74(v0: Adt13) -> Adt13 {
    let a608 = {
        let a605 = match v0.clone() {
            Adt13::C0(_, h604, _) => {
                h604
            }
        };
        let a606 = 2u64;
        let a607 = 0u64;
        nat_rem(a605, a606, a607)
    };
    let a609 = 0u64;
    if nat_eq(a608, a609) {
        let m611 = match v0.clone() {
            Adt13::C0(_, _, h610) => {
                h610
            }
        };
        match m611.uncons() {
            None => {
                v0
            }
            Some((v1, v2)) => {
                Adt13::C0(f67(v1, match v0.clone() {
                    Adt13::C0(h612, _, _) => {
                        h612
                    }
                }, false), {
                    let a614 = match v0 {
                        Adt13::C0(_, h613, _) => {
                            h613
                        }
                    };
                    let a615 = 2u64;
                    let a616 = 0u64;
                    nat_quot(a614, a615, a616)
                }, v2)
            }
        }
    } else {
        v0
    }
}

pub fn f75(v0: Adt12, v1: Adt11) -> Adt12 {
    let v2: Adt14 = f78(match v0.clone() {
        Adt12::C0(h617, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h617
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, h618, _, _, _, _, _, _, _, _, _, _) => {
            h618
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, h619, _, _, _, _, _) => {
            h619
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h620) => {
            h620
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, h621, _, _, _, _, _, _, _) => {
            h621
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, h622, _, _, _, _, _, _) => {
            h622
        }
    });
    let v3: Adt14 = f78(match v0.clone() {
        Adt12::C0(_, h623, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h623
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, h624, _, _, _, _, _, _, _, _, _) => {
            h624
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, h625, _, _, _, _) => {
            h625
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, h626, _, _, _) => {
            h626
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, h627, _, _, _, _, _) => {
            h627
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, h628, _, _, _, _) => {
            h628
        }
    });
    let v4: Adt14 = f78(match v0.clone() {
        Adt12::C0(_, _, h629, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h629
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, h630, _, _, _, _, _, _, _, _) => {
            h630
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, h631, _, _, _, _, _, _, _) => {
            h631
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h632, _, _) => {
            h632
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, h633, _, _, _) => {
            h633
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h634, _, _) => {
            h634
        }
    });
    let v5: Adt14 = f78(match v0.clone() {
        Adt12::C0(_, _, _, h635, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h635
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, h636, _, _, _, _, _, _, _, _, _, _, _) => {
            h636
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, h637, _, _, _, _, _, _) => {
            h637
        }
    }, match v0 {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h638, _) => {
            h638
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h639, _) => {
            h639
        }
    }, match v1 {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h640) => {
            h640
        }
    });
    Adt12::C0(match v2.clone() {
        Adt14::C0(h641, _, _, _) => {
            h641
        }
    }, match v3.clone() {
        Adt14::C0(h642, _, _, _) => {
            h642
        }
    }, match v4.clone() {
        Adt14::C0(h643, _, _, _) => {
            h643
        }
    }, match v5.clone() {
        Adt14::C0(h644, _, _, _) => {
            h644
        }
    }, match v5.clone() {
        Adt14::C0(_, h645, _, _) => {
            h645
        }
    }, match v2.clone() {
        Adt14::C0(_, h646, _, _) => {
            h646
        }
    }, match v3.clone() {
        Adt14::C0(_, h647, _, _) => {
            h647
        }
    }, match v4.clone() {
        Adt14::C0(_, h648, _, _) => {
            h648
        }
    }, match v4.clone() {
        Adt14::C0(_, _, h649, _) => {
            h649
        }
    }, match v5.clone() {
        Adt14::C0(_, _, h650, _) => {
            h650
        }
    }, match v2.clone() {
        Adt14::C0(_, _, h651, _) => {
            h651
        }
    }, match v3.clone() {
        Adt14::C0(_, _, h652, _) => {
            h652
        }
    }, match v3 {
        Adt14::C0(_, _, _, h653) => {
            h653
        }
    }, match v4 {
        Adt14::C0(_, _, _, h654) => {
            h654
        }
    }, match v5 {
        Adt14::C0(_, _, _, h655) => {
            h655
        }
    }, match v2 {
        Adt14::C0(_, _, _, h656) => {
            h656
        }
    })
}

pub fn f76(v0: Adt12, v1: Adt11) -> Adt12 {
    let v2: Adt14 = f78(match v0.clone() {
        Adt12::C0(h657, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h657
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, h658, _, _, _, _, _, _, _, _, _, _, _) => {
            h658
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, h659, _, _, _, _, _, _, _) => {
            h659
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, h660, _, _, _) => {
            h660
        }
    }, match v1.clone() {
        Adt11::C0(h661, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h661
        }
    }, match v1.clone() {
        Adt11::C0(_, h662, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h662
        }
    });
    let v3: Adt14 = f78(match v0.clone() {
        Adt12::C0(_, h663, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h663
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, h664, _, _, _, _, _, _, _, _, _, _) => {
            h664
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, h665, _, _, _, _, _, _) => {
            h665
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h666, _, _) => {
            h666
        }
    }, match v1.clone() {
        Adt11::C0(_, _, h667, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h667
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, h668, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h668
        }
    });
    let v4: Adt14 = f78(match v0.clone() {
        Adt12::C0(_, _, h669, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h669
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, h670, _, _, _, _, _, _, _, _, _) => {
            h670
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, h671, _, _, _, _, _) => {
            h671
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h672, _) => {
            h672
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, h673, _, _, _, _, _, _, _, _, _, _, _) => {
            h673
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, h674, _, _, _, _, _, _, _, _, _, _) => {
            h674
        }
    });
    let v5: Adt14 = f78(match v0.clone() {
        Adt12::C0(_, _, _, h675, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h675
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, h676, _, _, _, _, _, _, _, _) => {
            h676
        }
    }, match v0.clone() {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, h677, _, _, _, _) => {
            h677
        }
    }, match v0 {
        Adt12::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h678) => {
            h678
        }
    }, match v1.clone() {
        Adt11::C0(_, _, _, _, _, _, h679, _, _, _, _, _, _, _, _, _) => {
            h679
        }
    }, match v1 {
        Adt11::C0(_, _, _, _, _, _, _, h680, _, _, _, _, _, _, _, _) => {
            h680
        }
    });
    Adt12::C0(match v2.clone() {
        Adt14::C0(h681, _, _, _) => {
            h681
        }
    }, match v3.clone() {
        Adt14::C0(h682, _, _, _) => {
            h682
        }
    }, match v4.clone() {
        Adt14::C0(h683, _, _, _) => {
            h683
        }
    }, match v5.clone() {
        Adt14::C0(h684, _, _, _) => {
            h684
        }
    }, match v2.clone() {
        Adt14::C0(_, h685, _, _) => {
            h685
        }
    }, match v3.clone() {
        Adt14::C0(_, h686, _, _) => {
            h686
        }
    }, match v4.clone() {
        Adt14::C0(_, h687, _, _) => {
            h687
        }
    }, match v5.clone() {
        Adt14::C0(_, h688, _, _) => {
            h688
        }
    }, match v2.clone() {
        Adt14::C0(_, _, h689, _) => {
            h689
        }
    }, match v3.clone() {
        Adt14::C0(_, _, h690, _) => {
            h690
        }
    }, match v4.clone() {
        Adt14::C0(_, _, h691, _) => {
            h691
        }
    }, match v5.clone() {
        Adt14::C0(_, _, h692, _) => {
            h692
        }
    }, match v2 {
        Adt14::C0(_, _, _, h693) => {
            h693
        }
    }, match v3 {
        Adt14::C0(_, _, _, h694) => {
            h694
        }
    }, match v4 {
        Adt14::C0(_, _, _, h695) => {
            h695
        }
    }, match v5 {
        Adt14::C0(_, _, _, h696) => {
            h696
        }
    })
}

pub fn f77(v0: Adt11) -> Adt11 {
    Adt11::C0(match v0.clone() {
        Adt11::C0(_, _, h697, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h697
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, h698, _, _, _, _, _, _, _, _, _) => {
            h698
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, h699, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h699
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, h700, _, _, _, _, _) => {
            h700
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, h701, _, _, _, _, _, _, _, _) => {
            h701
        }
    }, match v0.clone() {
        Adt11::C0(h702, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h702
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, h703, _, _, _, _, _, _, _, _, _, _, _) => {
            h703
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h704, _, _) => {
            h704
        }
    }, match v0.clone() {
        Adt11::C0(_, h705, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h705
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, h706, _, _, _, _) => {
            h706
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, h707, _, _, _) => {
            h707
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, h708, _, _, _, _, _, _, _, _, _, _) => {
            h708
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, h709, _, _, _, _, _, _) => {
            h709
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h710, _) => {
            h710
        }
    }, match v0.clone() {
        Adt11::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h711) => {
            h711
        }
    }, match v0 {
        Adt11::C0(_, _, _, _, _, _, _, _, h712, _, _, _, _, _, _, _) => {
            h712
        }
    })
}

pub fn f78(v0: u32, v1: u32, v2: u32, v3: u32, v4: u32, v5: u32) -> Adt14 {
    let v6: u32 = f79(f79(v0, v1), v4);
    let v7: u32 = f80({
        let a713 = v3;
        let a714 = v6;
        fixed_u32::bit_xor(a713, a714)
    }, 16u32, 16u32);
    let v8: u32 = f79(v2, v7);
    let v9: u32 = f80({
        let a715 = v1;
        let a716 = v8;
        fixed_u32::bit_xor(a715, a716)
    }, 12u32, 20u32);
    let v10: u32 = f79(f79(v6, v9), v5);
    let v11: u32 = f80({
        let a717 = v7;
        let a718 = v10;
        fixed_u32::bit_xor(a717, a718)
    }, 8u32, 24u32);
    let v12: u32 = f79(v8, v11);
    let v13: u32 = f80({
        let a719 = v9;
        let a720 = v12;
        fixed_u32::bit_xor(a719, a720)
    }, 7u32, 25u32);
    Adt14::C0(v10, v13, v12, v11)
}

pub fn f79(v0: u32, v1: u32) -> u32 {
    let m723 = {
        let a721 = f81(v0);
        let a722 = f81(v1);
        fixed_u64::checked_add(a721, a722)
    };
    match m723 {
        None => {
            0u32
        }
        Some(v2) => {
            f82(v2)
        }
    }
}

pub fn f80(v0: u32, v1: u32, v2: u32) -> u32 {
    let a724 = f57(v0, v1);
    let a725 = f72(v0, v2);
    fixed_u32::bit_or(a724, a725)
}

pub fn f81(v0: u32) -> u64 {
    let m727 = {
        let a726 = v0;
        fixed_u64::convert(i128::from(a726))
    };
    match m727 {
        None => {
            0u64
        }
        Some(v1) => {
            v1
        }
    }
}

pub fn f82(v0: u64) -> u32 {
    let m731 = {
        let a730 = {
            let a728 = v0;
            let a729 = 4294967295u64;
            fixed_u64::bit_and(a728, a729)
        };
        fixed_u32::convert(i128::from(a730))
    };
    match m731 {
        None => {
            0u32
        }
        Some(v1) => {
            v1
        }
    }
}

pub fn run(p0: Option<Adt0>, p1: Adt1) -> R<(Adt0, Adt8)> {
    f0(p0, p1)
}
