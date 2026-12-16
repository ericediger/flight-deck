// One entry point for the extension, dev preview and explainer.
import * as claude from "./claude.js";
import * as flights from "./flights.js";
import * as voice from "./voice.js";
import * as ui from "./ui.js";
import { loadSettings, saveSettings, SearchState } from "./state.js";

let settings = await loadSettings();
let state = new SearchState();
let recording = null;
let startingMic = false;

async function runSearch(query) {
  if (!query) return;
  if (!settings.anthropicKey || !settings.serpapiKey) {
    ui.showSettings();
    ui.showError("Enter your Anthropic and SerpApi keys in Settings first.");
    return;
  }

  // Reset or a new request can replace this search while an API call is pending.
  const search = new SearchState(state.history);
  state = search;
  stopPlayback();
  ui.clearOutput();
  ui.setBusy(true);
  try {
    ui.setStatus("Understanding your request…");
    const messages = search.messagesFor(query);
    const parsed = await claude.parseQuery(settings, messages);
    if (state !== search) return;
    search.remember(messages, parsed);

    if (parsed.clarification_needed) {
      ui.showQuestion(parsed.clarification_needed);
      speak(parsed.clarification_needed);
      return;
    }

    const airlines = ui.syncAirlines(parsed.airlines);
    if (!airlines.length) {
      ui.showError("Select at least one airline (DL / UA / AA).");
      return;
    }
    if (parsed.intent === "explore") await runExplore(search, airlines);
    else await runBooking(search, airlines);
  } catch (err) {
    if (state === search) ui.showError(err.message || String(err));
  } finally {
    if (state === search) ui.setBusy(false);
  }
}

async function runBooking(search, airlines) {
  const { parsed } = search;
  ui.showParsedBar(parsed);
  ui.setStatus("Searching flights…");
  const result = await flights.searchOutbound(settings.serpapiKey, parsed, airlines, () => {
    if (state === search) ui.setStatus("No DL/UA/AA itineraries — checking all airlines…");
  });
  if (state !== search) return;

  search.showOutbound(result);
  if (result.usedAllAirlines) {
    ui.showNotice("No Delta/United/American itineraries matched this search — showing all airlines instead.");
  }
  ui.showInsights(result.priceInsights);
  showFlights();
  ui.setStatus("Asking Claude for a recommendation…");
  await showSummary(search, claude.summarizeResults(settings, parsed, result));
}

async function runExplore(search, airlines) {
  const { parsed } = search;
  const dates = flights.exploreSampleDates(parsed);
  ui.showExploreWindow(parsed, dates);
  const result = await flights.searchSamples(settings.serpapiKey, parsed, airlines, dates, {
    onProbe(probe) {
      if (state === search) ui.showProbe(probe);
    },
    onRetry() {
      if (state === search) ui.setStatus("No matches on selected carriers — checking all airlines…");
    },
  });
  if (state !== search) return;

  ui.renderExplore(result, (flight, probe) => {
    search.selectSample(flight, probe);
    ui.renderTripSummary(search.summary);
  });
  if (result.url) search.bookingUrl = result.url;
  ui.showGfLink(search.bookingUrl);
  ui.setStatus("Putting together an assessment…");
  await showSummary(search, claude.summarizeExplore(settings, parsed, result));
}

async function showSummary(search, pendingSummary) {
  try {
    const summary = await pendingSummary;
    if (state !== search) return;
    ui.showSummary(summary);
    speak(summary);
  } catch (err) {
    // Flight cards remain usable if the optional recommendation fails.
    console.warn("Summary failed:", err);
  }
}

function showFlights() {
  if (!state.outbound) return;
  ui.showResultsView(state, (flight) => {
    if (state.needsReturn) {
      loadReturnFlights(state, flight);
    } else {
      state.selectFlight(flight);
      ui.renderTripSummary(state.summary);
    }
  });
}

async function loadReturnFlights(search, flight) {
  if (!flight.departure_token) return;
  ui.hideError();
  ui.setStatus("Loading return flights…");
  try {
    const result = await flights.searchReturns(settings.serpapiKey, search.outbound.params, flight.departure_token);
    if (state !== search) return;
    search.showReturns(flight, result);
    showFlights();
  } catch (err) {
    if (state === search) ui.showError(err.message || String(err));
  } finally {
    if (state === search) ui.setStatus("");
  }
}

function stopPlayback() {
  voice.stopAudio();
  ui.showSpeechNotice();
}

async function speak(text) {
  ui.showSpeechNotice();
  const failure = await voice.speak(settings, text);
  if (failure) ui.showSpeechNotice(failure);
}

async function toggleRecording() {
  if (recording) {
    recording.stop();
    return;
  }
  if (startingMic) return;
  if (!settings.openaiKey) {
    ui.showSettings();
    ui.showError("Add your OpenAI API key in Settings to use voice search.");
    return;
  }

  const search = state;
  startingMic = true;
  stopPlayback();
  ui.hideError();
  try {
    const mic = await voice.startRecording(handleClip);
    if (state !== search) {
      mic.cancel();
      return;
    }
    recording = mic;
    ui.setRecording(true);
  } catch (err) {
    if (state === search) ui.showError(err.message || String(err));
  } finally {
    startingMic = false;
  }
}

async function handleClip(blob) {
  const search = state;
  recording = null;
  ui.setRecording(false);
  ui.setStatus("Transcribing…");
  try {
    const text = (await voice.transcribeAudio(settings.openaiKey, blob)).trim();
    if (state !== search || !text) return;
    ui.setQuery(text);
    runSearch(text);
  } catch (err) {
    if (state === search) ui.showError(err.message || String(err));
  } finally {
    if (state === search) ui.setStatus("");
  }
}

function resetConversation() {
  state = new SearchState();
  recording?.cancel();
  recording = null;
  stopPlayback();
  ui.resetPanel();
}

ui.populateSettings(settings);
if (!settings.anthropicKey || !settings.serpapiKey) ui.showSettings();

ui.bindEvents({
  search: runSearch,
  mic: toggleRecording,
  reset: resetConversation,
  sort: showFlights,
  back() {
    state.showOutbound();
    showFlights();
  },
  book() {
    if (globalThis.chrome?.tabs?.create) chrome.tabs.create({ url: state.bookingUrl });
    else window.open(state.bookingUrl, "_blank");
  },
  async save(values) {
    try {
      stopPlayback();
      await saveSettings(values);
      settings = values;
      ui.showSaved();
    } catch (err) {
      ui.showError(err.message || String(err));
    }
  },
});
