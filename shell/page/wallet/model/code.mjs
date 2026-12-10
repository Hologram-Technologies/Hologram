// Projected by LexLean 8cc842abbc (ts-std, no certificate) from the model blake3:700b89dba1ca2fcbfa2971c01bd07a11f0477c27892c2fde06515ea70548ba7d; types removed. Do not edit: the page checks these bytes against an address.
export const names = ["OVERFLOW","kind","K_U8","K_U16","K_U32","K_U64","K_I8","K_I16","K_I32","K_I64","NAT_END","INT_LO","INT_HI","NONE","some","ok","err","cons","pair","nat","int","natAdd","natSub","natMul","natQuot","natRem","intAdd","intSub","intMul","intNeg","intQuot","intRem","big","out","fits","fixed","wrap","fxAdd","fxSub","fxMul","fxQuot","fxNeg","fxAnd","fxOr","fxXor","fxNot","fxShl","fxShr","convert","eq","cmpStr","compare","compareBytes","listAppend","bytesAppend","listLen","strLen","listIndex","bytesIndex","listSlice","bytesSlice","utf8Encode","utf8Decode","update","splitExact","join","formatDecimal","canonicalDecimal","parseInt64","parseFixed","bytesOf","unreachable","refuse","isNat","isInt","isFixed","isText","isTag"];
export const roots = {
"activity": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {





function f0(v0) {
  const v1 = null;
  const v2 = f1(v0);
  const v3 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v1, f3: v2 });
  return v3;
}
function f1(v0) {
  if (v0 === null) {
    const v7 = null;
    return v7;
  } else {
    const v1 = v0.h;
    const v2 = v0.t;
    {
      const v3 = v1.f0;
      const v4 = v1.f1;
      const v5 = v1.f2;
      const v6 = v1.f3;
      const v8 = null;
      const v10 = (v3 === 1n);
      let v9;
      if (v10) {
        v9 = "\u{2193}";
      } else {
        v9 = "\u{2191}";
      }
      const v12 = (v3 === 1n);
      let v11;
      if (v12) {
        v11 = "in";
      } else {
        v11 = "out";
      }
      const v13 = Object.freeze({ c: 3, f0: 71n, f1: v11 });
      const v14 = null;
      const v15 = cons(v13, v14);
      const v16 = null;
      const v17 = Object.freeze({ c: 14, f0: 33n, f1: v9, f2: v15, f3: v16 });
      const v18 = null;
      const v20 = (v3 === 1n);
      let v19;
      if (v20) {
        v19 = "From";
      } else {
        v19 = "To";
      }
      const v21 = null;
      const v22 = null;
      const v23 = Object.freeze({ c: 14, f0: 36n, f1: v19, f2: v21, f3: v22 });
      const v24 = null;
      const v25 = null;
      const v26 = Object.freeze({ c: 14, f0: 36n, f1: v4, f2: v24, f3: v25 });
      const v27 = null;
      const v28 = null;
      const v29 = Object.freeze({ c: 14, f0: 37n, f1: v5, f2: v27, f3: v28 });
      const v30 = null;
      const v31 = cons(v29, v30);
      const v32 = cons(v26, v31);
      const v33 = cons(v23, v32);
      const v34 = Object.freeze({ c: 14, f0: 1n, f1: "", f2: v18, f3: v33 });
      const v36 = (v3 === 1n);
      let v35;
      if (v36) {
        v35 = "in";
      } else {
        v35 = "out";
      }
      const v37 = Object.freeze({ c: 3, f0: 71n, f1: v35 });
      const v38 = null;
      const v39 = cons(v37, v38);
      const v40 = null;
      const v41 = Object.freeze({ c: 14, f0: 1n, f1: v6, f2: v39, f3: v40 });
      const v42 = null;
      const v43 = cons(v41, v42);
      const v44 = cons(v34, v43);
      const v45 = cons(v17, v44);
      const v46 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v8, f3: v45 });
      const v47 = f1(v2);
      const v48 = cons(v46, v47);
      return v48;
    }
  }
}
const ck0 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck1(y.h)) return false; } return true; })();
const ck1 = (x) => (isTag(x, 0, 4) && ck2(x.f0) && ck3(x.f1) && ck3(x.f2) && ck3(x.f3));
const ck2 = (x) => isNat(x);
const ck3 = (x) => isText(x);
function run(a0) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  return f0(a0);
}

return run;
},
"affords": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2, v3, v4) {
  const v5 = (0n < v0);
  if (v5) {
    const v6 = (v1 < v2);
    if (v6) {
      return 0n;
    } else {
      const v7 = (v3 < v4);
      if (v7) {
        return 0n;
      } else {
        return 1n;
      }
    }
  } else {
    const v8 = natAdd(v2, v4);
    if (v8 === OVERFLOW) return OVERFLOW;
    const v9 = (v3 < v8);
    if (v9) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck0(a4)) refuse("run: argument 4 is not a value of its type");
  return f0(a0, a1, a2, a3, a4);
}

return run;
},
"approvable": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (v0 === 0n);
  if (v2) {
    return 0n;
  } else {
    const v3 = (0n < v1);
    if (v3) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"arrives": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (v0 < v1);
  if (v3) {
    return 0n;
  } else {
    const v4 = natAdd(v1, v2);
    if (v4 === OVERFLOW) return OVERFLOW;
    const v5 = (v4 < v0);
    if (v5) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"assets": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {





function f0(v0) {
  const v1 = null;
  const v2 = f1(v0, 0n);
  if (v2 === OVERFLOW) return OVERFLOW;
  const v3 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v1, f3: v2 });
  return v3;
}
function f1(v0, v1) {
  if (v0 === null) {
    const v9 = null;
    return v9;
  } else {
    const v2 = v0.h;
    const v3 = v0.t;
    {
      const v4 = v2.f0;
      const v5 = v2.f1;
      const v6 = v2.f2;
      const v7 = v2.f3;
      const v8 = v2.f4;
      const v10 = Object.freeze({ c: 7, f0: 0n, f1: 120n, f2: v1 });
      const v11 = Object.freeze({ c: 3, f0: 69n, f1: v6 });
      const v12 = null;
      const v13 = cons(v11, v12);
      const v14 = cons(v10, v13);
      const v15 = Object.freeze({ c: 3, f0: 71n, f1: v4 });
      const v16 = null;
      const v17 = cons(v15, v16);
      const v18 = null;
      const v19 = Object.freeze({ c: 14, f0: 33n, f1: v5, f2: v17, f3: v18 });
      const v20 = null;
      const v21 = null;
      const v22 = null;
      const v23 = Object.freeze({ c: 14, f0: 36n, f1: v6, f2: v21, f3: v22 });
      const v24 = null;
      const v25 = null;
      const v26 = Object.freeze({ c: 14, f0: 37n, f1: v7, f2: v24, f3: v25 });
      const v27 = null;
      const v28 = cons(v26, v27);
      const v29 = cons(v23, v28);
      const v30 = Object.freeze({ c: 14, f0: 1n, f1: "", f2: v20, f3: v29 });
      const v31 = null;
      const v32 = null;
      const v33 = Object.freeze({ c: 14, f0: 1n, f1: v8, f2: v31, f3: v32 });
      const v34 = null;
      const v35 = cons(v33, v34);
      const v36 = cons(v30, v35);
      const v37 = cons(v19, v36);
      const v38 = Object.freeze({ c: 14, f0: 27n, f1: "", f2: v14, f3: v37 });
      const v39 = natAdd(v1, 1n);
      if (v39 === OVERFLOW) return OVERFLOW;
      const v40 = f1(v3, v39);
      if (v40 === OVERFLOW) return OVERFLOW;
      const v41 = cons(v38, v40);
      return v41;
    }
  }
}
const ck0 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck1(y.h)) return false; } return true; })();
const ck1 = (x) => (isTag(x, 0, 5) && ck2(x.f0) && ck2(x.f1) && ck2(x.f2) && ck2(x.f3) && ck2(x.f4));
const ck2 = (x) => isText(x);
function run(a0) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  return f0(a0);
}

return run;
},
"borrowable": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (v0 === 0n);
  if (v2) {
    return 0n;
  } else {
    const v3 = natAdd(v0, v0);
    if (v3 === OVERFLOW) return OVERFLOW;
    const v4 = (v1 < v3);
    if (v4) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"bridgebox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2, v3, v4, v5, v6) {
  const v7 = null;
  const v8 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v9 = null;
  const v10 = cons(v8, v9);
  const v11 = null;
  const v12 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v10, f3: v11 });
  const v13 = null;
  const v14 = null;
  const v15 = Object.freeze({ c: 14, f0: 77n, f1: "Bridge", f2: v13, f3: v14 });
  const v16 = null;
  const v17 = null;
  const v18 = Object.freeze({ c: 14, f0: 2n, f1: "Move your USDT to another network. It arrives at your own address there, as the same dollar on that network.", f2: v16, f3: v17 });
  const v19 = null;
  const v20 = null;
  const v21 = null;
  const v22 = Object.freeze({ c: 14, f0: 61n, f1: "In your wallet", f2: v20, f3: v21 });
  const v23 = null;
  const v24 = null;
  const v25 = Object.freeze({ c: 14, f0: 62n, f1: v0, f2: v23, f3: v24 });
  const v26 = null;
  const v27 = null;
  const v28 = Object.freeze({ c: 14, f0: 61n, f1: "Goes to", f2: v26, f3: v27 });
  const v29 = null;
  const v30 = null;
  const v31 = Object.freeze({ c: 14, f0: 62n, f1: v1, f2: v29, f3: v30 });
  const v32 = null;
  const v33 = cons(v31, v32);
  const v34 = cons(v28, v33);
  const v35 = cons(v25, v34);
  const v36 = cons(v22, v35);
  const v37 = Object.freeze({ c: 14, f0: 60n, f1: "", f2: v19, f3: v36 });
  const v38 = null;
  const v39 = null;
  const v40 = null;
  const v41 = Object.freeze({ c: 14, f0: 1n, f1: "Amount", f2: v39, f3: v40 });
  const v42 = Object.freeze({ c: 2, f0: 43n, f1: 0n });
  const v43 = Object.freeze({ c: 2, f0: 46n, f1: 2n });
  const v44 = Object.freeze({ c: 3, f0: 70n, f1: "0" });
  const v45 = Object.freeze({ c: 2, f0: 45n, f1: 0n });
  const v46 = Object.freeze({ c: 3, f0: 71n, f1: v2 });
  const v47 = Object.freeze({ c: 7, f0: 1n, f1: 146n, f2: 0n });
  const v48 = null;
  const v49 = cons(v47, v48);
  const v50 = cons(v46, v49);
  const v51 = cons(v45, v50);
  const v52 = cons(v44, v51);
  const v53 = cons(v43, v52);
  const v54 = cons(v42, v53);
  const v55 = null;
  const v56 = Object.freeze({ c: 14, f0: 22n, f1: "", f2: v54, f3: v55 });
  const v57 = null;
  const v58 = cons(v56, v57);
  const v59 = cons(v41, v58);
  const v60 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v38, f3: v59 });
  const v62 = (0n < v6);
  let v61;
  if (v62) {
    const v63 = Object.freeze({ c: 0, f0: 2n });
    const v64 = null;
    const v65 = cons(v63, v64);
    const v66 = null;
    const v67 = Object.freeze({ c: 14, f0: 27n, f1: "Review", f2: v65, f3: v66 });
    v61 = v67;
  } else {
    const v68 = f1(v4, v5, 1n);
    const v69 = (v68 === 1n);
    if (v69) {
      const v70 = Object.freeze({ c: 7, f0: 0n, f1: 147n, f2: 0n });
      const v71 = null;
      const v72 = cons(v70, v71);
      const v73 = null;
      const v74 = Object.freeze({ c: 14, f0: 27n, f1: "Review", f2: v72, f3: v73 });
      v61 = v74;
    } else {
      const v75 = Object.freeze({ c: 0, f0: 2n });
      const v76 = null;
      const v77 = cons(v75, v76);
      const v78 = null;
      const v79 = Object.freeze({ c: 14, f0: 27n, f1: "Review", f2: v77, f3: v78 });
      v61 = v79;
    }
  }
  const v80 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v81 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v82 = null;
  const v83 = cons(v81, v82);
  const v84 = cons(v80, v83);
  const v85 = null;
  const v86 = Object.freeze({ c: 14, f0: 2n, f1: v3, f2: v84, f3: v85 });
  const v87 = null;
  const v88 = cons(v86, v87);
  const v89 = cons(v61, v88);
  const v90 = cons(v60, v89);
  const v91 = cons(v37, v90);
  const v92 = cons(v18, v91);
  const v93 = cons(v15, v92);
  const v94 = cons(v12, v93);
  const v95 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v7, f3: v94 });
  return v95;
}
function f1(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v1 < v0);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 === 0n);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
const ck0 = (x) => isText(x);
const ck1 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4, a5, a6) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck1(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck1(a5)) refuse("run: argument 5 is not a value of its type");
  if (!ck1(a6)) refuse("run: argument 6 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5, a6);
}

