#![no_std]

use core::panic::PanicInfo;

#[cfg(target_arch = "wasm32")]
#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

#[cfg(not(target_arch = "wasm32"))]
#[panic_handler]
fn panic(_info: &PanicInfo) -> ! {
    loop {}
}

const FRAC_BITS: u32 = 32;
const ONE: i64 = 1i64 << 32;
const I64_MIN_128: i128 = i64::MIN as i128;
const I64_MAX_128: i128 = i64::MAX as i128;

// Exact Q32.32 constants matching src/fixed64.js bit-for-bit
const PI: i64 = 13_493_037_705;
const HALF_PI: i64 = 6_746_518_852;
const SIXTH_PI: i64 = 2_248_839_617;

const INV_2: i64 = 2_147_483_648;
const INV_6: i64 = 715_827_883;
const INV_24: i64 = 178_956_971;
const INV_120: i64 = 35_791_394;
const INV_720: i64 = 5_965_232;
const INV_5040: i64 = 852_176;
const INV_40320: i64 = 106_522;
const INV_362880: i64 = 11_836;
const INV_3628800: i64 = 1_184;
const INV_39916800: i64 = 108;

const TAN_PI_12: i64 = 1_150_832_824;
const TAN_PI_6: i64 = 2_479_700_525;
const ATAN_C3: i64 = 1_431_655_765;
const ATAN_C5: i64 = 858_993_459;
const ATAN_C7: i64 = 613_566_757;
const ATAN_C9: i64 = 477_218_588;
const ATAN_C11: i64 = 390_451_572;
const ATAN_C13: i64 = 330_382_100;

#[inline]
fn saturate_i64(x: i128) -> i64 {
    if x > I64_MAX_128 {
        i64::MAX
    } else if x < I64_MIN_128 {
        i64::MIN
    } else {
        x as i64
    }
}

#[inline]
fn abs_i64_saturating(a: i64) -> i64 {
    if a == i64::MIN {
        i64::MAX
    } else if a < 0 {
        -a
    } else {
        a
    }
}

#[inline]
fn clamp_i64(v: i64, lo: i64, hi: i64) -> i64 {
    if v < lo {
        lo
    } else if v > hi {
        hi
    } else {
        v
    }
}

#[inline]
fn div_round_even_i128(num: i128, den: i128) -> i128 {
    if den == 0 {
        return if num >= 0 { I64_MAX_128 } else { I64_MIN_128 };
    }
    let neg = (num < 0) != (den < 0);
    let a = num.unsigned_abs();
    let b = den.unsigned_abs();
    let mut q = a / b;
    let r = a % b;
    // Compare 2*r vs b without overflowing u128
    let half_b = b >> 1;
    let round_up = if (b & 1) == 0 {
        r > half_b || (r == half_b && (q & 1) == 1)
    } else {
        r > half_b
    };
    if round_up {
        q = q.saturating_add(1);
    }
    let qi = if q > (i128::MAX as u128) { i128::MAX } else { q as i128 };
    if neg { -qi } else { qi }
}

#[inline]
fn shr_round_even_i128(val: i128, bits: u32) -> i128 {
    if bits == 0 {
        return val;
    }
    let neg = val < 0;
    let a = val.unsigned_abs();
    let mask = (1u128 << bits) - 1;
    let half = 1u128 << (bits - 1);
    let mut q = a >> bits;
    let rem = a & mask;
    if rem > half || (rem == half && (q & 1) == 1) {
        q += 1;
    }
    let qi = q as i128;
    if neg { -qi } else { qi }
}

#[inline]
fn isqrt_u128(n: u128) -> u128 {
    if n == 0 {
        return 0;
    }
    if n < 4 {
        return 1;
    }
    let bit_len = 128 - n.leading_zeros();
    let mut x = 1u128 << ((bit_len + 1) >> 1);
    loop {
        let y = (x + n / x) >> 1;
        if y >= x {
            return x;
        }
        x = y;
    }
}

#[no_mangle]
pub extern "C" fn f64_add(a: i64, b: i64) -> i64 {
    saturate_i64((a as i128) + (b as i128))
}

