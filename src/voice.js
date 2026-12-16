const CREATOR_VOICE_ID = "G3qIj1Lb0GkRqMWsPD2C";

// The permission tab and the side panel share the extension's microphone grant.
function openMicPermissionTab() {
  chrome.tabs.create({ url: chrome.runtime.getURL("src/permission.html") });
  throw new Error(
    "Chrome needs mic access granted from a full tab first (a side-panel limitation). " +
    "I opened one — click Allow there, then come back and tap the mic again."
  );
}

async function micPermissionGranted() {
  try {
    const st = await navigator.permissions.query({ name: "microphone" });
    return st.state === "granted";
  } catch (e) {
    return true; // permissions API unavailable — let getUserMedia decide
  }
}

export async function startRecording(onClip) {
  if (!(await micPermissionGranted())) openMicPermissionTab();
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    openMicPermissionTab();
  }

  const release = () => stream.getTracks().forEach((track) => track.stop());
  try {
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    recorder.ondataavailable = ({ data }) => {
      if (data?.size) chunks.push(data);
    };
    recorder.onstop = () => {
      release();
      onClip(new Blob(chunks, { type: recorder.mimeType || "audio/webm" }));
    };
    recorder.start();
    return {
      stop() {
        recorder.stop();
      },
      cancel() {
        recorder.onstop = release;
        if (recorder.state !== "inactive") recorder.stop();
      },
    };
  } catch (err) {
    release();
    throw err;
  }
}

