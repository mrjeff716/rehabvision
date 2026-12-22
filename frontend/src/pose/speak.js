// =============================================================================
// speak.js — spoken feedback using the browser's built-in text-to-speech
// (works for patients with eye injuries too, and they don't need to look at the screen).
// =============================================================================

// The best voice for e.g. "ar-LB" or "fr-FR". If the phone has no voice for that
// exact region, any voice of the same language (e.g. any Arabic voice), else null.
export function voiceFor(speechLang) {
  const base = speechLang.split("-")[0]; // "ar-LB" -> "ar"
  const voices = window.speechSynthesis?.getVoices() ?? [];
  return voices.find((v) => v.lang === speechLang) || voices.find((v) => v.lang.toLowerCase().startsWith(base)) || null;
}

export function speak(text, speechLang) {
  if (!("speechSynthesis" in window)) return; // browser doesn't support speech
  window.speechSynthesis.cancel();            // stop any message still playing
  const u = new SpeechSynthesisUtterance(text);
  u.lang = speechLang;
  const voice = voiceFor(speechLang);
  if (voice) u.voice = voice;
  window.speechSynthesis.speak(u);
}