#[no_mangle]
pub extern "C" fn f64_sub(a: i64, b: i64) -> i64 {
    saturate_i64((a as i128) - (b as i128))
}

#[no_mangle]
pub extern "C" fn f64_mul(a: i64, b: i64) -> i64 {
    saturate_i64(shr_round_even_i128((a as i128) * (b as i128), FRAC_BITS))
}

#[no_mangle]
pub extern "C" fn f64_div(a: i64, b: i64) -> i64 {
    if b == 0 {
        return if a >= 0 { i64::MAX } else { i64::MIN };
    }
    saturate_i64(div_round_even_i128((a as i128) << FRAC_BITS, b as i128))
}

#[no_mangle]
pub extern "C" fn f64_sqrt(x: i64) -> i64 {
    if x <= 0 {
        return 0;
    }
    let doubled = isqrt_u128((x as u128) << 34);
    saturate_i64(shr_round_even_i128(doubled as i128, 1))
}

#[inline]
fn sin_poly_small(u: i64) -> i64 {
    let u2 = f64_mul(u, u);
    let mut acc = INV_39916800;
    acc = INV_362880 - f64_mul(acc, u2);
    acc = INV_5040 - f64_mul(acc, u2);
    acc = INV_120 - f64_mul(acc, u2);
    acc = INV_6 - f64_mul(acc, u2);
    acc = ONE - f64_mul(acc, u2);
    clamp_i64(f64_mul(u, acc), -ONE, ONE)
}

#[inline]
fn cos_poly_small(u: i64) -> i64 {
    let u2 = f64_mul(u, u);
    let mut acc = INV_3628800;
    acc = INV_40320 - f64_mul(acc, u2);
    acc = INV_720 - f64_mul(acc, u2);
    acc = INV_24 - f64_mul(acc, u2);
    acc = INV_2 - f64_mul(acc, u2);
    clamp_i64(ONE - f64_mul(acc, u2), -ONE, ONE)
}

#[inline]
fn sin_cos_internal(rad: i64) -> (i64, i64) {
    let q = div_round_even_i128(rad as i128, HALF_PI as i128);
    let u = ((rad as i128) - q * (HALF_PI as i128)) as i64;
    let s = sin_poly_small(u);
    let c = cos_poly_small(u);
    let quad = ((q % 4) + 4) % 4;
    match quad {
        0 => (s, c),
        1 => (c, -s),
        2 => (-s, -c),
        _ => (-c, s),
    }
}

#[no_mangle]
pub extern "C" fn f64_sin(rad: i64) -> i64 {
    sin_cos_internal(rad).0
}

#[no_mangle]
pub extern "C" fn f64_cos(rad: i64) -> i64 {
    sin_cos_internal(rad).1
}

#[inline]
fn atan_unit(r: i64) -> i64 {
    let (t, offset) = if r > TAN_PI_12 {
        (f64_div(r - TAN_PI_6, ONE + f64_mul(r, TAN_PI_6)), SIXTH_PI)
    } else {
        (r, 0)
    };
    let t2 = f64_mul(t, t);
    let mut acc = ATAN_C13;
    acc = ATAN_C11 - f64_mul(acc, t2);
    acc = ATAN_C9 - f64_mul(acc, t2);
    acc = ATAN_C7 - f64_mul(acc, t2);
    acc = ATAN_C5 - f64_mul(acc, t2);
    acc = ATAN_C3 - f64_mul(acc, t2);
    acc = ONE - f64_mul(acc, t2);
    offset + f64_mul(t, acc)
}

#[no_mangle]
pub extern "C" fn f64_atan(x: i64) -> i64 {
    if x == 0 {
        return 0;
    }
    let ax = abs_i64_saturating(x);
    let res = if ax <= ONE {
        atan_unit(ax)
    } else {
        HALF_PI - atan_unit(f64_div(ONE, ax))
    };
    if x < 0 { -res } else { res }
}