return run;
},
"card": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {





function f0(v0, v1, v2) {
  const v3 = null;
  const v4 = null;
  const v5 = null;
  const v6 = null;
  const v7 = Object.freeze({ c: 14, f0: 1n, f1: "Wallet", f2: v5, f3: v6 });
  const v8 = null;
  const v9 = null;
  const v10 = Object.freeze({ c: 14, f0: 36n, f1: v0, f2: v8, f3: v9 });
  const v11 = null;
  const v12 = cons(v10, v11);
  const v13 = cons(v7, v12);
  const v14 = Object.freeze({ c: 14, f0: 6n, f1: "", f2: v4, f3: v13 });
  const v15 = null;
  const v16 = f1(v2, 0n);
  if (v16 === OVERFLOW) return OVERFLOW;
  const v17 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v15, f3: v16 });
  const v19 = strLen(v1);
  const v20 = (v19 === 0n);
  let v18;
  if (v20) {
    const v21 = null;
    const v22 = null;
    const v23 = Object.freeze({ c: 14, f0: 1n, f1: "", f2: v21, f3: v22 });
    v18 = v23;
  } else {
    const v24 = null;
    const v25 = null;
    const v26 = Object.freeze({ c: 14, f0: 37n, f1: v1, f2: v24, f3: v25 });
    v18 = v26;
  }
  const v27 = null;
  const v28 = cons(v18, v27);
  const v29 = cons(v17, v28);
  const v30 = cons(v14, v29);
  const v31 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v3, f3: v30 });
  return v31;
}
function f1(v0, v1) {
  if (v0 === null) {
    const v9 = null;
    return v9;
  } else {
    const v2 = v0.h;
    const v3 = v0.t;
    {
      const v4 = v2.f0;
      const v5 = v2.f1;
      const v6 = v2.f2;
      const v7 = v2.f3;
      const v8 = v2.f4;
      const v10 = Object.freeze({ c: 7, f0: 0n, f1: 120n, f2: v1 });
      const v11 = Object.freeze({ c: 3, f0: 69n, f1: v6 });
      const v12 = null;
      const v13 = cons(v11, v12);
      const v14 = cons(v10, v13);
      const v15 = Object.freeze({ c: 3, f0: 71n, f1: v4 });
      const v16 = null;
      const v17 = cons(v15, v16);
      const v18 = null;
      const v19 = Object.freeze({ c: 14, f0: 33n, f1: v5, f2: v17, f3: v18 });
      const v20 = null;
      const v21 = null;
      const v22 = null;
      const v23 = Object.freeze({ c: 14, f0: 36n, f1: v6, f2: v21, f3: v22 });
      const v24 = null;
      const v25 = null;
      const v26 = Object.freeze({ c: 14, f0: 37n, f1: v7, f2: v24, f3: v25 });
      const v27 = null;
      const v28 = cons(v26, v27);
      const v29 = cons(v23, v28);
      const v30 = Object.freeze({ c: 14, f0: 1n, f1: "", f2: v20, f3: v29 });
      const v31 = null;
      const v32 = null;
      const v33 = Object.freeze({ c: 14, f0: 1n, f1: v8, f2: v31, f3: v32 });
      const v34 = null;
      const v35 = cons(v33, v34);
      const v36 = cons(v30, v35);
      const v37 = cons(v19, v36);
      const v38 = Object.freeze({ c: 14, f0: 27n, f1: "", f2: v14, f3: v37 });
      const v39 = natAdd(v1, 1n);
      if (v39 === OVERFLOW) return OVERFLOW;
      const v40 = f1(v3, v39);
      if (v40 === OVERFLOW) return OVERFLOW;
      const v41 = cons(v38, v40);
      return v41;
    }
  }
}
const ck0 = (x) => isText(x);
const ck1 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck2(y.h)) return false; } return true; })();
const ck2 = (x) => (isTag(x, 0, 5) && ck0(x.f0) && ck0(x.f1) && ck0(x.f2) && ck0(x.f3) && ck0(x.f4));
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck1(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"cheaper": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2, v3) {
  const v4 = (v0 === 0n);
  if (v4) {
    const v5 = (v2 === 0n);
    if (v5) {
      return 0n;
    } else {
      return 2n;
    }
  } else {
    const v6 = (v2 === 0n);
    if (v6) {
      return 1n;
    } else {
      const v7 = (v3 < v1);
      if (v7) {
        return 2n;
      } else {
        return 1n;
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
},
"earnbox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2, v3, v4, v5, v6, v7) {
  const v8 = null;
  const v9 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v10 = null;
  const v11 = cons(v9, v10);
  const v12 = null;
  const v13 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v11, f3: v12 });
  const v14 = null;
  const v15 = null;
  const v16 = Object.freeze({ c: 14, f0: 77n, f1: "Earn", f2: v14, f3: v15 });
  const v17 = null;
  const v18 = null;
  const v19 = Object.freeze({ c: 14, f0: 2n, f1: "Lend your USDT to Aave and take it back when you like. While it is lent, Aave holds it, not this wallet.", f2: v17, f3: v18 });
  const v20 = null;
  const v21 = null;
  const v22 = null;
  const v23 = Object.freeze({ c: 14, f0: 61n, f1: "Lent", f2: v21, f3: v22 });
  const v24 = null;
  const v25 = null;
  const v26 = Object.freeze({ c: 14, f0: 62n, f1: v0, f2: v24, f3: v25 });
  const v27 = null;
  const v28 = null;
  const v29 = Object.freeze({ c: 14, f0: 61n, f1: "In your wallet", f2: v27, f3: v28 });
  const v30 = null;
  const v31 = null;
  const v32 = Object.freeze({ c: 14, f0: 62n, f1: v1, f2: v30, f3: v31 });
  const v33 = null;
  const v34 = cons(v32, v33);
  const v35 = cons(v29, v34);
  const v36 = cons(v26, v35);
  const v37 = cons(v23, v36);
  const v38 = Object.freeze({ c: 14, f0: 60n, f1: "", f2: v20, f3: v37 });
  const v39 = null;
  const v40 = null;
  const v41 = null;
  const v42 = Object.freeze({ c: 14, f0: 1n, f1: "Amount", f2: v40, f3: v41 });
  const v43 = Object.freeze({ c: 2, f0: 43n, f1: 0n });
  const v44 = Object.freeze({ c: 2, f0: 46n, f1: 2n });
  const v45 = Object.freeze({ c: 3, f0: 70n, f1: "0" });
  const v46 = Object.freeze({ c: 2, f0: 45n, f1: 0n });
  const v47 = Object.freeze({ c: 3, f0: 71n, f1: v2 });
  const v48 = Object.freeze({ c: 7, f0: 1n, f1: 140n, f2: 0n });
  const v49 = null;
  const v50 = cons(v48, v49);
  const v51 = cons(v47, v50);
  const v52 = cons(v46, v51);
  const v53 = cons(v45, v52);
  const v54 = cons(v44, v53);
  const v55 = cons(v43, v54);
  const v56 = null;
  const v57 = Object.freeze({ c: 14, f0: 22n, f1: "", f2: v55, f3: v56 });
  const v58 = null;
  const v59 = cons(v57, v58);
  const v60 = cons(v42, v59);
  const v61 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v39, f3: v60 });
  const v62 = null;
  const v64 = (0n < v7);
  let v63;
  if (v64) {
    const v65 = Object.freeze({ c: 0, f0: 2n });
    const v66 = null;
    const v67 = cons(v65, v66);
    const v68 = null;
    const v69 = Object.freeze({ c: 14, f0: 27n, f1: "Lend", f2: v67, f3: v68 });
    v63 = v69;
  } else {
    const v70 = f1(v4, v5, 1n);
    const v71 = (v70 === 1n);
    if (v71) {
      const v72 = Object.freeze({ c: 7, f0: 0n, f1: 141n, f2: 0n });
      const v73 = null;
      const v74 = cons(v72, v73);
      const v75 = null;
      const v76 = Object.freeze({ c: 14, f0: 27n, f1: "Lend", f2: v74, f3: v75 });
      v63 = v76;
    } else {
      const v77 = Object.freeze({ c: 0, f0: 2n });
      const v78 = null;
      const v79 = cons(v77, v78);
      const v80 = null;
      const v81 = Object.freeze({ c: 14, f0: 27n, f1: "Lend", f2: v79, f3: v80 });
      v63 = v81;
    }
  }
  const v83 = (0n < v7);
  let v82;
  if (v83) {
    const v84 = Object.freeze({ c: 0, f0: 2n });
    const v85 = null;
    const v86 = cons(v84, v85);
    const v87 = null;
    const v88 = Object.freeze({ c: 14, f0: 27n, f1: "Take back", f2: v86, f3: v87 });
    v82 = v88;
  } else {
    const v89 = f2(v6, v4);
    const v90 = (v89 === 1n);
    if (v90) {
      const v91 = Object.freeze({ c: 7, f0: 0n, f1: 142n, f2: 0n });
      const v92 = null;
      const v93 = cons(v91, v92);
      const v94 = null;
      const v95 = Object.freeze({ c: 14, f0: 27n, f1: "Take back", f2: v93, f3: v94 });
      v82 = v95;
    } else {
      const v96 = Object.freeze({ c: 0, f0: 2n });
      const v97 = null;
      const v98 = cons(v96, v97);
      const v99 = null;
      const v100 = Object.freeze({ c: 14, f0: 27n, f1: "Take back", f2: v98, f3: v99 });
      v82 = v100;
    }
  }
  const v101 = null;
  const v102 = cons(v82, v101);
  const v103 = cons(v63, v102);
  const v104 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v62, f3: v103 });
  const v105 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v106 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v107 = null;
  const v108 = cons(v106, v107);
  const v109 = cons(v105, v108);
  const v110 = null;
  const v111 = Object.freeze({ c: 14, f0: 2n, f1: v3, f2: v109, f3: v110 });
  const v112 = null;
  const v113 = cons(v111, v112);
  const v114 = cons(v104, v113);
  const v115 = cons(v61, v114);
  const v116 = cons(v38, v115);
  const v117 = cons(v19, v116);
  const v118 = cons(v16, v117);
  const v119 = cons(v13, v118);
  const v120 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v8, f3: v119 });
  return v120;
}
function f1(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v1 < v0);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 === 0n);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
function f2(v0, v1) {
  const v2 = (v1 === 0n);
  if (v2) {
    return 0n;
  } else {
    const v3 = (v0 < v1);
    if (v3) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => isText(x);
const ck1 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4, a5, a6, a7) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck1(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck1(a5)) refuse("run: argument 5 is not a value of its type");
  if (!ck1(a6)) refuse("run: argument 6 is not a value of its type");
  if (!ck1(a7)) refuse("run: argument 7 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5, a6, a7);
}

return run;
},
"forgetbox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1) {
  const v2 = (0n < v0);
  if (v2) {
    const v3 = null;
    const v4 = null;
    const v5 = null;
    const v6 = Object.freeze({ c: 14, f0: 2n, f1: v1, f2: v4, f3: v5 });
    const v7 = Object.freeze({ c: 7, f0: 0n, f1: 148n, f2: 0n });
    const v8 = null;
    const v9 = cons(v7, v8);
    const v10 = null;
    const v11 = Object.freeze({ c: 14, f0: 27n, f1: "Remove", f2: v9, f3: v10 });
    const v12 = null;
    const v13 = cons(v11, v12);
    const v14 = cons(v6, v13);
    const v15 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v3, f3: v14 });
    return v15;
  } else {
    const v16 = null;
    const v17 = null;
    const v18 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v16, f3: v17 });
    return v18;
  }
}
const ck0 = (x) => isNat(x);
const ck1 = (x) => isText(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"gate": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v1 === 0n);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 === 0n);
      if (v5) {
        return 1n;
      } else {
        return 2n;
      }
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"homefoot": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2) {
  const v3 = (v0 === 2n);
  if (v3) {
    const v4 = null;
    const v6 = (0n < v1);
    let v5;
    if (v6) {
      const v7 = Object.freeze({ c: 7, f0: 0n, f1: 137n, f2: 0n });
      const v8 = null;
      const v9 = cons(v7, v8);
      const v10 = null;
      const v11 = Object.freeze({ c: 14, f0: 27n, f1: "Earn", f2: v9, f3: v10 });
      const v13 = (0n < v2);
      let v12;
      if (v13) {
        const v14 = Object.freeze({ c: 7, f0: 0n, f1: 138n, f2: 0n });
        const v15 = null;
        const v16 = cons(v14, v15);
        const v17 = null;
        const v18 = Object.freeze({ c: 14, f0: 27n, f1: "Bridge", f2: v16, f3: v17 });
        const v19 = Object.freeze({ c: 7, f0: 0n, f1: 139n, f2: 0n });
        const v20 = null;
        const v21 = cons(v19, v20);
        const v22 = null;
        const v23 = Object.freeze({ c: 14, f0: 27n, f1: "Sign a message", f2: v21, f3: v22 });
        const v24 = Object.freeze({ c: 7, f0: 0n, f1: 135n, f2: 0n });
        const v25 = null;
        const v26 = cons(v24, v25);
        const v27 = null;
        const v28 = Object.freeze({ c: 14, f0: 27n, f1: "Recovery words", f2: v26, f3: v27 });
        const v29 = null;
        const v30 = cons(v28, v29);
        const v31 = cons(v23, v30);
        const v32 = cons(v18, v31);
        v12 = v32;
      } else {
        const v33 = Object.freeze({ c: 7, f0: 0n, f1: 139n, f2: 0n });
        const v34 = null;
        const v35 = cons(v33, v34);
        const v36 = null;
        const v37 = Object.freeze({ c: 14, f0: 27n, f1: "Sign a message", f2: v35, f3: v36 });
        const v38 = Object.freeze({ c: 7, f0: 0n, f1: 135n, f2: 0n });
        const v39 = null;
        const v40 = cons(v38, v39);
        const v41 = null;
        const v42 = Object.freeze({ c: 14, f0: 27n, f1: "Recovery words", f2: v40, f3: v41 });
        const v43 = null;
        const v44 = cons(v42, v43);
        const v45 = cons(v37, v44);
        v12 = v45;
      }
      const v46 = cons(v11, v12);
      v5 = v46;
    } else {
      const v47 = (0n < v2);
      if (v47) {
        const v48 = Object.freeze({ c: 7, f0: 0n, f1: 138n, f2: 0n });
        const v49 = null;
        const v50 = cons(v48, v49);
        const v51 = null;
        const v52 = Object.freeze({ c: 14, f0: 27n, f1: "Bridge", f2: v50, f3: v51 });
        const v53 = Object.freeze({ c: 7, f0: 0n, f1: 139n, f2: 0n });
        const v54 = null;
        const v55 = cons(v53, v54);
        const v56 = null;
        const v57 = Object.freeze({ c: 14, f0: 27n, f1: "Sign a message", f2: v55, f3: v56 });
        const v58 = Object.freeze({ c: 7, f0: 0n, f1: 135n, f2: 0n });
        const v59 = null;
        const v60 = cons(v58, v59);
        const v61 = null;
        const v62 = Object.freeze({ c: 14, f0: 27n, f1: "Recovery words", f2: v60, f3: v61 });
        const v63 = null;
        const v64 = cons(v62, v63);
        const v65 = cons(v57, v64);
        const v66 = cons(v52, v65);
        v5 = v66;
      } else {
        const v67 = Object.freeze({ c: 7, f0: 0n, f1: 139n, f2: 0n });
        const v68 = null;
        const v69 = cons(v67, v68);
        const v70 = null;
        const v71 = Object.freeze({ c: 14, f0: 27n, f1: "Sign a message", f2: v69, f3: v70 });
        const v72 = Object.freeze({ c: 7, f0: 0n, f1: 135n, f2: 0n });
        const v73 = null;
        const v74 = cons(v72, v73);
        const v75 = null;
        const v76 = Object.freeze({ c: 14, f0: 27n, f1: "Recovery words", f2: v74, f3: v75 });
        const v77 = null;
        const v78 = cons(v76, v77);
        const v79 = cons(v71, v78);
        v5 = v79;
      }
    }
    const v80 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v4, f3: v5 });
    return v80;
  } else {
    const v81 = null;
    const v82 = null;
    const v83 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v81, f3: v82 });
    return v83;
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"homehead": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0) {
  const v1 = null;
  const v2 = null;
  const v3 = null;
  const v4 = Object.freeze({ c: 14, f0: 2n, f1: "Total", f2: v2, f3: v3 });
  const v5 = null;
  const v6 = null;
  const v7 = Object.freeze({ c: 14, f0: 2n, f1: v0, f2: v5, f3: v6 });
  const v8 = null;
  const v9 = Object.freeze({ c: 7, f0: 0n, f1: 130n, f2: 0n });
  const v10 = null;
  const v11 = cons(v9, v10);
  const v12 = null;
  const v13 = Object.freeze({ c: 14, f0: 27n, f1: "Send", f2: v11, f3: v12 });
  const v14 = Object.freeze({ c: 7, f0: 0n, f1: 131n, f2: 0n });
  const v15 = null;
  const v16 = cons(v14, v15);
  const v17 = null;
  const v18 = Object.freeze({ c: 14, f0: 27n, f1: "Receive", f2: v16, f3: v17 });
  const v19 = null;
  const v20 = cons(v18, v19);
  const v21 = cons(v13, v20);
  const v22 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v8, f3: v21 });
  const v23 = null;
  const v24 = cons(v22, v23);
  const v25 = cons(v7, v24);
  const v26 = cons(v4, v25);
  const v27 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v1, f3: v26 });
  return v27;
}
const ck0 = (x) => isText(x);
function run(a0) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  return f0(a0);
}

