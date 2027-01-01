// Spoken lines. The voice of the browser when it knows Arabic, otherwise the voice Claude offers pages.
let tts = null, isOn = true, current = null;
const engine = window.speechSynthesis;
const TONE = { Calm: [1, 1], Tense: [1.05, 1.08], Angry: [1.06, 1.14], Cold: [0.94, 0.94], Breaking: [1.1, 0.84] };
const CLAUDE = { Male: ["rounded", "buttery"], Female: ["airy", "glassy"] };

window.claude?.use?.("tts").then((found) => (tts = found), () => {});
const arabic = () => (engine?.getVoices() ?? []).filter((voice) => /^ar\b/i.test(voice.lang.replace("_", "-")));
engine?.getVoices();

export const enable = (value) => {
  isOn = value;
  if (!value) stop();
};

/** Resolves when the line has been spoken, or at once when there is no voice. */
export function say(text, person, tone) {
  if (!isOn) return Promise.resolve();
  const [pitch, rate] = TONE[tone] ?? TONE.Calm, voices = arabic();
  if (voices.length) {
    return new Promise((done) => {
      const isFemale = person.gender === "Female";
      const fitting = voices.filter((v) => /female|zariyah|salma|hoda|laila|amina|fatima|noura|sana|layla|aysha|amal|iman|mouna|rana|maryam/i.test(v.name) === isFemale);
      const list = fitting.length ? fitting : voices;
      current = new SpeechSynthesisUtterance(text);
      current.voice = list[person.voice.voiceIndex % list.length];
      current.lang = current.voice.lang;
      current.pitch = Math.min(2, person.voice.pitch * pitch * (fitting.length ? 1 : isFemale ? 1.25 : 0.8));
      current.rate = person.voice.rate * rate;
      current.onend = current.onerror = () => done();
      engine.speak(current);
      setTimeout(done, 1500 + text.length * 130);
    });
  }
  if (!tts) return Promise.resolve();
  const names = CLAUDE[person.gender] ?? CLAUDE.Male;
  return tts.speak(text, { voice: names[person.voice.voiceIndex % 2], rate: Math.min(1.4, Math.max(0.75, person.voice.rate * rate)), language: "ar" }).catch(() => {});
}

export function stop() {
  engine?.cancel();
  try { tts?.stop(); } catch { /* Nothing was being said. */ }
}