#[no_mangle]
pub extern "C" fn f64_atan2(y: i64, x: i64) -> i64 {
    if x == 0 && y == 0 {
        return 0;
    }
    let ax = abs_i64_saturating(x);
    let ay = abs_i64_saturating(y);
    let mut base = if ax >= ay {
        atan_unit(f64_div(ay, ax))
    } else {
        HALF_PI - atan_unit(f64_div(ax, ay))
    };
    if x < 0 {
        base = PI - base;
    }
    if y < 0 { -base } else { base }
}

#[no_mangle]
pub extern "C" fn f64_asin(x: i64) -> i64 {
    let cx = clamp_i64(x, -ONE, ONE);
    let rem = ONE - f64_mul(cx, cx);
    f64_atan2(cx, f64_sqrt(rem))
}

#[no_mangle]
pub extern "C" fn f64_acos(x: i64) -> i64 {
    f64_sub(HALF_PI, f64_asin(x))
}

#[no_mangle]
pub extern "C" fn f64_vec3_dot(ax: i64, ay: i64, az: i64, bx: i64, by: i64, bz: i64) -> i64 {
    let sum = (ax as i128) * (bx as i128)
        + (ay as i128) * (by as i128)
        + (az as i128) * (bz as i128);
    saturate_i64(shr_round_even_i128(sum, FRAC_BITS))
}

#[no_mangle]
pub extern "C" fn f64_vec3_len(ax: i64, ay: i64, az: i64) -> i64 {
    f64_sqrt(f64_vec3_dot(ax, ay, az, ax, ay, az))
}

#[no_mangle]
pub extern "C" fn f64_point_to_segment_dist_sq(
    px: i64,
    py: i64,
    pz: i64,
    ax: i64,
    ay: i64,
    az: i64,
    bx: i64,
    by: i64,
    bz: i64,
) -> i64 {
    let abx = (bx as i128) - (ax as i128);
    let aby = (by as i128) - (ay as i128);
    let abz = (bz as i128) - (az as i128);
    let apx = (px as i128) - (ax as i128);
    let apy = (py as i128) - (ay as i128);
    let apz = (pz as i128) - (az as i128);

    let ab_len_sq = abx * abx + aby * aby + abz * abz;
    let (cx, cy, cz) = if ab_len_sq <= 0 {
        (ax as i128, ay as i128, az as i128)
    } else {
        let proj = apx * abx + apy * aby + apz * abz;
        if proj <= 0 {
            (ax as i128, ay as i128, az as i128)
        } else if proj >= ab_len_sq {
            (bx as i128, by as i128, bz as i128)
        } else {
            let mut t_q32 = if ab_len_sq > (1i128 << 92) {
                div_round_even_i128(proj, ab_len_sq >> FRAC_BITS)
            } else {
                div_round_even_i128(proj << FRAC_BITS, ab_len_sq)
            };
            if t_q32 < 0 {
                t_q32 = 0;
            } else if t_q32 > (ONE as i128) {
                t_q32 = ONE as i128;
            }
            (
                (ax as i128) + shr_round_even_i128(abx * t_q32, FRAC_BITS),
                (ay as i128) + shr_round_even_i128(aby * t_q32, FRAC_BITS),
                (az as i128) + shr_round_even_i128(abz * t_q32, FRAC_BITS),
            )
        }
    };

    let dx = (px as i128) - cx;
    let dy = (py as i128) - cy;
    let dz = (pz as i128) - cz;
    saturate_i64(shr_round_even_i128(dx * dx + dy * dy + dz * dz, FRAC_BITS))
}

#[no_mangle]
pub extern "C" fn f64_point_to_segment_hit(
    px: i64,
    py: i64,
    pz: i64,
    ax: i64,
    ay: i64,
    az: i64,
    bx: i64,
    by: i64,
    bz: i64,
    radius: i64,
) -> i32 {
    if radius < 0 {
        return 0;
    }
    let dist_sq = f64_point_to_segment_dist_sq(px, py, pz, ax, ay, az, bx, by, bz);
    let rad_sq = f64_mul(radius, radius);
    if dist_sq <= rad_sq { 1 } else { 0 }
}