return run;
},
"keepbox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2, v3, v4) {
  const v5 = (v0 === 0n);
  if (v5) {
    const v6 = null;
    const v7 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
    const v8 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
    const v9 = null;
    const v10 = cons(v8, v9);
    const v11 = cons(v7, v10);
    const v12 = null;
    const v13 = Object.freeze({ c: 14, f0: 2n, f1: v4, f2: v11, f3: v12 });
    const v14 = null;
    const v15 = cons(v13, v14);
    const v16 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v6, f3: v15 });
    return v16;
  } else {
    const v17 = null;
    const v18 = null;
    const v19 = null;
    const v20 = null;
    const v21 = Object.freeze({ c: 14, f0: 1n, f1: "Save this address as", f2: v19, f3: v20 });
    const v22 = Object.freeze({ c: 2, f0: 43n, f1: 0n });
    const v23 = Object.freeze({ c: 3, f0: 70n, f1: "A name" });
    const v24 = Object.freeze({ c: 2, f0: 45n, f1: 0n });
    const v25 = Object.freeze({ c: 2, f0: 54n, f1: 0n });
    const v26 = Object.freeze({ c: 1, f0: 22n, f1: 40n });
    const v27 = Object.freeze({ c: 3, f0: 71n, f1: v1 });
    const v28 = Object.freeze({ c: 7, f0: 1n, f1: 127n, f2: 0n });
    const v29 = null;
    const v30 = cons(v28, v29);
    const v31 = cons(v27, v30);
    const v32 = cons(v26, v31);
    const v33 = cons(v25, v32);
    const v34 = cons(v24, v33);
    const v35 = cons(v23, v34);
    const v36 = cons(v22, v35);
    const v37 = null;
    const v38 = Object.freeze({ c: 14, f0: 22n, f1: "", f2: v36, f3: v37 });
    const v39 = null;
    const v40 = cons(v38, v39);
    const v41 = cons(v21, v40);
    const v42 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v18, f3: v41 });
    const v44 = strLen(v1);
    const v45 = f1(v44, v2, v3);
    const v46 = (v45 === 1n);
    let v43;
    if (v46) {
      const v47 = Object.freeze({ c: 7, f0: 0n, f1: 128n, f2: 0n });
      const v48 = null;
      const v49 = cons(v47, v48);
      const v50 = null;
      const v51 = Object.freeze({ c: 14, f0: 27n, f1: "Save", f2: v49, f3: v50 });
      v43 = v51;
    } else {
      const v52 = Object.freeze({ c: 0, f0: 2n });
      const v53 = null;
      const v54 = cons(v52, v53);
      const v55 = null;
      const v56 = Object.freeze({ c: 14, f0: 27n, f1: "Save", f2: v54, f3: v55 });
      v43 = v56;
    }
    const v57 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
    const v58 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
    const v59 = null;
    const v60 = cons(v58, v59);
    const v61 = cons(v57, v60);
    const v62 = null;
    const v63 = Object.freeze({ c: 14, f0: 2n, f1: v4, f2: v61, f3: v62 });
    const v64 = null;
    const v65 = cons(v63, v64);
    const v66 = cons(v43, v65);
    const v67 = cons(v42, v66);
    const v68 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v17, f3: v67 });
    return v68;
  }
}
function f1(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (0n < v1);
    if (v4) {
      const v5 = (0n < v2);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    } else {
      return 0n;
    }
  }
}
const ck0 = (x) => isNat(x);
const ck1 = (x) => isText(x);
function run(a0, a1, a2, a3, a4) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck1(a4)) refuse("run: argument 4 is not a value of its type");
  return f0(a0, a1, a2, a3, a4);
}

