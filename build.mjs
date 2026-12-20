import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { createHash } from 'node:crypto';
const assets = [
  [
    "speech/Xenova/whisper-tiny/onnx/decoder_model_merged_quantized.onnx",
    "6c0c125986b007d2e3734bec84c18bda0152071b90b87fadac6d7764499927a0",
    [
      "https://huggingface.co/Xenova/whisper-tiny/resolve/5332fcc35e32a33b86612b9a57a89be7906102b1/onnx/decoder_model_merged_quantized.onnx",
      "https://huggingface.co/Xenova/whisper-tiny/resolve/main/onnx/decoder_model_merged_quantized.onnx"
    ]
  ],
  [
    "speech/Xenova/whisper-tiny/onnx/encoder_model_quantized.onnx",
    "fd9d995b9dcb0520f0dbf6cf68651af639fc385f594d9d876e69ca2802dc438e",
    [
      "https://huggingface.co/Xenova/whisper-tiny/resolve/5332fcc35e32a33b86612b9a57a89be7906102b1/onnx/encoder_model_quantized.onnx",
      "https://huggingface.co/Xenova/whisper-tiny/resolve/main/onnx/encoder_model_quantized.onnx"
    ]
  ],
  [
    "speech/ort-wasm-simd-threaded.jsep.wasm",
    "c46655e8a94afc45338d4cb2b840475f88e5012d524509916e505079c00bfa39",
    [
      "https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.7.2/dist/ort-wasm-simd-threaded.jsep.wasm",
      "https://unpkg.com/@huggingface/transformers@3.7.2/dist/ort-wasm-simd-threaded.jsep.wasm"
    ]
  ]
];
function emit(name, data) {
  mkdirSync(dirname('dist/'+name), {recursive:true});
  writeFileSync('dist/'+name,data);
}
for (const [name, data] of Object.entries(JSON.parse(readFileSync('assets.json','utf8')))) {
  emit(name, Buffer.from(data,'base64'));
}
for (const name of ['index.html','india.svg','app.js','styles.css']) copyFileSync(name,'dist/'+name);
copyFileSync('worker.js','dist/speech/worker.js');
async function download([name,hash,urls]) {
  for (const url of [...urls,urls[0]]) {
    try {
      const response = await fetch(url,{signal:AbortSignal.timeout(75000)});
      if(!response.ok) throw Error('HTTP '+response.status);
      const data = Buffer.from(await response.arrayBuffer());
      if(createHash('sha256').update(data).digest('hex')!==hash) throw Error('Checksum mismatch');
      emit(name,data);
      console.log('Verified '+name);
      return;
    } catch(e) {console.warn(name,e.message,e.cause?.message||'')}
  }
  throw Error('Unable to download '+name+'. Retry the build.');
}
await Promise.all(assets.map(download));
console.log('Ready in dist/');
