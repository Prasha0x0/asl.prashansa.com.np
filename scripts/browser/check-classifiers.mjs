import * as ort from './ort.wasm.min.mjs';

// A fixed tensor isolates runtime support from image decoding and canvas resizing.
export async function compare() {
  ort.env.wasm.numThreads = 1;
  const reference = await (await fetch('reference.json')).json();
  const report = {};
  for (const [name, {side, logits}] of Object.entries(reference)) {
    const model = await ort.InferenceSession.create(name + '.onnx', {executionProviders:['wasm']});
    const x = Float32Array.from({length:3*side*side}, (_,i)=>(i%251-125)/64);
    const outputs = await model.run({image:new ort.Tensor('float32',x,[1,3,side,side])});
    const actual = Array.from(outputs.logits.data);
    const difference = Math.max(...actual.map((value,i)=>Math.abs(value-logits[i])));
    const same = actual.indexOf(Math.max(...actual)) === logits.indexOf(Math.max(...logits));
    if (!same || !Number.isFinite(difference) || difference > 0.05)
      throw new Error('Browser classifier mismatch for ' + name);
    report[name] = {same_argmax:same,max_abs_difference:difference};
    await model.release();
  }
  return report;
}