return run;
},
"loanbox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9) {
  const v10 = null;
  const v11 = null;
  const v12 = null;
  const v13 = Object.freeze({ c: 14, f0: 77n, f1: "Borrow", f2: v11, f3: v12 });
  const v14 = null;
  const v15 = null;
  const v16 = Object.freeze({ c: 14, f0: 2n, f1: "Borrow USDT against what you lent. You pay it back with interest. If the loan grows too large against what you lent, Aave sells some of what you lent to cover it. This wallet lets you borrow at most half of what Aave would allow.", f2: v14, f3: v15 });
  const v17 = null;
  const v18 = null;
  const v19 = null;
  const v20 = Object.freeze({ c: 14, f0: 61n, f1: "You owe", f2: v18, f3: v19 });
  const v21 = null;
  const v22 = null;
  const v23 = Object.freeze({ c: 14, f0: 62n, f1: v0, f2: v21, f3: v22 });
  const v24 = null;
  const v25 = null;
  const v26 = Object.freeze({ c: 14, f0: 61n, f1: "You can borrow", f2: v24, f3: v25 });
  const v27 = null;
  const v28 = null;
  const v29 = Object.freeze({ c: 14, f0: 62n, f1: v1, f2: v27, f3: v28 });
  const v30 = null;
  const v31 = null;
  const v32 = Object.freeze({ c: 14, f0: 61n, f1: "Safety", f2: v30, f3: v31 });
  const v33 = null;
  const v34 = null;
  const v35 = Object.freeze({ c: 14, f0: 62n, f1: v2, f2: v33, f3: v34 });
  const v36 = null;
  const v37 = cons(v35, v36);
  const v38 = cons(v32, v37);
  const v39 = cons(v29, v38);
  const v40 = cons(v26, v39);
  const v41 = cons(v23, v40);
  const v42 = cons(v20, v41);
  const v43 = Object.freeze({ c: 14, f0: 60n, f1: "", f2: v17, f3: v42 });
  const v44 = null;
  const v45 = null;
  const v46 = null;
  const v47 = Object.freeze({ c: 14, f0: 1n, f1: "Amount", f2: v45, f3: v46 });
  const v48 = Object.freeze({ c: 2, f0: 43n, f1: 0n });
  const v49 = Object.freeze({ c: 2, f0: 46n, f1: 2n });
  const v50 = Object.freeze({ c: 3, f0: 70n, f1: "0" });
  const v51 = Object.freeze({ c: 2, f0: 45n, f1: 0n });
  const v52 = Object.freeze({ c: 3, f0: 71n, f1: v3 });
  const v53 = Object.freeze({ c: 7, f0: 1n, f1: 152n, f2: 0n });
  const v54 = null;
  const v55 = cons(v53, v54);
  const v56 = cons(v52, v55);
  const v57 = cons(v51, v56);
  const v58 = cons(v50, v57);
  const v59 = cons(v49, v58);
  const v60 = cons(v48, v59);
  const v61 = null;
  const v62 = Object.freeze({ c: 14, f0: 22n, f1: "", f2: v60, f3: v61 });
  const v63 = null;
  const v64 = cons(v62, v63);
  const v65 = cons(v47, v64);
  const v66 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v44, f3: v65 });
  const v67 = null;
  const v69 = (0n < v9);
  let v68;
  if (v69) {
    const v70 = Object.freeze({ c: 0, f0: 2n });
    const v71 = null;
    const v72 = cons(v70, v71);
    const v73 = null;
    const v74 = Object.freeze({ c: 14, f0: 27n, f1: "Borrow", f2: v72, f3: v73 });
    v68 = v74;
  } else {
    const v75 = f1(v5, v8);
    if (v75 === OVERFLOW) return OVERFLOW;
    const v76 = (v75 === 1n);
    if (v76) {
      const v77 = Object.freeze({ c: 7, f0: 0n, f1: 153n, f2: 0n });
      const v78 = null;
      const v79 = cons(v77, v78);
      const v80 = null;
      const v81 = Object.freeze({ c: 14, f0: 27n, f1: "Borrow", f2: v79, f3: v80 });
      v68 = v81;
    } else {
      const v82 = Object.freeze({ c: 0, f0: 2n });
      const v83 = null;
      const v84 = cons(v82, v83);
      const v85 = null;
      const v86 = Object.freeze({ c: 14, f0: 27n, f1: "Borrow", f2: v84, f3: v85 });
      v68 = v86;
    }
  }
  const v88 = (0n < v9);
  let v87;
  if (v88) {
    const v89 = Object.freeze({ c: 0, f0: 2n });
    const v90 = null;
    const v91 = cons(v89, v90);
    const v92 = null;
    const v93 = Object.freeze({ c: 14, f0: 27n, f1: "Repay", f2: v91, f3: v92 });
    v87 = v93;
  } else {
    const v94 = f2(v7, v5, v6);
    const v95 = (v94 === 1n);
    if (v95) {
      const v96 = Object.freeze({ c: 7, f0: 0n, f1: 154n, f2: 0n });
      const v97 = null;
      const v98 = cons(v96, v97);
      const v99 = null;
      const v100 = Object.freeze({ c: 14, f0: 27n, f1: "Repay", f2: v98, f3: v99 });
      v87 = v100;
    } else {
      const v101 = Object.freeze({ c: 0, f0: 2n });
      const v102 = null;
      const v103 = cons(v101, v102);
      const v104 = null;
      const v105 = Object.freeze({ c: 14, f0: 27n, f1: "Repay", f2: v103, f3: v104 });
      v87 = v105;
    }
  }
  const v106 = null;
  const v107 = cons(v87, v106);
  const v108 = cons(v68, v107);
  const v109 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v67, f3: v108 });
  const v110 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v111 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v112 = null;
  const v113 = cons(v111, v112);
  const v114 = cons(v110, v113);
  const v115 = null;
  const v116 = Object.freeze({ c: 14, f0: 2n, f1: v4, f2: v114, f3: v115 });
  const v117 = null;
  const v118 = cons(v116, v117);
  const v119 = cons(v109, v118);
  const v120 = cons(v66, v119);
  const v121 = cons(v43, v120);
  const v122 = cons(v16, v121);
  const v123 = cons(v13, v122);
  const v124 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v10, f3: v123 });
  return v124;
}
function f1(v0, v1) {
  const v2 = (v0 === 0n);
  if (v2) {
    return 0n;
  } else {
    const v3 = natAdd(v0, v0);
    if (v3 === OVERFLOW) return OVERFLOW;
    const v4 = (v1 < v3);
    if (v4) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
function f2(v0, v1, v2) {
  const v3 = (v1 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v0 < v1);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 < v1);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
const ck0 = (x) => isText(x);
const ck1 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4, a5, a6, a7, a8, a9) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck0(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck1(a5)) refuse("run: argument 5 is not a value of its type");
  if (!ck1(a6)) refuse("run: argument 6 is not a value of its type");
  if (!ck1(a7)) refuse("run: argument 7 is not a value of its type");
  if (!ck1(a8)) refuse("run: argument 8 is not a value of its type");
  if (!ck1(a9)) refuse("run: argument 9 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5, a6, a7, a8, a9);
}

return run;
},
"nextscreen": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (v1 === 130n);
  if (v3) {
    return 1n;
  } else {
    const v4 = (v1 === 131n);
    if (v4) {
      return 3n;
    } else {
      const v5 = (v1 === 135n);
      if (v5) {
        return 4n;
      } else {
        const v6 = (v1 === 137n);
        if (v6) {
          return 5n;
        } else {
          const v7 = (v1 === 138n);
          if (v7) {
            return 7n;
          } else {
            const v8 = (v1 === 139n);
            if (v8) {
              return 8n;
            } else {
              const v9 = (v1 === 143n);
              if (v9) {
                return 6n;
              } else {
                const v10 = (v1 === 132n);
                if (v10) {
                  const v11 = (v0 === 2n);
                  if (v11) {
                    return 1n;
                  } else {
                    return 0n;
                  }
                } else {
                  const v12 = (v1 === 133n);
                  if (v12) {
                    const v13 = (v0 === 1n);
                    if (v13) {
                      const v14 = (0n < v2);
                      if (v14) {
                        return 2n;
                      } else {
                        return 1n;
                      }
                    } else {
                      const v15 = (v0 === 5n);
                      if (v15) {
                        const v16 = (0n < v2);
                        if (v16) {
                          return 2n;
                        } else {
                          return 5n;
                        }
                      } else {
                        const v17 = (v0 === 7n);
                        if (v17) {
                          const v18 = (0n < v2);
                          if (v18) {
                            return 2n;
                          } else {
                            return 7n;
                          }
                        } else {
                          return v0;
                        }
                      }
                    }
                  } else {
                    const v19 = (v1 === 134n);
                    if (v19) {
                      return 0n;
                    } else {
                      return v0;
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
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"offers": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (0n < v0);
  if (v3) {
    const v4 = (0n < v1);
    if (v4) {
      const v5 = (0n < v2);
      if (v5) {
        return 1n;
      } else {
        return 0n;
      }
    } else {
      return 0n;
    }
  } else {
    return 0n;
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"pagetop": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0) {
  const v1 = null;
  const v2 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v3 = null;
  const v4 = cons(v2, v3);
  const v5 = null;
  const v6 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v4, f3: v5 });
  const v7 = null;
  const v8 = null;
  const v9 = Object.freeze({ c: 14, f0: 77n, f1: v0, f2: v7, f3: v8 });
  const v10 = null;
  const v11 = cons(v9, v10);
  const v12 = cons(v6, v11);
  const v13 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v1, f3: v12 });
  return v13;
}
const ck0 = (x) => isText(x);
function run(a0) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  return f0(a0);
}

return run;
},
"permits": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (0n < v1);
  if (v2) {
    return 1n;
  } else {
    const v3 = (0n < v0);
    if (v3) {
      return 1n;
    } else {
      return 0n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"receivebox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {





function f0(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11) {
  const v14 = null;
  const v15 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v16 = null;
  const v17 = cons(v15, v16);
  const v18 = null;
  const v19 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v17, f3: v18 });
  const v20 = null;
  const v21 = null;
  const v22 = Object.freeze({ c: 14, f0: 77n, f1: "Receive", f2: v20, f3: v21 });
  const v23 = null;
  const v24 = null;
  const v25 = null;
  const v26 = Object.freeze({ c: 14, f0: 1n, f1: "Asset", f2: v24, f3: v25 });
  const v27 = Object.freeze({ c: 3, f0: 71n, f1: v1 });
  const v28 = Object.freeze({ c: 7, f0: 2n, f1: 125n, f2: 0n });
  const v29 = null;
  const v30 = cons(v28, v29);
  const v31 = cons(v27, v30);
  const v32 = f1(v2, 0n, v0);
  if (v32 === OVERFLOW) return OVERFLOW;
  const v33 = Object.freeze({ c: 14, f0: 23n, f1: "", f2: v31, f3: v32 });
  const v34 = null;
  const v35 = cons(v33, v34);
  const v36 = cons(v26, v35);
  const v37 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v23, f3: v36 });
  let v38;
  if (v3 === null) {
    const v39 = null;
    const v40 = null;
    const v41 = Object.freeze({ c: 14, f0: 1n, f1: "", f2: v39, f3: v40 });
    v38 = v41;
  } else {
    const v12 = v3.h;
    const v13 = v3.t;
    const v42 = null;
    const v43 = null;
    const v44 = null;
    const v45 = Object.freeze({ c: 14, f0: 1n, f1: "Network", f2: v43, f3: v44 });
    const v46 = Object.freeze({ c: 3, f0: 71n, f1: v5 });
    const v47 = Object.freeze({ c: 7, f0: 2n, f1: 129n, f2: 0n });
    const v48 = null;
    const v49 = cons(v47, v48);
    const v50 = cons(v46, v49);
    const v51 = f1(v3, 0n, v4);
    if (v51 === OVERFLOW) return OVERFLOW;
    const v52 = Object.freeze({ c: 14, f0: 23n, f1: "", f2: v50, f3: v51 });
    const v53 = null;
    const v54 = cons(v52, v53);
    const v55 = cons(v45, v54);
    const v56 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v42, f3: v55 });
    v38 = v56;
  }
  const v58 = (v8 === 0n);
  let v57;
  if (v58) {
    const v59 = Object.freeze({ c: 2, f0: 56n, f1: 5n });
    const v60 = Object.freeze({ c: 3, f0: 69n, f1: "A code for this address" });
    const v61 = null;
    const v62 = cons(v60, v61);
    const v63 = cons(v59, v62);
    const v64 = null;
    const v65 = Object.freeze({ c: 14, f0: 0n, f1: v11, f2: v63, f3: v64 });
    v57 = v65;
  } else {
    const v66 = Object.freeze({ c: 2, f0: 56n, f1: 5n });
    const v67 = Object.freeze({ c: 3, f0: 69n, f1: "A code for this address" });
    const v68 = null;
    const v69 = cons(v67, v68);
    const v70 = cons(v66, v69);
    const v71 = Object.freeze({ c: 3, f0: 79n, f1: v9 });
    const v72 = null;
    const v73 = cons(v71, v72);
    const v74 = Object.freeze({ c: 1, f0: 27n, f1: v8 });
    const v75 = Object.freeze({ c: 1, f0: 28n, f1: v8 });
    const v76 = null;
    const v77 = cons(v75, v76);
    const v78 = cons(v74, v77);
    const v79 = null;
    const v80 = Object.freeze({ c: 14, f0: 85n, f1: "", f2: v78, f3: v79 });
    const v81 = Object.freeze({ c: 3, f0: 77n, f1: v10 });
    const v82 = null;
    const v83 = cons(v81, v82);
    const v84 = null;
    const v85 = Object.freeze({ c: 14, f0: 84n, f1: "", f2: v83, f3: v84 });
    const v86 = null;
    const v87 = cons(v85, v86);
    const v88 = cons(v80, v87);
    const v89 = Object.freeze({ c: 14, f0: 82n, f1: "", f2: v73, f3: v88 });
    const v90 = null;
    const v91 = cons(v89, v90);
    const v92 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v70, f3: v91 });
    v57 = v92;
  }
  const v93 = null;
  const v94 = null;
  const v95 = Object.freeze({ c: 14, f0: 2n, f1: v6, f2: v93, f3: v94 });
  const v96 = Object.freeze({ c: 7, f0: 0n, f1: 126n, f2: 0n });
  const v97 = null;
  const v98 = cons(v96, v97);
  const v99 = null;
  const v100 = Object.freeze({ c: 14, f0: 27n, f1: "Copy address", f2: v98, f3: v99 });
  const v101 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v102 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v103 = null;
  const v104 = cons(v102, v103);
  const v105 = cons(v101, v104);
  const v106 = null;
  const v107 = Object.freeze({ c: 14, f0: 2n, f1: v7, f2: v105, f3: v106 });
  const v108 = null;
  const v109 = cons(v107, v108);
  const v110 = cons(v100, v109);
  const v111 = cons(v95, v110);
  const v112 = cons(v57, v111);
  const v113 = cons(v38, v112);
  const v114 = cons(v37, v113);
  const v115 = cons(v22, v114);
  const v116 = cons(v19, v115);
  const v117 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v14, f3: v116 });
  return v117;
}
function f1(v0, v1, v2) {
  if (v0 === null) {
    const v7 = null;
    return v7;
  } else {
    const v3 = v0.h;
    const v4 = v0.t;
    {
      const v5 = v3.f0;
      const v6 = v3.f1;
      const v9 = (v1 === v2);
      let v8;
      if (v9) {
        const v10 = Object.freeze({ c: 3, f0: 71n, f1: v5 });
        const v11 = Object.freeze({ c: 0, f0: 8n });
        const v12 = null;
        const v13 = cons(v11, v12);
        const v14 = cons(v10, v13);
        const v15 = null;
        const v16 = Object.freeze({ c: 14, f0: 24n, f1: v6, f2: v14, f3: v15 });
        v8 = v16;
      } else {
        const v17 = Object.freeze({ c: 3, f0: 71n, f1: v5 });
        const v18 = null;
        const v19 = cons(v17, v18);
        const v20 = null;
        const v21 = Object.freeze({ c: 14, f0: 24n, f1: v6, f2: v19, f3: v20 });
        v8 = v21;
      }
      const v22 = natAdd(v1, 1n);
      if (v22 === OVERFLOW) return OVERFLOW;
      const v23 = f1(v4, v22, v2);
      if (v23 === OVERFLOW) return OVERFLOW;
      const v24 = cons(v8, v23);
      return v24;
    }
  }
}
const ck0 = (x) => isNat(x);
const ck1 = (x) => isText(x);
const ck2 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck3(y.h)) return false; } return true; })();
const ck3 = (x) => (isTag(x, 0, 2) && ck1(x.f0) && ck1(x.f1));
function run(a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck2(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck2(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck0(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck1(a5)) refuse("run: argument 5 is not a value of its type");
  if (!ck1(a6)) refuse("run: argument 6 is not a value of its type");
  if (!ck1(a7)) refuse("run: argument 7 is not a value of its type");
  if (!ck0(a8)) refuse("run: argument 8 is not a value of its type");
  if (!ck1(a9)) refuse("run: argument 9 is not a value of its type");
  if (!ck1(a10)) refuse("run: argument 10 is not a value of its type");
  if (!ck1(a11)) refuse("run: argument 11 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11);
}

return run;
},
"repayable": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (v1 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v0 < v1);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 < v1);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"restorable": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (0n < v1);
  if (v2) {
    return 0n;
  } else {
    const v3 = (v0 === 24n);
    if (v3) {
      return 1n;
    } else {
      const v4 = (v0 === 12n);
      if (v4) {
        return 1n;
      } else {
        return 0n;
      }
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"restorebox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2, v3, v4, v5) {
  const v6 = null;
  const v7 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v8 = null;
  const v9 = cons(v7, v8);
  const v10 = null;
  const v11 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v9, f3: v10 });
  const v12 = null;
  const v13 = null;
  const v14 = Object.freeze({ c: 14, f0: 77n, f1: "Restore your wallet", f2: v12, f3: v13 });
  const v16 = (0n < v5);
  let v15;
  if (v16) {
    v15 = "This wallet works on test networks only for now. Do not type the words of a wallet that holds real money: use only words this test wallet gave you. Type them in order, with a space between each.";
  } else {
    v15 = "Type your recovery words here, in order, with a space between each. Only do this inside Hologram. Nobody from Hologram will ever ask you for them.";
  }
  const v17 = null;
  const v18 = null;
  const v19 = Object.freeze({ c: 14, f0: 2n, f1: v15, f2: v17, f3: v18 });
  const v20 = null;
  const v21 = null;
  const v22 = null;
  const v23 = Object.freeze({ c: 14, f0: 1n, f1: "Recovery words", f2: v21, f3: v22 });
  const v24 = Object.freeze({ c: 1, f0: 18n, f1: 4n });
  const v25 = Object.freeze({ c: 2, f0: 45n, f1: 0n });
  const v26 = Object.freeze({ c: 2, f0: 54n, f1: 0n });
  const v27 = Object.freeze({ c: 3, f0: 71n, f1: v0 });
  const v28 = Object.freeze({ c: 7, f0: 1n, f1: 144n, f2: 0n });
  const v29 = null;
  const v30 = cons(v28, v29);
  const v31 = cons(v27, v30);
  const v32 = cons(v26, v31);
  const v33 = cons(v25, v32);
  const v34 = cons(v24, v33);
  const v35 = null;
  const v36 = Object.freeze({ c: 14, f0: 26n, f1: "", f2: v34, f3: v35 });
  const v37 = null;
  const v38 = cons(v36, v37);
  const v39 = cons(v23, v38);
  const v40 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v20, f3: v39 });
  const v41 = null;
  const v42 = null;
  const v43 = Object.freeze({ c: 14, f0: 2n, f1: v2, f2: v41, f3: v42 });
  const v45 = f1(v1, v4);
  const v46 = (v45 === 1n);
  let v44;
  if (v46) {
    const v47 = Object.freeze({ c: 7, f0: 0n, f1: 145n, f2: 0n });
    const v48 = null;
    const v49 = cons(v47, v48);
    const v50 = null;
    const v51 = Object.freeze({ c: 14, f0: 27n, f1: "Restore", f2: v49, f3: v50 });
    v44 = v51;
  } else {
    const v52 = Object.freeze({ c: 0, f0: 2n });
    const v53 = null;
    const v54 = cons(v52, v53);
    const v55 = null;
    const v56 = Object.freeze({ c: 14, f0: 27n, f1: "Restore", f2: v54, f3: v55 });
    v44 = v56;
  }
  const v57 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v58 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v59 = null;
  const v60 = cons(v58, v59);
  const v61 = cons(v57, v60);
  const v62 = null;
  const v63 = Object.freeze({ c: 14, f0: 2n, f1: v3, f2: v61, f3: v62 });
  const v64 = null;
  const v65 = cons(v63, v64);
  const v66 = cons(v44, v65);
  const v67 = cons(v43, v66);
  const v68 = cons(v40, v67);
  const v69 = cons(v19, v68);
  const v70 = cons(v14, v69);
  const v71 = cons(v11, v70);
  const v72 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v6, f3: v71 });
  return v72;
}
function f1(v0, v1) {
  const v2 = (0n < v1);
  if (v2) {
    return 0n;
  } else {
    const v3 = (v0 === 24n);
    if (v3) {
      return 1n;
    } else {
      const v4 = (v0 === 12n);
      if (v4) {
        return 1n;
      } else {
        return 0n;
      }
    }
  }
}
const ck0 = (x) => isText(x);
const ck1 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4, a5) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck1(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck1(a5)) refuse("run: argument 5 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5);
}

