// =============================================================================
// speak.js — the coach's voice (works for patients with eye injuries too, and
// they don't need to look at the screen).
// In the CLIP_LANGS the phrases are recordings in public/voice, made once by
// scripts/make-voice.py, so every device sounds the same. The other languages,
// and any clip that can't play, use the browser's built-in text-to-speech.
//   strings: a language from i18n/messages.js; key: one of its `speech` phrases
// =============================================================================

export const CLIP_LANGS = ["en", "fr", "es", "it"];
const langOf = (strings) => strings.speechLang.split("-")[0]; // "ar-LB" -> "ar"

// Downloaded once and kept, so the voice still works if the internet drops mid-session
const clips = {};
function clip(strings, key) {
  const path = `/voice/${langOf(strings)}/${key}.mp3`;
  return (clips[path] ??= fetch(path).then(async (r) => {
    if (!r.ok || !r.headers.get("content-type")?.startsWith("audio")) throw new Error(`no clip ${path}`);
    return URL.createObjectURL(await r.blob());
  }).catch((e) => { delete clips[path]; throw e; })); // try again next time
}

const hasClips = (strings) => CLIP_LANGS.includes(langOf(strings));

// Download a language's clips before they are needed
export function prepareVoice(strings) {
  if (hasClips(strings)) Object.keys(strings.speech).forEach((key) => clip(strings, key).catch(() => {}));
}

// The best device voice for e.g. "ar-LB" or "fr-FR". If the phone has no voice for that
// exact region, any voice of the same language (e.g. any Arabic voice), else null.
function voiceFor(speechLang) {
  const base = speechLang.split("-")[0];
  const voices = window.speechSynthesis?.getVoices() ?? [];
  return voices.find((v) => v.lang === speechLang) || voices.find((v) => v.lang.toLowerCase().startsWith(base)) || null;
}

export const canSpeak = (strings) => hasClips(strings) || Boolean(voiceFor(strings.speechLang));

let player;   // one player for everything: iPhones allow sound per player, after a tap
let turn = 0; // goes up with every message or stop, so a late clip knows it is too late

export function stopSpeaking() {
  turn += 1;
  player?.pause();
  window.speechSynthesis?.cancel();
}

export function speak(key, strings) {
  stopSpeaking(); // stop any message still playing
  if (!hasClips(strings)) return deviceVoice(strings.speech[key], strings.speechLang);
  const mine = turn;
  clip(strings, key)
    .then((url) => {
      if (mine !== turn) return;
      player ??= new Audio();
      player.src = url;
      return player.play();
    })
    .catch(() => { if (mine === turn) deviceVoice(strings.speech[key], strings.speechLang); });
}

function deviceVoice(text, speechLang) {
  if (!("speechSynthesis" in window)) return; // browser doesn't support speech
  const u = new SpeechSynthesisUtterance(text);
  u.lang = speechLang;
  const voice = voiceFor(speechLang);
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}
