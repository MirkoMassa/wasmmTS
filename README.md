<div align="center">

<img src="https://i.imgur.com/DR3bkAe.png" width="120" alt="wasmmTS logo"/>

<h1>wasmmTS</h1>

<p><strong>A time-travel WebAssembly interpreter, written from scratch in TypeScript</strong></p>

![Status: archived](https://img.shields.io/badge/status-archived-lightgrey?style=for-the-badge)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-654FF0?style=for-the-badge&logo=WebAssembly&logoColor=white)](https://webassembly.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Immer](https://img.shields.io/badge/Immer-00E7C3?style=for-the-badge)](https://immerjs.github.io/immer/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://github.com/MirkoMassa/wasmmts-gui)

</div>

> **About this project.** I built wasmmTS in 2023, before starting university and before AI coding tools, as a
> learning project. It's a toy: it reimplements, slower and less correctly, what every browser already does
> natively, and nobody should use it to actually run WebAssembly. It is archived and no longer maintained.
>
> It was still the biggest test I'd taken on at the time: about 150 commits over six months, 5,000 lines of
> TypeScript and 1,000 lines of tests, all written by reading the spec. Most of what I know about binary formats,
> stack machines and debugging I learned here.

## Contents

- [Overview](#overview)
- [Features](#features)
- [How it works](#how-it-works)
- [Instruction coverage](#instruction-coverage)
- [Known limitations](#known-limitations)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [References](#references)

## Overview

wasmmTS reads `.wasm` binaries following the [official specification](https://webassembly.github.io/spec/core/),
runs them on its own stack machine, and can record **every single step** of the execution. A
[React front end](https://github.com/MirkoMassa/wasmmts-gui) lets you load a module, call its functions and move
back and forth through the recorded states. The public demo is no longer online; the recordings below come from it.

<table align="center">
  <tr>
    <td align="center"><img src="https://media0.giphy.com/media/v1.Y2lkPTc5MGI3NjExYjNlMmNlZjRiMDEwMDA3NmMwYWMzZTgzYzI3NGVhNzk0ZWQ5Y2ZjYyZlcD12MV9pbnRlcm5hbF9naWZzX2dpZklkJmN0PWc/RNdSvfzHywJvstk0fy/giphy.gif" width="180" alt="Time-travel debugging"/></td>
    <td align="center"><img src="https://media4.giphy.com/media/v1.Y2lkPTc5MGI3NjExYzkyOWZlMmY3YjdiY2NiYjYyY2E3NjgwNWFlMjJlNDc3NWI3ZDQxYSZlcD12MV9pbnRlcm5hbF9naWZzX2dpZklkJmN0PWc/FUJQ8fxD7vC5zv3Io6/giphy.gif" width="180" alt="Normal execution"/></td>
    <td align="center"><img src="https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZDY5NDVhNjk4ZTc2MzZiNzU1NTAxMWM0MDk0N2QwZDlkMzY3MDVjYiZlcD12MV9pbnRlcm5hbF9naWZzX2dpZklkJmN0PWc/9464tVcGjC4VieAaE1/giphy.gif" width="180" alt="Switching execution mode"/></td>
    <td align="center"><img src="https://media4.giphy.com/media/v1.Y2lkPTc5MGI3NjExMzNiMDA4MDFmMDgzN2E4NTM4YTI3Yjg2Zjg3Njc2ODQyOTAzNzYxYyZlcD12MV9pbnRlcm5hbF9naWZzX2dpZklkJmN0PWc/iZlSS0SKtDPJ7VQSZn/giphy.gif" width="180" alt="Built-in guide"/></td>
  </tr>
  <tr>
    <td align="center"><sub><b>Time travel</b><br/>step through stack,<br/>patches and memory</sub></td>
    <td align="center"><sub><b>Normal run</b><br/>call a function,<br/>get the result</sub></td>
    <td align="center"><sub><b>Two modes</b><br/>toggle time travel<br/>on and off</sub></td>
    <td align="center"><sub><b>Guide</b><br/>built-in<br/>walkthrough</sub></td>
  </tr>
</table>

## Features

| Area | What's implemented |
| --- | --- |
| **Binary parser** | Module preamble, all 13 section types, LEB128 integers, IEEE-754 floats, `0xFC` / `0xFD` prefixed instructions. No external libraries. |
| **Name section** | Function and local names from the custom `name` section, shown in the debugger instead of indices. |
| **Runtime** | Store, module instances, addresses, and a single stack of values, labels and frames, as described in the spec. |
| **Control flow** | `block`, `loop`, `if`/`else`, `br`, `br_if`, `return`, direct calls and indirect calls through tables. |
| **Memory** | Linear memory with typed loads and stores. |
| **Time travel** | A second version of every exported function that records the full state after each instruction, plus the patches to move between states. |
| **JS-like API** | `WebAssemblyMts.instantiate(bytes)` returns `exports` (normal run) and `exportsTT` (time-travel run), mirroring the browser's `WebAssembly` API. |

## How it works

```mermaid
flowchart LR
    A[".wasm bytes"] --> B["parseModule<br/>module tree"]
    B --> C["compile<br/>store + addresses"]
    C --> D["instantiate<br/>exports"]
    D --> E["exports.f()<br/>result"]
    D --> F["exportsTT.f()<br/>result + every state"]
    F --> G["React debugger"]
```

### 1. Parsing

[`parser.ts`](src/parser.ts) checks the preamble and reads one section at a time;
[`sectionParser.ts`](src/sectionParser.ts) and [`helperParser.ts`](src/helperParser.ts) decode each section, and
[`instructionsParser.ts`](src/instructionsParser.ts) turns function bodies into a tree of instructions, with
`block`, `loop` and `if` holding their nested bodies. Every parse function takes and returns the current byte
index, which made debugging the parser much easier.

### 2. Runtime model

| Structure | Role |
| --- | --- |
| **Store** | Owns every function, table, memory and global instance, plus the stack. |
| **Module** | Addresses pointing into the store for each type, function, table, memory, global and export. |
| **Frame** | Pushed on each call: the function's locals and a reference to its module. |
| **Label** | Pushed for each function body and block: arity, instructions and its own instruction pointer. A branch to depth *n* means "find the *n*-th label from the top of the stack". |

### 3. Execution

[`exec/wasmm.ts`](src/exec/wasmm.ts) runs a loop: take the topmost label, execute its next instruction, and
when the label runs out of instructions pop it, keeping as many values as its arity. The semantics of each
instruction live in [`exec/operations.ts`](src/exec/operations.ts).

### 4. Time travel

1. The store is deep-copied with `structuredClone`, so it's independent of the normal run.
2. Every instruction runs inside Immer's `produceWithPatches`, which returns the next immutable state, the patches
   to reach it, and the inverse patches to go back.
3. The GUI moves through the list of states to show stack, labels, frames, locals and memory at any step.

Immer can't draft typed arrays, so linear memory is a `Proxy` over a `Map` that behaves like a byte array: each
write is truncated to one byte, and Immer can track it like any other object (`createMemProxy` in
[`exec/wasmm.ts`](src/exec/wasmm.ts)).

## Instruction coverage

About 90 opcodes are executed; everything below is parsed, but only the first column runs.

| Category | Executed | Not executed |
| --- | --- | --- |
| Control | `unreachable` `nop` `block` `loop` `if` `else` `br` `br_if` `return` `call` `call_indirect` | `br_table` |
| Reference | `ref.null` `ref.is_null` `ref.func` | |
| Variable | `local.get` `local.set` `local.tee` | `global.get` `global.set` |
| Parametric | | `drop` `select` |
| Memory | `load` and `store` for all four types, `store8/16/32` | narrow loads (`load8`, `load16`, `load32`), `memory.size`, `memory.grow`, bulk memory |
| Numeric | `const`, `add` `sub` `mul` `div`, all comparisons, `eqz`, `popcnt`, `i32.rem_u` | bitwise ops, shifts and rotations, `clz` `ctz`, other remainders, float unary ops, `min`/`max`, conversions |
| Table | | all table instructions |
| Vector (SIMD) | | all |

## Known limitations

| Area | Issue |
| --- | --- |
| **Integer constants** | `i32.const` is decoded as unsigned LEB128 and integers are read from at most 4 bytes, so negative and large constants come out wrong. |
| **Integer arithmetic** | i32 results don't wrap to 32 bits, and `div_s` rounds down instead of toward zero. |
| **Floats** | The hand-written IEEE-754 decoder doesn't handle zero, subnormals, NaN or infinity. |
| **Imports** | Imported functions are placeholders. |
| **Data segments** | Parsed, but not copied into memory at instantiation, so memory always starts empty. |
| **Validation** | None: it relies on `wat2wasm` producing valid modules. |
| **Conformance** | Never run against the official spec test suite, which would have caught most of the above. |
| **Time travel** | Keeps a full copy of the state for every step instead of snapshots plus replay, so memory grows with the length of the run. |
| **Tests** | All 80 pass, but they use small hand-written programs and don't cover these edge cases. |

## Getting started

**Requirements:** Node.js 18 or later.

```bash
npm install
npm test
```

This runs the 80 Jest tests for the parser, the interpreter, memory and the time-travel debugger.

[`example.ts`](example.ts) loads `tests/wasm/fac.wasm`, a recursive factorial, and calls it both ways:

```bash
npx ts-node example.ts
```

```ts
const { instance } = await WebAssemblyMts.instantiate(bytes);

console.log(instance.exports.fac(5)); // 120

const { stores } = instance.exportsTT.fac(5); // same call, time-travel mode
console.log(`${stores.states.length} recorded states`); // one state per step
```

## Project structure

```
src/
├── parser.ts               module preamble and section loop
├── sectionParser.ts        one parser per section
├── helperParser.ts         shared decoders (types, limits, names, expressions)
├── instructionsParser.ts   instruction and immediate decoding
├── opcodes.ts              opcode tables
├── leb128ToInt.ts          LEB128 decoding
├── exec/
│   ├── wasmm.ts            store, stack, compile / instantiate / run / runTT
│   ├── operations.ts       instruction semantics
│   └── export.ts           exported functions (normal and time-travel)
└── debugging/              state stringifier for the GUI
tests/
├── wat/                    test programs in text format
├── wasm/                   the same programs compiled with wat2wasm
└── main/                   Jest suites
example.ts                  usage example
```

## References

- [WebAssembly core specification](https://webassembly.github.io/spec/core/)
- [Runtime structure](https://webassembly.github.io/spec/core/exec/runtime.html)
- [WebAssembly JavaScript API](https://webassembly.github.io/spec/js-api/)
- [Immer patches](https://immerjs.github.io/immer/patches)

![](https://media.tenor.com/P_-HUAtwhLwAAAAC/vegeta-dbz.gif)