return run;
},
"reviewable": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v1 < v0);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 === 0n);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"savable": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (0n < v1);
    if (v4) {
      const v5 = (0n < v2);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    } else {
      return 0n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"sendform": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {





function f0(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10) {
  const v11 = null;
  const v12 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v13 = null;
  const v14 = cons(v12, v13);
  const v15 = null;
  const v16 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v14, f3: v15 });
  const v17 = null;
  const v18 = null;
  const v19 = Object.freeze({ c: 14, f0: 77n, f1: "Send", f2: v17, f3: v18 });
  const v20 = null;
  const v21 = null;
  const v22 = null;
  const v23 = Object.freeze({ c: 14, f0: 1n, f1: "To", f2: v21, f3: v22 });
  const v24 = Object.freeze({ c: 2, f0: 43n, f1: 0n });
  const v25 = Object.freeze({ c: 3, f0: 70n, f1: "A name or an address" });
  const v26 = Object.freeze({ c: 2, f0: 45n, f1: 0n });
  const v27 = Object.freeze({ c: 2, f0: 54n, f1: 0n });
  const v28 = Object.freeze({ c: 3, f0: 71n, f1: v0 });
  const v29 = Object.freeze({ c: 7, f0: 1n, f1: 121n, f2: 0n });
  const v30 = null;
  const v31 = cons(v29, v30);
  const v32 = cons(v28, v31);
  const v33 = cons(v27, v32);
  const v34 = cons(v26, v33);
  const v35 = cons(v25, v34);
  const v36 = cons(v24, v35);
  const v37 = null;
  const v38 = Object.freeze({ c: 14, f0: 22n, f1: "", f2: v36, f3: v37 });
  const v39 = null;
  const v40 = cons(v38, v39);
  const v41 = cons(v23, v40);
  const v42 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v20, f3: v41 });
  const v43 = null;
  const v44 = f1(v5, 0n);
  if (v44 === OVERFLOW) return OVERFLOW;
  const v45 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v43, f3: v44 });
  const v46 = null;
  const v47 = null;
  const v48 = null;
  const v49 = Object.freeze({ c: 14, f0: 1n, f1: "Asset", f2: v47, f3: v48 });
  const v50 = Object.freeze({ c: 3, f0: 71n, f1: v2 });
  const v51 = Object.freeze({ c: 7, f0: 2n, f1: 123n, f2: 0n });
  const v52 = null;
  const v53 = cons(v51, v52);
  const v54 = cons(v50, v53);
  const v55 = f2(v4, 0n, v1);
  if (v55 === OVERFLOW) return OVERFLOW;
  const v56 = Object.freeze({ c: 14, f0: 23n, f1: "", f2: v54, f3: v55 });
  const v57 = null;
  const v58 = cons(v56, v57);
  const v59 = cons(v49, v58);
  const v60 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v46, f3: v59 });
  const v61 = null;
  const v62 = null;
  const v63 = null;
  const v64 = Object.freeze({ c: 14, f0: 1n, f1: "Amount", f2: v62, f3: v63 });
  const v65 = Object.freeze({ c: 2, f0: 43n, f1: 0n });
  const v66 = Object.freeze({ c: 2, f0: 46n, f1: 2n });
  const v67 = Object.freeze({ c: 3, f0: 70n, f1: "0" });
  const v68 = Object.freeze({ c: 2, f0: 45n, f1: 0n });
  const v69 = Object.freeze({ c: 3, f0: 71n, f1: v3 });
  const v70 = Object.freeze({ c: 7, f0: 1n, f1: 124n, f2: 0n });
  const v71 = null;
  const v72 = cons(v70, v71);
  const v73 = cons(v69, v72);
  const v74 = cons(v68, v73);
  const v75 = cons(v67, v74);
  const v76 = cons(v66, v75);
  const v77 = cons(v65, v76);
  const v78 = null;
  const v79 = Object.freeze({ c: 14, f0: 22n, f1: "", f2: v77, f3: v78 });
  const v80 = null;
  const v81 = cons(v79, v80);
  const v82 = cons(v64, v81);
  const v83 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v61, f3: v82 });
  const v84 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v85 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v86 = null;
  const v87 = cons(v85, v86);
  const v88 = cons(v84, v87);
  const v89 = null;
  const v90 = Object.freeze({ c: 14, f0: 2n, f1: v6, f2: v88, f3: v89 });
  const v92 = f3(v7, v8, v9);
  const v93 = (v92 === 1n);
  let v91;
  if (v93) {
    const v94 = (0n < v10);
    if (v94) {
      const v95 = Object.freeze({ c: 0, f0: 2n });
      const v96 = null;
      const v97 = cons(v95, v96);
      const v98 = null;
      const v99 = Object.freeze({ c: 14, f0: 27n, f1: "Review", f2: v97, f3: v98 });
      v91 = v99;
    } else {
      const v100 = Object.freeze({ c: 7, f0: 0n, f1: 103n, f2: 0n });
      const v101 = null;
      const v102 = cons(v100, v101);
      const v103 = null;
      const v104 = Object.freeze({ c: 14, f0: 27n, f1: "Review", f2: v102, f3: v103 });
      v91 = v104;
    }
  } else {
    const v105 = Object.freeze({ c: 0, f0: 2n });
    const v106 = null;
    const v107 = cons(v105, v106);
    const v108 = null;
    const v109 = Object.freeze({ c: 14, f0: 27n, f1: "Review", f2: v107, f3: v108 });
    v91 = v109;
  }
  const v110 = null;
  const v111 = cons(v91, v110);
  const v112 = cons(v90, v111);
  const v113 = cons(v83, v112);
  const v114 = cons(v60, v113);
  const v115 = cons(v45, v114);
  const v116 = cons(v42, v115);
  const v117 = cons(v19, v116);
  const v118 = cons(v16, v117);
  const v119 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v11, f3: v118 });
  return v119;
}
function f1(v0, v1) {
  if (v0 === null) {
    const v4 = null;
    return v4;
  } else {
    const v2 = v0.h;
    const v3 = v0.t;
    const v5 = Object.freeze({ c: 7, f0: 0n, f1: 122n, f2: v1 });
    const v6 = null;
    const v7 = cons(v5, v6);
    const v8 = null;
    const v9 = Object.freeze({ c: 14, f0: 27n, f1: v2, f2: v7, f3: v8 });
    const v10 = natAdd(v1, 1n);
    if (v10 === OVERFLOW) return OVERFLOW;
    const v11 = f1(v3, v10);
    if (v11 === OVERFLOW) return OVERFLOW;
    const v12 = cons(v9, v11);
    return v12;
  }
}
function f2(v0, v1, v2) {
  if (v0 === null) {
    const v7 = null;
    return v7;
  } else {
    const v3 = v0.h;
    const v4 = v0.t;
    {
      const v5 = v3.f0;
      const v6 = v3.f1;
      const v9 = (v1 === v2);
      let v8;
      if (v9) {
        const v10 = Object.freeze({ c: 3, f0: 71n, f1: v5 });
        const v11 = Object.freeze({ c: 0, f0: 8n });
        const v12 = null;
        const v13 = cons(v11, v12);
        const v14 = cons(v10, v13);
        const v15 = null;
        const v16 = Object.freeze({ c: 14, f0: 24n, f1: v6, f2: v14, f3: v15 });
        v8 = v16;
      } else {
        const v17 = Object.freeze({ c: 3, f0: 71n, f1: v5 });
        const v18 = null;
        const v19 = cons(v17, v18);
        const v20 = null;
        const v21 = Object.freeze({ c: 14, f0: 24n, f1: v6, f2: v19, f3: v20 });
        v8 = v21;
      }
      const v22 = natAdd(v1, 1n);
      if (v22 === OVERFLOW) return OVERFLOW;
      const v23 = f2(v4, v22, v2);
      if (v23 === OVERFLOW) return OVERFLOW;
      const v24 = cons(v8, v23);
      return v24;
    }
  }
}
function f3(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v1 < v0);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 === 0n);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
const ck0 = (x) => isText(x);
const ck1 = (x) => isNat(x);
const ck2 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck3(y.h)) return false; } return true; })();
const ck3 = (x) => (isTag(x, 0, 2) && ck0(x.f0) && ck0(x.f1));
const ck4 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck0(y.h)) return false; } return true; })();
function run(a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck2(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck4(a5)) refuse("run: argument 5 is not a value of its type");
  if (!ck0(a6)) refuse("run: argument 6 is not a value of its type");
  if (!ck1(a7)) refuse("run: argument 7 is not a value of its type");
  if (!ck1(a8)) refuse("run: argument 8 is not a value of its type");
  if (!ck1(a9)) refuse("run: argument 9 is not a value of its type");
  if (!ck1(a10)) refuse("run: argument 10 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10);
}

return run;
},
"setupbox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1) {
  const v2 = (v0 === 1n);
  if (v2) {
    const v3 = null;
    const v4 = Object.freeze({ c: 7, f0: 0n, f1: 108n, f2: 0n });
    const v5 = null;
    const v6 = cons(v4, v5);
    const v7 = null;
    const v8 = Object.freeze({ c: 14, f0: 27n, f1: "Set up your wallet", f2: v6, f3: v7 });
    const v9 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
    const v10 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
    const v11 = null;
    const v12 = cons(v10, v11);
    const v13 = cons(v9, v12);
    const v14 = null;
    const v15 = Object.freeze({ c: 14, f0: 2n, f1: v1, f2: v13, f3: v14 });
    const v16 = Object.freeze({ c: 7, f0: 0n, f1: 143n, f2: 0n });
    const v17 = null;
    const v18 = cons(v16, v17);
    const v19 = null;
    const v20 = Object.freeze({ c: 14, f0: 27n, f1: "I have recovery words", f2: v18, f3: v19 });
    const v21 = null;
    const v22 = cons(v20, v21);
    const v23 = cons(v15, v22);
    const v24 = cons(v8, v23);
    const v25 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v3, f3: v24 });
    return v25;
  } else {
    const v26 = null;
    const v27 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
    const v28 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
    const v29 = null;
    const v30 = cons(v28, v29);
    const v31 = cons(v27, v30);
    const v32 = null;
    const v33 = Object.freeze({ c: 14, f0: 2n, f1: v1, f2: v31, f3: v32 });
    const v34 = null;
    const v35 = cons(v33, v34);
    const v36 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v26, f3: v35 });
    return v36;
  }
}
const ck0 = (x) => isNat(x);
const ck1 = (x) => isText(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"sheet": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {





function f0(v0, v1, v2, v3, v4) {
  const v5 = null;
  const v6 = null;
  const v7 = f1(v0);
  const v8 = Object.freeze({ c: 14, f0: 60n, f1: "", f2: v6, f3: v7 });
  const v9 = null;
  const v10 = null;
  const v11 = Object.freeze({ c: 14, f0: 2n, f1: v1, f2: v9, f3: v10 });
  const v13 = f2(v2, v3);
  const v14 = (v13 === 1n);
  let v12;
  if (v14) {
    const v15 = Object.freeze({ c: 7, f0: 0n, f1: 104n, f2: 0n });
    const v16 = null;
    const v17 = cons(v15, v16);
    const v18 = null;
    const v19 = Object.freeze({ c: 14, f0: 27n, f1: "Approve", f2: v17, f3: v18 });
    v12 = v19;
  } else {
    const v20 = Object.freeze({ c: 0, f0: 2n });
    const v21 = null;
    const v22 = cons(v20, v21);
    const v23 = null;
    const v24 = Object.freeze({ c: 14, f0: 27n, f1: "Approve", f2: v22, f3: v23 });
    v12 = v24;
  }
  const v25 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v26 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v27 = null;
  const v28 = cons(v26, v27);
  const v29 = cons(v25, v28);
  const v30 = null;
  const v31 = Object.freeze({ c: 14, f0: 2n, f1: v4, f2: v29, f3: v30 });
  const v32 = null;
  const v33 = cons(v31, v32);
  const v34 = cons(v12, v33);
  const v35 = cons(v11, v34);
  const v36 = cons(v8, v35);
  const v37 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v5, f3: v36 });
  return v37;
}
function f1(v0) {
  if (v0 === null) {
    const v6 = null;
    return v6;
  } else {
    const v1 = v0.h;
    const v2 = v0.t;
    {
      const v3 = v1.f0;
      const v4 = v1.f1;
      const v5 = v1.f2;
      const v7 = null;
      const v8 = null;
      const v9 = Object.freeze({ c: 14, f0: 61n, f1: v3, f2: v7, f3: v8 });
      const v10 = null;
      const v11 = null;
      const v12 = null;
      const v13 = Object.freeze({ c: 14, f0: 37n, f1: v5, f2: v11, f3: v12 });
      const v14 = null;
      const v15 = cons(v13, v14);
      const v16 = Object.freeze({ c: 14, f0: 62n, f1: v4, f2: v10, f3: v15 });
      const v17 = f1(v2);
      const v18 = cons(v16, v17);
      const v19 = cons(v9, v18);
      return v19;
    }
  }
}
function f2(v0, v1) {
  const v2 = (v0 === 0n);
  if (v2) {
    return 0n;
  } else {
    const v3 = (0n < v1);
    if (v3) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck1(y.h)) return false; } return true; })();