export async function transcribeAudio(openaiKey, blob) {
  const fd = new FormData();
  fd.append("file", new File([blob], "query.webm", { type: blob.type || "audio/webm" }));
  fd.append("model", "gpt-4o-mini-transcribe");
  const res = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${openaiKey}` },
    body: fd,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`OpenAI transcription error: ${data?.error?.message || res.status}`);
  return data.text || "";
}

let currentAudio = null;
let speechRequest = null;

export function stopAudio() {
  speechRequest?.abort();
  speechRequest = null;
  if (currentAudio) {
    currentAudio.onended = null;
    currentAudio.pause();
    URL.revokeObjectURL(currentAudio.src);
    currentAudio = null;
  }
}

// Only rewrite the spoken copy. Leave ambiguous numbers (dates, aircraft types,
// airport codes, etc.) for ElevenLabs' own text normalization.
export function formatCreatorSpeech(text) {
  const small = [
    "zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine",
    "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen",
    "seventeen", "eighteen", "nineteen",
  ];
  const tens = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

  function words(n) {
    if (n < 20) return small[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? "-" + small[n % 10] : "");
    const [scale, name] = n >= 1e6 ? [1e6, "million"] : n >= 1000 ? [1000, "thousand"] : [100, "hundred"];
    return words(Math.floor(n / scale)) + " " + name + (n % scale ? " " + words(n % scale) : "");
  }

  function count(n, unit) {
    return words(n) + " " + unit + (n === 1 ? "" : "s");
  }

  function dollars(amount) {
    const [whole, fraction = ""] = amount.replaceAll(",", "").split(".");
    const cents = Number(fraction.padEnd(2, "0"));
    if (!cents) return count(Number(whole), "dollar");
    return (Number(whole) ? count(Number(whole), "dollar") + " and " : "") + count(cents, "cent");
  }

  // Keep the two ends of a fare range together, even when only the first has a $.
  const currency = /(?:(?:US\s*)?\$|USD\s+)/.source;
  const amount = /(?:\d{1,3}(?:,\d{3}){1,2}|\d{1,9})(?:\.\d{1,2})?(?!\w|[.,:/]\d)/.source;
  // A dash can also separate the fare from a time or stop count.
  const nonFare = /[ -](?:stops?|hours?|minutes?|days?|[ap]\.?m)\b/.source;
  const fare = new RegExp(
    String.raw`(?<!\w)${currency}\s*(${amount})(?:\s*(?:[-–—]|to)\s*${currency}?\s*(${amount})(?!${nonFare}))?`, "gi"
  );
  text = text.replace(fare, (_, low, high) => {
    if (!high) return dollars(low);
    const first = low.includes(".") || high.includes(".") ? dollars(low) : words(Number(low.replaceAll(",", "")));
    return first + " to " + dollars(high);
  });

  // Read 8:05 as "eight oh five", and 8:00 AM as "eight A.M."
  function clock(hour, minute, period) {
    const minutes = minute ? " " + (minute < 10 ? "oh " : "") + words(minute) : "";
    const suffix = period ? " " + period.toUpperCase() + ".M." : minute ? "" : " o’clock";
    return words(hour) + minutes + suffix;
  }
  text = text.replace(/(\b\d{1,2}(?::\d{2})?(?:\s*[ap]\.?m\.?)?)\s*[-–—]\s*(?=\d{1,2}(?::\d{2}|\s*[ap]\.?m\b))/gi, "$1 to ");
  text = text.replace(/\b(0?[1-9]|1[0-2])(?::([0-5]\d))?\s*([ap])\.?m\b\.?/gi,
    (_, hour, minute, period) => clock(Number(hour), Number(minute || 0), period));
  text = text.replace(/(?<!:)\b([01]?\d|2[0-3]):([0-5]\d)\b(?!:\d)/g, (_, hour, minute) => {
    const h = Number(hour);
    return clock(h % 12 || 12, Number(minute), h > 12 ? "P" : h === 0 ? "A" : "");
  }).replace(/\b([AP]\.M\.)\./g, "$1");

  text = text.replace(/(?<![\w.])(\d{1,3})\s*(?:hours?|hrs?|h)(?:\s*(\d{1,3})\s*(?:minutes?|mins?|m))?\b/gi,
    (_, hours, minutes) => {
      if (!Number(minutes)) return count(Number(hours), "hour");
      return (Number(hours) ? count(Number(hours), "hour") + " and " : "") + count(Number(minutes), "minute");
    });
  text = text.replace(/(?<![\w.])(\d{1,3})\s*(?:minutes?|mins?|m)\b/gi,
    (_, minutes) => count(Number(minutes), "minute"));
  text = text.replace(/(?<![\w.])(\d{1,3})-(hour|minute|stop)\b/gi,
    (_, value, unit) => words(Number(value)) + "-" + unit);
  text = text.replace(/\b(\d{1,2})\s+stops?\b/gi, (_, stops) => count(Number(stops), "stop"));

  // Group flight numbers in pairs. Preserve leading zeros and single-digit tails.
  const airlines = { DL: "Delta", UA: "United", AA: "American" };
  return text.replace(/\b(DL|UA|AA|Delta|United|American|flight)\s*#?\s*(\d{1,4})\b(?![.,:/-]\d|\s+(?:days?|times?|weeks?|months?)\b)/gi,
    (_, carrier, id) => {
      const prefix = (airlines[carrier.toUpperCase()] || carrier) + " ";
      if (id.startsWith("0")) return prefix + [...id].map(d => small[Number(d)]).join(" ");
      if (id.length <= 2) return prefix + words(Number(id));
      const last = Number(id.slice(-2));
      const tail = last === 0 ? "hundred" : (last < 10 ? "oh " : "") + words(last);
      return prefix + words(Number(id.slice(0, -2))) + " " + tail;
    });
}

export async function speak(settings, text) {
  if (!settings.speakResults || !text) return;
  const creator = settings.ttsVoice === "creator";
  const key = creator ? settings.elevenLabsKey : settings.openaiKey;
  if (!key) return;

  stopAudio();
  speechRequest = new AbortController();
  const { signal } = speechRequest;
  const provider = creator ? "ElevenLabs" : "OpenAI";
  const url = creator
    ? `https://api.elevenlabs.io/v1/text-to-speech/${CREATOR_VOICE_ID}?output_format=mp3_44100_128`
    : "https://api.openai.com/v1/audio/speech";
  const auth = creator ? { "xi-api-key": key } : { Authorization: `Bearer ${key}` };
  const body = creator
    ? {
        text: formatCreatorSpeech(text),
        model_id: "eleven_multilingual_v2",
        apply_text_normalization: "on",
        voice_settings: { stability: 0.6 },
      }
    : { input: text, model: "gpt-4o-mini-tts", voice: settings.ttsVoice, response_format: "mp3" };

  let failure = `Couldn’t reach ${provider} for voice playback. Try again later.`;
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { ...auth, "content-type": "application/json" },
      body: JSON.stringify(body),
      redirect: "error",
      signal,
    });
    if (!res.ok) {
      failure = `${provider} couldn’t generate speech (${res.status}). Check your API key and access to the selected voice.`;
      throw new Error(failure);
    }
    const blob = await res.blob();
    if (signal.aborted) return;
    failure = "Chrome couldn’t play the audio. Check your playback settings.";
    currentAudio = new Audio(URL.createObjectURL(blob));
    currentAudio.onended = stopAudio;
    await currentAudio.play();
  } catch {
    if (signal.aborted) return;
    stopAudio();
    return failure;
  }
}
