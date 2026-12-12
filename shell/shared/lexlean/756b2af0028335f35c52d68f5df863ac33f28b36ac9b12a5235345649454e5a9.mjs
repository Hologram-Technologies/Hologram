// Projected by LexLean 8cc842abbc (ts-std, no certificate) from the model blake3:ef42b1da923299083311b630448a952f03bb4b31a567473c8946be27735e6c93; types removed. Do not edit: read by address.
export const names = ["OVERFLOW","kind","K_U8","K_U16","K_U32","K_U64","K_I8","K_I16","K_I32","K_I64","NAT_END","INT_LO","INT_HI","NONE","some","ok","err","cons","pair","nat","int","natAdd","natSub","natMul","natQuot","natRem","intAdd","intSub","intMul","intNeg","intQuot","intRem","big","out","fits","fixed","wrap","fxAdd","fxSub","fxMul","fxQuot","fxNeg","fxAnd","fxOr","fxXor","fxNot","fxShl","fxShr","convert","eq","cmpStr","compare","compareBytes","listAppend","bytesAppend","listLen","strLen","listIndex","bytesIndex","listSlice","bytesSlice","utf8Encode","utf8Decode","update","splitExact","join","formatDecimal","canonicalDecimal","parseInt64","parseFixed","bytesOf","unreachable","refuse","isNat","isInt","isFixed","isText","isTag"];
export const roots = {
"give": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2, v3) {
  const v4 = (2n < v2);
  if (v4) {
    return 1n;
  } else {
    const v5 = (v0 === 2n);
    if (v5) {
      const v6 = (v2 === 2n);
      if (v6) {
        return 1n;
      } else {
        const v8 = (v1 === 0n);
        let v7;
        if (v8) {
          const v9 = (v3 === 0n);
          v7 = v9;
        } else {
          const v10 = false;
          v7 = v10;
        }
        if (v7) {
          return 1n;
        } else {
          return 0n;
        }
      }
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2, a3) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  return f0(a0, a1, a2, a3);
}

return run;
},
"land": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2, v3, v4, v5) {
  const v6 = (v0 === 1n);
  if (v6) {
    return 3n;
  } else {
    const v7 = (v1 === 1n);
    if (v7) {
      return 3n;
    } else {
      const v8 = (v1 === 0n);
      if (v8) {
        return 3n;
      } else {
        const v9 = (v2 === 0n);
        if (v9) {
          return 3n;
        } else {
          const v10 = (v1 === 2n);
          if (v10) {
            return 1n;
          } else {
            const v11 = (v3 === 0n);
            if (v11) {
              return 1n;
            } else {
              const v12 = (v4 === 0n);
              if (v12) {
                return 3n;
              } else {
                const v13 = (v5 === 1n);
                if (v13) {
                  return 2n;
                } else {
                  const v15 = (v5 === 0n);
                  let v14;
                  if (v15) {
                    const v16 = (v1 === 3n);
                    if (v16) {
                      const v17 = (v4 < 3n);
                      v14 = v17;
                    } else {
                      const v18 = false;
                      v14 = v18;
                    }
                  } else {
                    const v19 = false;
                    v14 = v19;
                  }
                  if (v14) {
                    return 0n;
                  } else {
                    return 3n;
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
const ck0 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4, a5) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck0(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck0(a5)) refuse("run: argument 5 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5);
}

return run;
},
"may": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2, v3, v4, v5) {
  const v6 = (7n < v2);
  if (v6) {
    return 1n;
  } else {
    const v7 = (v0 === 0n);
    if (v7) {
      return 1n;
    } else {
      const v8 = (v0 === 1n);
      if (v8) {
        return 1n;
      } else {
        const v10 = (v1 === 0n);
        let v9;
        if (v10) {
          const v11 = (2n < v2);
          v9 = v11;
        } else {
          const v12 = false;
          v9 = v12;
        }
        if (v9) {
          return 1n;
        } else {
          const v13 = (v3 === 0n);
          if (v13) {
            return 1n;
          } else {
            const v15 = (v1 === 0n);
            let v14;
            if (v15) {
              const v16 = (v4 === 0n);
              v14 = v16;
            } else {
              const v17 = false;
              v14 = v17;
            }
            if (v14) {
              return 1n;
            } else {
              const v19 = (v2 === 5n);
              let v18;
              if (v19) {
                const v20 = (v5 === 0n);
                v18 = v20;
              } else {
                const v21 = false;
                v18 = v21;
              }
              if (v18) {
                return 1n;
              } else {
                const v22 = (v0 === 2n);
                if (v22) {
                  return 0n;
                } else {
                  return 1n;
                }
              }
            }
          }
        }
      }
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4, a5) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck0(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck0(a5)) refuse("run: argument 5 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5);
}

return run;
},
"seat": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2, v3) {
  const v5 = (v2 === 0n);
  let v4;
  if (v5) {
    const v6 = (v3 === 0n);
    v4 = v6;
  } else {
    const v7 = false;
    v4 = v7;
  }
  if (v4) {
    return 3n;
  } else {
    const v9 = (v0 === 0n);
    let v8;
    if (v9) {
      const v10 = (v1 === 0n);
      v8 = v10;
    } else {
      const v11 = false;
      v8 = v11;
    }
    if (v8) {
      return 0n;
    } else {
      const v13 = (v0 === 0n);
      let v12;
      if (v13) {
        const v14 = (v1 === 1n);
        v12 = v14;
      } else {
        const v15 = false;
        v12 = v15;
      }
      if (v12) {
        return 1n;
      } else {
        const v17 = (v0 === 0n);
        let v16;
        if (v17) {
          const v18 = (v3 === 1n);
          v16 = v18;
        } else {
          const v19 = false;
          v16 = v19;
        }
        if (v16) {
          return 0n;
        } else {
          const v20 = (v0 === 0n);
          if (v20) {
            return 3n;
          } else {
            const v22 = (v0 === 1n);
            let v21;
            if (v22) {
              const v23 = (v1 === 1n);
              v21 = v23;
            } else {
              const v24 = false;
              v21 = v24;
            }
            if (v21) {
              return 2n;
            } else {
              const v26 = (v0 === 1n);
              let v25;
              if (v26) {
                const v27 = (v1 === 0n);
                v25 = v27;
              } else {
                const v28 = false;
                v25 = v28;
              }
              if (v25) {
                return 1n;
              } else {
                const v30 = (v0 === 1n);
                let v29;
                if (v30) {
                  const v31 = (v3 === 1n);
                  v29 = v31;
                } else {
                  const v32 = false;
                  v29 = v32;
                }
                if (v29) {
                  return 2n;
                } else {
                  return 3n;
                }
              }
            }
          }
        }
      }
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2, a3) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  return f0(a0, a1, a2, a3);
}

return run;
}
};
