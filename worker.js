self.onmessage = async ({ data: { audio, language } }) => {
  try {
    const { pipeline, env } = await import("./transformers.min.js");
    const root = new URL("./", self.location.href).href;
    env.remoteHost = root;
    env.remotePathTemplate = "{model}/";
    env.allowLocalModels = false;
    env.backends.onnx.wasm.wasmPaths = root;
    env.backends.onnx.wasm.numThreads = 1;
    const asr = await pipeline(
      "automatic-speech-recognition",
      "Xenova/whisper-tiny",
      {
        dtype: "q8",
        device: "wasm",
        progress_callback: (p) => {
          if (p.status === "progress" && p.total > 1000000)
            postMessage({
              status:
                "Loading speech model · " +
                Math.round(p.progress) +
                "% of " +
                p.file.split("/").pop(),
            });
        },
      },
    );
    postMessage({ status: "Transcribing on this device…" });
    let result = await asr(audio, {
      chunk_length_s: 28,
      stride_length_s: 4,
      task: "transcribe",
      ...(language ? { language } : {}),
    });
    postMessage({ text: result.text.trim() });
  } catch (e) {
    postMessage({ error: String(e) });
  }
};
