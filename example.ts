import { readFileSync } from "fs";
import WebAssemblyMts from "./src/exec/wasmm";

(async () => {
  const bytes = new Uint8Array(readFileSync("tests/wasm/fac.wasm"));
  const { instance } = await WebAssemblyMts.instantiate(bytes);

  console.log(instance.exports.fac(5)); // normal run

  const { stores } = instance.exportsTT.fac(5); // time-travel run
  console.log(`${stores.states.length} recorded states`);
})();
