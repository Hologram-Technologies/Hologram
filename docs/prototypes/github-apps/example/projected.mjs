// Projected by LexLean 8cc842abbc (ts-std, no certificate) from the model blake3:6fbe3574f97e1e2f2e308eb8dd1ce2c557b624f6775cf11aab8814c97861472b; types removed. Do not edit: read by address.
export const names = ["OVERFLOW","kind","K_U8","K_U16","K_U32","K_U64","K_I8","K_I16","K_I32","K_I64","NAT_END","INT_LO","INT_HI","NONE","some","ok","err","cons","pair","nat","int","natAdd","natSub","natMul","natQuot","natRem","intAdd","intSub","intMul","intNeg","intQuot","intRem","big","out","fits","fixed","wrap","fxAdd","fxSub","fxMul","fxQuot","fxNeg","fxAnd","fxOr","fxXor","fxNot","fxShl","fxShr","convert","eq","cmpStr","compare","compareBytes","listAppend","bytesAppend","listLen","strLen","listIndex","bytesIndex","listSlice","bytesSlice","utf8Encode","utf8Decode","update","splitExact","join","formatDecimal","canonicalDecimal","parseInt64","parseFixed","bytesOf","unreachable","refuse","isNat","isInt","isFixed","isText","isTag"];
export const roots = {
"app": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {


function f0() {
  const v1 = f1();
  const v2 = f1();
  const v3 = f2(v2);
  const v4 = f3(0n, 4096n);
  const v5 = f3(0n, 8192n);
  const v6 = Object.freeze({ c: 0, f0: "gabrielecirulli", f1: "2048", f2: "478b6ec346e3787f589e4af751378d06ded4cbbc", f3: "693fbb47db2d71aa65cc0e566a288473970233e6", f4: "blake3:0dcb968d5f2aa3fb1b6911ae6558fde8a65109ff498c5074b739bdf7aff11d23", f5: "index.html", f6: v1, f7: v3, f8: v4, f9: v5 });
  return v6;
}
function f1() {
  const v1 = f4(0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 1n, 0n, 0n);
  return v1;
}
function f2(v0) {
  const v1 = (v0 === 1n);
  if (v1) {
    return 1n;
  } else {
    const v2 = (v0 === 2n);
    if (v2) {
      return 2n;
    } else {
      const v3 = (v0 === 3n);
      if (v3) {
        return 2n;
      } else {
        const v4 = (v0 === 0n);
        if (v4) {
          return 0n;
        } else {
          const v5 = (v0 < 11n);
          if (v5) {
            return 3n;
          } else {
            const v6 = (v0 === 11n);
            if (v6) {
              return 4n;
            } else {
              const v7 = (v0 === 12n);
              if (v7) {
                return 4n;
              } else {
                return 0n;
              }
            }
          }
        }
      }
    }
  }
}
function f3(v0, v1) {
  const v2 = (v0 < v1);
  if (v2) {
    return v0;
  } else {
    return v1;
  }
}
function f4(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12) {
  const v13 = (v0 === 1n);
  if (v13) {
    return 8n;
  } else {
    const v14 = (v10 === 1n);
    if (v14) {
      return 1n;
    } else {
      const v15 = (v11 === 1n);
      if (v15) {
        const v16 = (v1 === 1n);
        if (v16) {
          return 7n;
        } else {
          return 0n;
        }
      } else {
        const v17 = (v2 === 1n);
        if (v17) {
          const v18 = (v12 === 1n);
          if (v18) {
            return 11n;
          } else {
            const v19 = (v12 === 2n);
            if (v19) {
              return 12n;
            } else {
              const v20 = (v4 === 1n);
              if (v20) {
                const v21 = (v3 === 1n);
                if (v21) {
                  return 2n;
                } else {
                  return 3n;
                }
              } else {
                const v22 = (v1 === 1n);
                if (v22) {
                  return 7n;
                } else {
                  const v23 = (v5 === 1n);
                  if (v23) {
                    return 4n;
                  } else {
                    const v24 = (v6 === 1n);
                    if (v24) {
                      return 5n;
                    } else {
                      const v25 = (v7 === 1n);
                      if (v25) {
                        return 6n;
                      } else {
                        const v26 = (v10 === 2n);
                        if (v26) {
                          return 1n;
                        } else {
                          return 0n;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        } else {
          const v27 = (v1 === 1n);
          if (v27) {
            return 7n;
          } else {
            const v28 = (v5 === 1n);
            if (v28) {
              return 4n;
            } else {
              const v29 = (v6 === 1n);
              if (v29) {
                return 5n;
              } else {
                const v30 = (v7 === 1n);
                if (v30) {
                  return 6n;
                } else {
                  const v31 = (v9 === 1n);
                  if (v31) {
                    return 10n;
                  } else {
                    const v32 = (v8 === 1n);
                    if (v32) {
                      return 9n;
                    } else {
                      const v33 = (v10 === 2n);
                      if (v33) {
                        return 1n;
                      } else {
                        return 0n;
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
function run() {
  return f0();
}

return run;
},
"hosts": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0() {
  const v1 = f2();
  const v2 = f1(v1);
  return v2;
}
function f1(v0) {
  const v1 = (10n < v0);
  if (v1) {
    const v2 = null;
    const v3 = cons("registry.npmjs.org", v2);
    return v3;
  } else {
    const v4 = (v0 === 2n);
    if (v4) {
      const v5 = null;
      const v6 = cons("registry.npmjs.org", v5);
      return v6;
    } else {
      const v7 = (v0 === 3n);
      if (v7) {
        const v8 = null;
        const v9 = cons("registry.npmjs.org", v8);
        return v9;
      } else {
        const v10 = (v0 === 4n);
        if (v10) {
          const v11 = null;
          const v12 = cons("static.crates.io", v11);
          const v13 = cons("index.crates.io", v12);
          return v13;
        } else {
          const v14 = (v0 === 5n);
          if (v14) {
            const v15 = null;
            const v16 = cons("sum.golang.org", v15);
            const v17 = cons("proxy.golang.org", v16);
            return v17;
          } else {
            const v18 = (v0 === 6n);
            if (v18) {
              const v19 = null;
              const v20 = cons("files.pythonhosted.org", v19);
              const v21 = cons("pypi.org", v20);
              return v21;
            } else {
              const v22 = (v0 === 7n);
              if (v22) {
                const v23 = null;
                const v24 = cons("production.cloudflare.docker.com", v23);
                const v25 = cons("auth.docker.io", v24);
                const v26 = cons("registry-1.docker.io", v25);
                return v26;
              } else {
                const v27 = (v0 === 8n);
                if (v27) {
                  const v28 = null;
                  const v29 = cons("production.cloudflare.docker.com", v28);
                  const v30 = cons("auth.docker.io", v29);
                  const v31 = cons("registry-1.docker.io", v30);
                  return v31;
                } else {
                  const v32 = null;
                  return v32;
                }
              }
            }
          }
        }
      }
    }
  }
}
function f2() {
  const v1 = f3(0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 1n, 0n, 0n);
  return v1;
}
function f3(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12) {
  const v13 = (v0 === 1n);
  if (v13) {
    return 8n;
  } else {
    const v14 = (v10 === 1n);
    if (v14) {
      return 1n;
    } else {
      const v15 = (v11 === 1n);
      if (v15) {
        const v16 = (v1 === 1n);
        if (v16) {
          return 7n;
        } else {
          return 0n;
        }
      } else {
        const v17 = (v2 === 1n);
        if (v17) {
          const v18 = (v12 === 1n);
          if (v18) {
            return 11n;
          } else {
            const v19 = (v12 === 2n);
            if (v19) {
              return 12n;
            } else {
              const v20 = (v4 === 1n);
              if (v20) {
                const v21 = (v3 === 1n);
                if (v21) {
                  return 2n;
                } else {
                  return 3n;
                }
              } else {
                const v22 = (v1 === 1n);
                if (v22) {
                  return 7n;
                } else {
                  const v23 = (v5 === 1n);
                  if (v23) {
                    return 4n;
                  } else {
                    const v24 = (v6 === 1n);
                    if (v24) {
                      return 5n;
                    } else {
                      const v25 = (v7 === 1n);
                      if (v25) {
                        return 6n;
                      } else {
                        const v26 = (v10 === 2n);
                        if (v26) {
                          return 1n;
                        } else {
                          return 0n;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        } else {
          const v27 = (v1 === 1n);
          if (v27) {
            return 7n;
          } else {
            const v28 = (v5 === 1n);
            if (v28) {
              return 4n;
            } else {
              const v29 = (v6 === 1n);
              if (v29) {
                return 5n;
              } else {
                const v30 = (v7 === 1n);
                if (v30) {
                  return 6n;
                } else {
                  const v31 = (v9 === 1n);
                  if (v31) {
                    return 10n;
                  } else {
                    const v32 = (v8 === 1n);
                    if (v32) {
                      return 9n;
                    } else {
                      const v33 = (v10 === 2n);
                      if (v33) {
                        return 1n;
                      } else {
                        return 0n;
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
function run() {
  return f0();
}

return run;
},
"plan": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {


function f0() {
  const v1 = f3();
  const v2 = f2(v1);
  const v3 = f3();
  const v4 = f1(v2, v3, "blake3:0dcb968d5f2aa3fb1b6911ae6558fde8a65109ff498c5074b739bdf7aff11d23", "index.html", 0n, 0n);
  if (v4 === OVERFLOW) return OVERFLOW;
  return v4;
}
function f1(v0, v1, v2, v3, v4, v5) {
  const v6 = (v0 === 1n);
  if (v6) {
    const v7 = Object.freeze({ c: 0, f0: v2 });
    const v8 = Object.freeze({ c: 1, f0: v3, f1: 1024n, f2: 768n });
    const v9 = null;
    const v10 = cons(v8, v9);
    const v11 = cons(v7, v10);
    return v11;
  } else {
    const v12 = (v0 === 4n);
    if (v12) {
      const v13 = Object.freeze({ c: 0, f0: v2 });
      const v14 = f5(v1);
      const v15 = f4(v14);
      if (v15 === OVERFLOW) return OVERFLOW;
      const v16 = f6(v1);
      const v17 = Object.freeze({ c: 4, f0: v15, f1: v16 });
      const v18 = f7(v1);
      const v19 = Object.freeze({ c: 4, f0: 0n, f1: v18 });
      const v20 = Object.freeze({ c: 5, f0: "built" });
      const v21 = Object.freeze({ c: 1, f0: "index.html", f1: 1024n, f2: 768n });
      const v22 = null;
      const v23 = cons(v21, v22);
      const v24 = cons(v20, v23);
      const v25 = cons(v19, v24);
      const v26 = cons(v17, v25);
      const v27 = cons(v13, v26);
      return v27;
    } else {
      const v28 = (v0 === 2n);
      if (v28) {
        const v29 = Object.freeze({ c: 0, f0: v2 });
        const v30 = f5(v1);
        const v31 = f4(v30);
        if (v31 === OVERFLOW) return OVERFLOW;
        const v32 = f6(v1);
        const v33 = Object.freeze({ c: 4, f0: v31, f1: v32 });
        const v34 = f7(v1);
        const v35 = Object.freeze({ c: 4, f0: 0n, f1: v34 });
        const v36 = Object.freeze({ c: 5, f0: "built" });
        const v37 = f8(v1);
        const v38 = Object.freeze({ c: 4, f0: 0n, f1: v37 });
        const v39 = Object.freeze({ c: 6, f0: 0n });
        const v40 = null;
        const v41 = cons(v39, v40);
        const v42 = cons(v38, v41);
        const v43 = cons(v36, v42);
        const v44 = cons(v35, v43);
        const v45 = cons(v33, v44);
        const v46 = cons(v29, v45);
        return v46;
      } else {
        const v47 = (v0 === 3n);
        if (v47) {
          const v48 = (v1 === 10n);
          if (v48) {
            const v49 = Object.freeze({ c: 0, f0: v2 });
            const v50 = f9(v4, 4096n);
            const v51 = f9(v5, 8192n);
            const v52 = Object.freeze({ c: 2, f0: v1, f1: v50, f2: v51 });
            const v53 = Object.freeze({ c: 4, f0: 0n, f1: v3 });
            const v54 = Object.freeze({ c: 5, f0: "slept" });
            const v55 = null;
            const v56 = cons(v54, v55);
            const v57 = cons(v53, v56);
            const v58 = cons(v52, v57);
            const v59 = cons(v49, v58);
            return v59;
          } else {
            const v60 = Object.freeze({ c: 0, f0: v2 });
            const v61 = f9(v4, 4096n);
            const v62 = f9(v5, 8192n);
            const v63 = Object.freeze({ c: 2, f0: v1, f1: v61, f2: v62 });
            const v64 = f5(v1);
            const v65 = f4(v64);
            if (v65 === OVERFLOW) return OVERFLOW;
            const v66 = f6(v1);
            const v67 = Object.freeze({ c: 4, f0: v65, f1: v66 });
            const v68 = f7(v1);
            const v69 = Object.freeze({ c: 4, f0: 0n, f1: v68 });
            const v70 = Object.freeze({ c: 5, f0: "built" });
            const v71 = f8(v1);
            const v72 = Object.freeze({ c: 4, f0: 0n, f1: v71 });
            const v73 = Object.freeze({ c: 6, f0: 0n });
            const v74 = null;
            const v75 = cons(v73, v74);
            const v76 = cons(v72, v75);
            const v77 = cons(v70, v76);
            const v78 = cons(v69, v77);
            const v79 = cons(v67, v78);
            const v80 = cons(v63, v79);
            const v81 = cons(v60, v80);
            return v81;
          }
        } else {
          const v82 = Object.freeze({ c: 7, f0: v1 });
          const v83 = null;
          const v84 = cons(v82, v83);
          return v84;
        }
      }
    }
  }
}
function f2(v0) {
  const v1 = (v0 === 1n);
  if (v1) {
    return 1n;
  } else {
    const v2 = (v0 === 2n);
    if (v2) {
      return 2n;
    } else {
      const v3 = (v0 === 3n);
      if (v3) {
        return 2n;
      } else {
        const v4 = (v0 === 0n);
        if (v4) {
          return 0n;
        } else {
          const v5 = (v0 < 11n);
          if (v5) {
            return 3n;
          } else {
            const v6 = (v0 === 11n);
            if (v6) {
              return 4n;
            } else {
              const v7 = (v0 === 12n);
              if (v7) {
                return 4n;
              } else {
                return 0n;
              }
            }
          }
        }
      }
    }
  }
}
function f3() {
  const v1 = f10(0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 1n, 0n, 0n);
  return v1;
}
function f4(v0) {
  if (v0 === null) {
    return 0n;
  } else {
    const v1 = v0.h;
    const v2 = v0.t;
    const v3 = f4(v2);
    if (v3 === OVERFLOW) return OVERFLOW;
    const v4 = natAdd(1n, v3);
    if (v4 === OVERFLOW) return OVERFLOW;
    return v4;
  }
}
function f5(v0) {
  const v1 = (10n < v0);
  if (v1) {
    const v2 = null;
    const v3 = cons("registry.npmjs.org", v2);
    return v3;
  } else {
    const v4 = (v0 === 2n);
    if (v4) {
      const v5 = null;
      const v6 = cons("registry.npmjs.org", v5);
      return v6;
    } else {
      const v7 = (v0 === 3n);
      if (v7) {
        const v8 = null;
        const v9 = cons("registry.npmjs.org", v8);
        return v9;
      } else {
        const v10 = (v0 === 4n);
        if (v10) {
          const v11 = null;
          const v12 = cons("static.crates.io", v11);
          const v13 = cons("index.crates.io", v12);
          return v13;
        } else {
          const v14 = (v0 === 5n);
          if (v14) {
            const v15 = null;
            const v16 = cons("sum.golang.org", v15);
            const v17 = cons("proxy.golang.org", v16);
            return v17;
          } else {
            const v18 = (v0 === 6n);
            if (v18) {
              const v19 = null;
              const v20 = cons("files.pythonhosted.org", v19);
              const v21 = cons("pypi.org", v20);
              return v21;
            } else {
              const v22 = (v0 === 7n);
              if (v22) {
                const v23 = null;
                const v24 = cons("production.cloudflare.docker.com", v23);
                const v25 = cons("auth.docker.io", v24);
                const v26 = cons("registry-1.docker.io", v25);
                return v26;
              } else {
                const v27 = (v0 === 8n);
                if (v27) {
                  const v28 = null;
                  const v29 = cons("production.cloudflare.docker.com", v28);
                  const v30 = cons("auth.docker.io", v29);
                  const v31 = cons("registry-1.docker.io", v30);
                  return v31;
                } else {
                  const v32 = null;
                  return v32;
                }
              }
            }
          }
        }
      }
    }
  }
}
function f6(v0) {
  const v1 = (10n < v0);
  if (v1) {
    return "npm install";
  } else {
    const v2 = (v0 === 2n);
    if (v2) {
      return "npm install";
    } else {
      const v3 = (v0 === 3n);
      if (v3) {
        return "npm install";
      } else {
        const v4 = (v0 === 4n);
        if (v4) {
          return "cargo fetch --locked";
        } else {
          const v5 = (v0 === 5n);
          if (v5) {
            return "go mod download";
          } else {
            const v6 = (v0 === 6n);
            if (v6) {
              return "pip install -r requirements.txt";
            } else {
              const v7 = (v0 === 7n);
              if (v7) {
                return "pull the base image layers";
              } else {
                const v8 = (v0 === 8n);
                if (v8) {
                  return "pull every service image";
                } else {
                  return "true";
                }
              }
            }
          }
        }
      }
    }
  }
}
function f7(v0) {
  const v1 = (v0 === 12n);
  if (v1) {
    return "node node_modules/react-scripts/scripts/build.js";
  } else {
    const v2 = (v0 === 11n);
    if (v2) {
      return "npm run build";
    } else {
      const v3 = (v0 === 2n);
      if (v3) {
        return "npm run build";
      } else {
        const v4 = (v0 === 4n);
        if (v4) {
          return "cargo build --release --offline";
        } else {
          const v5 = (v0 === 5n);
          if (v5) {
            return "go build ./...";
          } else {
            const v6 = (v0 === 7n);
            if (v6) {
              return "assemble the image from the Dockerfile";
            } else {
              const v7 = (v0 === 8n);
              if (v7) {
                return "assemble every service image";
              } else {
                const v8 = (v0 === 9n);
                if (v8) {
                  return "make";
                } else {
                  return "true";
                }
              }
            }
          }
        }
      }
    }
  }
}
function f8(v0) {
  const v1 = (v0 === 2n);
  if (v1) {
    return "npm start";
  } else {
    const v2 = (v0 === 3n);
    if (v2) {
      return "npm start";
    } else {
      const v3 = (v0 === 4n);
      if (v3) {
        return "cargo run --release --offline";
      } else {
        const v4 = (v0 === 5n);
        if (v4) {
          return "go run .";
        } else {
          const v5 = (v0 === 6n);
          if (v5) {
            return "python main.py";
          } else {
            const v6 = (v0 === 7n);
            if (v6) {
              return "run the image command";
            } else {
              const v7 = (v0 === 8n);
              if (v7) {
                return "start every service";
              } else {
                const v8 = (v0 === 9n);
                if (v8) {
                  return "make run";
                } else {
                  return "true";
                }
              }
            }
          }
        }
      }
    }
  }
}
function f9(v0, v1) {
  const v2 = (v0 < v1);
  if (v2) {
    return v0;
  } else {
    return v1;
  }
}
function f10(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12) {
  const v13 = (v0 === 1n);
  if (v13) {
    return 8n;
  } else {
    const v14 = (v10 === 1n);
    if (v14) {
      return 1n;
    } else {
      const v15 = (v11 === 1n);
      if (v15) {
        const v16 = (v1 === 1n);
        if (v16) {
          return 7n;
        } else {
          return 0n;
        }
      } else {
        const v17 = (v2 === 1n);
        if (v17) {
          const v18 = (v12 === 1n);
          if (v18) {
            return 11n;
          } else {
            const v19 = (v12 === 2n);
            if (v19) {
              return 12n;
            } else {
              const v20 = (v4 === 1n);
              if (v20) {
                const v21 = (v3 === 1n);
                if (v21) {
                  return 2n;
                } else {
                  return 3n;
                }
              } else {
                const v22 = (v1 === 1n);
                if (v22) {
                  return 7n;
                } else {
                  const v23 = (v5 === 1n);
                  if (v23) {
                    return 4n;
                  } else {
                    const v24 = (v6 === 1n);
                    if (v24) {
                      return 5n;
                    } else {
                      const v25 = (v7 === 1n);
                      if (v25) {
                        return 6n;
                      } else {
                        const v26 = (v10 === 2n);
                        if (v26) {
                          return 1n;
                        } else {
                          return 0n;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        } else {
          const v27 = (v1 === 1n);
          if (v27) {
            return 7n;
          } else {
            const v28 = (v5 === 1n);
            if (v28) {
              return 4n;
            } else {
              const v29 = (v6 === 1n);
              if (v29) {
                return 5n;
              } else {
                const v30 = (v7 === 1n);
                if (v30) {
                  return 6n;
                } else {
                  const v31 = (v9 === 1n);
                  if (v31) {
                    return 10n;
                  } else {
                    const v32 = (v8 === 1n);
                    if (v32) {
                      return 9n;
                    } else {
                      const v33 = (v10 === 2n);
                      if (v33) {
                        return 1n;
                      } else {
                        return 0n;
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
function run() {
  return f0();
}

return run;
},
"reaches": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0() {
  const v1 = f1();
  const v2 = (10n < v1);
  if (v2) {
    const v3 = null;
    return v3;
  } else {
    const v4 = null;
    return v4;
  }
}
function f1() {
  const v1 = f2(0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 1n, 0n, 0n);
  return v1;
}
function f2(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12) {
  const v13 = (v0 === 1n);
  if (v13) {
    return 8n;
  } else {
    const v14 = (v10 === 1n);
    if (v14) {
      return 1n;
    } else {
      const v15 = (v11 === 1n);
      if (v15) {
        const v16 = (v1 === 1n);
        if (v16) {
          return 7n;
        } else {
          return 0n;
        }
      } else {
        const v17 = (v2 === 1n);
        if (v17) {
          const v18 = (v12 === 1n);
          if (v18) {
            return 11n;
          } else {
            const v19 = (v12 === 2n);
            if (v19) {
              return 12n;
            } else {
              const v20 = (v4 === 1n);
              if (v20) {
                const v21 = (v3 === 1n);
                if (v21) {
                  return 2n;
                } else {
                  return 3n;
                }
              } else {
                const v22 = (v1 === 1n);
                if (v22) {
                  return 7n;
                } else {
                  const v23 = (v5 === 1n);
                  if (v23) {
                    return 4n;
                  } else {
                    const v24 = (v6 === 1n);
                    if (v24) {
                      return 5n;
                    } else {
                      const v25 = (v7 === 1n);
                      if (v25) {
                        return 6n;
                      } else {
                        const v26 = (v10 === 2n);
                        if (v26) {
                          return 1n;
                        } else {
                          return 0n;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        } else {
          const v27 = (v1 === 1n);
          if (v27) {
            return 7n;
          } else {
            const v28 = (v5 === 1n);
            if (v28) {
              return 4n;
            } else {
              const v29 = (v6 === 1n);
              if (v29) {
                return 5n;
              } else {
                const v30 = (v7 === 1n);
                if (v30) {
                  return 6n;
                } else {
                  const v31 = (v9 === 1n);
                  if (v31) {
                    return 10n;
                  } else {
                    const v32 = (v8 === 1n);
                    if (v32) {
                      return 9n;
                    } else {
                      const v33 = (v10 === 2n);
                      if (v33) {
                        return 1n;
                      } else {
                        return 0n;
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
function run() {
  return f0();
}

return run;
},
"sets": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {

function f0() {
  const v1 = f1();
  const v2 = (v1 === 12n);
  if (v2) {
    const v3 = null;
    return v3;
  } else {
    const v4 = null;
    return v4;
  }
}
function f1() {
  const v1 = f2(0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 1n, 0n, 0n);
  return v1;
}
function f2(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12) {
  const v13 = (v0 === 1n);
  if (v13) {
    return 8n;
  } else {
    const v14 = (v10 === 1n);
    if (v14) {
      return 1n;
    } else {
      const v15 = (v11 === 1n);
      if (v15) {
        const v16 = (v1 === 1n);
        if (v16) {
          return 7n;
        } else {
          return 0n;
        }
      } else {
        const v17 = (v2 === 1n);
        if (v17) {
          const v18 = (v12 === 1n);
          if (v18) {
            return 11n;
          } else {
            const v19 = (v12 === 2n);
            if (v19) {
              return 12n;
            } else {
              const v20 = (v4 === 1n);
              if (v20) {
                const v21 = (v3 === 1n);
                if (v21) {
                  return 2n;
                } else {
                  return 3n;
                }
              } else {
                const v22 = (v1 === 1n);
                if (v22) {
                  return 7n;
                } else {
                  const v23 = (v5 === 1n);
                  if (v23) {
                    return 4n;
                  } else {
                    const v24 = (v6 === 1n);
                    if (v24) {
                      return 5n;
                    } else {
                      const v25 = (v7 === 1n);
                      if (v25) {
                        return 6n;
                      } else {
                        const v26 = (v10 === 2n);
                        if (v26) {
                          return 1n;
                        } else {
                          return 0n;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        } else {
          const v27 = (v1 === 1n);
          if (v27) {
            return 7n;
          } else {
            const v28 = (v5 === 1n);
            if (v28) {
              return 4n;
            } else {
              const v29 = (v6 === 1n);
              if (v29) {
                return 5n;
              } else {
                const v30 = (v7 === 1n);
                if (v30) {
                  return 6n;
                } else {
                  const v31 = (v9 === 1n);
                  if (v31) {
                    return 10n;
                  } else {
                    const v32 = (v8 === 1n);
                    if (v32) {
                      return 9n;
                    } else {
                      const v33 = (v10 === 2n);
                      if (v33) {
                        return 1n;
                      } else {
                        return 0n;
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
function run() {
  return f0();
}

return run;
},
"sound": (OVERFLOW, kind, K_U8, K_U16, K_U32, K_U64, K_I8, K_I16, K_I32, K_I64, NAT_END, INT_LO, INT_HI, NONE, some, ok, err, cons, pair, nat, int, natAdd, natSub, natMul, natQuot, natRem, intAdd, intSub, intMul, intNeg, intQuot, intRem, big, out, fits, fixed, wrap, fxAdd, fxSub, fxMul, fxQuot, fxNeg, fxAnd, fxOr, fxXor, fxNot, fxShl, fxShr, convert, eq, cmpStr, compare, compareBytes, listAppend, bytesAppend, listLen, strLen, listIndex, bytesIndex, listSlice, bytesSlice, utf8Encode, utf8Decode, update, splitExact, join, formatDecimal, canonicalDecimal, parseInt64, parseFixed, bytesOf, unreachable, refuse, isNat, isInt, isFixed, isText, isTag) => {


function f0() {
  const v1 = f3();
  const v2 = f2(v1);
  if (v2 === OVERFLOW) return OVERFLOW;
  const v3 = f4();
  if (v3 === OVERFLOW) return OVERFLOW;
  const v4 = f1(v2, v3);
  return v4;
}
function f1(p0, p1) {
  let v0 = p0;
  let v1 = p1;
  for (;;) {
    if (v1 === null) {
      const v18 = true;
      return v18;
    } else {
      const v2 = v1.h;
      const v3 = v1.t;
      if (v2.c === 0) {
        const v4 = v2.f0;
        const n1 = v0;
        const n2 = v3;
        v0 = n1;
        v1 = n2;
        continue;
      } else if (v2.c === 1) {
        const v5 = v2.f0;
        const v6 = v2.f1;
        const v7 = v2.f2;
        const n3 = v0;
        const n4 = v3;
        v0 = n3;
        v1 = n4;
        continue;
      } else if (v2.c === 2) {
        const v8 = v2.f0;
        const v9 = v2.f1;
        const v10 = v2.f2;
        const n5 = v0;
        const n6 = v3;
        v0 = n5;
        v1 = n6;
        continue;
      } else if (v2.c === 3) {
        const v11 = v2.f0;
        const v12 = v2.f1;
        const v19 = (v11 < v0);
        if (v19) {
          const n7 = v0;
          const n8 = v3;
          v0 = n7;
          v1 = n8;
          continue;
        } else {
          const v20 = false;
          return v20;
        }
      } else if (v2.c === 4) {
        const v13 = v2.f0;
        const v14 = v2.f1;
        const v21 = (v13 <= v0);
        if (v21) {
          const n9 = v0;
          const n10 = v3;
          v0 = n9;
          v1 = n10;
          continue;
        } else {
          const v22 = false;
          return v22;
        }
      } else if (v2.c === 5) {
        const v15 = v2.f0;
        const n11 = v0;
        const n12 = v3;
        v0 = n11;
        v1 = n12;
        continue;
      } else if (v2.c === 6) {
        const v16 = v2.f0;
        const n13 = v0;
        const n14 = v3;
        v0 = n13;
        v1 = n14;
        continue;
      } else {
        const v17 = v2.f0;
        const n15 = v0;
        const n16 = v3;
        v0 = n15;
        v1 = n16;
        continue;
      }
    }
  }
}
function f2(v0) {
  if (v0 === null) {
    return 0n;
  } else {
    const v1 = v0.h;
    const v2 = v0.t;
    const v3 = f2(v2);
    if (v3 === OVERFLOW) return OVERFLOW;
    const v4 = natAdd(1n, v3);
    if (v4 === OVERFLOW) return OVERFLOW;
    return v4;
  }
}
function f3() {
  const v1 = f6();
  const v2 = f5(v1);
  return v2;
}
function f4() {
  const v1 = f6();
  const v2 = f8(v1);
  const v3 = f6();
  const v4 = f7(v2, v3, "blake3:0dcb968d5f2aa3fb1b6911ae6558fde8a65109ff498c5074b739bdf7aff11d23", "index.html", 0n, 0n);
  if (v4 === OVERFLOW) return OVERFLOW;
  return v4;
}
function f5(v0) {
  const v1 = (10n < v0);
  if (v1) {
    const v2 = null;
    const v3 = cons("registry.npmjs.org", v2);
    return v3;
  } else {
    const v4 = (v0 === 2n);
    if (v4) {
      const v5 = null;
      const v6 = cons("registry.npmjs.org", v5);
      return v6;
    } else {
      const v7 = (v0 === 3n);
      if (v7) {
        const v8 = null;
        const v9 = cons("registry.npmjs.org", v8);
        return v9;
      } else {
        const v10 = (v0 === 4n);
        if (v10) {
          const v11 = null;
          const v12 = cons("static.crates.io", v11);
          const v13 = cons("index.crates.io", v12);
          return v13;
        } else {
          const v14 = (v0 === 5n);
          if (v14) {
            const v15 = null;
            const v16 = cons("sum.golang.org", v15);
            const v17 = cons("proxy.golang.org", v16);
            return v17;
          } else {
            const v18 = (v0 === 6n);
            if (v18) {
              const v19 = null;
              const v20 = cons("files.pythonhosted.org", v19);
              const v21 = cons("pypi.org", v20);
              return v21;
            } else {
              const v22 = (v0 === 7n);
              if (v22) {
                const v23 = null;
                const v24 = cons("production.cloudflare.docker.com", v23);
                const v25 = cons("auth.docker.io", v24);
                const v26 = cons("registry-1.docker.io", v25);
                return v26;
              } else {
                const v27 = (v0 === 8n);
                if (v27) {
                  const v28 = null;
                  const v29 = cons("production.cloudflare.docker.com", v28);
                  const v30 = cons("auth.docker.io", v29);
                  const v31 = cons("registry-1.docker.io", v30);
                  return v31;
                } else {
                  const v32 = null;
                  return v32;
                }
              }
            }
          }
        }
      }
    }
  }
}
function f6() {
  const v1 = f9(0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 0n, 1n, 0n, 0n);
  return v1;
}
function f7(v0, v1, v2, v3, v4, v5) {
  const v6 = (v0 === 1n);
  if (v6) {
    const v7 = Object.freeze({ c: 0, f0: v2 });
    const v8 = Object.freeze({ c: 1, f0: v3, f1: 1024n, f2: 768n });
    const v9 = null;
    const v10 = cons(v8, v9);
    const v11 = cons(v7, v10);
    return v11;
  } else {
    const v12 = (v0 === 4n);
    if (v12) {
      const v13 = Object.freeze({ c: 0, f0: v2 });
      const v14 = f5(v1);
      const v15 = f2(v14);
      if (v15 === OVERFLOW) return OVERFLOW;
      const v16 = f10(v1);
      const v17 = Object.freeze({ c: 4, f0: v15, f1: v16 });
      const v18 = f11(v1);
      const v19 = Object.freeze({ c: 4, f0: 0n, f1: v18 });
      const v20 = Object.freeze({ c: 5, f0: "built" });
      const v21 = Object.freeze({ c: 1, f0: "index.html", f1: 1024n, f2: 768n });
      const v22 = null;
      const v23 = cons(v21, v22);
      const v24 = cons(v20, v23);
      const v25 = cons(v19, v24);
      const v26 = cons(v17, v25);
      const v27 = cons(v13, v26);
      return v27;
    } else {
      const v28 = (v0 === 2n);
      if (v28) {
        const v29 = Object.freeze({ c: 0, f0: v2 });
        const v30 = f5(v1);
        const v31 = f2(v30);
        if (v31 === OVERFLOW) return OVERFLOW;
        const v32 = f10(v1);
        const v33 = Object.freeze({ c: 4, f0: v31, f1: v32 });
        const v34 = f11(v1);
        const v35 = Object.freeze({ c: 4, f0: 0n, f1: v34 });
        const v36 = Object.freeze({ c: 5, f0: "built" });
        const v37 = f12(v1);
        const v38 = Object.freeze({ c: 4, f0: 0n, f1: v37 });
        const v39 = Object.freeze({ c: 6, f0: 0n });
        const v40 = null;
        const v41 = cons(v39, v40);
        const v42 = cons(v38, v41);
        const v43 = cons(v36, v42);
        const v44 = cons(v35, v43);
        const v45 = cons(v33, v44);
        const v46 = cons(v29, v45);
        return v46;
      } else {
        const v47 = (v0 === 3n);
        if (v47) {
          const v48 = (v1 === 10n);
          if (v48) {
            const v49 = Object.freeze({ c: 0, f0: v2 });
            const v50 = f13(v4, 4096n);
            const v51 = f13(v5, 8192n);
            const v52 = Object.freeze({ c: 2, f0: v1, f1: v50, f2: v51 });
            const v53 = Object.freeze({ c: 4, f0: 0n, f1: v3 });
            const v54 = Object.freeze({ c: 5, f0: "slept" });
            const v55 = null;
            const v56 = cons(v54, v55);
            const v57 = cons(v53, v56);
            const v58 = cons(v52, v57);
            const v59 = cons(v49, v58);
            return v59;
          } else {
            const v60 = Object.freeze({ c: 0, f0: v2 });
            const v61 = f13(v4, 4096n);
            const v62 = f13(v5, 8192n);
            const v63 = Object.freeze({ c: 2, f0: v1, f1: v61, f2: v62 });
            const v64 = f5(v1);
            const v65 = f2(v64);
            if (v65 === OVERFLOW) return OVERFLOW;
            const v66 = f10(v1);
            const v67 = Object.freeze({ c: 4, f0: v65, f1: v66 });
            const v68 = f11(v1);
            const v69 = Object.freeze({ c: 4, f0: 0n, f1: v68 });
            const v70 = Object.freeze({ c: 5, f0: "built" });
            const v71 = f12(v1);
            const v72 = Object.freeze({ c: 4, f0: 0n, f1: v71 });
            const v73 = Object.freeze({ c: 6, f0: 0n });
            const v74 = null;
            const v75 = cons(v73, v74);
            const v76 = cons(v72, v75);
            const v77 = cons(v70, v76);
            const v78 = cons(v69, v77);
            const v79 = cons(v67, v78);
            const v80 = cons(v63, v79);
            const v81 = cons(v60, v80);
            return v81;
          }
        } else {
          const v82 = Object.freeze({ c: 7, f0: v1 });
          const v83 = null;
          const v84 = cons(v82, v83);
          return v84;
        }
      }
    }
  }
}
function f8(v0) {
  const v1 = (v0 === 1n);
  if (v1) {
    return 1n;
  } else {
    const v2 = (v0 === 2n);
    if (v2) {
      return 2n;
    } else {
      const v3 = (v0 === 3n);
      if (v3) {
        return 2n;
      } else {
        const v4 = (v0 === 0n);
        if (v4) {
          return 0n;
        } else {
          const v5 = (v0 < 11n);
          if (v5) {
            return 3n;
          } else {
            const v6 = (v0 === 11n);
            if (v6) {
              return 4n;
            } else {
              const v7 = (v0 === 12n);
              if (v7) {
                return 4n;
              } else {
                return 0n;
              }
            }
          }
        }
      }
    }
  }
}
function f9(v0, v1, v2, v3, v4, v5, v6, v7, v8, v9, v10, v11, v12) {
  const v13 = (v0 === 1n);
  if (v13) {
    return 8n;
  } else {
    const v14 = (v10 === 1n);
    if (v14) {
      return 1n;
    } else {
      const v15 = (v11 === 1n);
      if (v15) {
        const v16 = (v1 === 1n);
        if (v16) {
          return 7n;
        } else {
          return 0n;
        }
      } else {
        const v17 = (v2 === 1n);
        if (v17) {
          const v18 = (v12 === 1n);
          if (v18) {
            return 11n;
          } else {
            const v19 = (v12 === 2n);
            if (v19) {
              return 12n;
            } else {
              const v20 = (v4 === 1n);
              if (v20) {
                const v21 = (v3 === 1n);
                if (v21) {
                  return 2n;
                } else {
                  return 3n;
                }
              } else {
                const v22 = (v1 === 1n);
                if (v22) {
                  return 7n;
                } else {
                  const v23 = (v5 === 1n);
                  if (v23) {
                    return 4n;
                  } else {
                    const v24 = (v6 === 1n);
                    if (v24) {
                      return 5n;
                    } else {
                      const v25 = (v7 === 1n);
                      if (v25) {
                        return 6n;
                      } else {
                        const v26 = (v10 === 2n);
                        if (v26) {
                          return 1n;
                        } else {
                          return 0n;
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        } else {
          const v27 = (v1 === 1n);
          if (v27) {
            return 7n;
          } else {
            const v28 = (v5 === 1n);
            if (v28) {
              return 4n;
            } else {
              const v29 = (v6 === 1n);
              if (v29) {
                return 5n;
              } else {
                const v30 = (v7 === 1n);
                if (v30) {
                  return 6n;
                } else {
                  const v31 = (v9 === 1n);
                  if (v31) {
                    return 10n;
                  } else {
                    const v32 = (v8 === 1n);
                    if (v32) {
                      return 9n;
                    } else {
                      const v33 = (v10 === 2n);
                      if (v33) {
                        return 1n;
                      } else {
                        return 0n;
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
function f10(v0) {
  const v1 = (10n < v0);
  if (v1) {
    return "npm install";
  } else {
    const v2 = (v0 === 2n);
    if (v2) {
      return "npm install";
    } else {
      const v3 = (v0 === 3n);
      if (v3) {
        return "npm install";
      } else {
        const v4 = (v0 === 4n);
        if (v4) {
          return "cargo fetch --locked";
        } else {
          const v5 = (v0 === 5n);
          if (v5) {
            return "go mod download";
          } else {
            const v6 = (v0 === 6n);
            if (v6) {
              return "pip install -r requirements.txt";
            } else {
              const v7 = (v0 === 7n);
              if (v7) {
                return "pull the base image layers";
              } else {
                const v8 = (v0 === 8n);
                if (v8) {
                  return "pull every service image";
                } else {
                  return "true";
                }
              }
            }
          }
        }
      }
    }
  }
}
function f11(v0) {
  const v1 = (v0 === 12n);
  if (v1) {
    return "node node_modules/react-scripts/scripts/build.js";
  } else {
    const v2 = (v0 === 11n);
    if (v2) {
      return "npm run build";
    } else {
      const v3 = (v0 === 2n);
      if (v3) {
        return "npm run build";
      } else {
        const v4 = (v0 === 4n);
        if (v4) {
          return "cargo build --release --offline";
        } else {
          const v5 = (v0 === 5n);
          if (v5) {
            return "go build ./...";
          } else {
            const v6 = (v0 === 7n);
            if (v6) {
              return "assemble the image from the Dockerfile";
            } else {
              const v7 = (v0 === 8n);
              if (v7) {
                return "assemble every service image";
              } else {
                const v8 = (v0 === 9n);
                if (v8) {
                  return "make";
                } else {
                  return "true";
                }
              }
            }
          }
        }
      }
    }
  }
}
function f12(v0) {
  const v1 = (v0 === 2n);
  if (v1) {
    return "npm start";
  } else {
    const v2 = (v0 === 3n);
    if (v2) {
      return "npm start";
    } else {
      const v3 = (v0 === 4n);
      if (v3) {
        return "cargo run --release --offline";
      } else {
        const v4 = (v0 === 5n);
        if (v4) {
          return "go run .";
        } else {
          const v5 = (v0 === 6n);
          if (v5) {
            return "python main.py";
          } else {
            const v6 = (v0 === 7n);
            if (v6) {
              return "run the image command";
            } else {
              const v7 = (v0 === 8n);
              if (v7) {
                return "start every service";
              } else {
                const v8 = (v0 === 9n);
                if (v8) {
                  return "make run";
                } else {
                  return "true";
                }
              }
            }
          }
        }
      }
    }
  }
}
function f13(v0, v1) {
  const v2 = (v0 < v1);
  if (v2) {
    return v0;
  } else {
    return v1;
  }
}
function run() {
  return f0();
}

return run;
}
};
