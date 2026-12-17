<img src="https://i.imgur.com/DR3bkAe.png"  width="200" height="200" align="right"/>

# wasmmTS — a time-travel WebAssembly interpreter

![Status: archived](https://img.shields.io/badge/status-archived-lightgrey?style=for-the-badge)
[![WebAssembly](https://img.shields.io/badge/WebAssembly-654FF0?style=for-the-badge&logo=WebAssembly&logoColor=white)](https://webassembly.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Immer](https://img.shields.io/badge/Immer-00E7C3?style=for-the-badge)](https://immerjs.github.io/immer/)
[![React](https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)](https://github.com/MirkoMassa/wasmmts-gui)

A WebAssembly interpreter written from scratch in TypeScript, straight from the
[official specification](https://webassembly.github.io/spec/core/). It parses `.wasm` binaries, runs them on its
own stack machine, and records **every single step** of the execution so you can move back and forth through it
in a [React debugger](https://github.com/MirkoMassa/wasmmts-gui).

> **About this project.** I built wasmmTS in 2023, before starting university and before AI coding tools, as a
> learning project. It's a toy: it reimplements, slower and less correctly, what every browser already does
> natively, and nobody should use it to actually run WebAssembly. It is archived and no longer maintained.
>
> It was still the biggest test I'd taken on at the time: about 150 commits over six months, 5,000 lines of
> TypeScript and 1,000 lines of tests, all written by reading the spec. Most of what I know about binary formats,
> stack machines and debugging I learned here.

![](https://media0.giphy.com/media/v1.Y2lkPTc5MGI3NjExYjNlMmNlZjRiMDEwMDA3NmMwYWMzZTgzYzI3NGVhNzk0ZWQ5Y2ZjYyZlcD12MV9pbnRlcm5hbF9naWZzX2dpZklkJmN0PWc/RNdSvfzHywJvstk0fy/giphy.gif)
![](https://media4.giphy.com/media/v1.Y2lkPTc5MGI3NjExYzkyOWZlMmY3YjdiY2NiYjYyY2E3NjgwNWFlMjJlNDc3NWI3ZDQxYSZlcD12MV9pbnRlcm5hbF9naWZzX2dpZklkJmN0PWc/FUJQ8fxD7vC5zv3Io6/giphy.gif)

## What it does

**1. Parses the binary format by hand.** No libraries: the module preamble, every section (type, import, function,
table, memory, global, export, start, element, data, code, custom), LEB128 integers, IEEE-754 floats, and the `0xFC`
/ `0xFD` prefixed instructions. The custom `name` section is parsed too, so the debugger can show real function and
local names.

**2. Runs it on a spec-shaped runtime.** The runtime follows the
[spec's runtime structure](https://webassembly.github.io/spec/core/exec/runtime.html): a store holding function,
table, memory and global instances, a module of addresses into it, and a single stack of values, labels and frames.
It supports structured control flow (`block`, `loop`, `if`/`else`, `br`, `br_if`, `return`), direct and indirect
calls through tables, locals, linear memory loads and stores, and integer and float arithmetic and comparisons.
Recursive factorial, Fibonacci and array manipulation in memory all run.

**3. Records time.** Every export comes in two flavours: a normal function and a *time-travel* one. The time-travel
version runs each instruction inside Immer's `produceWithPatches`, so it returns the full immutable state after
every step plus the forward and backward patches between steps. The GUI uses them to scrub through the execution:
stack, labels, frames, locals and memory at any point in time.

![](https://media2.giphy.com/media/v1.Y2lkPTc5MGI3NjExZDY5NDVhNjk4ZTc2MzZiNzU1NTAxMWM0MDk0N2QwZDlkMzY3MDVjYiZlcD12MV9pbnRlcm5hbF9naWZzX2dpZklkJmN0PWc/9464tVcGjC4VieAaE1/giphy.gif)

## Bits I'm still happy with

**LEB128 decoding**, written from the Wikipedia description, which taught me how variable-length integers work:

```ts
export const decodeUnsignedLeb128 = (input: Uint8Array): [number, number] => {
  let result = 0;
  let shift = 0;
  let index = 0;
  while (true) {
    const byte = input[index++];
    result |= (byte & 0x7f) << shift;
    shift += 7;
    if ((0x80 & byte) === 0) return [result, index];
  }
};
```

**Labels and frames as stack entries**, like in the spec. A label carries its arity, its instructions and its own
instruction pointer, so branching is "find the n-th label from the top of the stack":

```ts
export class Label extends Op {
  constructor(
    public arity: number,
    public instr: Op[],
    public type: WasmFuncType | parserTypes.valType | undefined,
    public instrIndex: number = 0,
    public isblock: Boolean = false,
    public parameters: Op[] = [],
  ) {
    super(Opcode.Label, []);
  }
}
```

**Making linear memory work with Immer.** Immer can't draft typed arrays, so memory is a `Proxy` over a `Map` that
behaves like a byte array: every write is truncated to a byte, and Immer can track the changes and produce patches.
See `createMemProxy` in [`src/exec/wasmm.ts`](src/exec/wasmm.ts).

## Known limitations

Looking back at it with fresh eyes (and the spec open), these are the main gaps:

- **Number semantics are wrong in edge cases.** `i32.const` is decoded as unsigned LEB128 and integers are read
  from at most 4 bytes, so negative and large constants come out wrong. i32 arithmetic doesn't wrap to 32 bits,
  `div_s` rounds down instead of toward zero, and the hand-written float decoder doesn't handle zero, subnormals,
  NaN or infinity.
- **Missing instructions and features:** `global.get`/`global.set`, `br_table`, `select`, most SIMD and
  bulk-memory execution, and real imports. There is no validation: I relied on `wat2wasm` producing valid modules.
- **Never run against the official spec test suite**, which would have caught most of the above.
- **Time travel is memory-hungry:** it keeps a deep copy of the whole state for every step instead of snapshots
  plus replay.
- **The tests only cover the happy path.** All 80 pass, but they use small hand-written programs, so they don't
  catch the edge cases above.

## Project layout

```
src/
  parser.ts, sectionParser.ts, helperParser.ts   binary format → module tree
  instructionsParser.ts, opcodes.ts              instruction decoding
  leb128ToInt.ts                                 LEB128 decoding
  exec/wasmm.ts                                  store, stack, run / runTT
  exec/operations.ts                             instruction semantics
  debugging/                                     state stringifier for the GUI
example.ts                                       runs fac.wasm normally and with time travel
tests/
  wat/  wasm/                                    small test programs and their binaries
  main/                                          Jest suites (parser, execution, memory, debugger)
```

The debugger UI lives in a separate repository: [wasmmts-gui](https://github.com/MirkoMassa/wasmmts-gui). The
public demo that used to be linked here is no longer online.

## Running it

Requires Node.js 18 or later.

```bash
npm install
npm test
```

This runs the 80 Jest tests for the parser, the interpreter, memory and the time-travel debugger.

To run a module yourself, [`example.ts`](example.ts) loads `tests/wasm/fac.wasm` (a recursive factorial) and calls
it both ways:

```bash
npx ts-node example.ts
```

```ts
const { instance } = await WebAssemblyMts.instantiate(bytes);

console.log(instance.exports.fac(5)); // 120

const { stores } = instance.exportsTT.fac(5); // same call, time-travel mode
console.log(`${stores.states.length} recorded states`); // one state per step
```

## Further reading

- [WebAssembly core specification](https://webassembly.github.io/spec/core/)
- [WebAssembly JavaScript API](https://webassembly.github.io/spec/js-api/)
- [Immer patches](https://immerjs.github.io/immer/patches)

![](https://media.tenor.com/P_-HUAtwhLwAAAAC/vegeta-dbz.gif)
