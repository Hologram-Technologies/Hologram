// The voice's models, credited as their licences ask (CC BY 4.0 asks for it before the voice ships), as the Voice
// session gave them on 2026-12-03, to show as given: one line each, each link the model's own page. Shown in the
// home's Customize page and the editor's AI settings once the voice is there (pull request #62).
export const VOICE_CREDITS = Object.freeze({
  heading: "Voice models, each run on this device and fetched once by its pinned version:",
  lines: Object.freeze([
    { role: "Speech recognition", model: "Parakeet TDT 0.6B v3", by: "NVIDIA", licence: "CC BY 4.0", link: "https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3", also: { text: "ONNX export by istupakov", link: "https://huggingface.co/istupakov/parakeet-tdt-0.6b-v3-onnx" } },
    { role: "Speech recognition, quick start and small devices", model: "Moonshine Base", by: "Useful Sensors", licence: "MIT", link: "https://huggingface.co/UsefulSensors/moonshine-base" },
    { role: "Q's voice", model: "Pocket TTS", by: "Kyutai", licence: "CC BY 4.0", link: "https://huggingface.co/kyutai/pocket-tts", also: { text: "ONNX export by KevinAHM", link: "https://huggingface.co/KevinAHM/pocket-tts-onnx" } },
    { role: "Q's voice is made from recordings by the voice actor Alba MacKenna, published by Kyutai", model: "", by: "", licence: "CC BY 4.0", link: "https://huggingface.co/kyutai/tts-voices" },
    { role: "Voice where Pocket TTS does not run", model: "Kokoro 82M", by: "hexgrad", licence: "Apache 2.0", link: "https://huggingface.co/hexgrad/Kokoro-82M" },
    { role: "When you have finished speaking", model: "Smart Turn v3", by: "Pipecat (Daily)", licence: "BSD 2-Clause", link: "https://huggingface.co/pipecat-ai/smart-turn-v3" },
    { role: "When you are speaking", model: "Silero VAD", by: "Silero", licence: "MIT", link: "https://github.com/snakers4/silero-vad" },
  ].map(Object.freeze)),
});

/** One line as it is shown: "Role: Model, by Author, Licence — link (also)". */
export const creditLine = (c) => `${c.role}${c.model ? `: ${c.model}, by ${c.by}` : ""}, ${c.licence} — ${c.link}${c.also ? ` (${c.also.text}: ${c.also.link})` : ""}`;
