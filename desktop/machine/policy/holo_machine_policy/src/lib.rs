#![no_std]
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

pub fn f0(v0: u64, v1: u64, v2: u64, v3: u64, v4: u64, v5: u64, v6: u64) -> u64 {
    let a1 = v0;
    let a2 = 0u64;
    if nat_eq(a1, a2) {
        f1(v1, v2, v3)
    } else {
        let a3 = v0;
        let a4 = 1u64;
        if nat_eq(a3, a4) {
            f2(v1, v2)
        } else {
            let a5 = v0;
            let a6 = 2u64;
            if nat_eq(a5, a6) {
                f3(v1, v2, v3)
            } else {
                let a7 = v0;
                let a8 = 3u64;
                if nat_eq(a7, a8) {
                    f4(f5(v1, v2))
                } else {
                    let a9 = v0;
                    let a10 = 4u64;
                    if nat_eq(a9, a10) {
                        f6(v1, v2, v3, v4, v5, v6)
                    } else {
                        let a11 = v0;
                        let a12 = 5u64;
                        if nat_eq(a11, a12) {
                            f7(v1, v2, v3, v4)
                        } else {
                            f8()
                        }
                    }
                }
            }
        }
    }
}

pub fn f1(v0: u64, v1: u64, v2: u64) -> u64 {
    let a13 = v0;
    let a14 = 1u64;
    if if if nat_eq(a13, a14) {
        let a15 = v1;
        let a16 = 1u64;
        nat_eq(a15, a16)
    } else {
        false
    } {
        let a17 = v2;
        let a18 = 1u64;
        nat_eq(a17, a18)
    } else {
        false
    } {
        f9()
    } else {
        f10()
    }
}

pub fn f2(v0: u64, v1: u64) -> u64 {
    let a19 = v0;
    let a20 = 0u64;
    if if nat_eq(a19, a20) {
        let a21 = v1;
        let a22 = 0u64;
        nat_eq(a21, a22)
    } else {
        false
    } {
        f11()
    } else {
        let a23 = v0;
        let a24 = 1u64;
        if if nat_eq(a23, a24) {
            let a25 = v1;
            let a26 = 1u64;
            nat_eq(a25, a26)
        } else {
            false
        } {
            f12()
        } else {
            let a27 = v0;
            let a28 = 1u64;
            if if nat_eq(a27, a28) {
                let a29 = v1;
                let a30 = 4u64;
                nat_eq(a29, a30)
            } else {
                false
            } {
                f13()
            } else {
                let a31 = v0;
                let a32 = 2u64;
                if if nat_eq(a31, a32) {
                    let a33 = v1;
                    let a34 = 2u64;
                    nat_eq(a33, a34)
                } else {
                    false
                } {
                    f14()
                } else {
                    let a35 = v0;
                    let a36 = 3u64;
                    if if nat_eq(a35, a36) {
                        let a37 = v1;
                        let a38 = 3u64;
                        nat_eq(a37, a38)
                    } else {
                        false
                    } {
                        f13()
                    } else {
                        let a39 = v0;
                        let a40 = 3u64;
                        if if nat_eq(a39, a40) {
                            let a41 = v1;
                            let a42 = 4u64;
                            nat_eq(a41, a42)
                        } else {
                            false
                        } {
                            f12()
                        } else {
                            v0
                        }
                    }
                }
            }
        }
    }
}