const ck1 = (x) => (isTag(x, 0, 3) && ck2(x.f0) && ck2(x.f1) && ck2(x.f2));
const ck2 = (x) => isText(x);
const ck3 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck2(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck3(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck3(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck2(a4)) refuse("run: argument 4 is not a value of its type");
  return f0(a0, a1, a2, a3, a4);
}

return run;
},
"signable": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (0n < v1);
  if (v2) {
    return 0n;
  } else {
    const v3 = (v0 === 0n);
    if (v3) {
      return 0n;
    } else {
      const v4 = (1000n < v0);
      if (v4) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"signbox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2, v3, v4, v5, v6) {
  const v7 = null;
  const v8 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v9 = null;
  const v10 = cons(v8, v9);
  const v11 = null;
  const v12 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v10, f3: v11 });
  const v13 = null;
  const v14 = null;
  const v15 = Object.freeze({ c: 14, f0: 77n, f1: "Sign a message", f2: v13, f3: v14 });
  const v16 = null;
  const v17 = null;
  const v18 = Object.freeze({ c: 14, f0: 2n, f1: "Shows that this wallet's Ethereum address is yours. Signing sends nothing. Sign only words you wrote or understand: a site can take a signed message as your agreement, on any network.", f2: v16, f3: v17 });
  const v19 = null;
  const v20 = null;
  const v21 = Object.freeze({ c: 14, f0: 2n, f1: v2, f2: v19, f3: v20 });
  const v22 = null;
  const v23 = null;
  const v24 = null;
  const v25 = Object.freeze({ c: 14, f0: 1n, f1: "Message", f2: v23, f3: v24 });
  const v26 = Object.freeze({ c: 1, f0: 18n, f1: 4n });
  const v27 = Object.freeze({ c: 1, f0: 22n, f1: 1000n });
  const v28 = Object.freeze({ c: 3, f0: 71n, f1: v0 });
  const v29 = Object.freeze({ c: 7, f0: 1n, f1: 149n, f2: 0n });
  const v30 = null;
  const v31 = cons(v29, v30);
  const v32 = cons(v28, v31);
  const v33 = cons(v27, v32);
  const v34 = cons(v26, v33);
  const v35 = null;
  const v36 = Object.freeze({ c: 14, f0: 26n, f1: "", f2: v34, f3: v35 });
  const v37 = null;
  const v38 = cons(v36, v37);
  const v39 = cons(v25, v38);
  const v40 = Object.freeze({ c: 14, f0: 21n, f1: "", f2: v22, f3: v39 });
  const v42 = f1(v1, v6);
  const v43 = (v42 === 1n);
  let v41;
  if (v43) {
    const v44 = Object.freeze({ c: 7, f0: 0n, f1: 150n, f2: 0n });
    const v45 = null;
    const v46 = cons(v44, v45);
    const v47 = null;
    const v48 = Object.freeze({ c: 14, f0: 27n, f1: "Sign", f2: v46, f3: v47 });
    v41 = v48;
  } else {
    const v49 = Object.freeze({ c: 0, f0: 2n });
    const v50 = null;
    const v51 = cons(v49, v50);
    const v52 = null;
    const v53 = Object.freeze({ c: 14, f0: 27n, f1: "Sign", f2: v51, f3: v52 });
    v41 = v53;
  }
  const v55 = (0n < v4);
  let v54;
  if (v55) {
    const v56 = null;
    const v57 = null;
    const v58 = null;
    const v59 = Object.freeze({ c: 14, f0: 2n, f1: v3, f2: v57, f3: v58 });
    const v60 = Object.freeze({ c: 7, f0: 0n, f1: 151n, f2: 0n });
    const v61 = null;
    const v62 = cons(v60, v61);
    const v63 = null;
    const v64 = Object.freeze({ c: 14, f0: 27n, f1: "Copy", f2: v62, f3: v63 });
    const v65 = null;
    const v66 = cons(v64, v65);
    const v67 = cons(v59, v66);
    const v68 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v56, f3: v67 });
    v54 = v68;
  } else {
    const v69 = null;
    const v70 = null;
    const v71 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v69, f3: v70 });
    v54 = v71;
  }
  const v72 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v73 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v74 = null;
  const v75 = cons(v73, v74);
  const v76 = cons(v72, v75);
  const v77 = null;
  const v78 = Object.freeze({ c: 14, f0: 2n, f1: v5, f2: v76, f3: v77 });
  const v79 = null;
  const v80 = cons(v78, v79);
  const v81 = cons(v54, v80);
  const v82 = cons(v41, v81);
  const v83 = cons(v40, v82);
  const v84 = cons(v21, v83);
  const v85 = cons(v18, v84);
  const v86 = cons(v15, v85);
  const v87 = cons(v12, v86);
  const v88 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v7, f3: v87 });
  return v88;
}
function f1(v0, v1) {
  const v2 = (0n < v1);
  if (v2) {
    return 0n;
  } else {
    const v3 = (v0 === 0n);
    if (v3) {
      return 0n;
    } else {
      const v4 = (1000n < v0);
      if (v4) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
const ck0 = (x) => isText(x);
const ck1 = (x) => isNat(x);
function run(a0, a1, a2, a3, a4, a5, a6) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck0(a3)) refuse("run: argument 3 is not a value of its type");
  if (!ck1(a4)) refuse("run: argument 4 is not a value of its type");
  if (!ck0(a5)) refuse("run: argument 5 is not a value of its type");
  if (!ck1(a6)) refuse("run: argument 6 is not a value of its type");
  return f0(a0, a1, a2, a3, a4, a5, a6);
}

return run;
},
"signing": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1, v2) {
  const v3 = (v1 === 23n);
  if (v3) {
    const v4 = (0n < v0);
    if (v4) {
      const v5 = (0n < v2);
      if (v5) {
        return 1n;
      } else {
        return 0n;
      }
    } else {
      return 0n;
    }
  } else {
    return 0n;
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck0(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
},
"signs": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {



function f0(v0) {
  {
    const v1 = v0.f0;
    const v2 = v0.f1;
    const v3 = v0.f2;
    const v4 = v0.f3;
    const v5 = v0.f4;
    const v6 = v0.f5;
    const v7 = v0.f6;
    const v8 = v0.f7;
    const v9 = v0.f8;
    const v10 = v0.f9;
    const v11 = v0.f10;
    const v12 = f2(v6);
    const v13 = strLen(v12);
    const v14 = f1(v7, v9, v13);
    return v14;
  }
}
function f1(v0, v1, v2) {
  const v3 = (v1 === 23n);
  if (v3) {
    const v4 = (0n < v0);
    if (v4) {
      const v5 = (0n < v2);
      if (v5) {
        return 1n;
      } else {
        return 0n;
      }
    } else {
      return 0n;
    }
  } else {
    return 0n;
  }
}
function f2(v0) {
  {
    const v1 = v0.f0;
    const v2 = v0.f1;
    const v3 = v0.f2;
    return v2;
  }
}
const ck0 = (x) => (isTag(x, 0, 11) && ck1(x.f0) && ck1(x.f1) && ck1(x.f2) && ck2(x.f3) && ck1(x.f4) && ck3(x.f5) && ck1(x.f6) && ck1(x.f7) && ck1(x.f8) && ck2(x.f9) && ck2(x.f10));
const ck1 = (x) => isNat(x);
const ck2 = (x) => isText(x);
const ck3 = (x) => (isTag(x, 0, 3) && ck1(x.f0) && ck2(x.f1) && ck2(x.f2));
function run(a0) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  return f0(a0);
}

return run;
},
"start": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {



function f0() {
  const v1 = f1();
  const v2 = Object.freeze({ c: 0, f0: 0n, f1: 0n, f2: 0n, f3: "", f4: 0n, f5: v1, f6: 0n, f7: 0n, f8: 0n, f9: "", f10: "" });
  return v2;
}
function f1() {
  const v1 = Object.freeze({ c: 0, f0: 0n, f1: "", f2: "" });
  return v1;
}
function run() {
  return f0();
}

return run;
},
"step": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {



function f0(v0, v1, v2, v3) {
  {
    const v4 = v0.f0;
    const v5 = v0.f1;
    const v6 = v0.f2;
    const v7 = v0.f3;
    const v8 = v0.f4;
    const v9 = v0.f5;
    const v10 = v0.f6;
    const v11 = v0.f7;
    const v12 = v0.f8;
    const v13 = v0.f9;
    const v14 = v0.f10;
    const v15 = (0n < v12);
    if (v15) {
      const v16 = f1(v0, v1, v2, v3);
      return v16;
    } else {
      const v17 = (v1 === 100n);
      if (v17) {
        const v18 = f2();
        const v19 = Object.freeze({ c: 0, f0: v4, f1: v2, f2: 0n, f3: v7, f4: 0n, f5: v18, f6: 0n, f7: v11, f8: 0n, f9: v13, f10: v14 });
        return v19;
      } else {
        const v20 = (v1 === 101n);
        if (v20) {
          const v21 = f2();
          const v22 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v3, f4: v8, f5: v21, f6: 0n, f7: v11, f8: 0n, f9: v13, f10: v14 });
          return v22;
        } else {
          const v23 = (v1 === 102n);
          if (v23) {
            const v24 = f2();
            const v25 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v2, f3: v7, f4: v8, f5: v24, f6: 0n, f7: v11, f8: 0n, f9: v13, f10: v14 });
            return v25;
          } else {
            const v26 = (v1 === 110n);
            if (v26) {
              const v27 = f2();
              const v28 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v2, f5: v27, f6: 0n, f7: v11, f8: 0n, f9: v13, f10: v14 });
              return v28;
            } else {
              const v29 = (v1 === 103n);
              if (v29) {
                const v30 = strLen(v7);
                const v31 = f3(v6, v8, v30);
                const v32 = (v31 === 1n);
                if (v32) {
                  const v33 = f2();
                  const v34 = natAdd(v11, 1n);
                  if (v34 === OVERFLOW) return OVERFLOW;
                  const v35 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v33, f6: 0n, f7: v34, f8: 22n, f9: "", f10: v14 });
                  return v35;
                } else {
                  return v0;
                }
              } else {
                const v36 = (v1 === 104n);
                if (v36) {
                  const v37 = f4(v9);
                  const v38 = strLen(v37);
                  const v39 = (0n < v38);
                  if (v39) {
                    const v40 = natAdd(v11, 1n);
                    if (v40 === OVERFLOW) return OVERFLOW;
                    const v41 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: 1n, f7: v40, f8: 23n, f9: "", f10: v14 });
                    return v41;
                  } else {
                    return v0;
                  }
                } else {
                  const v42 = (v1 === 105n);
                  if (v42) {
                    const v43 = f2();
                    const v44 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v43, f6: 0n, f7: v11, f8: 0n, f9: v13, f10: v14 });
                    return v44;
                  } else {
                    const v45 = (v1 === 106n);
                    if (v45) {
                      const v46 = natAdd(v11, 1n);
                      if (v46 === OVERFLOW) return OVERFLOW;
                      const v47 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: v10, f7: v46, f8: 21n, f9: "", f10: v14 });
                      return v47;
                    } else {
                      const v48 = (v1 === 107n);
                      if (v48) {
                        const v49 = natAdd(v11, 1n);
                        if (v49 === OVERFLOW) return OVERFLOW;
                        const v50 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: v10, f7: v49, f8: 25n, f9: "", f10: v14 });
                        return v50;
                      } else {
                        const v51 = (v1 === 108n);
                        if (v51) {
                          const v52 = natAdd(v11, 1n);
                          if (v52 === OVERFLOW) return OVERFLOW;
                          const v53 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: v10, f7: v52, f8: 20n, f9: "", f10: v14 });
                          return v53;
                        } else {
                          return v0;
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
}
function f1(v0, v1, v2, v3) {
  {
    const v4 = v0.f0;
    const v5 = v0.f1;
    const v6 = v0.f2;
    const v7 = v0.f3;
    const v8 = v0.f4;
    const v9 = v0.f5;
    const v10 = v0.f6;
    const v11 = v0.f7;
    const v12 = v0.f8;
    const v13 = v0.f9;
    const v14 = v0.f10;
    const v21 = (v1 === 84n);
    if (v21) {
      const v22 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: v10, f7: v11, f8: v12, f9: v3, f10: v14 });
      return v22;
    } else {
      const v23 = (v1 === 85n);
      if (v23) {
        const v24 = (v12 === 22n);
        if (v24) {
          {
            const v15 = v9.f0;
            const v16 = v9.f1;
            const v17 = v9.f2;
            const v25 = Object.freeze({ c: 0, f0: v2, f1: v3, f2: v17 });
            const v26 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v25, f6: v10, f7: v11, f8: v12, f9: v13, f10: v14 });
            return v26;
          }
        } else {
          return v0;
        }
      } else {
        const v27 = (v1 === 86n);
        if (v27) {
          const v28 = (v12 === 22n);
          if (v28) {
            {
              const v18 = v9.f0;
              const v19 = v9.f1;
              const v20 = v9.f2;
              const v29 = Object.freeze({ c: 0, f0: v18, f1: v19, f2: v3 });
              const v30 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v29, f6: v10, f7: v11, f8: v12, f9: v13, f10: v14 });
              return v30;
            }
          } else {
            return v0;
          }
        } else {
          const v31 = (v1 === 81n);
          if (v31) {
            const v32 = f2();
            const v33 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v32, f6: 0n, f7: v11, f8: 0n, f9: v13, f10: v14 });
            return v33;
          } else {
            const v34 = (v1 === 80n);
            if (v34) {
              const v35 = (v12 === 20n);
              if (v35) {
                const v36 = Object.freeze({ c: 0, f0: 1n, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: v10, f7: v11, f8: 0n, f9: "", f10: v14 });
                return v36;
              } else {
                const v37 = (v12 === 22n);
                if (v37) {
                  const v38 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: 0n, f7: v11, f8: 0n, f9: "", f10: v14 });
                  return v38;
                } else {
                  const v39 = (v12 === 23n);
                  if (v39) {
                    const v40 = f2();
                    const v41 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: 0n, f3: "", f4: v8, f5: v40, f6: 0n, f7: v11, f8: 0n, f9: "", f10: v3 });
                    return v41;
                  } else {
                    const v42 = Object.freeze({ c: 0, f0: v4, f1: v5, f2: v6, f3: v7, f4: v8, f5: v9, f6: v10, f7: v11, f8: 0n, f9: "", f10: v14 });
                    return v42;
                  }
                }
              }
            } else {
              return v0;
            }
          }
        }
      }
    }
  }
}
function f2() {
  const v1 = Object.freeze({ c: 0, f0: 0n, f1: "", f2: "" });
  return v1;
}
function f3(v0, v1, v2) {
  const v3 = (v0 === 0n);
  if (v3) {
    return 0n;
  } else {
    const v4 = (v1 < v0);
    if (v4) {
      return 0n;
    } else {
      const v5 = (v2 === 0n);
      if (v5) {
        return 0n;
      } else {
        return 1n;
      }
    }
  }
}
function f4(v0) {
  {
    const v1 = v0.f0;
    const v2 = v0.f1;
    const v3 = v0.f2;
    return v2;
  }
}
const ck0 = (x) => (isTag(x, 0, 11) && ck1(x.f0) && ck1(x.f1) && ck1(x.f2) && ck2(x.f3) && ck1(x.f4) && ck3(x.f5) && ck1(x.f6) && ck1(x.f7) && ck1(x.f8) && ck2(x.f9) && ck2(x.f10));
const ck1 = (x) => isNat(x);
const ck2 = (x) => isText(x);
const ck3 = (x) => (isTag(x, 0, 3) && ck1(x.f0) && ck2(x.f1) && ck2(x.f2));
function run(a0, a1, a2, a3) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck1(a2)) refuse("run: argument 2 is not a value of its type");
  if (!ck2(a3)) refuse("run: argument 3 is not a value of its type");
  return f0(a0, a1, a2, a3);
}

