Feature: app

  An ARM64 processor for whole numbers, its memory, and calls to read and write text.

  @ARM-01 @build
  Scenario: Adding and subtracting two numbers of a given width gives a number of that width, and the difference plus the second number is the first again
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.addFits and Arm64Proofs.subtractIsExact
    Then that holds for every number of that width

  @ARM-02 @build
  Scenario: After a compare, the equal branch is taken exactly when the two numbers are equal
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.equalTaken and Arm64Proofs.differentNotTaken
    Then that holds for every number of that width

  @ARM-03 @build
  Scenario: After a compare, the signed less-than branch is taken exactly when the first number is the smaller signed number
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.signedLessTaken and Arm64Proofs.signedNotLessNotTaken
    Then that holds for every number of that width

  @ARM-04 @build
  Scenario: After a compare, the unsigned lower branch is taken exactly when the first number is the smaller one
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.lowerTaken and Arm64Proofs.notLowerNotTaken
    Then that holds for every number of that width

  @ARM-05 @build
  Scenario: On the small machine for one program, not the machine that runs a kernel: no byte a program can write can be run, and no allowed access reaches outside the memory or into its first 256 bytes
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.writtenIsNeverRun and Arm64Proofs.writesStayInside and Arm64Proofs.readsStayInside and Arm64Proofs.lowestAddressesRefused
    Then that holds for every number of that width

  @ARM-06 @build
  Scenario: A compiled loop adds and subtracts as the single steps do, and higher and signed greater branches agree with comparing the two numbers, at any width
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.addMatchesStep and Arm64Proofs.subtractMatchesStep and Arm64Proofs.higherTaken and Arm64Proofs.notHigherNotTaken and Arm64Proofs.signedGreaterTaken and Arm64Proofs.signedNotGreaterNotTaken and Arm64Proofs.flagsComeBack
    Then that holds for every number of that width

  @ARM-07 @build
  Scenario: A machine is put to sleep or given a new engine only while it waits, a stop always ends the command, a failed sleep leaves it awake, and a turn stays within its limits
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.sleepsOnlyWhenWaiting and Arm64Proofs.newEngineOnlyWhenWaiting and Arm64Proofs.endedStaysEnded and Arm64Proofs.stopEndsTheCommand and Arm64Proofs.failedSleepStaysAwake and Arm64Proofs.turnStaysInBounds
    Then that holds for every number of that width

  @ARM-08 @build
  Scenario: A call says only bytes the program may read and puts typed bytes only where it may write, at most 4,096 at a time
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64Proofs.saysOnlyWhatMayBeRead and Arm64Proofs.takesOnlyWhereItMayWrite
    Then that holds for every number of that width

  @ARM-09 @build
  Scenario: A program reads only the seven listed system registers and writes only four of them; the flags it writes come back whole; each listed register has its own kind, and kinds 1 to 4 are exactly the written ones. Left out: the clock registers, and what the mode and status words mean before floating point is modelled
    Given the model in app/src/Arm64User.lex.tex
    When prism-code check has Lean's kernel prove Arm64User.onlyListedRegistersAnswer and Arm64User.readOnlyIsNeverWritten and Arm64User.flagsComeBackWhole and Arm64User.flagsStayFourBits and Arm64User.eachRegisterHasItsKind and Arm64User.writtenKindsAreOneToFour
    Then that holds for every number of that width

  @ARM-10 @build
  Scenario: A marked store writes exactly when its mark is for the same place and size, never without a mark, and answers 0 or 1. Left out: marked pairs, and more than one processor
    Given the model in app/src/Arm64User.lex.tex
    When prism-code check has Lean's kernel prove Arm64User.storeNeedsItsMark and Arm64User.noMarkNoStore and Arm64User.storeAnswersZeroOrOne and Arm64User.markedStoreAnswersZero
    Then that holds for every number of that width

  @ARM-11 @build
  Scenario: A one-step change of memory gives the new value for a swap, the larger or the smaller of the two where asked, a sum of the same width, and leaves memory as it was for an operation that is not listed; the sum is the two numbers added and wrapped at the width, the signed larger and smaller are right for every pair below the width when the sign line is half the width, and at each of the four widths the two numbers beside the sign line are told apart at exactly half, and each operation has its own number. Left out: that the bit operations are right, which is tested and not proved
    Given the model in app/src/Arm64User.lex.tex
    When prism-code check has Lean's kernel prove Arm64User.swapGivesTheNew and Arm64User.largerIsNeverSmaller and Arm64User.smallerIsNeverLarger and Arm64User.atomicAddFits and Arm64User.pickedIsOneOfTheTwo and Arm64User.unlistedOperationChangesNothing and Arm64User.onlySwapBesidesTheEight and Arm64User.atomicAddIsTheSum and Arm64User.signedKeyMovesByHalf and Arm64User.signedLargerIsRight and Arm64User.signedSmallerIsRight and Arm64User.signLineIsHalfTheWidth and Arm64User.atomicKindIsExact
    Then that holds for every number of that width

  @ARM-12 @build
  Scenario: The block that is set to zero is 64 bytes and holds the place asked for, when what is taken off the place is its rest below 64, and it starts at the place less that rest. Left out: that the rest is worked out right, so that the block starts at a multiple of 64, and that each of its bytes is zero afterwards; both are tested and not proved
    Given the model in app/src/Arm64User.lex.tex
    When prism-code check has Lean's kernel prove Arm64User.blockHoldsThePlace and Arm64User.blockStartIsThePlaceLessTheRest
    Then that holds for every number of that width

  @ARM-13 @build
  Scenario: On the small machine for one program, not the machine that runs a kernel: no byte of a program's memory is both writable and runnable: not in a region that is admitted, and not after a change of rights, and a refused change changes nothing; read, write and run are each their own bit for every admitted value of the rights, and an admitted change is taken. Left out: that every region of a map is looked at, which needs a proof over a list
    Given the model in app/src/Arm64Space.lex.tex
    When prism-code check has Lean's kernel prove Arm64Space.noByteWritableAndRunnable and Arm64Space.regionKeepsTheRule and Arm64Space.changeKeepsTheRule and Arm64Space.refusedChangeChangesNothing and Arm64Space.noRightsAllowNothing and Arm64Space.eachRightIsItsOwnBit and Arm64Space.admittedChangeIsTaken
    Then that holds for every number of that width

  @ARM-14 @build
  Scenario: An admitted region is whole pages, starts at or above 65,536, ends inside the space, and a place counted as inside it is inside it; every such region is admitted, every place inside is counted, and the two edges of the space are 65,536 and 16,777,216. Left out: regions that overlap, where the first one listed decides
    Given the model in app/src/Arm64Space.lex.tex
    When prism-code check has Lean's kernel prove Arm64Space.regionStaysInsideTheSpace and Arm64Space.regionIsWholePages and Arm64Space.withinIsInside and Arm64Space.spaceEdgesAreExact and Arm64Space.goodRegionIsAdmitted and Arm64Space.insideIsWithin
    Then that holds for every number of that width

  @ARM-15 @build
  Scenario: A float or vector register is loaded or stored in 1, 2, 4, 8 or 16 bytes and in no other size, in one of five listed address forms, and the base register changes only in the two forms that say so; each size, shift and form table gives exactly its listed answer for every input, every listed size is two to the power of its size number, and a shift is the power that gives its size back. Left out: that the bytes moved are the right ones, which is tested and not proved
    Given the model in app/src/Arm64Float.lex.tex
    When prism-code check has Lean's kernel prove Arm64Float.singleBytesAreListed and Arm64Float.pairBytesAreListed and Arm64Float.unlistedSizeIsRefused and Arm64Float.formIsListed and Arm64Float.baseChangesOnlyInItsForms and Arm64Float.shiftIsSmall and Arm64Float.singleBytesAreExact and Arm64Float.pairBytesAreExact and Arm64Float.shiftIsExact and Arm64Float.formIsExact and Arm64Float.sizesArePowersOfTwo
    Then that holds for every number of that width

  @ARM-16 @build
  Scenario: Each of the 32 vector registers has two halves of its own that no other register shares, and a move between a whole-number register and a float register is one of six listed kinds. A vector register is also filled from a whole-number register or from a listed constant, and joined bit by bit in one of four listed ways; the table of moves and the table of joins give exactly their listed answer for every input; on the listed example numbers, half of a smallest number rounds to even, a signalling addend beside infinity times zero comes back quiet, and a fill repeats only the low bits of its lane. Left out: that those fills and joins give the right bits, which is tested and not proved; that float add, subtract, multiply, divide, compare and conversion round as the processor does (nearest, ties to even), which is worked out in whole numbers and tested, not proved; that multiply-add in one rounding, square root, rounding down to a whole number, and the listed per-lane shifts, widenings, counts, sums and moves give the right bits, which is tested and not proved; the other rounding modes and every vector instruction not listed, which this model refuses and does not guess
    Given the model in app/src/Arm64Float.lex.tex
    When prism-code check has Lean's kernel prove Arm64Float.slotsStayInside and Arm64Float.slotsNeverShared and Arm64Float.moveKindIsListed and Arm64Float.logicKindIsListed and Arm64Float.moveKindSixIsExact and Arm64Float.moveKindSevenIsExact and Arm64Float.logicKindIsExact and Arm64Float.halvesOfSmallestNumbersRoundToEven and Arm64Float.signallingAddendComesBackQuiet and Arm64Float.fillsRepeatTheLowBits
    Then that holds for every number of that width

  @ARM-17 @build
  Scenario: A static ARM64 program file is read in whole numbers only when it is a 64-bit little-endian program for this processor whose table of parts lies inside the file; a part that is both writable and runnable is refused; every part lies inside the file and inside the machine's space; two parts that are apart share no place, and two parts that lie one after the other are apart; the entry point is runnable code that came from the file and starts on a whole instruction; a table entry has the listed size and a part carries no flag beyond the three; and the three right bits of a part are exactly the listed ones
    Given the model in app/src/ElfLayout.lex.tex
    When prism-code check has Lean's kernel prove ElfLayout.otherProcessorIsRefused and ElfLayout.tableLiesInsideTheFile and ElfLayout.rightsAreTheListedBits and ElfLayout.writableAndRunnableIsRefused and ElfLayout.partLiesInsideFileAndSpace and ElfLayout.apartPartsShareNoPlace and ElfLayout.partsOneAfterAnotherAreApart and ElfLayout.entryIsRunnableCodeInTheFile
    Then that holds for every file and every number

  @ARM-18 @build
  Scenario: A float instruction that adds, subtracts, multiplies, divides, takes a root, multiplies and adds, compares, or converts to or from a whole number or the other float size also yields its status flags, worked out by the same whole-number steps as its value and joined into the status word; on the listed example numbers: one divided by three is inexact, one divided by zero is a division by zero, zero divided by zero is invalid, one divided by two raises nothing, the largest number times itself overflows, half the smallest number underflows, infinity minus infinity is invalid, the root of two is inexact, the root of minus one is invalid, one and a half to a whole number is inexact and not-a-number to a whole number is invalid. Left out: every other input, which was compared with QEMU 11, an emulator, outside this repository, and is not proved; rounding modes other than nearest; flags of instructions the model refuses
    Given the model in app/src/Arm64Float.lex.tex
    When prism-code check has Lean's kernel prove Arm64Float.flagsSayWhatWasLost and Arm64Float.eachFlagRuleOnExamples
    Then that holds for the listed numbers

  @ARM-19 @build
  Scenario: Each of 18 planted mistakes in the float flag rules gives a different answer from the real rule on one listed input, so a listed example catches it: division by zero not raised; infinity over infinity not invalid; infinity times zero not invalid; opposite infinities added not invalid; a signalling first operand not invalid; a lost remainder not inexact; overflow not raised; underflow not raised; root of a negative number not invalid; an out-of-range conversion inexact instead of invalid; minus one to an unsigned number not invalid; a signalling compare of a quiet not-a-number not invalid; narrowing a signalling not-a-number not invalid; widening a signalling not-a-number not invalid; rounding a signalling not-a-number not invalid; infinity times zero in multiply-add not invalid; multiply takes the flags of divide; an exact cancellation inexact. Each planted rule is a copy kept in the model beside the real one and is used by no instruction. Left out: mistakes not listed here
    Given the model in app/src/Arm64Float.lex.tex
    When prism-code check has Lean's kernel prove Arm64Float.plantedMistake1IsCaught and Arm64Float.plantedMistake2IsCaught and Arm64Float.plantedMistake3IsCaught and Arm64Float.plantedMistake4IsCaught and Arm64Float.plantedMistake5IsCaught and Arm64Float.plantedMistake6IsCaught and Arm64Float.plantedMistake7IsCaught and Arm64Float.plantedMistake8IsCaught and Arm64Float.plantedMistake9IsCaught and Arm64Float.plantedMistake10IsCaught and Arm64Float.plantedMistake11IsCaught and Arm64Float.plantedMistake12IsCaught and Arm64Float.plantedMistake13IsCaught and Arm64Float.plantedMistake14IsCaught and Arm64Float.plantedMistake15IsCaught and Arm64Float.plantedMistake16IsCaught and Arm64Float.plantedMistake17IsCaught and Arm64Float.plantedMistake18IsCaught
    Then that holds for the listed inputs

  @ARM-20 @build
  Scenario: A program file is read into its layout by the model itself: a request that starts with l and carries the file's bytes is answered with the entry point and, for each loadable part, its rights, place, size, offset in the file and bytes taken from the file, all read by ElfLayout under its rules; anything ElfLayout does not accept is answered with the refusal "refused: not a program this model can load". Proved: the rules ElfLayout reads by (row ARM-17), named here by the one that refuses a file for another processor. Tested, not proved: that this request gives ElfLayout's answer, by a replayed refusal vector and, outside this repository, by one real Linux program (busybox), whose answer equalled the file's own table; the small test machine's own file is refused under a proved rule (its code lies below the lowest address, row ARM-05)
    Given the model in app/src/Arm64Run.lex.tex and app/src/ElfLayout.lex.tex
    When prism-code check has Lean's kernel prove ElfLayout.otherProcessorIsRefused
    Then that holds for every file head

  @ARM-21 @build
  Scenario: A breakpoint instruction (brk, with any number) stops the machine with its own stop, number 6, and no other instruction does: on the listed words, brk 0 and brk 1000 are breakpoints, while a call (svc 0), a brk word with a nonzero low field and a halt instruction (hlt 0) are not. Proved for the listed words. Tested outside this repository, not proved: that QEMU 11, an emulator, takes a breakpoint exception on exactly these
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove Arm64.breakpointIsItsOwnStop
    Then that holds for the listed words

  @ARM-22 @build
  Scenario: A program handed in as blocks is read only when every block comes with the fact that it is its address: a block whose fact is missing or says no is refused by name, and a block taken is never larger than one block (262,144 bytes) or than what the request holds. Proved for every fact and size. The engine judges no block itself; the fact is handed in. Tested, not proved: that the joined blocks give the same layout as the whole file, by four replayed vectors and, outside this repository, by one real Linux program (busybox) cut into blocks
    Given the model in app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold for every fact and size

  @ARM-23 @build
  Scenario: A machine is saved and started again as one record in layout row 1: the image's address, one processor block (pc, NZCV, x0 to x30, sp, v0 to v31, TPIDR_EL0, FPCR, FPSR, the exclusive monitor, the stop reason), the memory map, then the written 256-byte pages. A record of another layout or core count is refused; the map must ascend without overlap; written pages must ascend without repeats, be written to (no blank page) and lie where the program may write; an image page where the program writes is refused. Proved for every number. Tested, not proved: that running from a record gives the same record as running on (two one-step runs equal one two-step run), by replayed vectors
    Given the model in app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold for every number

  @ARM-24 @build
  Scenario: A machine is saved as one head: the kind's address (the rules that read it, pinned in this build), then 65 members by κ (BLAKE3): a facts leaf (layout 1, platform 2 arm64, the person's chain, the image's address, one core, the processor block, the memory map), then the 64 blocks of 262,144 bytes in place order, a block never written being the zero block's address. A machine resumes only when the head its person's record names is its address, is of the pinned kind, its facts leaf and every block it names are their addresses (two 64-digit addresses compared in the model; anything shorter, longer or not hex never counts as the same), it is of the asker's chain, every block that is not zero is here and nothing more, and each page lies in its own block; then the layout row 1 record rules apply. A save answers the new facts leaf and, for each block with written pages, its old address when its pages are unchanged (so it is not written again) or its new pages; a join request makes the next head from the addresses the host computed. Proved for every number. Not yet: the model compares addresses but does not compute them (each block's BLAKE3 is computed outside the model and handed in); the kind's address is a stand-in, not one made by Kappa.Record; the image's own pages are not yet read from its blocks; and sealing stored blocks per person is the store's, not the engine's.
    Given the model in app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the 17 listed theorems
    Then they hold for every number

  @LNX-01 @build
  Scenario: Each of the 33 calls this kernel answers has its own arm64 number, so no answer can be taken for another call. Proved over the table. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel/Arm64Calls.lex.tex
    When prism-code check has Lean's kernel prove the listed theorem
    Then they hold for every listed number

  @LNX-02 @build
  Scenario: write(2) and writev(2) put bytes only on standard output or standard error (descriptors 1 and 2; any other is refused with EBADF, 9) and only from memory the program may read (else EFAULT, 14); the answer is the count written. Proved for every descriptor and fact. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold for every descriptor and fact

  @LNX-03 @build
  Scenario: read(2) and readv(2) take bytes only from standard input or an open file (else EBADF, 9) and put them only into memory the program may write (else EFAULT, 14); the answer is the count read, 0 at the end. Proved for every fact. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold for every fact

  @LNX-04 @build
  Scenario: openat(2) opens only a path it can read from memory (else EFAULT, 14), only a file it holds (else ENOENT, 2), and never for writing (else EROFS, 30); it gives the lowest free descriptor, and close(2) frees one. Proved for every fact. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold for every fact

  @LNX-05 @build
  Scenario: lseek(2) moves only an open file (standard input, output and error give ESPIPE, 29; any other descriptor EBADF, 9) and only from the start, the current place or the end (else EINVAL, 22). Proved for every fact and start. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold for every fact and start

  @LNX-06 @build
  Scenario: fstat(2) and newfstatat (stat(2)) fill 128 bytes only in memory the program may write (else EFAULT, 14), only for an open file or a standard stream (else EBADF, 9) or a file the kernel holds (else ENOENT, 2). Proved for every fact. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold for every fact

  @LNX-07 @build
  Scenario: brk(2) moves the end of the heap only between its start and 8,388,608, else answers the end unchanged; mmap(2) gives only anonymous memory (else EBADF, 9), never writable and runnable at once (else EACCES, 13), never ending past 14,680,064 or past 200 regions (else ENOMEM, 12); mprotect(2) refuses writable and runnable at once (EACCES, 13). Proved for every number. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the seven listed theorems
    Then they hold for every number

  @LNX-08 @build
  Scenario: The other calls: exit(2) and exit_group(2) end the program with the low eight bits of the code; getpid(2), gettid(2) and set_tid_address(2) answer 1 (one process, one thread); getuid(2) and the other three ids answer 0; futex(2), set_robust_list(2), rt_sigaction(2), rt_sigprocmask(2) and munmap(2) answer 0; ioctl(2) answers ENOTTY (25); readlinkat(2) ENOENT (2); fcntl(2) answers only F_GETFL (2) and F_SETFD (0) on descriptors 0 to 2, else EINVAL (22); every other call, prlimit64 included, ENOSYS (38). Each refusal is its error number, as listed. Two answers are constants: getrandom(2) fills the bytes by a fixed rule (each place times 73 plus 5) and reports success, and clock_gettime(2) answers zeros. They are not random and not the time, and must never be used for keys. Proved on the listed values; those two answers are by their definitions, read and not proved. The numbers are constants from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, errno-base.h and errno.h, Linux 7.4.0-rc7, commit 01501348), no text copied; what each call does is from its Linux manual page, in this model's own words; no other Linux source was read. Tested outside this repository, not proved: that a run answers each call through this kernel, by busybox programs.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then they hold for the listed values

  @LNX-09 @build
  Scenario: A file's number names that file's own contents: the lookup numbers the kernel's files from 1 in table order (0 means no such file), and a read takes the contents at the number minus 1. Proved for every place in the table: the number given to the file at place p reads the contents at place p, and no file is number 0. Not proved: that the lookup counts places from 1 is by its definition, not a theorem; tested outside this repository by 15 busybox commands that read files (cat, sort, wc, grep and others), whose output matched real ARM64 Linux.
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold for every place in the table

  @ARM-26 @build
  Scenario: A hold request (h) answers the places of the program still missing exactly when the block it hands in is accepted; a block whose address fact is missing or says no (1), whose bytes are not the block the list names (2), or whose place is outside the list (22) is refused by that number, named. Proved for every refusal number on the engine's side. That the places answered are exactly those not yet held is Kappa.Container's (KN_18, KN_25, KN_26), proved in the hub. That the request reads its refusal through holdOutcome is by the definitions, read and not proved. Tested by four replayed h vectors
    Given the model in app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold for every refusal number

  @ARM-27 @build
  Scenario: A read request (r) answers a program's layout only when every block of it is held and checked by its κ (Kappa.Container's isWhole) and ElfLayout reads it; a program not yet whole is refused as not whole, a refused block is named by its number, and a whole file that is not a program is refused as not a program. Proved for every fact and refusal number on the engine's side; that isWhole means every place held is Kappa.Container's (KN_25), proved in the hub. That the request reads its answer through readOutcome is by the definitions, read and not proved. Tested by four replayed r vectors and, outside this repository, by busybox read block by block
    Given the model in app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then they hold for every fact and refusal number

  @ARM-28 @build
  Scenario: The branch conditions after a compare (SUBS a, b), in two proved parts. First, the meaning of the negative flag (N) and the overflow flag (V), for every pair a, b below 2^64: N is set exactly when the difference a minus b, taken modulo 2^64, is at least 2^63 (stated by case: a at least b, and a below b); V is set exactly when the signed difference is out of the signed range. The zero and carry flags' meanings are ARM-02 and ARM-04. Second, the condition table holdsOf on all 16 flag combinations equals the ARM manual's table for EQ to AL, written as numbers. That each condition after SUBS means its meaning follows by putting these together; it is not one proved theorem (Lean found no proof of the whole chain per condition). That b.cond reads its condition through holdsOf with the packed flags is by the definitions, read and not proved; flagsComeBack covers the packing. Tested outside this repository, not proved: 64 sampled pairs per condition against Python's whole numbers; the flag parts here hold for every pair
    Given the model in app/src/Arm64Proofs.lex.tex and app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove the eight listed theorems
    Then they hold for every pair and every flag combination

  @LNX-10 @build
  Scenario: A path not in the file tree is refused as ENOENT (2, from errno-base.h) by openat and by fstatat, whatever the rest: the tree is rows of (name, κ), and a name not among them names no file. Proved for every path, permission and holding fact. That a name is looked up among the tree's rows is by the definitions (placeOf), read and not proved; that no two rows share a name is the driver's and Kappa.Object's to give, not stated here. Tested by the vector openAPathNotInTheTreeThenExitWithTheAnswer
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold for every path, permission and holding fact

  @LNX-11 @build
  Scenario: A file's bytes come only from a held object whose κ is the one the tree names for it and whose fact is 1 (BLAKE3 of the whole bytes equals κ); opening a listed file so held is answered. Proved for every κ comparison and fact. The fact is computed outside the model (the driver, with prism-code's BLAKE3) until the engine reads κ through Kappa.Object; that the held rows are searched through heldMatch is by the definitions, read and not proved. Tested by the vector openAHeldFileThenExitWithItsNumber and, outside this repository, by busybox reading two files
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold for every κ comparison and fact

  @LNX-12 @build
  Scenario: Opening or stating a file the tree lists but whose object is not held is not answered: the kernel's answer is the stop objectWanted (4096), naming that file's whole κ, and the run stops at the call, so the call is asked again once the object is held (through the hold request, ARM-26). Proved for every path, permission and holding fact. That the stop changes nothing in the kernel but the wanted κ, and leaves the call unanswered, is by the definitions (wanting, ranKernel), read and not proved. Tested by the vector openAFileNotHeldStopsAndWantsIt
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold for every path, permission and holding fact

  @LNX-13 @build
  Scenario: A held object whose fact is not 1 never serves a file, whatever its κ, so a file held only that way is wanted again (LNX-12). Proved for every κ comparison and fact
    Given the model in app/src/Kernel.lex.tex
    When prism-code check has Lean's kernel prove the one listed theorem
    Then they hold for every κ comparison and fact

  @ABT-01 @build
  Scenario: The machine has only exception levels 0 and 1: a mode names level 0 or level 1 and nothing else, and HVC and SMC, which would enter levels 2 and 3, are refused with the numbers hvcRefused (8) and smcRefused (9), stopping the run. Source: ARM Architecture Reference Manual for A-profile (DDI 0487), the AArch64 System Level Programmers' Model (exception levels) and the HVC and SMC instruction descriptions. Proved for every mode number
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold as stated

  @ABT-02 @build
  Scenario: MRS or MSR of a system register not in the engine's register table is an unknown-instruction exception, and a listed register is read at level 1. Source: ARM Architecture Reference Manual for A-profile (DDI 0487), the MRS and MSR instruction descriptions and the system instruction encoding (op0, op1, CRn, CRm, op2). Proved per case by reflexivity: an unlisted register (listedOf gives 0 or 1, by its definition) at every level, permission and direction, and a listed one read at level 1; that the cases join to the whole rule is not one theorem. The table lists registers by encoding; that each encoding is the manual's is read, not proved
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold as stated

  @ABT-03 @build
  Scenario: A register the engine stores (SCTLR_EL1, TCR_EL1, TTBR0/1_EL1, MAIR_EL1 and the others in storedRegisters) reads back exactly what MSR last wrote: setIn puts the new row first and drops the older ones (by the definition, read and not proved), and a row first in the store is the one read: proved by reflexivity for each of 14 of the 20 registers in storedRegisters, every store and every value, one theorem per register; not one theorem over every register number. Limit: reserved and read-as-one bits are not enforced; the value is kept whole
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the 14 listed theorems
    Then they hold as stated

  @ABT-04 @build
  Scenario: At level 0, MRS or MSR of a register that level 0 may not use traps to level 1 with exception class 0x18 (classSystemAccess, 24), with the instruction's fields in the syndrome. Proved by reflexivity for every read-only flag and direction. Limit: SCTLR_EL1's level-0 enable bits are not consulted; level 0 may read NZCV, TPIDR_EL0, TPIDRRO_EL0, CTR_EL0, DCZID_EL0, CNTFRQ_EL0 and write NZCV and TPIDR_EL0. That the trap changes only ELR, SPSR, ESR, PSTATE, the stack pointer in use and pc is by the definition of taken, read and not proved
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the one listed theorem
    Then they hold as stated

  @ABT-05 @build
  Scenario: SVC at level 0 enters level 1 at VBAR_EL1 + 0x400, with ESR_EL1 holding class 0x15 (21) and the 16-bit immediate, ELR_EL1 the next instruction, and SPSR_EL1 the flags, interrupt mask and mode at the call. Source: ARM Architecture Reference Manual for A-profile (DDI 0487), exception entry, the vector table and the ESR_EL1 description. Proved for every stack choice, class and immediate; that ELR and SPSR are set so is by the definition of taken, read and not proved
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold as stated

  @ABT-06 @build
  Scenario: An exception taken at level 1 goes to VBAR_EL1 + 0x200 when SP_EL1 is in use and to VBAR_EL1 + 0x000 when SP_EL0 is. Source: ARM Architecture Reference Manual for A-profile (DDI 0487), the vector table offsets. Proved for both stack choices
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold as stated

  @ABT-07 @build
  Scenario: Taking an exception masks all four interrupt kinds (D, A, I, F). Proved; that taken writes it is by the definition
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the one listed theorem
    Then they hold as stated

  @ABT-08 @build
  Scenario: ERET at level 1 returns to the mode SPSR_EL1 names (level 0, level 1 with SP_EL0, or level 1 with SP_EL1), with pc from ELR_EL1 and flags and mask from SPSR_EL1. Source: ARM Architecture Reference Manual for A-profile (DDI 0487), the ERET description and SPSR_EL1. Proved for the three modes; that returned restores pc, flags and mask is by the definition, read and not proved
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then they hold as stated

  @ABT-09 @build
  Scenario: ERET to any other mode, or to AArch32, is an illegal return, refused with the number illegalReturn (7), stopping the run. Limit: the manual's illegal-return state bit is not modelled; the run stops instead. Proved for every mode number
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold as stated

  @ABT-10 @build
  Scenario: ERET at level 0 is an unknown-instruction exception. Proved
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the one listed theorem
    Then they hold as stated

  @ABT-11 @build
  Scenario: The stack pointer in use is SP_EL0 at level 0, and at level 1 the one SPSel names; the other is kept and swapped in on a change of level or SPSel. Proved for every SPSel at level 0 and both at level 1; the swap is by the definition of moved, read and not proved
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold as stated

  @ABT-12 @build
  Scenario: An instruction Arm leaves undefined, at either level, is an exception of class 0x00 (unknown) taken to level 1, with ELR_EL1 that instruction; a word the engine merely lacks stops the machine (ABT-84). Proved for the class of the stop; the routing from Arm64::step's stop is by the definition of systemStep
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the one listed theorem
    Then they hold as stated

  @ABT-13 @build
  Scenario: The ID registers (MIDR_EL1, MPIDR_EL1, ID_AA64PFR0/1, ID_AA64DFR0, ID_AA64ISAR0/1, ID_AA64MMFR0/1/2, CTR_EL0, DCZID_EL0) answer one fixed table and are never written: MSR to any of them is an unknown instruction or, at level 0, a trap. The table says levels 0 and 1 in AArch64 only, floating point and vectors present without half precision (ABT-87), 4 KiB pages only, 32-bit physical addresses. Proved by reflexivity in three cases (level 1; level 0 allowed; level 0 not allowed), which together cover every level and permission; the join is not one theorem. Every other register of the identification space (op0 3, op1 0, CRn 0, CRm 1 to 7) is listed, read-only and reads zero, as ARM's manual gives for the unallocated ones, so the kernel's read of ID_AA64MMFR3_EL1 (d5380761) answers zero and a write to it is undefined. Proved for every register of the space that it is listed and read-only, for every register the model does not name that it reads zero, and for the listed cases. ID_AA64PFR0_EL1 reports floating point and vector instructions as present, without half precision (both fields 0, ABT-87)
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the nineteen listed theorems
    Then they hold as stated

  @ABT-14 @build
  Scenario: WFI moves to the next instruction and stops the run with the number waiting (10) when nothing can wake it; WFE no longer waits (ABT-81)
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the nine listed theorems
    Then they hold as stated

  @LNX-14 @build
  Scenario: The kernel answers calls by its own call names (Kernel.Calls, 33 names, each its own number, none 0) and reads the stat and uname layouts from a per-processor table; the arm64 table (Kernel.Arm64Calls) maps each arm64 number to its call name, any other number to no call, and gives arm64's layouts (stat 128 bytes, mode at 16, links at 20, size at 48, block size at 56; uname 6 fields of 65 bytes). Proved over both tables. The kernel's call split is driven by its table alone: a made-up table, test-arch (not any real processor; numbers 501 to 533 and its own layouts, chosen in the model), sends each of the 33 calls to the same kernel action as arm64's table does, shares no number with arm64, and each table treats the other's write number as no call. Proved over both tables. A real second processor's table waits until a guest needs it. That the arm64 layout record carries the 128 is read from its definition (a theorem over the record would reach its name text). Numbers and layouts are from Linux's public UAPI headers (include/uapi/asm-generic/unistd.h, asm-generic/stat.h and linux/utsname.h, commit 01501348), no text copied; no other Linux source was read
    Given the model in app/src/Kernel/Arm64Calls.lex.tex
    When prism-code check has Lean's kernel prove the ten listed theorems
    Then they hold as stated

  @ABT-22 @build
  Scenario: Stage-1 translation with the 4 KiB granule, as ARM's A-profile manual states it: the address's top 16 bits pick TTBR0_EL1 (all zero) or TTBR1_EL1 (all one); T0SZ or T1SZ (16 to 39) sets the start level; each level's index picks one 8-byte entry, and a table entry names the next table; a block at level 1 or 2 or a page at level 3 gives the output address. With SCTLR_EL1.M clear an address is itself. A 16 KiB or 64 KiB granule in TG0 or TG1, or a TxSZ outside 16 to 39, is a translation setting not modelled: the walk ends in stop 11 by that name and never in a fault delivered to the guest. Proved on worked example tables: a page, a block at levels 1 and 2, the upper half, a 39-bit space starting at level 1, the MMU off, and that the walk read exactly the entries its levels name; not one theorem over every table
    Given the model in app/src/Arm64Translate.lex.tex
    When prism-code check has Lean's kernel prove the 14 listed theorems
    Then they hold as stated

  @ABT-23 @build
  Scenario: A walk that finds an invalid entry gives a translation fault at that level (status 4 + level), and an entry without its access flag gives an access flag fault (8 + level), since the model manages the flag in software (TCR_EL1.HA clear). An address in neither half, or in a half whose EPD bit is set, is a translation fault at level 0. Proved on the worked example tables
    Given the model in app/src/Arm64Translate.lex.tex
    When prism-code check has Lean's kernel prove the five listed theorems
    Then they hold as stated

  @ABT-24 @build
  Scenario: Stage-1 permissions, proved for every input: each rule is one theorem decided over all 3,072 cases of level, access and the AP, APTable, UXN, PXN, UXNTable, PXNTable and WXN bits: EL0 touches data only with AP[1] set and APTable[0] clear; nothing writes with AP[2] or APTable[1] set; EL1 always reads (PSTATE.PAN is not modelled); EL0 never runs UXN memory and EL1 never runs PXN memory, nor their table forms; EL1 never runs memory EL0 may write; with WXN, writable memory never runs; and every other case is permitted. A refusal is a permission fault at the walk's last level (12 + level), shown on the example tables
    Given the model in app/src/Arm64Translate.lex.tex
    When prism-code check has Lean's kernel prove the 11 listed theorems
    Then they hold as stated

  @ABT-25 @build
  Scenario: An abort's syndrome: class 0x24 for a data abort from EL0 and 0x25 at EL1, 0x20 and 0x21 for an instruction abort; the fault status in the low six bits, and WnR (bit 6) set for a write. Proved for the listed cases
    Given the model in app/src/Arm64Translate.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then they hold as stated

  @ABT-26 @build
  Scenario: Planted mistakes are caught: a walk that skips a level maps the example page to another address, and a permission check that ignores the exception level breaks the EL0 rule for 480 of the 3,072 cases and lets EL0 read a privileged page
    Given the model in app/src/Arm64Translate.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold as stated

  @ABT-15 @build
  Scenario: Cache and TLB maintenance at EL1 (SYS with CRn 8, the TLBI forms, or CRn 7, the DC and IC forms) only moves to the next instruction: the model has no cache and no TLB of the architecture, so each leaves every register, the memory and the system state as they were. The translations that a run keeps for speed (ABT-69) are not dropped by these instructions but by the rules ABT-69 states. AT (CRn 7, CRm 8 or 9) and DC ZVA are not maintenance and stay unknown instructions, and at EL0 every one of them is an unknown instruction (SCTLR_EL1.UCI is not modelled). Proved for the listed encodings; 'y' vectors run TLBI, IC and DC at EL1 and TLBI at EL0
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the five listed theorems
    Then they hold as stated

  @ABT-19 @build
  Scenario: Logical time: the machine's time is the number of instructions it has run, one tick per step, an interrupt taken being a step; nothing reads the host's clock. CNTVCT_EL0 and CNTPCT_EL0 read that count (CNTVOFF is zero), and WFI with the virtual timer armed moves time on to the timer's deadline. Interrupts are taken only between steps, on one core. Proved that each step is one tick; 'y' vectors read the counter and sleep to a deadline
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the one listed theorem
    Then they hold as stated

  @ABT-27 @build
  Scenario: The EL1 virtual timer as ARM's manual states it: CNTV_CTL_EL0 holds ENABLE and IMASK, and ISTATUS reads set once the count reaches CNTV_CVAL_EL0; CNTV_TVAL_EL0 reads the deadline less the count as a signed 32-bit number, and writing it sets the deadline to the count plus that number. The timer fires only when enabled, unmasked and at or past its deadline. EL0 reads the counters only as CNTKCTL_EL1 allows. Proved for the listed cases; the physical timer's registers are not modelled
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the eight listed theorems
    Then they hold as stated

  @ABT-28 @build
  Scenario: The timer's interrupt is taken between steps when it fires and PSTATE.I is clear: to VBAR_EL1 + 0x480 from EL0, + 0x280 at EL1 with SP_EL1 and + 0x080 with SP_EL0, with ELR_EL1 the interrupted instruction, SPSR_EL1 the old state, every interrupt kind masked and ESR_EL1 left as it was. While I is set it waits; WFI still wakes. This rule is the machine's without its board, where the interrupt line is the timer's alone; with the board, the timer's and the serial port's lines go through the interrupt controller (ABT-48, ABT-49). Proved for the listed cases; 'y' vectors take the interrupt after WFI and show it waiting while masked
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the seven listed theorems
    Then they hold as stated

  @ABT-29 @build
  Scenario: With SCTLR_EL1.M clear nothing is walked and a data access is the core's own access without translation, for every machine and access; the 'y' request's step with the MMU off is the step without translation, as its examples with the MMU off show. Three 'y' vectors turn the MMU on from the program: a load through the walked page, a store to a read-only page taken as a data abort, and a branch to an unmapped page taken as an instruction abort
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold as stated

  @ABT-30 @build
  Scenario: With SCTLR_EL1.M set the instruction is fetched from the physical address the stage-1 walk names for the PC, the walk reading its tables from physical memory. Proved on the worked example tables (the walk, and the word it names); the virtual address read as physical holds no instruction, and the same address under another table is a translation fault
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then they hold as stated

  @ABT-31 @build
  Scenario: With SCTLR_EL1.M set a load reads, and a store writes, the physical page the walk named for the address the instruction forms; the virtual address as a physical place is left alone. An address no walked page names stops the step with 12 (page needed) and that address, and the step is walked and run again from its state before; a page walked for reading is walked again for a write. Proved on the worked example; an access that ignores the walk is caught
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the eight listed theorems
    Then they hold as stated

  @ABT-32 @build
  Scenario: A translation, access flag or permission fault on a fetch is an instruction abort, and on data a data abort, taken to EL1 with FAR_EL1 the virtual address, ESR_EL1 as ABT-25 forms it and ELR_EL1 the instruction, from the state before the instruction. A table or page outside physical memory stops by name, 13 (physical address not backed), never a fault to the guest. Proved on the worked example tables
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the 10 listed theorems
    Then they hold as stated

  @ABT-33 @build
  Scenario: An access that crosses a 4 KiB page is split by page, each part going to its own walked physical page, little-endian; with only its first page walked it stops for the second. Proved on the worked example, with the two pages mapped apart in reverse order
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then they hold as stated

  @ABT-34 @build
  Scenario: In the plain runs each step walks again and keeps no translation between steps, so a store to a table is seen by the next walk. The segment requests keep translations between steps by the rule of ABT-69. Proved on the worked example; a load through a page kept from before the store is caught
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then they hold as stated

  @ABT-35 @build
  Scenario: The interrupt controller follows ARM's Generic Interrupt Controller specification (IHI 0048B) as architecture version 2 without the Security Extensions, one processor, 64 interrupt numbers. That a Linux kernel accepts this controller, this model does not show. Its registers answer as that document's map says: the type register names 64 lines and one processor, both identification fields name version 2, reserved and target addresses read zero and ignore writes, software interrupts read as always enabled and edge triggered, and group, enable, active and priority fields read back as written. This model's choices where the document leaves them open: every interrupt resets to group 0, the binary point minimum is 0 and the second one 1, the active priority registers read zero, and the bypass bits are kept but there are no bypass signals. Proved on worked examples
    Given the model in app/src/Arm64Gic.lex.tex
    When prism-code check has Lean's kernel prove the fifteen listed theorems
    Then they hold as stated

  @ABT-36 @build
  Scenario: A line is pending while a level line is raised, or once an edge line has risen or a set-pending write was made, until acknowledged or cleared; a pending line reaches the processor only when it is enabled and its group is on at both the distributor and the processor interface. A write to the software interrupt register, or to the software set-pending register, makes interrupt 0 to 15 pending for this processor; one sent to all others reaches no one. Proved on worked examples
    Given the model in app/src/Arm64Gic.lex.tex
    When prism-code check has Lean's kernel prove the fifteen listed theorems
    Then they hold as stated

  @ABT-37 @build
  Scenario: A pending line is shown only when its priority number is below the mask; the lowest priority number is acknowledged first, and at equal priority the lowest interrupt number, which is this model's choice where the specification leaves it to the implementation. Proved on worked examples; an acknowledge that ignores the mask is caught
    Given the model in app/src/Arm64Gic.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then they hold as stated

  @ABT-38 @build
  Scenario: Reading the acknowledge register names the line and makes it active, or answers 1023 when nothing can be shown; an active line is not shown again until end of interrupt is written, after which a level line still raised is shown again. The running priority reads 255 with nothing active. With the end split, end of interrupt only drops the priority and a write to the deactivate register ends the line; without the split, a deactivate write changes nothing, which is this model's choice for a case the specification calls unpredictable. Proved on worked examples
    Given the model in app/src/Arm64Gic.lex.tex
    When prism-code check has Lean's kernel prove the twelve listed theorems
    Then they hold as stated

  @ABT-39 @build
  Scenario: A pending line is shown over an active one only when its priority is below the running one cut by the binary point as the specification's table says; a binary point of 7 never preempts. Group 1 uses the second binary point less one, or the first when the control register says one binary point serves both. Proved on worked examples
    Given the model in app/src/Arm64Gic.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then they hold as stated

  @ABT-40 @build
  Scenario: A group 1 line is shown as an ordinary interrupt and a group 0 line as a fast interrupt when the fast signal is on. With acknowledge for both off, the first acknowledge register answers 1022 for a group 1 line and acknowledges nothing; the second acknowledge and end registers serve group 1. A write to the first end register for a group 1 line changes nothing, which is this model's choice for a case the specification calls unpredictable. Proved on worked examples
    Given the model in app/src/Arm64Gic.lex.tex
    When prism-code check has Lean's kernel prove the fourteen listed theorems
    Then they hold as stated

  @ABT-41 @build
  Scenario: The serial port follows ARM's PrimeCell UART (PL011) Technical Reference Manual, DDI 0183 issue G (release r1p5), and its register facts are checked against that document: reset values of the flag, control and level-select registers, the identity bytes with the revision field of r1p5, zero at reserved addresses, and field widths. This model's choices for what the document leaves to the board: the partner's clear-to-send, data-set-ready and carrier-detect inputs are held asserted and ring is not, so the flag register's low three bits read 1; loopback, the infrared mode, hardware flow control and line errors other than overrun are not modelled. Proved on worked examples
    Given the model in app/src/Arm64Uart.lex.tex
    When prism-code check has Lean's kernel prove the eight listed theorems
    Then they hold as stated

  @ABT-42 @build
  Scenario: A byte written to the data register is sent at once, in order, low eight bits only, when the port and its transmitter are on; written while off it is held, up to 32 bytes with the queues on and one without, shows busy and full, and is sent when the port is turned on; turning the queues off discards what is held. Line time is not modelled. Proved on worked examples
    Given the model in app/src/Arm64Uart.lex.tex
    When prism-code check has Lean's kernel prove the nine listed theorems
    Then they hold as stated

  @ABT-43 @build
  Scenario: A received byte is read from the data register in arrival order and reading removes it; a byte arriving while the port is off is dropped; one arriving with the queue full, 32 bytes with the queues on and one without, is dropped and sets the overrun flag, cleared by a write to the error-clear register, and the next byte accepted carries the overrun mark in bit 11. Proved on worked examples; a read that does not take the byte is caught
    Given the model in app/src/Arm64Uart.lex.tex
    When prism-code check has Lean's kernel prove the thirteen listed theorems
    Then they hold as stated

  @ABT-44 @build
  Scenario: The raw interrupt status is set by receive when the queue reaches the selected level, receive timeout as soon as a byte waits (line time is not modelled), transmit when a byte leaves the single location without queues or when sending held bytes passes down through the selected level with them, and overrun; the masked status is the raw status under the mask, the line is raised when it is not zero, and the clear register clears only the bits written. With no line time a byte written while the port is on never fills the queue, so with the queues on that write raises no transmit interrupt. Proved on worked examples
    Given the model in app/src/Arm64Uart.lex.tex
    When prism-code check has Lean's kernel prove the thirteen listed theorems
    Then they hold as stated

  @ABT-46 @build
  Scenario: The board's physical address map, with names and numbers read from the device tree QEMU 11.0.50 prints for its virt machine: the interrupt controller's distributor at 0x08000000 and its processor interface at 0x08010000, 64 KiB each, the serial port at 0x09000000 for 4 KiB, and memory from 0x40000000 for the size asked; every other address is nothing. An offset is counted from the start of its range. Proved on worked examples
    Given the model in app/src/Arm64Bus.lex.tex
    When prism-code check has Lean's kernel prove the nine listed theorems
    Then they hold as stated

  @ABT-47 @build
  Scenario: An access to a device is accepted only in the widths its document allows: the interrupt controller takes aligned 32-bit words, and single bytes only in the priority, target and software-interrupt pending registers (IHI 0048B, 4.1.4); halfwords to it are this model's choice to refuse, which the document leaves to the implementation. The serial port decodes address bits 11 to 2, so it takes 1, 2 or 4 bytes at an aligned address, which is this model's reading of its bus signals, and a read keeps the low bytes asked. An access to nothing is not accepted. A byte write to a priority field changes only that field. Proved on worked examples
    Given the model in app/src/Arm64Bus.lex.tex
    When prism-code check has Lean's kernel prove the thirteen listed theorems
    Then they hold as stated

  @ABT-48 @build
  Scenario: The serial port's interrupt output is carried to the interrupt controller as interrupt number 33, level sensitive, after every access: a received byte the port does not mask reaches the processor's interrupt input, the controller names 33, reading the byte lowers the line, and after acknowledge and end it is shown again only while the byte is still unread. Proved on worked examples; a board that does not carry the line is caught
    Given the model in app/src/Arm64Bus.lex.tex
    When prism-code check has Lean's kernel prove the seven listed theorems
    Then they hold as stated

  @ABT-49 @build
  Scenario: The timer's output is carried to the interrupt controller as interrupt number 27, level sensitive: raised it reaches the processor's interrupt input and the controller names 27, lowered it is quiet; with the serial line raised too the timer is named first, and neither raises the fast interrupt as wired. Proved on worked examples. How the processor reaches this board is ABT-50
    Given the model in app/src/Arm64Bus.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then they hold as stated

  @ABT-50 @build
  Scenario: The processor reaches the board. A load or store whose physical address lies in a device's range stops the step inside the model with stop 14, device access; the board answers it once, and the step is run again with that answer, so a store reaches the device and a load brings its value into the register. With address translation off the address is used as it stands. An access the device does not accept, 8 bytes among them, leaves stop 14 and does not reach the board. An instruction that makes two device accesses is not run by this model: it stops with 14 at the second, and its first access may already have reached the board and changed it; an address that is neither memory nor a device stops with 13. Between steps the timer's output is carried to the board, and an interrupt is taken when the controller raises the processor's interrupt input and PSTATE.I is clear, in place of the timer's line alone (ABT-28). The fast interrupt input is not connected. Proved on worked examples for the access rule, the board's answer and the interrupt input; a page not marked as a device is the earlier access, and a board whose controller is off raises nothing. The step and the run that join them are tested, not proved: the 'x' vectors run programs that write the serial port, take the timer's interrupt through the controller, leave it untaken when its line is not enabled, and stop at an 8-byte store
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the twenty-one listed theorems
    Then they hold as stated

  @ABT-16 @build
  Scenario: Memory past the first 256 KiB is the hub's memory Node (KN-33 to KN-37, the one shared copy, placed by tools/place.mjs): 512 MiB from 0x40000000, the place and size QEMU 11.0.50 prints for its virt machine with 512 MiB, in 262,144-byte blocks, two levels deep as four nodes of 128 MiB. An address picks its node, its block and its offset by the Node's own cut and nothing else; an address at or past the size is not memory. A block never written reads as zeros and is not held. On the board path a load, a store, an instruction fetch and a page-table read reach it through a page row marked as this memory, across cells, blocks and pages alike; the first 256 KiB are a separate memory, and a run without a board has only those. Proved on worked examples; a cut by the engine's earlier 8 KiB parts is caught. The 'x' vectors store and load at both ends, stop with 13 one byte past the end, and run an instruction stored there. Not measured: the rate of a run in this memory
    Given the model in app/src/Arm64Memory.lex.tex
    When prism-code check has Lean's kernel prove the twenty-nine listed theorems
    Then they hold as stated

  @ABT-51 @build
  Scenario: A machine description is written as the bytes of a flattened device tree, as the Devicetree Specification v0.4 states them in chapter 5: a 40-byte header of ten big-endian cells with the magic 0xd00dfeed, the total size, the places of the structure block, the strings block and the memory reservation block, version 17, last compatible version 16, boot processor 0 and the two block sizes; then an empty memory reservation block of 16 zero bytes. Proved for the listed cases, whose expected bytes come from a second encoder written from the specification; a little-endian cell is caught
    Given the model in app/src/Arm64Fdt.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then they hold as stated

  @ABT-52 @build
  Scenario: The structure block: a node begins with token 1 and its name, ended by a zero byte and padded to four bytes; a property is token 3, the length of its value, the place of its name in the strings block and the value padded to four bytes; a node ends with token 2 and the block ends with token 9. An empty property has length 0 and no value. Proved for the listed cases
    Given the model in app/src/Arm64Fdt.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then they hold as stated

  @ABT-53 @build
  Scenario: The strings block holds each property name once, ended by a zero byte, in the order of first use; a property names the place where its name starts, and a name used twice names the same place. Proved for the listed cases
    Given the model in app/src/Arm64Fdt.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then they hold as stated

  @ABT-54 @build
  Scenario: The board's tree says what the board is, from the model's own numbers and nowhere else: the memory node's range is Arm64Memory's base and size, the interrupt controller's two ranges and the serial port's range are Arm64Bus's, the serial port's interrupt is shared number 1, which is interrupt 33, level high, and the virtual timer's is private number 11, which is interrupt 27. Node and property names and the compatible texts are read from the tree QEMU 11.0.50 prints for its virt machine; the root's compatible text and the processor's, arm,armv8, are this model's choices, and that a Linux kernel accepts them, this model does not show. Not in the tree: PSCI, the performance monitor, a second processor, any device this model does not have. Proved for the listed cases
    Given the model in app/src/Arm64Fdt.lex.tex
    When prism-code check has Lean's kernel prove the five listed theorems
    Then they hold as stated

  @ABT-55 @build
  Scenario: The board's whole tree for a given kernel command line, with the command line and the console's path in its chosen node, agrees with what a second encoder gives in length, header, strings block and sum of bytes; that every byte is the same is not proved; a longer command line moves the strings block. Proved for the listed case; the 'f' vectors give the whole blob for an empty and a short command line and refuse a command line that is not whole bytes in hex
    Given the model in app/src/Arm64Fdt.lex.tex
    When prism-code check has Lean's kernel prove the five listed theorems
    Then they hold as stated

  @ABT-56 @build
  Scenario: The start state reads an arm64 Image by its own 64-byte header: the offset at byte 8, the size at byte 16 and the flags at byte 24, each little-endian, and the magic ARM and 0x64 at byte 56. It refuses, by number and by name, a header shorter than 64 bytes (1), a file without the magic (2), a big-endian Image (3), an Image for 16 or 64 kilobyte pages (4), an Image that does not state its size (5), an offset that is not a whole instruction (6) and a file longer than its stated size (7). The header layout and the meaning of the flags are the kernel's public boot protocol for arm64; the example fields are those read from the Alpine 3.22.8 virt Image, offset 0, size 0x2120000, flags 0xa. Proved for the listed cases; a field read big-endian is caught
    Given the model in app/src/Arm64Boot.lex.tex
    When prism-code check has Lean's kernel prove the thirteen listed theorems
    Then they hold as stated

  @ABT-57 @build
  Scenario: Where the three inputs go: the Image at the base of memory, a 2 MiB boundary, plus its offset; the initramfs on the next 2 MiB boundary past the Image's stated size; the device tree on the next 2 MiB boundary past the initramfs, an 8-byte boundary with 2 MiB kept for it; all inside one 1 GiB window, as the boot protocol asks. What does not fit in the model's memory is refused (8), to the byte. These places are this model's choice within the protocol's rules; that a Linux kernel starts from them, this model does not show. Proved for the listed cases
    Given the model in app/src/Arm64Boot.lex.tex
    When prism-code check has Lean's kernel prove the thirteen listed theorems
    Then they hold as stated

  @ABT-58 @build
  Scenario: The device tree handed to the kernel is the board's tree with the command line, and, when there is an initramfs, its start and end as 64-bit numbers in the chosen node under linux,initrd-start and linux,initrd-end; with no initramfs it is the board's tree unchanged. It carries no random seed, so the same inputs give the same bytes. Proved for the listed cases, the whole tree against the second encoder by length and by sum of bytes
    Given the model in app/src/Arm64Boot.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then they hold as stated

  @ABT-59 @build
  Scenario: The state the run starts from: register 0 holds the device tree's place and registers 1 to 3 hold zero; the program counter is the Image's first byte; exception level 1 with its own stack pointer; all four interrupt masks set; the MMU off; the board at reset; the bytes of the Image, the initramfs and the device tree in memory at their places and zero elsewhere. Proved for the registers and, for a short run of bytes across a 2 MiB boundary, for the memory; that a run from this state reaches the Image's code and reads the tree is tested by the 'a' vectors, not proved, because a theorem cannot reach the instruction step. Caches are not modelled. Starting at exception level 1 and not 2 is this model's choice
    Given the model in app/src/Arm64Boot.lex.tex
    When prism-code check has Lean's kernel prove the ten listed theorems
    Then they hold as stated

  @ABT-64 @open
  Scenario: The engine's rate on one fixed program on the board, in guest instructions a second: a five-instruction loop that loads a word, adds one, stores it and branches back, run for 4,096 steps from reset as one 'x' request, once with its word in the first 256 KiB and once with its word in the memory past it. Measured outside this repository on the built engine, nine readings each, and printed with the runner's kind, its core model, each reading's wall time as lowest, middle and highest, and the rate at each. The same request with no steps is timed nine times and its middle is taken off each reading; the measurement also prints what share of a reading that is, so a reader sees whether start-up dominates. A measurement: nothing is asserted about it, no check depends on it, and it says nothing about another program, another host or a kernel's start
    Given the engine built outside this repository
    When a timing run sends it the two requests
    Then it prints each rate and judges nothing

  @ABT-60 @build
  Scenario: A machine on the board is stored as one text and read back: a table of rows (the scalars of the processor, the system and the board in a fixed order under layout 1; the 32 registers; the interrupt controller's and the serial port's lists; then the rights, the address space, the stored system registers and the priorities) and then the memory as its 256-byte pages in ascending order, each with its part and page number, the first 256 KiB and the memory past it alike. A page that holds only zeros is not stored, so memory written back to zero and memory never written give the same text. Reading refuses, by number and by name: text that is not whole (1), another layout (2), rows not of their stated shape (3), a digit that is not hex or, for five of the scalars only, a value out of its range (4), a page outside the memory (5), pages out of order or stated twice (6) and a blank page (7). So the memory has one text for its pages. The machine as a whole does not: the stored registers, the priorities and the controller's lists are written in the order they stand, which depends on the order they were set in, and reading does not check that order, so two machines with equal values can have different texts. Proved for the listed cases on the rows and the pages; that the text is those rows and pages in hex is by the definitions in Arm64Run, read and tested, not proved. Not here: the store's own form. The label of a stored state is BLAKE3 over this text, computed by the host; the state is not yet a record of members by address with its memory as the hub's memory Node, so a changed page costs the whole text again
    Given the model in app/src/Arm64Stored.lex.tex
    When prism-code check has Lean's kernel prove the twenty-six listed theorems
    Then they hold as stated

  @ABT-61 @build
  Scenario: A segment request (q) takes a stored state and a count of steps and answers the stored state after that many steps of the board's run, or the state where the run stopped; the count is at most 16,777,216 and is run as chunks of 4,096 steps and a rest. A start request (v) answers the stored start state for an Image header, an initramfs size and a command line, with the device tree in memory and the places left for the host to carry the Image's and the initramfs's own bytes to. A second segment request (S) answers the same rows and only the pages that differ from the start state, a page that became blank stated as blank, so a host that holds pages by address carries only what changed. Proved: the cut into chunks and a rest, and the changed pages, for the listed cases. Tested, not proved, because a theorem cannot reach the instruction step: that a segment of no steps answers the state it was given, that two segments of two steps give the text one segment of four gives, and that a run in segments reaches the same stop with the same registers as the 'a' request's run
    Given the model in app/src/Arm64Stored.lex.tex
    When prism-code check has Lean's kernel prove the eleven listed theorems
    Then they hold as stated

  @ABT-68 @build
  Scenario: The exclusive group of loads and stores (instruction bits 29 to 24 = 001000) on the board. A load exclusive (LDXR, LDAXR, LDXP, LDAXP) loads as an ordinary load and sets the processor's one exclusive mark; a store exclusive (STXR, STLXR, STXP, STLXP) with the mark set stores, answers 0 in its status register and clears the mark; with the mark clear it stores nothing and answers 1. Taking an exception or an interrupt and returning from one clear the mark, so a store exclusive fails when either came between it and its load. The ordered load and store (LDAR, STLR and their limited forms) load and store without the mark. The mark is kept in the system record's register store under the number 65536, which no system register can have (the greatest is 65535), so the stored layout is unchanged and a store that never held the mark is left as it was. CLREX clears the mark. No system register encoding (op0 below 4, op1 below 8, CRn and CRm below 16, op2 below 8) gives the mark's number, so a program can neither read nor write it as a register. With no system record (the user-mode machine) the forms that use the mark stay undefined. Compare and swap, and a pair of bytes or half words, stay undefined. One processor: the mark holds no address. Found by the real kernel: 885ffe61 at step 1,455,999
    Given the model in app/src/Arm64System.lex.tex and app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove the eighteen listed theorems
    Then they hold as stated

  @ABT-69 @build
  Scenario: Rate, with equal results: the segment requests (q, S) run the board by a second run rule (keptRun) that keeps translations from one step to the next beside the machine and outside the stored text; busStep, busTries and busRun are unchanged and remain the statement of a step. Kept are the page rows of data accesses, the page rows of fetches, and the table pages every kept walk read, under one context: the exception level, SCTLR, TCR, TTBR0 and TTBR1. A step whose context differs, or whose list holds more than 32 entries, starts from an empty list; after a step that added anything, a kept writable row that points into a kept table page drops the whole list, so a store into a table page happens only in a step that drops it. An instruction is first tried with the kept rows, so a hit needs neither a walk nor a second evaluation. Each request starts from an empty list. Proved here for named cases only: on the model's translation examples keptRun and busRun give the same machine after 1, 2, 4 and 8 steps and after a table write. That they give the same machine for every machine and every count of steps is not proved (it needs induction); until it is, the stored examples and the reproduction of stored kernel segments, made outside this repository, are tests, not proof
    Given the model in app/src/Arm64Mmu.lex.tex and app/src/Arm64Stored.lex.tex
    When prism-code check has Lean's kernel prove the five listed theorems
    Then they hold as stated

  @ABT-70 @build
  Scenario: Boot state, counter frequency: the machine is entered with CNTFRQ_EL0 (register 57088) holding 62500000 in the system-register store and nothing else there, as the boot requirements ask of whoever starts the kernel; before this the store was empty and the register read 0. It is part of the boot key: a state started without it is another start.
    Given the model in app/src/Arm64Boot.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold as stated

  @ABT-71 @build
  Scenario: Boot state, serial port: the machine is entered on the reset board with one change, the serial port enabled (control register 769: port, transmit and receive on). The kernel's early console writes bytes and waits for the port to report not busy without enabling it first; it presumes a working port, as whoever starts a kernel on hardware leaves it. So enabling it is the starter's duty, not the kernel's. On the reset board the same write is held and the port stays busy. It is part of the boot key.
    Given the model in app/src/Arm64Boot.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then they hold as stated

  @ABT-73 @build
  Scenario: Boot state, one board for both starts: the stored start state the kernel driver asks for (startBare) is entered on the same board as the instruction-word start (started), so the serial port is enabled (control 769) on both. Proved for one Image header, one initramfs size and an empty command line. The bare-board request keeps the reset board on purpose.
    Given the model in app/src/Arm64Stored.lex.tex
    When prism-code check has Lean's kernel prove the two listed theorems
    Then they hold as stated

  @ABT-74 @build
  Scenario: Program counter, wrap: after a plain instruction the program counter is the next word reduced to 64 bits (nextCounter), as the architecture has it and as a branch already did; the link of a call and a system-register access use the same rule. Before this, an instruction at the last word of the address space left a counter of 2^64, which no machine holds. Below the top the next counter is four more, for every counter.
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove the five listed theorems
    Then they hold as stated

  @ABT-75 @build
  Scenario: Cache and auxiliary identity registers: CLIDR_EL1 (51201) reads 0, a machine with no cache levels; CCSIDR_EL1 (51200) reads 0, a value the architecture permits when no implemented level is selected; AIDR_EL1 (51207) and REVIDR_EL1 (49158) read 0, their values being the implementation's; all four are read-only, a write is undefined and a read from a program is trapped. CSSELR_EL1 (53248) is read and written and returns what was written. CCSIDR2_EL1, GMID_EL1 and SMIDR_EL1 stay undefined, as on a machine without those features. Before this a read of CLIDR_EL1 was an undefined instruction, and an unmodified kernel that reads it while recording its processor took the exception and stopped; found by running one. A state in which it was never written holds no row for it, so no state made before this rule changes.
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the sixteen listed theorems
    Then they hold as stated

  @ABT-76 @build
  Scenario: Debug lock registers, which the architecture requires on every implementation: OSLSR_EL1 (32908) is read-only and reads 10 with the lock set and 8 with it clear (bit 3 says the lock is implemented, bit 1 is the lock); the lock is set out of reset, as the architecture has it. OSLAR_EL1 (32900) is write-only: its lowest bit sets or clears the lock and a read of it is undefined. OSDLR_EL1 (32924) is read and written and keeps its one bit. The lock gates debug exceptions this model does not raise, so it changes nothing but the status read. A state in which neither was written holds no row for them, so no state made before this rule changes. The physical timer's registers stay undefined: a known next stop, with its own design when a kernel asks.
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the nine listed theorems
    Then they hold as stated

  @ABT-77 @build
  Scenario: A load never yields a value of 2^64 or more: at size 8 the loaded value is the plain value whatever the kind, since a sign extension from 64 bits to 64 bits is the value itself. For every size and kind, a value below 2^64 that fits the bytes read (size 8 or more, or below 2 to the power 8 times the size) loads as a value below 2^64. No instruction the decoder accepts passed size 8 with a signed kind, so no reachable behaviour changes.
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then it holds as stated

  @ABT-78 @build
  Scenario: The register file is held as four groups of eight: a register set is read back, another is left as it was, and a flat list made into groups and back is the same list
    Given the model in app/src/Arm64.lex.tex
    When prism-code check has Lean's kernel prove the four listed theorems
    Then each holds as stated

  @ABT-81 @build
  Scenario: WFE moves to the next instruction and changes nothing else
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then each holds as stated

  @ABT-82 @build
  Scenario: Debug breakpoint and watchpoint registers, for the count the ID table states, are read and written at EL1 and return what was written, on the listed examples
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the fifteen listed theorems
    Then each holds as stated

  @ABT-83 @build
  Scenario: Unprivileged load and store move the bytes of the plain forms and are checked as an access from EL0, on the listed examples
    Given the model in app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the forty-nine listed theorems
    Then each holds as stated

  @ABT-84 @build
  Scenario: A word the model does not decode stops the machine, and only a word Arm leaves undefined is the exception, on the listed examples
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the twenty-three listed theorems
    Then each holds as stated

  @ABT-88 @build
  Scenario: The address of a vector load or store is summed by the bounded adder, on the listed examples of the sum
    Given the model in app/src/Arm64Float.lex.tex
    When prism-code check has Lean's kernel prove the six listed theorems
    Then each holds as stated

  @ABT-85 @build
  Scenario: The system machine runs vector words on registers kept in the stored state, through one memory path
    Given the model in app/src/Arm64System.lex.tex, app/src/Arm64Float.lex.tex and app/src/Arm64Mmu.lex.tex
    When prism-code check has Lean's kernel prove the twenty-four listed theorems
    Then each holds as stated

  @ABT-86 @build
  Scenario: A vector word is the enable trap while CPACR_EL1 forbids it, at both levels
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the fourteen listed theorems
    Then each holds as stated

  @ABT-87 @build
  Scenario: The processor feature register reports floating point and vectors present
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the one listed theorem
    Then each holds as stated

  @ABT-91 @build
  Scenario: A write of FPCR the module cannot honour stops the machine and is not stored
    Given the model in app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then each holds as stated

  @ABT-92 @build
  Scenario: The system machine's vector path forms no value of 2^64 and a floating-point word that neither ABT-103 nor ABT-105 names stops it by name
    Given the model in app/src/Arm64Float.lex.tex and app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the twelve listed theorems
    Then each holds as stated

  @ABT-95 @build
  Scenario: The vector module answers the whole-number lane compares, minimum, maximum, add, subtract and narrowing shifts
    Given the model in app/src/Arm64Float.lex.tex and app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the twenty listed theorems
    Then each holds as stated

  @ABT-96 @build
  Scenario: The vector module answers the whole-number pairwise forms, the permutes and the bit selects
    Given the model in app/src/Arm64Float.lex.tex
    When prism-code check has Lean's kernel prove the nineteen listed theorems
    Then each holds as stated

  @ABT-97 @build
  Scenario: The kernel's memory is held as a tree of short lists
    Given the model in app/src/Arm64.lex.tex and app/src/Arm64Stored.lex.tex
    When prism-code check has Lean's kernel prove the eleven listed theorems
    Then each holds as stated

  @ABT-98 @build
  Scenario: The walks that grew with the pages in use or the bytes printed are loops
    Given the model in app/src/Arm64Run.lex.tex, app/src/Arm64Stored.lex.tex and app/src/Arm64Uart.lex.tex
    When prism-code check has Lean's kernel prove the three listed theorems
    Then each holds as stated

  @ABT-94 @build
  Scenario: The model makes the whole start state from the kernel's and the initramfs's own bytes, and the host lays out and merges nothing
    Given the model in app/src/Arm64Boot.lex.tex, app/src/Arm64Stored.lex.tex and app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the eight listed theorems
    Then each holds as stated

  @ABT-100 @build
  Scenario: A step looks up, scans and sets again only what can differ
    Given the model in app/src/Arm64Mmu.lex.tex, app/src/Arm64Gic.lex.tex and app/src/Arm64Bus.lex.tex
    When prism-code check has Lean's kernel prove the twenty-seven listed theorems
    Then each holds as stated

  @ABT-101 @build
  Scenario: A segment takes typed bytes in order as the serial port has room, and hands back the rest
    Given the model in app/src/Arm64Bus.lex.tex, app/src/Arm64Stored.lex.tex and app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the twelve listed theorems
    Then each holds as stated

  @ABT-102 @build
  Scenario: A machine held between calls runs, prints and saves as one read from its stored text
    Given the model in app/src/Arm64Stored.lex.tex and app/src/Arm64Run.lex.tex
    When prism-code check has Lean's kernel prove the five listed theorems
    Then each holds as stated

  @ABT-103 @build
  Scenario: The system machine converts, compares and selects decimals in whole numbers and stops by name on half width
    Given the model in app/src/Arm64Float.lex.tex and app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the twenty-four listed theorems
    Then each holds as stated

  @ABT-105 @build
  Scenario: The system machine adds, multiplies, divides, takes roots and rounds decimals in whole numbers of at most two words
    Given the model in app/src/Arm64Float.lex.tex and app/src/Arm64System.lex.tex
    When prism-code check has Lean's kernel prove the fifteen listed theorems
    Then each holds as stated