pub fn f3(v0: u64, v1: u64, v2: u64) -> u64 {
    let a43 = 5u64;
    let a44 = v2;
    if nat_lt(a43, a44) {
        f15()
    } else {
        let a47 = {
            let a45 = v0;
            let a46 = 0u64;
            nat_eq(a45, a46)
        };
        if bool_not(a47) {
            f16()
        } else {
            let a48 = v2;
            let a49 = 4u64;
            if nat_eq(a48, a49) {
                f17()
            } else {
                let a50 = v2;
                let a51 = 0u64;
                if nat_eq(a50, a51) {
                    let a52 = v1;
                    let a53 = 0u64;
                    if nat_eq(a52, a53) {
                        f17()
                    } else {
                        f18()
                    }
                } else {
                    let a54 = v2;
                    let a55 = 5u64;
                    if nat_eq(a54, a55) {
                        let a56 = v1;
                        let a57 = 0u64;
                        if if nat_eq(a56, a57) {
                            true
                        } else {
                            let a58 = v1;
                            let a59 = 2u64;
                            nat_eq(a58, a59)
                        } {
                            f17()
                        } else {
                            f19()
                        }
                    } else {
                        let a60 = v1;
                        let a61 = 2u64;
                        if nat_eq(a60, a61) {
                            f17()
                        } else {
                            f20()
                        }
                    }
                }
            }
        }
    }
}

pub fn f4(v0: bool) -> u64 {
    if v0 {
        1u64
    } else {
        0u64
    }
}

pub fn f5(v0: u64, v1: u64) -> bool {
    let a62 = v0;
    let a63 = 0u64;
    if nat_eq(a62, a63) {
        let a64 = v1;
        let a65 = 6u64;
        nat_lt(a64, a65)
    } else {
        false
    }
}

pub fn f6(v0: u64, v1: u64, v2: u64, v3: u64, v4: u64, v5: u64) -> u64 {
    let a66 = 255u64;
    let a67 = v2;
    if if if if nat_lt(a66, a67) {
        true
    } else {
        let a68 = 255u64;
        let a69 = v3;
        nat_lt(a68, a69)
    } {
        true
    } else {
        let a70 = 255u64;
        let a71 = v4;
        nat_lt(a70, a71)
    } {
        true
    } else {
        let a72 = 255u64;
        let a73 = v5;
        nat_lt(a72, a73)
    } {
        f21()
    } else {
        let a76 = {
            let a74 = v0;
            let a75 = 1u64;
            nat_eq(a74, a75)
        };
        if bool_not(a76) {
            f22()
        } else {
            if f23(v2, v3, v4) {
                f24()
            } else {
                if f25(v1) {
                    f26()
                } else {
                    f27()
                }
            }
        }
    }
}

pub fn f7(v0: u64, v1: u64, v2: u64, v3: u64) -> u64 {
    let a77 = 65535u64;
    let a78 = v2;
    if if nat_lt(a77, a78) {
        true
    } else {
        let a79 = 65535u64;
        let a80 = v3;
        nat_lt(a79, a80)
    } {
        f21()
    } else {
        let a83 = {
            let a81 = v0;
            let a82 = 1u64;
            nat_eq(a81, a82)
        };
        if bool_not(a83) {
            f22()
        } else {
            let a84 = f28(v2, v3);
            if bool_not(a84) {
                f24()
            } else {
                if f25(v1) {
                    f26()
                } else {
                    f27()
                }
            }
        }
    }
}

pub fn f8() -> u64 {
    99u64
}

pub fn f9() -> u64 {
    1u64
}

pub fn f10() -> u64 {
    0u64
}

pub fn f11() -> u64 {
    1u64
}

pub fn f12() -> u64 {
    2u64
}

pub fn f13() -> u64 {
    0u64
}

pub fn f14() -> u64 {
    3u64
}

pub fn f15() -> u64 {
    5u64
}

pub fn f16() -> u64 {
    1u64
}

pub fn f17() -> u64 {
    0u64
}

pub fn f18() -> u64 {
    3u64
}

pub fn f19() -> u64 {
    4u64
}

pub fn f20() -> u64 {
    2u64
}

pub fn f21() -> u64 {
    4u64
}

pub fn f22() -> u64 {
    1u64
}