return run;
},
"takeback": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (v1 === 0n);
  if (v2) {
    return 0n;
  } else {
    const v3 = (v0 < v1);
    if (v3) {
      return 0n;
    } else {
      return 1n;
    }
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"trusts": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (0n < v0);
  if (v2) {
    const v3 = (0n < v1);
    if (v3) {
      return 1n;
    } else {
      return 0n;
    }
  } else {
    return 0n;
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"walletbar": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0) {
  const v1 = null;
  const v2 = null;
  const v3 = null;
  const v4 = Object.freeze({ c: 14, f0: 76n, f1: "Wallet", f2: v2, f3: v3 });
  const v5 = null;
  const v6 = null;
  const v7 = Object.freeze({ c: 14, f0: 1n, f1: v0, f2: v5, f3: v6 });
  const v8 = Object.freeze({ c: 7, f0: 0n, f1: 134n, f2: 0n });
  const v9 = null;
  const v10 = cons(v8, v9);
  const v11 = null;
  const v12 = Object.freeze({ c: 14, f0: 27n, f1: "Close", f2: v10, f3: v11 });
  const v13 = null;
  const v14 = cons(v12, v13);
  const v15 = cons(v7, v14);
  const v16 = cons(v4, v15);
  const v17 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v1, f3: v16 });
  return v17;
}
const ck0 = (x) => isText(x);
function run(a0) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  return f0(a0);
}

