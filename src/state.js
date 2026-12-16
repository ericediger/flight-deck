// Only settings persist across panel sessions.
const OPUS = "claude-opus-5-5";
const SONNET = "claude-sonnet-5-5";

const DEFAULTS = {
  anthropicKey: "",
  serpapiKey: "",
  model: OPUS,
  openaiKey: "",
  elevenLabsKey: "",
  ttsVoice: "alloy",
  speakResults: true,
};

export async function loadSettings() {
  const stored = await chrome.storage.local.get(DEFAULTS);
  const settings = { ...DEFAULTS, ...stored };
  // Keep existing Opus users on Opus. Move other retired choices to Sonnet.
  if (stored.model !== OPUS && stored.model !== SONNET) {
    settings.model = stored.model === "claude-opus-5" ? OPUS : SONNET;
    await chrome.storage.local.set({ model: settings.model });
  }
  return settings;
}

export function saveSettings(settings) {
  return chrome.storage.local.set(settings);
}

const GOOGLE_FLIGHTS = "https://www.google.com/travel/flights";

// Each new search keeps the conversation but starts with an empty itinerary.
export class SearchState {
  parsed = null;
  outbound = null;
  returns = null;
  view = "outbound";
  selectedOutbound = null;
  selectedReturn = null;
  samples = { out: null, ret: null };
  bookingUrl = GOOGLE_FLIGHTS;

  constructor(history = []) {
    this.history = history;
  }

  messagesFor(query) {
    return [...this.history, { role: "user", content: query }];
  }

  remember(messages, parsed) {
    this.parsed = parsed;
    this.history = [
      ...messages,
      { role: "assistant", content: JSON.stringify(parsed) },
    ].slice(-16);
  }

  get roundTrip() {
    return this.parsed?.trip_type === "round_trip";
  }

  get needsReturn() {
    return this.view === "outbound" && this.roundTrip;
  }

  showOutbound(result = this.outbound) {
    this.outbound = result;
    this.view = "outbound";
    this.bookingUrl = result.url || this.bookingUrl;
  }

  showReturns(outbound, result) {
    this.returns = result;
    this.selectedOutbound = outbound;
    this.selectedReturn = null;
    this.view = "return";
    this.bookingUrl = result.url || this.bookingUrl;
  }

  selectFlight(flight) {
    if (this.view === "return") this.selectedReturn = flight;
    else this.selectedOutbound = flight;
  }

  selectSample(flight, probe) {
    this.samples[probe.dir] = { flight, date: probe.date };
  }

  // Explore samples are separate one-way fares. A return result in booking
  // mode already includes the cost of the outbound.
  get summary() {
    const legs = [];
    if (this.parsed?.intent === "explore") {
      const { out, ret } = this.samples;
      if (out) legs.push({ label: "Outbound", ...out });
      if (ret) legs.push({ label: "Return", ...ret });
      const total = (out?.flight.price || 0) + (ret?.flight.price || 0);
      return {
        legs,
        complete: legs.length > 0,
        total: total || null,
        priceLabel: out && ret ? "(one-way fares combined)" : "one way",
      };
    }

    if (this.selectedOutbound) {
      legs.push({ label: this.roundTrip ? "Outbound" : "Flight", flight: this.selectedOutbound });
    }
    if (this.selectedReturn) legs.push({ label: "Return", flight: this.selectedReturn });
    const finalPick = this.roundTrip ? this.selectedReturn : this.selectedOutbound;
    return {
      legs,
      complete: Boolean(finalPick),
      total: finalPick?.price,
      priceLabel: this.roundTrip ? "round trip" : "",
    };
  }
}
