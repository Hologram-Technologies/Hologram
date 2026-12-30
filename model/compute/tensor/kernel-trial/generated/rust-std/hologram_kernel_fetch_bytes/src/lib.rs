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
    C0(u32, u32, u32, u32, u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Adt1 {
    C0(u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Adt2 {
    C0(u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Adt3 {
    C0(Adt0, u64, List<Adt0>),
}

#[derive(Clone)]
pub enum Adt4 {
    C0(u32, u32, u32, u32),
}

#[derive(Clone)]
pub enum Fn0 {
    F11(Bytes),
}

impl Fn0 {
    pub fn apply(&self, p0: (u64, Option<Bytes>)) -> R<Option<(u64, Option<Bytes>)>> {
        match self {
            Fn0::F11(k0) => f11(k0.clone(), p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn1 {
    F25,
}

impl Fn1 {
    pub fn apply(&self, p0: (List<Adt0>, Adt0)) -> (List<Adt0>, Adt0) {
        match self {
            Fn1::F25 => f25(p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn2 {
    F28(Bytes, u64),
}

impl Fn2 {
    pub fn apply(&self, p0: (u64, List<Adt0>)) -> R<(u64, List<Adt0>)> {
        match self {
            Fn2::F28(k0, k1) => f28(k0.clone(), *k1, p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn3 {
    F40,
}

impl Fn3 {
    pub fn apply(&self, p0: (Adt2, Adt1)) -> (Adt2, Adt1) {
        match self {
            Fn3::F40 => f40(p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn4 {
    F42(u64, Bytes, u64),
}

impl Fn4 {
    pub fn apply(&self, p0: (u64, Adt0)) -> R<(u64, Adt0)> {
        match self {
            Fn4::F42(k0, k1, k2) => f42(*k0, k1.clone(), *k2, p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn5 {
    F46,
}

impl Fn5 {
    pub fn apply(&self, p0: (u64, (u32, u32))) -> (u64, (u32, u32)) {
        match self {
            Fn5::F46 => f46(p0),
        }
    }
}

#[derive(Clone)]
pub enum Fn6 {
    F49,
}

impl Fn6 {
    pub fn apply(&self, p0: Adt3) -> Adt3 {
        match self {
            Fn6::F49 => f49(p0),
        }
    }
}

pub fn f0(v0: Bytes, v1: bool, v2: Bytes) -> R<u64> {
    Ok(f1(f2(f3(v0.clone())?), f2(v1), f2(f4(v0, v2)?)))
}

pub fn f1(v0: u64, v1: u64, v2: u64) -> u64 {
    let a3 = {
        let a1 = v0;
        let a2 = 1u64;
        nat_eq(a1, a2)
    };
    if bool_not(a3) {
        3u64
    } else {
        let a6 = {
            let a4 = v1;
            let a5 = 1u64;
            nat_eq(a4, a5)
        };
        if bool_not(a6) {
            1u64
        } else {
            let a7 = v2;
            let a8 = 1u64;
            if nat_eq(a7, a8) {
                0u64
            } else {
                2u64
            }
        }
    }
}

pub fn f2(v0: bool) -> u64 {
    if v0 {
        1u64
    } else {
        0u64
    }
}

pub fn f3(v0: Bytes) -> R<bool> {
    let a10 = {
        let a9 = v0.clone();
        length_bytes(a9)
    };
    let a11 = 71u64;
    if nat_eq(a10, a11) {
        if f5(v0.clone(), f6()) {
            let m12 = f7(f8(v0))?;
            match m12 {
                None => {
                    Ok(false)
                }
                Some(v1) => {
                    let a14 = {
                        let a13 = v1;
                        length_bytes(a13)
                    };
                    let a15 = 32u64;
                    Ok(nat_eq(a14, a15))
                }
            }
        } else {
            Ok(false)
        }
    } else {
        Ok(false)
    }
}

pub fn f4(v0: Bytes, v1: Bytes) -> R<bool> {
    if f3(v0.clone())? {
        let a16 = f9(v1)?;
        let a17 = v0;
        Ok(equal(a16, a17))
    } else {
        Ok(false)
    }
}

pub fn f5(v0: Bytes, v1: Bytes) -> bool {
    let m22 = {
        let a19 = v0;
        let a20 = 0u64;
        let a21 = {
            let a18 = v1.clone();
            length_bytes(a18)
        };
        slice_bytes(a19, a20, a21)
    };
    match m22 {
        None => {
            false
        }
        Some(v2) => {
            let a23 = v2;
            let a24 = v1;
            equal(a23, a24)
        }
    }
}

pub fn f6() -> Bytes {
    let a25 = Str::lit("blake3:");
    utf8_encode(a25)
}

pub fn f7(v0: Bytes) -> R<Option<Bytes>> {
    let v1: u64 = {
        let a26 = v0.clone();
        length_bytes(a26)
    };
    let a30 = {
        let a27 = v1;
        let a28 = 2u64;
        let a29 = 0u64;
        nat_rem(a27, a28, a29)
    };
    let a31 = 0u64;
    if nat_eq(a30, a31) {
        let (_, h32) = {
            let (h33, _) = f10(Fn0::F11(v0), v1, (0u64, Some(Bytes::lit(&[]))))?;
            h33
        };
        Ok(h32)
    } else {
        Ok(None::<Bytes>)
    }
}

pub fn f8(v0: Bytes) -> Bytes {
    f12(v0.clone(), 7u64, {
        let a35 = {
            let a34 = v0;
            length_bytes(a34)
        };
        let a36 = 7u64;
        nat_sub(a35, a36)
    })
}

pub fn f9(v0: Bytes) -> R<Bytes> {
    f13(v0)
}

pub fn f10(v0: Fn0, p41: u64, p42: (u64, Option<Bytes>)) -> R<((u64, Option<Bytes>), bool)> {
    let m40 = (p41, p42);
    {
        let mut m40 = m40;
        loop {
            let step = {
                let (v1, v2) = m40;
                let m37 = v1;
                if m37 == 0 {
                    Err::<(u64, (u64, Option<Bytes>)), R<((u64, Option<Bytes>), bool)>>(Ok((v2, false)))
                } else {
                    let v3 = m37 - 1;
                    let m39 = {
                        let c38: Fn0 = v0.clone();
                        c38.apply(v2.clone())?
                    };
                    match m39 {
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
                Ok(next) => { m40 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f11(v0: Bytes, v1: (u64, Option<Bytes>)) -> R<Option<(u64, Option<Bytes>)>> {
    f14(v0, v1)
}

pub fn f12(v0: Bytes, v1: u64, v2: u64) -> Bytes {
    let m46 = {
        let a43 = v0;
        let a44 = v1;
        let a45 = v2;
        slice_bytes(a43, a44, a45)
    };
    match m46 {
        None => {
            Bytes::lit(&[])
        }
        Some(v3) => {
            v3
        }
    }
}

pub fn f13(v0: Bytes) -> R<Bytes> {
    let a48 = {
        let a47 = Str::lit("blake3:");
        utf8_encode(a47)
    };
    let a49 = f15(v0)?;
    Ok(append_bytes(a48, a49))
}

pub fn f14(v0: Bytes, v1: (u64, Option<Bytes>)) -> R<Option<(u64, Option<Bytes>)>> {
    let v2: u64 = {
        let (h50, _) = v1;
        h50
    };
    let m52 = {
        let (_, h51) = v1;
        h51
    };
    match m52 {
        None => {
            Ok(None::<(u64, Option<Bytes>)>)
        }
        Some(v3) => {
            let m55 = {
                let a53 = v0.clone();
                let a54 = v2;
                index_bytes(a53, a54)
            };
            match m55 {
                None => {
                    Ok(None::<(u64, Option<Bytes>)>)
                }
                Some(v4) => {
                    let m60 = {
                        let a58 = v0;
                        let a59 = {
                            let a56 = v2;
                            let a57 = 1u64;
                            nat_add(a56, a57)?
                        };
                        index_bytes(a58, a59)
                    };
                    match m60 {
                        None => {
                            Ok(Some((v2, None::<Bytes>)))
                        }
                        Some(v5) => {
                            if if f16(v4)? {
                                f16(v5)?
                            } else {
                                false
                            } {
                                Ok(Some(({
                                    let a61 = v2;
                                    let a62 = 2u64;
                                    nat_add(a61, a62)?
                                }, Some({
                                    let a67 = v3;
                                    let a68 = f17(f18(), {
                                        let a65 = {
                                            let a63 = f19(v4)?;
                                            let a64 = 16u64;
                                            nat_mul(a63, a64)?
                                        };
                                        let a66 = f19(v5)?;
                                        nat_add(a65, a66)?
                                    });
                                    append_bytes(a67, a68)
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

pub fn f15(v0: Bytes) -> R<Bytes> {
    let v1: Adt0 = f20(v0)?;
    let a89 = f21(match v1.clone() {
        Adt0::C0(h69, _, _, _, _, _, _, _) => {
            h69
        }
    });
    let a90 = {
        let a87 = f21(match v1.clone() {
            Adt0::C0(_, h70, _, _, _, _, _, _) => {
                h70
            }
        });
        let a88 = {
            let a85 = f21(match v1.clone() {
                Adt0::C0(_, _, h71, _, _, _, _, _) => {
                    h71
                }
            });
            let a86 = {
                let a83 = f21(match v1.clone() {
                    Adt0::C0(_, _, _, h72, _, _, _, _) => {
                        h72
                    }
                });
                let a84 = {
                    let a81 = f21(match v1.clone() {
                        Adt0::C0(_, _, _, _, h73, _, _, _) => {
                            h73
                        }
                    });
                    let a82 = {
                        let a79 = f21(match v1.clone() {
                            Adt0::C0(_, _, _, _, _, h74, _, _) => {
                                h74
                            }
                        });
                        let a80 = {
                            let a77 = f21(match v1.clone() {
                                Adt0::C0(_, _, _, _, _, _, h75, _) => {
                                    h75
                                }
                            });
                            let a78 = f21(match v1 {
                                Adt0::C0(_, _, _, _, _, _, _, h76) => {
                                    h76
                                }
                            });
                            append_bytes(a77, a78)
                        };
                        append_bytes(a79, a80)
                    };
                    append_bytes(a81, a82)
                };
                append_bytes(a83, a84)
            };
            append_bytes(a85, a86)
        };
        append_bytes(a87, a88)
    };
    Ok(append_bytes(a89, a90))
}

pub fn f16(v0: u8) -> R<bool> {
    let v2: u64 = {
        let v1: u8 = v0;
        let a135 = {
            let a111 = {
                let a99 = {
                    let a93 = {
                        let a91 = v1;
                        let a92 = 128u8;
                        fixed_u8::bit_and(a91, a92)
                    };
                    let a94 = 128u8;
                    if equal(a93, a94) {
                        128u64
                    } else {
                        0u64
                    }
                };
                let a100 = {
                    let a97 = {
                        let a95 = v1;
                        let a96 = 64u8;
                        fixed_u8::bit_and(a95, a96)
                    };
                    let a98 = 64u8;
                    if equal(a97, a98) {
                        64u64
                    } else {
                        0u64
                    }
                };
                nat_add(a99, a100)?
            };
            let a112 = {
                let a109 = {
                    let a103 = {
                        let a101 = v1;
                        let a102 = 32u8;
                        fixed_u8::bit_and(a101, a102)
                    };
                    let a104 = 32u8;
                    if equal(a103, a104) {
                        32u64
                    } else {
                        0u64
                    }
                };
                let a110 = {
                    let a107 = {
                        let a105 = v1;
                        let a106 = 16u8;
                        fixed_u8::bit_and(a105, a106)
                    };
                    let a108 = 16u8;
                    if equal(a107, a108) {
                        16u64
                    } else {
                        0u64
                    }
                };
                nat_add(a109, a110)?
            };
            nat_add(a111, a112)?
        };
        let a136 = {
            let a133 = {
                let a121 = {
                    let a115 = {
                        let a113 = v1;
                        let a114 = 8u8;
                        fixed_u8::bit_and(a113, a114)
                    };
                    let a116 = 8u8;
                    if equal(a115, a116) {
                        8u64
                    } else {
                        0u64
                    }
                };
                let a122 = {
                    let a119 = {
                        let a117 = v1;
                        let a118 = 4u8;
                        fixed_u8::bit_and(a117, a118)
                    };
                    let a120 = 4u8;
                    if equal(a119, a120) {
                        4u64
                    } else {
                        0u64
                    }
                };
                nat_add(a121, a122)?
            };
            let a134 = {
                let a131 = {
                    let a125 = {
                        let a123 = v1;
                        let a124 = 2u8;
                        fixed_u8::bit_and(a123, a124)
                    };
                    let a126 = 2u8;
                    if equal(a125, a126) {
                        2u64
                    } else {
                        0u64
                    }
                };
                let a132 = {
                    let a129 = {
                        let a127 = v1;
                        let a128 = 1u8;
                        fixed_u8::bit_and(a127, a128)
                    };
                    let a130 = 1u8;
                    if equal(a129, a130) {
                        1u64
                    } else {
                        0u64
                    }
                };
                nat_add(a131, a132)?
            };
            nat_add(a133, a134)?
        };
        nat_add(a135, a136)?
    };
    let a137 = 48u64;
    let a138 = v2;
    if if nat_le(a137, a138) {
        let a139 = v2;
        let a140 = 57u64;
        nat_le(a139, a140)
    } else {
        false
    } {
        Ok(true)
    } else {
        let a141 = 97u64;
        let a142 = v2;
        if nat_le(a141, a142) {
            let a143 = v2;
            let a144 = 102u64;
            Ok(nat_le(a143, a144))
        } else {
            Ok(false)
        }
    }
}

pub fn f17(v0: Bytes, v1: u64) -> Bytes {
    let m148 = {
        let a145 = v0;
        let a146 = v1;
        let a147 = 1u64;
        slice_bytes(a145, a146, a147)
    };
    match m148 {
        None => {
            Bytes::lit(&[])
        }
        Some(v2) => {
            v2
        }
    }
}

pub fn f18() -> Bytes {
    Bytes::lit(&[0x00, 0x01, 0x02, 0x03, 0x04, 0x05, 0x06, 0x07, 0x08, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d, 0x1e, 0x1f, 0x20, 0x21, 0x22, 0x23, 0x24, 0x25, 0x26, 0x27, 0x28, 0x29, 0x2a, 0x2b, 0x2c, 0x2d, 0x2e, 0x2f, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x36, 0x37, 0x38, 0x39, 0x3a, 0x3b, 0x3c, 0x3d, 0x3e, 0x3f, 0x40, 0x41, 0x42, 0x43, 0x44, 0x45, 0x46, 0x47, 0x48, 0x49, 0x4a, 0x4b, 0x4c, 0x4d, 0x4e, 0x4f, 0x50, 0x51, 0x52, 0x53, 0x54, 0x55, 0x56, 0x57, 0x58, 0x59, 0x5a, 0x5b, 0x5c, 0x5d, 0x5e, 0x5f, 0x60, 0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0x67, 0x68, 0x69, 0x6a, 0x6b, 0x6c, 0x6d, 0x6e, 0x6f, 0x70, 0x71, 0x72, 0x73, 0x74, 0x75, 0x76, 0x77, 0x78, 0x79, 0x7a, 0x7b, 0x7c, 0x7d, 0x7e, 0x7f, 0x80, 0x81, 0x82, 0x83, 0x84, 0x85, 0x86, 0x87, 0x88, 0x89, 0x8a, 0x8b, 0x8c, 0x8d, 0x8e, 0x8f, 0x90, 0x91, 0x92, 0x93, 0x94, 0x95, 0x96, 0x97, 0x98, 0x99, 0x9a, 0x9b, 0x9c, 0x9d, 0x9e, 0x9f, 0xa0, 0xa1, 0xa2, 0xa3, 0xa4, 0xa5, 0xa6, 0xa7, 0xa8, 0xa9, 0xaa, 0xab, 0xac, 0xad, 0xae, 0xaf, 0xb0, 0xb1, 0xb2, 0xb3, 0xb4, 0xb5, 0xb6, 0xb7, 0xb8, 0xb9, 0xba, 0xbb, 0xbc, 0xbd, 0xbe, 0xbf, 0xc0, 0xc1, 0xc2, 0xc3, 0xc4, 0xc5, 0xc6, 0xc7, 0xc8, 0xc9, 0xca, 0xcb, 0xcc, 0xcd, 0xce, 0xcf, 0xd0, 0xd1, 0xd2, 0xd3, 0xd4, 0xd5, 0xd6, 0xd7, 0xd8, 0xd9, 0xda, 0xdb, 0xdc, 0xdd, 0xde, 0xdf, 0xe0, 0xe1, 0xe2, 0xe3, 0xe4, 0xe5, 0xe6, 0xe7, 0xe8, 0xe9, 0xea, 0xeb, 0xec, 0xed, 0xee, 0xef, 0xf0, 0xf1, 0xf2, 0xf3, 0xf4, 0xf5, 0xf6, 0xf7, 0xf8, 0xf9, 0xfa, 0xfb, 0xfc, 0xfd, 0xfe, 0xff])
}

pub fn f19(v0: u8) -> R<u64> {
    let v2: u64 = {
        let v1: u8 = v0;
        let a193 = {
            let a169 = {
                let a157 = {
                    let a151 = {
                        let a149 = v1;
                        let a150 = 128u8;
                        fixed_u8::bit_and(a149, a150)
                    };
                    let a152 = 128u8;
                    if equal(a151, a152) {
                        128u64
                    } else {
                        0u64
                    }
                };
                let a158 = {
                    let a155 = {
                        let a153 = v1;
                        let a154 = 64u8;
                        fixed_u8::bit_and(a153, a154)
                    };
                    let a156 = 64u8;
                    if equal(a155, a156) {
                        64u64
                    } else {
                        0u64
                    }
                };
                nat_add(a157, a158)?
            };
            let a170 = {
                let a167 = {
                    let a161 = {
                        let a159 = v1;
                        let a160 = 32u8;
                        fixed_u8::bit_and(a159, a160)
                    };
                    let a162 = 32u8;
                    if equal(a161, a162) {
                        32u64
                    } else {
                        0u64
                    }
                };
                let a168 = {
                    let a165 = {
                        let a163 = v1;
                        let a164 = 16u8;
                        fixed_u8::bit_and(a163, a164)
                    };
                    let a166 = 16u8;
                    if equal(a165, a166) {
                        16u64
                    } else {
                        0u64
                    }
                };
                nat_add(a167, a168)?
            };
            nat_add(a169, a170)?
        };
        let a194 = {
            let a191 = {
                let a179 = {
                    let a173 = {
                        let a171 = v1;
                        let a172 = 8u8;
                        fixed_u8::bit_and(a171, a172)
                    };
                    let a174 = 8u8;
                    if equal(a173, a174) {
                        8u64
                    } else {
                        0u64
                    }
                };
                let a180 = {
                    let a177 = {
                        let a175 = v1;
                        let a176 = 4u8;
                        fixed_u8::bit_and(a175, a176)
                    };
                    let a178 = 4u8;
                    if equal(a177, a178) {
                        4u64
                    } else {
                        0u64
                    }
                };
                nat_add(a179, a180)?
            };
            let a192 = {
                let a189 = {
                    let a183 = {
                        let a181 = v1;
                        let a182 = 2u8;
                        fixed_u8::bit_and(a181, a182)
                    };
                    let a184 = 2u8;
                    if equal(a183, a184) {
                        2u64
                    } else {
                        0u64
                    }
                };
                let a190 = {
                    let a187 = {
                        let a185 = v1;
                        let a186 = 1u8;
                        fixed_u8::bit_and(a185, a186)
                    };
                    let a188 = 1u8;
                    if equal(a187, a188) {
                        1u64
                    } else {
                        0u64
                    }
                };
                nat_add(a189, a190)?
            };
            nat_add(a191, a192)?
        };
        nat_add(a193, a194)?
    };
    let a195 = v2;
    let a196 = 57u64;
    if nat_le(a195, a196) {
        let a197 = v2;
        let a198 = 48u64;
        Ok(nat_sub(a197, a198))
    } else {
        let a199 = v2;
        let a200 = 87u64;
        Ok(nat_sub(a199, a200))
    }
}

pub fn f20(v0: Bytes) -> R<Adt0> {
    let v1: u64 = {
        let a201 = v0.clone();
        length_bytes(a201)
    };
    let v2: u64 = {
        let a202 = v1;
        let a203 = 0u64;
        if nat_eq(a202, a203) {
            1u64
        } else {
            let a206 = {
                let a204 = v1;
                let a205 = 1023u64;
                nat_add(a204, a205)?
            };
            let a207 = 1024u64;
            let a208 = 0u64;
            nat_quot(a206, a207, a208)
        }
    };
    let v3: u64 = {
        let a209 = v2;
        let a210 = 1u64;
        nat_sub(a209, a210)
    };
    let m212 = {
        let (_, h211) = f22(v0.clone(), v1, v3)?;
        h211
    };
    match m212.uncons() {
        None => {
            f23(v0, v1, v3, true)
        }
        Some((v4, v5)) => {
            let (_, h213) = f24(Fn1::F25, 64u64, (List::cons(v4, v5), f23(v0, v1, v3, false)?));
            Ok(h213)
        }
    }
}

pub fn f21(v0: u32) -> Bytes {
    let a226 = {
        let a214 = f26(v0, 4u32);
        let a215 = f26(v0, 0u32);
        append_bytes(a214, a215)
    };
    let a227 = {
        let a224 = {
            let a216 = f26(v0, 12u32);
            let a217 = f26(v0, 8u32);
            append_bytes(a216, a217)
        };
        let a225 = {
            let a222 = {
                let a218 = f26(v0, 20u32);
                let a219 = f26(v0, 16u32);
                append_bytes(a218, a219)
            };
            let a223 = {
                let a220 = f26(v0, 28u32);
                let a221 = f26(v0, 24u32);
                append_bytes(a220, a221)
            };
            append_bytes(a222, a223)
        };
        append_bytes(a224, a225)
    };
    append_bytes(a226, a227)
}

pub fn f22(v0: Bytes, v1: u64, v2: u64) -> R<(u64, List<Adt0>)> {
    f27(Fn2::F28(v0, v1), v2, (0u64, List::<Adt0>::nil()))
}

pub fn f23(v0: Bytes, v1: u64, v2: u64, v3: bool) -> R<Adt0> {
    let v4: u64 = {
        let a228 = 1024u64;
        let a229 = v2;
        nat_mul(a228, a229)?
    };
    let v5: u64 = f29(v1, v4);
    let v6: u64 = f30(v5)?;
    let v7: u64 = {
        let a230 = v6;
        let a231 = 1u64;
        nat_sub(a230, a231)
    };
    Ok(f31(f32(v0.clone(), v4, v2, v7)?, f33(v0, {
        let a234 = v4;
        let a235 = {
            let a232 = 64u64;
            let a233 = v7;
            nat_mul(a232, a233)?
        };
        nat_add(a234, a235)?
    })?, v2, f34({
        let a238 = v5;
        let a239 = {
            let a236 = 64u64;
            let a237 = v7;
            nat_mul(a236, a237)?
        };
        nat_sub(a238, a239)
    }), {
        let a242 = {
            let a240 = v7;
            let a241 = 0u64;
            if nat_eq(a240, a241) {
                3u32
            } else {
                2u32
            }
        };
        let a243 = if v3 {
            8u32
        } else {
            0u32
        };
        fixed_u32::bit_or(a242, a243)
    }))
}

pub fn f24(v0: Fn1, p247: u64, p248: (List<Adt0>, Adt0)) -> (List<Adt0>, Adt0) {
    let m246 = (p247, p248);
    {
        let mut m246 = m246;
        loop {
            let step = {
                let (v1, v2) = m246;
                let m244 = v1;
                if m244 == 0 {
                    Err::<(u64, (List<Adt0>, Adt0)), (List<Adt0>, Adt0)>(v2)
                } else {
                    let v3 = m244 - 1;
                    Ok::<(u64, (List<Adt0>, Adt0)), (List<Adt0>, Adt0)>((v3, {
                        let c245: Fn1 = v0.clone();
                        c245.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m246 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f25(v0: (List<Adt0>, Adt0)) -> (List<Adt0>, Adt0) {
    f35(v0)
}

pub fn f26(v0: u32, v1: u32) -> Bytes {
    f36(f37(v0, v1))
}

pub fn f27(v0: Fn2, p252: u64, p253: (u64, List<Adt0>)) -> R<(u64, List<Adt0>)> {
    let m251 = (p252, p253);
    {
        let mut m251 = m251;
        loop {
            let step = {
                let (v1, v2) = m251;
                let m249 = v1;
                if m249 == 0 {
                    Err::<(u64, (u64, List<Adt0>)), R<(u64, List<Adt0>)>>(Ok(v2))
                } else {
                    let v3 = m249 - 1;
                    Ok::<(u64, (u64, List<Adt0>)), R<(u64, List<Adt0>)>>((v3, {
                        let c250: Fn2 = v0.clone();
                        c250.apply(v2)?
                    }))
                }
            };
            match step {
                Ok(next) => { m251 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f28(v0: Bytes, v1: u64, v2: (u64, List<Adt0>)) -> R<(u64, List<Adt0>)> {
    f38(v2.clone(), f23(v0, v1, {
        let (h254, _) = v2;
        h254
    }, false)?)
}

pub fn f29(v0: u64, v1: u64) -> u64 {
    let a257 = 1024u64;
    let a258 = {
        let a255 = v0;
        let a256 = v1;
        nat_sub(a255, a256)
    };
    if nat_lt(a257, a258) {
        1024u64
    } else {
        let a259 = v0;
        let a260 = v1;
        nat_sub(a259, a260)
    }
}

pub fn f30(v0: u64) -> R<u64> {
    let a261 = v0;
    let a262 = 0u64;
    if nat_eq(a261, a262) {
        Ok(1u64)
    } else {
        let a265 = {
            let a263 = v0;
            let a264 = 63u64;
            nat_add(a263, a264)?
        };
        let a266 = 64u64;
        let a267 = 0u64;
        Ok(nat_quot(a265, a266, a267))
    }
}

pub fn f31(v0: Adt0, v1: Adt1, v2: u64, v3: u32, v4: u32) -> Adt0 {
    let v5: Adt2 = {
        let (h268, _) = f39(Fn3::F40, 7u64, (Adt2::C0(match v0.clone() {
            Adt0::C0(h269, _, _, _, _, _, _, _) => {
                h269
            }
        }, match v0.clone() {
            Adt0::C0(_, h270, _, _, _, _, _, _) => {
                h270
            }
        }, match v0.clone() {
            Adt0::C0(_, _, h271, _, _, _, _, _) => {
                h271
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, h272, _, _, _, _) => {
                h272
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, h273, _, _, _) => {
                h273
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, _, h274, _, _) => {
                h274
            }
        }, match v0.clone() {
            Adt0::C0(_, _, _, _, _, _, h275, _) => {
                h275
            }
        }, match v0 {
            Adt0::C0(_, _, _, _, _, _, _, h276) => {
                h276
            }
        }, 1779033703u32, 3144134277u32, 1013904242u32, 2773480762u32, f34({
            let a277 = v2;
            let a278 = 4294967296u64;
            let a279 = 0u64;
            nat_rem(a277, a278, a279)
        }), f34({
            let a280 = v2;
            let a281 = 4294967296u64;
            let a282 = 0u64;
            nat_quot(a280, a281, a282)
        }), v3, v4), v1));
        h268
    };
    Adt0::C0({
        let a285 = match v5.clone() {
            Adt2::C0(h283, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h283
            }
        };
        let a286 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, _, h284, _, _, _, _, _, _, _) => {
                h284
            }
        };
        fixed_u32::bit_xor(a285, a286)
    }, {
        let a289 = match v5.clone() {
            Adt2::C0(_, h287, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h287
            }
        };
        let a290 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, _, _, h288, _, _, _, _, _, _) => {
                h288
            }
        };
        fixed_u32::bit_xor(a289, a290)
    }, {
        let a293 = match v5.clone() {
            Adt2::C0(_, _, h291, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h291
            }
        };
        let a294 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, _, _, _, h292, _, _, _, _, _) => {
                h292
            }
        };
        fixed_u32::bit_xor(a293, a294)
    }, {
        let a297 = match v5.clone() {
            Adt2::C0(_, _, _, h295, _, _, _, _, _, _, _, _, _, _, _, _) => {
                h295
            }
        };
        let a298 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, h296, _, _, _, _) => {
                h296
            }
        };
        fixed_u32::bit_xor(a297, a298)
    }, {
        let a301 = match v5.clone() {
            Adt2::C0(_, _, _, _, h299, _, _, _, _, _, _, _, _, _, _, _) => {
                h299
            }
        };
        let a302 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, h300, _, _, _) => {
                h300
            }
        };
        fixed_u32::bit_xor(a301, a302)
    }, {
        let a305 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, h303, _, _, _, _, _, _, _, _, _, _) => {
                h303
            }
        };
        let a306 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h304, _, _) => {
                h304
            }
        };
        fixed_u32::bit_xor(a305, a306)
    }, {
        let a309 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, h307, _, _, _, _, _, _, _, _, _) => {
                h307
            }
        };
        let a310 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h308, _) => {
                h308
            }
        };
        fixed_u32::bit_xor(a309, a310)
    }, {
        let a313 = match v5.clone() {
            Adt2::C0(_, _, _, _, _, _, _, h311, _, _, _, _, _, _, _, _) => {
                h311
            }
        };
        let a314 = match v5 {
            Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h312) => {
                h312
            }
        };
        fixed_u32::bit_xor(a313, a314)
    })
}

pub fn f32(v0: Bytes, v1: u64, v2: u64, v3: u64) -> R<Adt0> {
    let (_, h315) = f41(Fn4::F42(v2, v0, v1), v3, (0u64, f43()))?;
    Ok(h315)
}

pub fn f33(v0: Bytes, v1: u64) -> R<Adt1> {
    Ok(Adt1::C0(f44(v0.clone(), {
        let a316 = v1;
        let a317 = 0u64;
        nat_add(a316, a317)?
    })?, f44(v0.clone(), {
        let a318 = v1;
        let a319 = 4u64;
        nat_add(a318, a319)?
    })?, f44(v0.clone(), {
        let a320 = v1;
        let a321 = 8u64;
        nat_add(a320, a321)?
    })?, f44(v0.clone(), {
        let a322 = v1;
        let a323 = 12u64;
        nat_add(a322, a323)?
    })?, f44(v0.clone(), {
        let a324 = v1;
        let a325 = 16u64;
        nat_add(a324, a325)?
    })?, f44(v0.clone(), {
        let a326 = v1;
        let a327 = 20u64;
        nat_add(a326, a327)?
    })?, f44(v0.clone(), {
        let a328 = v1;
        let a329 = 24u64;
        nat_add(a328, a329)?
    })?, f44(v0.clone(), {
        let a330 = v1;
        let a331 = 28u64;
        nat_add(a330, a331)?
    })?, f44(v0.clone(), {
        let a332 = v1;
        let a333 = 32u64;
        nat_add(a332, a333)?
    })?, f44(v0.clone(), {
        let a334 = v1;
        let a335 = 36u64;
        nat_add(a334, a335)?
    })?, f44(v0.clone(), {
        let a336 = v1;
        let a337 = 40u64;
        nat_add(a336, a337)?
    })?, f44(v0.clone(), {
        let a338 = v1;
        let a339 = 44u64;
        nat_add(a338, a339)?
    })?, f44(v0.clone(), {
        let a340 = v1;
        let a341 = 48u64;
        nat_add(a340, a341)?
    })?, f44(v0.clone(), {
        let a342 = v1;
        let a343 = 52u64;
        nat_add(a342, a343)?
    })?, f44(v0.clone(), {
        let a344 = v1;
        let a345 = 56u64;
        nat_add(a344, a345)?
    })?, f44(v0, {
        let a346 = v1;
        let a347 = 60u64;
        nat_add(a346, a347)?
    })?))
}

pub fn f34(v0: u64) -> u32 {
    let (_, h348) = {
        let (_, h349) = f45(Fn5::F46, 32u64, (v0, (1u32, 0u32)));
        h349
    };
    h348
}

pub fn f35(v0: (List<Adt0>, Adt0)) -> (List<Adt0>, Adt0) {
    let m351 = {
        let (h350, _) = v0.clone();
        h350
    };
    match m351.uncons() {
        None => {
            v0
        }
        Some((v1, v2)) => {
            (v2.clone(), f47(v1, {
                let (_, h352) = v0;
                h352
            }, {
                let m353 = v2;
                match m353.uncons() {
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

pub fn f36(v0: u32) -> Bytes {
    let a356 = {
        let a354 = v0;
        let a355 = 8u32;
        fixed_u32::bit_and(a354, a355)
    };
    let a357 = 0u32;
    if equal(a356, a357) {
        let a360 = {
            let a358 = v0;
            let a359 = 4u32;
            fixed_u32::bit_and(a358, a359)
        };
        let a361 = 0u32;
        if equal(a360, a361) {
            let a364 = {
                let a362 = v0;
                let a363 = 2u32;
                fixed_u32::bit_and(a362, a363)
            };
            let a365 = 0u32;
            if equal(a364, a365) {
                let a368 = {
                    let a366 = v0;
                    let a367 = 1u32;
                    fixed_u32::bit_and(a366, a367)
                };
                let a369 = 0u32;
                if equal(a368, a369) {
                    Bytes::lit(&[0x30])
                } else {
                    Bytes::lit(&[0x31])
                }
            } else {
                let a372 = {
                    let a370 = v0;
                    let a371 = 1u32;
                    fixed_u32::bit_and(a370, a371)
                };
                let a373 = 0u32;
                if equal(a372, a373) {
                    Bytes::lit(&[0x32])
                } else {
                    Bytes::lit(&[0x33])
                }
            }
        } else {
            let a376 = {
                let a374 = v0;
                let a375 = 2u32;
                fixed_u32::bit_and(a374, a375)
            };
            let a377 = 0u32;
            if equal(a376, a377) {
                let a380 = {
                    let a378 = v0;
                    let a379 = 1u32;
                    fixed_u32::bit_and(a378, a379)
                };
                let a381 = 0u32;
                if equal(a380, a381) {
                    Bytes::lit(&[0x34])
                } else {
                    Bytes::lit(&[0x35])
                }
            } else {
                let a384 = {
                    let a382 = v0;
                    let a383 = 1u32;
                    fixed_u32::bit_and(a382, a383)
                };
                let a385 = 0u32;
                if equal(a384, a385) {
                    Bytes::lit(&[0x36])
                } else {
                    Bytes::lit(&[0x37])
                }
            }
        }
    } else {
        let a388 = {
            let a386 = v0;
            let a387 = 4u32;
            fixed_u32::bit_and(a386, a387)
        };
        let a389 = 0u32;
        if equal(a388, a389) {
            let a392 = {
                let a390 = v0;
                let a391 = 2u32;
                fixed_u32::bit_and(a390, a391)
            };
            let a393 = 0u32;
            if equal(a392, a393) {
                let a396 = {
                    let a394 = v0;
                    let a395 = 1u32;
                    fixed_u32::bit_and(a394, a395)
                };
                let a397 = 0u32;
                if equal(a396, a397) {
                    Bytes::lit(&[0x38])
                } else {
                    Bytes::lit(&[0x39])
                }
            } else {
                let a400 = {
                    let a398 = v0;
                    let a399 = 1u32;
                    fixed_u32::bit_and(a398, a399)
                };
                let a401 = 0u32;
                if equal(a400, a401) {
                    Bytes::lit(&[0x61])
                } else {
                    Bytes::lit(&[0x62])
                }
            }
        } else {
            let a404 = {
                let a402 = v0;
                let a403 = 2u32;
                fixed_u32::bit_and(a402, a403)
            };
            let a405 = 0u32;
            if equal(a404, a405) {
                let a408 = {
                    let a406 = v0;
                    let a407 = 1u32;
                    fixed_u32::bit_and(a406, a407)
                };
                let a409 = 0u32;
                if equal(a408, a409) {
                    Bytes::lit(&[0x63])
                } else {
                    Bytes::lit(&[0x64])
                }
            } else {
                let a412 = {
                    let a410 = v0;
                    let a411 = 1u32;
                    fixed_u32::bit_and(a410, a411)
                };
                let a413 = 0u32;
                if equal(a412, a413) {
                    Bytes::lit(&[0x65])
                } else {
                    Bytes::lit(&[0x66])
                }
            }
        }
    }
}

pub fn f37(v0: u32, v1: u32) -> u32 {
    let m416 = {
        let a414 = v0;
        let a415 = v1;
        fixed_u32::shift_right(a414, a415)
    };
    match m416 {
        None => {
            0u32
        }
        Some(v2) => {
            v2
        }
    }
}

pub fn f38(v0: (u64, List<Adt0>), v1: Adt0) -> R<(u64, List<Adt0>)> {
    let v2: Adt3 = f48(Fn6::F49, 40u64, Adt3::C0(v1, {
        let a418 = {
            let (h417, _) = v0.clone();
            h417
        };
        let a419 = 1u64;
        nat_add(a418, a419)?
    }, {
        let (_, h420) = v0;
        h420
    }));
    Ok(({
        let a422 = {
            let (h421, _) = v0;
            h421
        };
        let a423 = 1u64;
        nat_add(a422, a423)?
    }, List::cons(match v2.clone() {
        Adt3::C0(h424, _, _) => {
            h424
        }
    }, match v2 {
        Adt3::C0(_, _, h425) => {
            h425
        }
    })))
}

pub fn f39(v0: Fn3, p429: u64, p430: (Adt2, Adt1)) -> (Adt2, Adt1) {
    let m428 = (p429, p430);
    {
        let mut m428 = m428;
        loop {
            let step = {
                let (v1, v2) = m428;
                let m426 = v1;
                if m426 == 0 {
                    Err::<(u64, (Adt2, Adt1)), (Adt2, Adt1)>(v2)
                } else {
                    let v3 = m426 - 1;
                    Ok::<(u64, (Adt2, Adt1)), (Adt2, Adt1)>((v3, {
                        let c427: Fn3 = v0.clone();
                        c427.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m428 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f40(v0: (Adt2, Adt1)) -> (Adt2, Adt1) {
    f50(v0)
}

pub fn f41(v0: Fn4, p434: u64, p435: (u64, Adt0)) -> R<(u64, Adt0)> {
    let m433 = (p434, p435);
    {
        let mut m433 = m433;
        loop {
            let step = {
                let (v1, v2) = m433;
                let m431 = v1;
                if m431 == 0 {
                    Err::<(u64, (u64, Adt0)), R<(u64, Adt0)>>(Ok(v2))
                } else {
                    let v3 = m431 - 1;
                    Ok::<(u64, (u64, Adt0)), R<(u64, Adt0)>>((v3, {
                        let c432: Fn4 = v0.clone();
                        c432.apply(v2)?
                    }))
                }
            };
            match step {
                Ok(next) => { m433 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f42(v0: u64, v1: Bytes, v2: u64, v3: (u64, Adt0)) -> R<(u64, Adt0)> {
    Ok(({
        let a437 = {
            let (h436, _) = v3.clone();
            h436
        };
        let a438 = 1u64;
        nat_add(a437, a438)?
    }, f31({
        let (_, h439) = v3.clone();
        h439
    }, f33(v1, {
        let a443 = v2;
        let a444 = {
            let a441 = 64u64;
            let a442 = {
                let (h440, _) = v3.clone();
                h440
            };
            nat_mul(a441, a442)?
        };
        nat_add(a443, a444)?
    })?, v0, 64u32, {
        let a446 = {
            let (h445, _) = v3;
            h445
        };
        let a447 = 0u64;
        if nat_eq(a446, a447) {
            1u32
        } else {
            0u32
        }
    })))
}

pub fn f43() -> Adt0 {
    Adt0::C0(1779033703u32, 3144134277u32, 1013904242u32, 2773480762u32, 1359893119u32, 2600822924u32, 528734635u32, 1541459225u32)
}

pub fn f44(v0: Bytes, v1: u64) -> R<u32> {
    let a458 = f51(v0.clone(), v1);
    let a459 = {
        let a456 = f52(f51(v0.clone(), {
            let a448 = v1;
            let a449 = 1u64;
            nat_add(a448, a449)?
        }), 8u32);
        let a457 = {
            let a454 = f52(f51(v0.clone(), {
                let a450 = v1;
                let a451 = 2u64;
                nat_add(a450, a451)?
            }), 16u32);
            let a455 = f52(f51(v0, {
                let a452 = v1;
                let a453 = 3u64;
                nat_add(a452, a453)?
            }), 24u32);
            fixed_u32::bit_or(a454, a455)
        };
        fixed_u32::bit_or(a456, a457)
    };
    Ok(fixed_u32::bit_or(a458, a459))
}

pub fn f45(v0: Fn5, p463: u64, p464: (u64, (u32, u32))) -> (u64, (u32, u32)) {
    let m462 = (p463, p464);
    {
        let mut m462 = m462;
        loop {
            let step = {
                let (v1, v2) = m462;
                let m460 = v1;
                if m460 == 0 {
                    Err::<(u64, (u64, (u32, u32))), (u64, (u32, u32))>(v2)
                } else {
                    let v3 = m460 - 1;
                    Ok::<(u64, (u64, (u32, u32))), (u64, (u32, u32))>((v3, {
                        let c461: Fn5 = v0.clone();
                        c461.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m462 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f46(v0: (u64, (u32, u32))) -> (u64, (u32, u32)) {
    let v1: u64 = {
        let (h465, _) = v0;
        h465
    };
    let v2: u32 = {
        let (h466, _) = {
            let (_, h467) = v0;
            h467
        };
        h466
    };
    let v3: u32 = {
        let (_, h468) = {
            let (_, h469) = v0;
            h469
        };
        h468
    };
    ({
        let a470 = v1;
        let a471 = 2u64;
        let a472 = 0u64;
        nat_quot(a470, a471, a472)
    }, (f52(v2, 1u32), {
        let a476 = {
            let a473 = v1;
            let a474 = 2u64;
            let a475 = 0u64;
            nat_rem(a473, a474, a475)
        };
        let a477 = 1u64;
        if nat_eq(a476, a477) {
            let a478 = v3;
            let a479 = v2;
            fixed_u32::bit_or(a478, a479)
        } else {
            v3
        }
    }))
}

pub fn f47(v0: Adt0, v1: Adt0, v2: bool) -> Adt0 {
    f31(f43(), f53(v0, v1), 0u64, 64u32, {
        let a480 = 4u32;
        let a481 = if v2 {
            8u32
        } else {
            0u32
        };
        fixed_u32::bit_or(a480, a481)
    })
}

pub fn f48(v0: Fn6, p485: u64, p486: Adt3) -> Adt3 {
    let m484 = (p485, p486);
    {
        let mut m484 = m484;
        loop {
            let step = {
                let (v1, v2) = m484;
                let m482 = v1;
                if m482 == 0 {
                    Err::<(u64, Adt3), Adt3>(v2)
                } else {
                    let v3 = m482 - 1;
                    Ok::<(u64, Adt3), Adt3>((v3, {
                        let c483: Fn6 = v0.clone();
                        c483.apply(v2)
                    }))
                }
            };
            match step {
                Ok(next) => { m484 = next; }
                Err(done) => break done,
            }
        }
    }
}

pub fn f49(v0: Adt3) -> Adt3 {
    f54(v0)
}

pub fn f50(v0: (Adt2, Adt1)) -> (Adt2, Adt1) {
    (f55(f56({
        let (h487, _) = v0.clone();
        h487
    }, {
        let (_, h488) = v0.clone();
        h488
    }), {
        let (_, h489) = v0.clone();
        h489
    }), f57({
        let (_, h490) = v0;
        h490
    }))
}

pub fn f51(v0: Bytes, v1: u64) -> u32 {
    let m493 = {
        let a491 = v0;
        let a492 = v1;
        index_bytes(a491, a492)
    };
    match m493 {
        None => {
            0u32
        }
        Some(v2) => {
            let m495 = {
                let a494 = v2;
                fixed_u32::convert(i128::from(a494))
            };
            match m495 {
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

pub fn f52(v0: u32, v1: u32) -> u32 {
    let m498 = {
        let a496 = v0;
        let a497 = v1;
        fixed_u32::shift_left(a496, a497)
    };
    match m498 {
        None => {
            0u32
        }
        Some(v2) => {
            v2
        }
    }
}

pub fn f53(v0: Adt0, v1: Adt0) -> Adt1 {
    Adt1::C0(match v0.clone() {
        Adt0::C0(h499, _, _, _, _, _, _, _) => {
            h499
        }
    }, match v0.clone() {
        Adt0::C0(_, h500, _, _, _, _, _, _) => {
            h500
        }
    }, match v0.clone() {
        Adt0::C0(_, _, h501, _, _, _, _, _) => {
            h501
        }
    }, match v0.clone() {
        Adt0::C0(_, _, _, h502, _, _, _, _) => {
            h502
        }
    }, match v0.clone() {
        Adt0::C0(_, _, _, _, h503, _, _, _) => {
            h503
        }
    }, match v0.clone() {
        Adt0::C0(_, _, _, _, _, h504, _, _) => {
            h504
        }
    }, match v0.clone() {
        Adt0::C0(_, _, _, _, _, _, h505, _) => {
            h505
        }
    }, match v0 {
        Adt0::C0(_, _, _, _, _, _, _, h506) => {
            h506
        }
    }, match v1.clone() {
        Adt0::C0(h507, _, _, _, _, _, _, _) => {
            h507
        }
    }, match v1.clone() {
        Adt0::C0(_, h508, _, _, _, _, _, _) => {
            h508
        }
    }, match v1.clone() {
        Adt0::C0(_, _, h509, _, _, _, _, _) => {
            h509
        }
    }, match v1.clone() {
        Adt0::C0(_, _, _, h510, _, _, _, _) => {
            h510
        }
    }, match v1.clone() {
        Adt0::C0(_, _, _, _, h511, _, _, _) => {
            h511
        }
    }, match v1.clone() {
        Adt0::C0(_, _, _, _, _, h512, _, _) => {
            h512
        }
    }, match v1.clone() {
        Adt0::C0(_, _, _, _, _, _, h513, _) => {
            h513
        }
    }, match v1 {
        Adt0::C0(_, _, _, _, _, _, _, h514) => {
            h514
        }
    })
}

pub fn f54(v0: Adt3) -> Adt3 {
    let a519 = {
        let a516 = match v0.clone() {
            Adt3::C0(_, h515, _) => {
                h515
            }
        };
        let a517 = 2u64;
        let a518 = 0u64;
        nat_rem(a516, a517, a518)
    };
    let a520 = 0u64;
    if nat_eq(a519, a520) {
        let m522 = match v0.clone() {
            Adt3::C0(_, _, h521) => {
                h521
            }
        };
        match m522.uncons() {
            None => {
                v0
            }
            Some((v1, v2)) => {
                Adt3::C0(f47(v1, match v0.clone() {
                    Adt3::C0(h523, _, _) => {
                        h523
                    }
                }, false), {
                    let a525 = match v0 {
                        Adt3::C0(_, h524, _) => {
                            h524
                        }
                    };
                    let a526 = 2u64;
                    let a527 = 0u64;
                    nat_quot(a525, a526, a527)
                }, v2)
            }
        }
    } else {
        v0
    }
}

pub fn f55(v0: Adt2, v1: Adt1) -> Adt2 {
    let v2: Adt4 = f58(match v0.clone() {
        Adt2::C0(h528, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h528
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, h529, _, _, _, _, _, _, _, _, _, _) => {
            h529
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, h530, _, _, _, _, _) => {
            h530
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h531) => {
            h531
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, h532, _, _, _, _, _, _, _) => {
            h532
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, h533, _, _, _, _, _, _) => {
            h533
        }
    });
    let v3: Adt4 = f58(match v0.clone() {
        Adt2::C0(_, h534, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h534
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, h535, _, _, _, _, _, _, _, _, _) => {
            h535
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, h536, _, _, _, _) => {
            h536
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, h537, _, _, _) => {
            h537
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, h538, _, _, _, _, _) => {
            h538
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, h539, _, _, _, _) => {
            h539
        }
    });
    let v4: Adt4 = f58(match v0.clone() {
        Adt2::C0(_, _, h540, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h540
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, h541, _, _, _, _, _, _, _, _) => {
            h541
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, h542, _, _, _, _, _, _, _) => {
            h542
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h543, _, _) => {
            h543
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, h544, _, _, _) => {
            h544
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h545, _, _) => {
            h545
        }
    });
    let v5: Adt4 = f58(match v0.clone() {
        Adt2::C0(_, _, _, h546, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h546
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, h547, _, _, _, _, _, _, _, _, _, _, _) => {
            h547
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, h548, _, _, _, _, _, _) => {
            h548
        }
    }, match v0 {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h549, _) => {
            h549
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h550, _) => {
            h550
        }
    }, match v1 {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h551) => {
            h551
        }
    });
    Adt2::C0(match v2.clone() {
        Adt4::C0(h552, _, _, _) => {
            h552
        }
    }, match v3.clone() {
        Adt4::C0(h553, _, _, _) => {
            h553
        }
    }, match v4.clone() {
        Adt4::C0(h554, _, _, _) => {
            h554
        }
    }, match v5.clone() {
        Adt4::C0(h555, _, _, _) => {
            h555
        }
    }, match v5.clone() {
        Adt4::C0(_, h556, _, _) => {
            h556
        }
    }, match v2.clone() {
        Adt4::C0(_, h557, _, _) => {
            h557
        }
    }, match v3.clone() {
        Adt4::C0(_, h558, _, _) => {
            h558
        }
    }, match v4.clone() {
        Adt4::C0(_, h559, _, _) => {
            h559
        }
    }, match v4.clone() {
        Adt4::C0(_, _, h560, _) => {
            h560
        }
    }, match v5.clone() {
        Adt4::C0(_, _, h561, _) => {
            h561
        }
    }, match v2.clone() {
        Adt4::C0(_, _, h562, _) => {
            h562
        }
    }, match v3.clone() {
        Adt4::C0(_, _, h563, _) => {
            h563
        }
    }, match v3 {
        Adt4::C0(_, _, _, h564) => {
            h564
        }
    }, match v4 {
        Adt4::C0(_, _, _, h565) => {
            h565
        }
    }, match v5 {
        Adt4::C0(_, _, _, h566) => {
            h566
        }
    }, match v2 {
        Adt4::C0(_, _, _, h567) => {
            h567
        }
    })
}

pub fn f56(v0: Adt2, v1: Adt1) -> Adt2 {
    let v2: Adt4 = f58(match v0.clone() {
        Adt2::C0(h568, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h568
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, h569, _, _, _, _, _, _, _, _, _, _, _) => {
            h569
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, h570, _, _, _, _, _, _, _) => {
            h570
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, h571, _, _, _) => {
            h571
        }
    }, match v1.clone() {
        Adt1::C0(h572, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h572
        }
    }, match v1.clone() {
        Adt1::C0(_, h573, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h573
        }
    });
    let v3: Adt4 = f58(match v0.clone() {
        Adt2::C0(_, h574, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h574
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, h575, _, _, _, _, _, _, _, _, _, _) => {
            h575
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, h576, _, _, _, _, _, _) => {
            h576
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h577, _, _) => {
            h577
        }
    }, match v1.clone() {
        Adt1::C0(_, _, h578, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h578
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, h579, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h579
        }
    });
    let v4: Adt4 = f58(match v0.clone() {
        Adt2::C0(_, _, h580, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h580
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, h581, _, _, _, _, _, _, _, _, _) => {
            h581
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, h582, _, _, _, _, _) => {
            h582
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h583, _) => {
            h583
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, h584, _, _, _, _, _, _, _, _, _, _, _) => {
            h584
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, h585, _, _, _, _, _, _, _, _, _, _) => {
            h585
        }
    });
    let v5: Adt4 = f58(match v0.clone() {
        Adt2::C0(_, _, _, h586, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h586
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, h587, _, _, _, _, _, _, _, _) => {
            h587
        }
    }, match v0.clone() {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, h588, _, _, _, _) => {
            h588
        }
    }, match v0 {
        Adt2::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h589) => {
            h589
        }
    }, match v1.clone() {
        Adt1::C0(_, _, _, _, _, _, h590, _, _, _, _, _, _, _, _, _) => {
            h590
        }
    }, match v1 {
        Adt1::C0(_, _, _, _, _, _, _, h591, _, _, _, _, _, _, _, _) => {
            h591
        }
    });
    Adt2::C0(match v2.clone() {
        Adt4::C0(h592, _, _, _) => {
            h592
        }
    }, match v3.clone() {
        Adt4::C0(h593, _, _, _) => {
            h593
        }
    }, match v4.clone() {
        Adt4::C0(h594, _, _, _) => {
            h594
        }
    }, match v5.clone() {
        Adt4::C0(h595, _, _, _) => {
            h595
        }
    }, match v2.clone() {
        Adt4::C0(_, h596, _, _) => {
            h596
        }
    }, match v3.clone() {
        Adt4::C0(_, h597, _, _) => {
            h597
        }
    }, match v4.clone() {
        Adt4::C0(_, h598, _, _) => {
            h598
        }
    }, match v5.clone() {
        Adt4::C0(_, h599, _, _) => {
            h599
        }
    }, match v2.clone() {
        Adt4::C0(_, _, h600, _) => {
            h600
        }
    }, match v3.clone() {
        Adt4::C0(_, _, h601, _) => {
            h601
        }
    }, match v4.clone() {
        Adt4::C0(_, _, h602, _) => {
            h602
        }
    }, match v5.clone() {
        Adt4::C0(_, _, h603, _) => {
            h603
        }
    }, match v2 {
        Adt4::C0(_, _, _, h604) => {
            h604
        }
    }, match v3 {
        Adt4::C0(_, _, _, h605) => {
            h605
        }
    }, match v4 {
        Adt4::C0(_, _, _, h606) => {
            h606
        }
    }, match v5 {
        Adt4::C0(_, _, _, h607) => {
            h607
        }
    })
}

pub fn f57(v0: Adt1) -> Adt1 {
    Adt1::C0(match v0.clone() {
        Adt1::C0(_, _, h608, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h608
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, h609, _, _, _, _, _, _, _, _, _) => {
            h609
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, h610, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h610
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, h611, _, _, _, _, _) => {
            h611
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, h612, _, _, _, _, _, _, _, _) => {
            h612
        }
    }, match v0.clone() {
        Adt1::C0(h613, _, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h613
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, h614, _, _, _, _, _, _, _, _, _, _, _) => {
            h614
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, h615, _, _) => {
            h615
        }
    }, match v0.clone() {
        Adt1::C0(_, h616, _, _, _, _, _, _, _, _, _, _, _, _, _, _) => {
            h616
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, h617, _, _, _, _) => {
            h617
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, h618, _, _, _) => {
            h618
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, h619, _, _, _, _, _, _, _, _, _, _) => {
            h619
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, h620, _, _, _, _, _, _) => {
            h620
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, h621, _) => {
            h621
        }
    }, match v0.clone() {
        Adt1::C0(_, _, _, _, _, _, _, _, _, _, _, _, _, _, _, h622) => {
            h622
        }
    }, match v0 {
        Adt1::C0(_, _, _, _, _, _, _, _, h623, _, _, _, _, _, _, _) => {
            h623
        }
    })
}

pub fn f58(v0: u32, v1: u32, v2: u32, v3: u32, v4: u32, v5: u32) -> Adt4 {
    let v6: u32 = f59(f59(v0, v1), v4);
    let v7: u32 = f60({
        let a624 = v3;
        let a625 = v6;
        fixed_u32::bit_xor(a624, a625)
    }, 16u32, 16u32);
    let v8: u32 = f59(v2, v7);
    let v9: u32 = f60({
        let a626 = v1;
        let a627 = v8;
        fixed_u32::bit_xor(a626, a627)
    }, 12u32, 20u32);
    let v10: u32 = f59(f59(v6, v9), v5);
    let v11: u32 = f60({
        let a628 = v7;
        let a629 = v10;
        fixed_u32::bit_xor(a628, a629)
    }, 8u32, 24u32);
    let v12: u32 = f59(v8, v11);
    let v13: u32 = f60({
        let a630 = v9;
        let a631 = v12;
        fixed_u32::bit_xor(a630, a631)
    }, 7u32, 25u32);
    Adt4::C0(v10, v13, v12, v11)
}

pub fn f59(v0: u32, v1: u32) -> u32 {
    let m634 = {
        let a632 = f61(v0);
        let a633 = f61(v1);
        fixed_u64::checked_add(a632, a633)
    };
    match m634 {
        None => {
            0u32
        }
        Some(v2) => {
            f62(v2)
        }
    }
}

pub fn f60(v0: u32, v1: u32, v2: u32) -> u32 {
    let a635 = f37(v0, v1);
    let a636 = f52(v0, v2);
    fixed_u32::bit_or(a635, a636)
}

pub fn f61(v0: u32) -> u64 {
    let m638 = {
        let a637 = v0;
        fixed_u64::convert(i128::from(a637))
    };
    match m638 {
        None => {
            0u64
        }
        Some(v1) => {
            v1
        }
    }
}

pub fn f62(v0: u64) -> u32 {
    let m642 = {
        let a641 = {
            let a639 = v0;
            let a640 = 4294967295u64;
            fixed_u64::bit_and(a639, a640)
        };
        fixed_u32::convert(i128::from(a641))
    };
    match m642 {
        None => {
            0u32
        }
        Some(v1) => {
            v1
        }
    }
}

pub fn run(p0: Bytes, p1: bool, p2: Bytes) -> R<u64> {
    f0(p0, p1, p2)
}