return run;
},
"wants": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0) {
  {
    const v1 = v0.f0;
    const v2 = v0.f1;
    const v3 = v0.f2;
    const v4 = v0.f3;
    const v5 = v0.f4;
    const v6 = v0.f5;
    const v7 = v0.f6;
    const v8 = v0.f7;
    const v9 = v0.f8;
    const v10 = v0.f9;
    const v11 = v0.f10;
    const v12 = (v9 === 0n);
    if (v12) {
      const v13 = null;
      return v13;
    } else {
      const v14 = (v9 === 23n);
      if (v14) {
        const v15 = f1(v0);
        const v16 = (v15 === 1n);
        if (v16) {
          const v17 = f2(v6);
          const v18 = Object.freeze({ c: 0, f0: v8, f1: 23n, f2: v17, f3: "" });
          const v19 = null;
          const v20 = cons(v18, v19);
          return v20;
        } else {
          const v21 = null;
          return v21;
        }
      } else {
        const v22 = (v9 === 22n);
        if (v22) {
          const v23 = Object.freeze({ c: 0, f0: v8, f1: 22n, f2: v4, f3: "" });
          const v24 = null;
          const v25 = cons(v23, v24);
          return v25;
        } else {
          const v26 = Object.freeze({ c: 0, f0: v8, f1: v9, f2: "", f3: "" });
          const v27 = null;
          const v28 = cons(v26, v27);
          return v28;
        }
      }
    }
  }
}
function f1(v0) {
  {
    const v1 = v0.f0;
    const v2 = v0.f1;
    const v3 = v0.f2;
    const v4 = v0.f3;
    const v5 = v0.f4;
    const v6 = v0.f5;
    const v7 = v0.f6;
    const v8 = v0.f7;
    const v9 = v0.f8;
    const v10 = v0.f9;
    const v11 = v0.f10;
    const v12 = f2(v6);
    const v13 = strLen(v12);
    const v14 = f3(v7, v9, v13);
    return v14;
  }
}
function f2(v0) {
  {
    const v1 = v0.f0;
    const v2 = v0.f1;
    const v3 = v0.f2;
    return v2;
  }
}
function f3(v0, v1, v2) {
  const v3 = (v1 === 23n);
  if (v3) {
    const v4 = (0n < v0);
    if (v4) {
      const v5 = (0n < v2);
      if (v5) {
        return 1n;
      } else {
        return 0n;
      }
    } else {
      return 0n;
    }
  } else {
    return 0n;
  }
}
const ck0 = (x) => (isTag(x, 0, 11) && ck1(x.f0) && ck1(x.f1) && ck1(x.f2) && ck2(x.f3) && ck1(x.f4) && ck3(x.f5) && ck1(x.f6) && ck1(x.f7) && ck1(x.f8) && ck2(x.f9) && ck2(x.f10));
const ck1 = (x) => isNat(x);
const ck2 = (x) => isText(x);
const ck3 = (x) => (isTag(x, 0, 3) && ck1(x.f0) && ck2(x.f1) && ck2(x.f2));
function run(a0) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  return f0(a0);
}

return run;
},
"within": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0(v0, v1) {
  const v2 = (v1 < v0);
  if (v2) {
    return 0n;
  } else {
    return 1n;
  }
}
const ck0 = (x) => isNat(x);
function run(a0, a1) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck0(a1)) refuse("run: argument 1 is not a value of its type");
  return f0(a0, a1);
}

return run;
},
"wordsbox": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {




function f0(v0, v1, v2) {
  const v5 = null;
  const v6 = Object.freeze({ c: 7, f0: 0n, f1: 132n, f2: 0n });
  const v7 = null;
  const v8 = cons(v6, v7);
  const v9 = null;
  const v10 = Object.freeze({ c: 14, f0: 27n, f1: "Back", f2: v8, f3: v9 });
  const v11 = null;
  const v12 = null;
  const v13 = Object.freeze({ c: 14, f0: 77n, f1: "Recovery words", f2: v11, f3: v12 });
  const v14 = null;
  const v15 = null;
  const v16 = Object.freeze({ c: 14, f0: 2n, f1: "These words are your wallet. Anyone who has them can take everything in it. Write them on paper and keep it safe. Never type them into a website and never send them to anyone.", f2: v14, f3: v15 });
  let v17;
  if (v0 === null) {
    const v18 = (0n < v2);
    if (v18) {
      const v19 = Object.freeze({ c: 0, f0: 2n });
      const v20 = null;
      const v21 = cons(v19, v20);
      const v22 = null;
      const v23 = Object.freeze({ c: 14, f0: 27n, f1: "Show my words", f2: v21, f3: v22 });
      v17 = v23;
    } else {
      const v24 = Object.freeze({ c: 7, f0: 0n, f1: 107n, f2: 0n });
      const v25 = null;
      const v26 = cons(v24, v25);
      const v27 = null;
      const v28 = Object.freeze({ c: 14, f0: 27n, f1: "Show my words", f2: v26, f3: v27 });
      v17 = v28;
    }
  } else {
    const v3 = v0.h;
    const v4 = v0.t;
    const v29 = null;
    const v30 = null;
    const v31 = f1(v0);
    const v32 = Object.freeze({ c: 14, f0: 57n, f1: "", f2: v30, f3: v31 });
    const v33 = Object.freeze({ c: 7, f0: 0n, f1: 136n, f2: 0n });
    const v34 = null;
    const v35 = cons(v33, v34);
    const v36 = null;
    const v37 = Object.freeze({ c: 14, f0: 27n, f1: "Hide", f2: v35, f3: v36 });
    const v38 = null;
    const v39 = cons(v37, v38);
    const v40 = cons(v32, v39);
    const v41 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v29, f3: v40 });
    v17 = v41;
  }
  const v42 = Object.freeze({ c: 2, f0: 56n, f1: 2n });
  const v43 = Object.freeze({ c: 2, f0: 57n, f1: 1n });
  const v44 = null;
  const v45 = cons(v43, v44);
  const v46 = cons(v42, v45);
  const v47 = null;
  const v48 = Object.freeze({ c: 14, f0: 2n, f1: v1, f2: v46, f3: v47 });
  const v49 = null;
  const v50 = cons(v48, v49);
  const v51 = cons(v17, v50);
  const v52 = cons(v16, v51);
  const v53 = cons(v13, v52);
  const v54 = cons(v10, v53);
  const v55 = Object.freeze({ c: 14, f0: 0n, f1: "", f2: v5, f3: v54 });
  return v55;
}
function f1(v0) {
  if (v0 === null) {
    const v3 = null;
    return v3;
  } else {
    const v1 = v0.h;
    const v2 = v0.t;
    const v4 = null;
    const v5 = null;
    const v6 = Object.freeze({ c: 14, f0: 58n, f1: v1, f2: v4, f3: v5 });
    const v7 = f1(v2);
    const v8 = cons(v6, v7);
    return v8;
  }
}
const ck0 = (x) => (() => { for (let y = x; y !== null; y = y.t) { if (typeof y !== "object" || Object.keys(y).length !== 2 || !("h" in y) || !("t" in y) || !ck1(y.h)) return false; } return true; })();
const ck1 = (x) => isText(x);
const ck2 = (x) => isNat(x);
function run(a0, a1, a2) {
  if (!ck0(a0)) refuse("run: argument 0 is not a value of its type");
  if (!ck1(a1)) refuse("run: argument 1 is not a value of its type");
  if (!ck2(a2)) refuse("run: argument 2 is not a value of its type");
  return f0(a0, a1, a2);
}

return run;
}
};