pub fn f23(v0: u64, v1: u64, v2: u64) -> bool {
    let a85 = v0;
    let a86 = 0u64;
    if if if if if if if if if nat_eq(a85, a86) {
        true
    } else {
        let a87 = v0;
        let a88 = 10u64;
        nat_eq(a87, a88)
    } {
        true
    } else {
        let a89 = v0;
        let a90 = 127u64;
        nat_eq(a89, a90)
    } {
        true
    } else {
        let a91 = v0;
        let a92 = 100u64;
        if nat_eq(a91, a92) {
            let a93 = 63u64;
            let a94 = v1;
            if nat_lt(a93, a94) {
                let a95 = v1;
                let a96 = 128u64;
                nat_lt(a95, a96)
            } else {
                false
            }
        } else {
            false
        }
    } {
        true
    } else {
        let a97 = v0;
        let a98 = 169u64;
        if nat_eq(a97, a98) {
            let a99 = v1;
            let a100 = 254u64;
            nat_eq(a99, a100)
        } else {
            false
        }
    } {
        true
    } else {
        let a101 = v0;
        let a102 = 172u64;
        if nat_eq(a101, a102) {
            let a103 = 15u64;
            let a104 = v1;
            if nat_lt(a103, a104) {
                let a105 = v1;
                let a106 = 32u64;
                nat_lt(a105, a106)
            } else {
                false
            }
        } else {
            false
        }
    } {
        true
    } else {
        let a107 = v0;
        let a108 = 192u64;
        if nat_eq(a107, a108) {
            let a109 = v1;
            let a110 = 168u64;
            nat_eq(a109, a110)
        } else {
            false
        }
    } {
        true
    } else {
        let a111 = v0;
        let a112 = 192u64;
        if nat_eq(a111, a112) {
            let a113 = v1;
            let a114 = 0u64;
            if nat_eq(a113, a114) {
                let a115 = v2;
                let a116 = 0u64;
                if nat_eq(a115, a116) {
                    true
                } else {
                    let a117 = v2;
                    let a118 = 2u64;
                    nat_eq(a117, a118)
                }
            } else {
                false
            }
        } else {
            false
        }
    } {
        true
    } else {
        let a119 = v0;
        let a120 = 198u64;
        if nat_eq(a119, a120) {
            let a121 = v1;
            let a122 = 18u64;
            if nat_eq(a121, a122) {
                true
            } else {
                let a123 = v1;
                let a124 = 19u64;
                nat_eq(a123, a124)
            }
        } else {
            false
        }
    } {
        true
    } else {
        let a125 = 223u64;
        let a126 = v0;
        nat_lt(a125, a126)
    }
}

pub fn f24() -> u64 {
    2u64
}

pub fn f25(v0: u64) -> bool {
    let a127 = v0;
    let a128 = 80u64;
    if nat_eq(a127, a128) {
        true
    } else {
        let a129 = v0;
        let a130 = 443u64;
        nat_eq(a129, a130)
    }
}

pub fn f26() -> u64 {
    0u64
}

pub fn f27() -> u64 {
    3u64
}

pub fn f28(v0: u64, v1: u64) -> bool {
    let a131 = 8191u64;
    let a132 = v0;
    if if nat_lt(a131, a132) {
        let a133 = v0;
        let a134 = 16384u64;
        nat_lt(a133, a134)
    } else {
        false
    } {
        let a137 = {
            let a135 = v0;
            let a136 = 8194u64;
            nat_eq(a135, a136)
        };
        if bool_not(a137) {
            let a142 = {
                let a138 = v0;
                let a139 = 8193u64;
                if nat_eq(a138, a139) {
                    let a140 = v1;
                    let a141 = 3512u64;
                    nat_eq(a140, a141)
                } else {
                    false
                }
            };
            bool_not(a142)
        } else {
            false
        }
    } else {
        false
    }
}

pub fn run(p0: u64, p1: u64, p2: u64, p3: u64, p4: u64, p5: u64, p6: u64) -> u64 {
    f0(p0, p1, p2, p3, p4, p5, p6)
}
