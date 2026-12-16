// All panel DOM access lives here. Actions are supplied by sidepanel.js.
const $ = (id) => document.getElementById(id);
const dayLabel = (d) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
const defaultPlaceholder = $("queryInput").placeholder;

export function bindEvents({ search, mic, reset, book, save, sort, back }) {
  const submit = () => search($("queryInput").value.trim());
  $("settingsBtn").addEventListener("click", () => $("settingsPanel").classList.toggle("hidden"));
  $("elevenLabsKey").addEventListener("input", (event) => {
    const voice = $("voiceSelect");
    if (event.target.value.trim()) voice.value = "creator";
    else if (voice.value === "creator") voice.value = "alloy";
  });
  $("saveSettings").addEventListener("click", () => {
    const next = readSettings();
    // With no voice keys, the default OpenAI selection still allows text-only use.
    const creator = next.ttsVoice === "creator";
    const missingKey = creator ? !next.elevenLabsKey : next.elevenLabsKey && !next.openaiKey;
    if (next.speakResults && missingKey) {
      const field = $(creator ? "elevenLabsKey" : "openaiKey");
      field.setCustomValidity(creator
        ? "Enter an ElevenLabs key for the creator’s voice."
        : "Enter an OpenAI key or choose Creator (ElevenLabs).");
      field.reportValidity();
      field.setCustomValidity("");
      return;
    }
    save(next);
  });
  $("searchBtn").addEventListener("click", submit);
  $("micBtn").addEventListener("click", mic);
  $("resetBtn").addEventListener("click", reset);
  $("bookTripBtn").addEventListener("click", book);
  $("queryInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit();
    }
  });
  document.querySelectorAll("#airlineChips .chip").forEach((c) =>
    c.addEventListener("click", () => c.classList.toggle("active"))
  );
  $("sortSelect").addEventListener("change", sort);
  $("backBtn").addEventListener("click", back);
}

export function showSettings() {
  $("settingsPanel").classList.remove("hidden");
}

export function populateSettings(settings) {
  $("anthropicKey").value = settings.anthropicKey;
  $("serpapiKey").value = settings.serpapiKey;
  $("modelSelect").value = settings.model;
  $("openaiKey").value = settings.openaiKey;
  $("elevenLabsKey").value = settings.elevenLabsKey;
  $("voiceSelect").value = settings.ttsVoice;
  $("speakResults").checked = settings.speakResults;
}

function readSettings() {
  return {
    anthropicKey: $("anthropicKey").value.trim(),
    serpapiKey: $("serpapiKey").value.trim(),
    model: $("modelSelect").value,
    openaiKey: $("openaiKey").value.trim(),
    elevenLabsKey: $("elevenLabsKey").value.trim(),
    ttsVoice: $("voiceSelect").value,
    speakResults: $("speakResults").checked,
  };
}

export function showSaved() {
  const status = $("settingsStatus");
  status.textContent = "Saved";
  setTimeout(() => (status.textContent = ""), 2000);
}

export function setBusy(busy) {
  $("searchBtn").disabled = busy;
  if (!busy) setStatus("");
}

export function hideError() {
  $("errorBox").classList.add("hidden");
}

export function setStatus(text) {
  const bar = $("statusBar");
  if (!text) {
    bar.classList.add("hidden");
    return;
  }
  $("statusText").textContent = text;
  bar.classList.remove("hidden");
}

export function showSpeechNotice(message = "") {
  $("speechNotice").textContent = message;
  $("speechNotice").classList.toggle("hidden", !message);
}

export function showError(msg) {
  const box = $("errorBox");
  box.textContent = msg;
  box.classList.remove("hidden");
}

export function clearOutput() {
  for (const id of ["askBar", "parsedBar", "summaryBox", "insightsBar", "noticeBar", "resultsPanel", "errorBox"]) {
    $(id).classList.add("hidden");
  }
  $("resultsList").innerHTML = "";
  $("gfLink").classList.add("hidden");
  $("backBtn").classList.add("hidden");
  $("tripSummary").classList.add("hidden");
  $("tripLines").innerHTML = "";
  $("bookTripBtn").classList.add("hidden");
}

function esc(s) {
  const d = document.createElement("div");
  d.textContent = String(s ?? "");
  return d.innerHTML;
}

export function setRecording(on) {
  $("micBtn").classList.toggle("recording", on);
  $("micBtn").title = on ? "Stop and search" : "Speak your search";
  if (on) setStatus("Listening… click the mic again when done.");
}

export function setQuery(query) {
  $("queryInput").value = query;
}

export function resetPanel() {
  clearOutput();
  setBusy(false);
  setRecording(false);
  setQuery("");
  $("queryInput").placeholder = defaultPlaceholder;
  $("queryInput").focus();
}

export function showQuestion(question) {
  const bar = $("askBar");
  bar.textContent = question;
  bar.classList.remove("hidden");
  const input = $("queryInput");
  input.value = "";
  input.placeholder = "Your answer — type it or tap the mic";
  input.focus();
}

export function syncAirlines(requested) {
  $("queryInput").placeholder = defaultPlaceholder;
  if (requested?.length) {
    document.querySelectorAll("#airlineChips .chip").forEach((chip) => {
      chip.classList.toggle("active", requested.includes(chip.dataset.code));
    });
  }
  return [...document.querySelectorAll("#airlineChips .chip.active")].map((c) => c.dataset.code);
}

function showRecap(bits) {
  const bar = $("parsedBar");
  bar.textContent = bits.filter(Boolean).join(" · ");
  bar.classList.remove("hidden");
}

export function showParsedBar(parsed) {
  const bits = [
    `${parsed.origin} → ${parsed.destination}`,
    parsed.trip_type === "one_way"
      ? `${parsed.outbound_date} (one-way)`
      : `${parsed.outbound_date} – ${parsed.return_date}`,
    `${parsed.adults} adult${parsed.adults > 1 ? "s" : ""}`,
    ["Economy", "Premium economy", "Business", "First"][(parsed.travel_class || 1) - 1],
  ];
  if (parsed.nonstop_only) bits.push("Nonstop only");
  showRecap(bits);
}

export function showExploreWindow(parsed, { start, end }) {
  showRecap([
    `${parsed.origin} → ${parsed.destination}`,
    `exploring ${dayLabel(start)} – ${dayLabel(end)}`,
    parsed.nonstop_only ? "nonstop focus" : null,
    parsed.check_both_directions ? "both directions" : null,
  ]);
}

export function showProbe({ from, to, date }) {
  setStatus(`Checking ${from} → ${to} on ${dayLabel(date)}…`);
}

export function showInsights(pi) {
  if (!pi) return;
  const bar = $("insightsBar");
  const bits = [];
  if (pi.lowest_price != null) bits.push(`Lowest price seen: $${pi.lowest_price}`);
  if (pi.price_level) bits.push(`prices are currently ${pi.price_level}`);
  if (Array.isArray(pi.typical_price_range)) bits.push(`typical range $${pi.typical_price_range[0]}–$${pi.typical_price_range[1]}`);
  if (!bits.length) return;
  bar.textContent = bits.join(" · ");
  bar.classList.remove("hidden");
}

export function showNotice(text) {
  const bar = $("noticeBar");
  bar.textContent = text;
  bar.classList.remove("hidden");
}

export function showSummary(text) {
  const box = $("summaryBox");
  box.innerHTML = `<span class="summary-label">Quick take</span>${esc(text)}`;
  box.classList.remove("hidden");
}

export function showGfLink(url) {
  const a = $("gfLink");
  a.href = url;
  a.classList.remove("hidden");
}

function fmtTime(serpTime) {
  // SerpApi time format: "2026-08-14 08:15"
  if (!serpTime) return "—";
  const d = new Date(serpTime.replace(" ", "T"));
  if (isNaN(d)) return serpTime;
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
}

function fmtDuration(min) {
  if (min == null) return "—";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

function stopsText(f) {
  const n = (f.flights || []).length - 1;
  if (n <= 0) return "Nonstop";
  const lay = (f.layovers || [])
    .map((l) => `${l.id} ${fmtDuration(l.duration)}`)
    .join(", ");
  return `${n} stop${n > 1 ? "s" : ""}${lay ? ` (${lay})` : ""}`;
}

function buildFlightCard(f, { onSelect, priceLabel }) {
  const legs = f.flights || [];
  const first = legs[0];
  const last = legs.at(-1);
  const airlines = [...new Set(legs.map((l) => l.airline))].join(" + ");
  const card = document.createElement("div");
  card.className = "flight-card";
  card.innerHTML = `
    ${f._best ? '<span class="best-badge">Best</span>' : ""}
    <div class="fc-top">
      <img class="fc-logo" alt="" />
      <div class="fc-times">
        <div class="fc-time-line">${esc(fmtTime(first?.departure_airport?.time))} &ndash; ${esc(fmtTime(last?.arrival_airport?.time))}</div>
        <div class="fc-route">${esc(first?.departure_airport?.id || "")} &rarr; ${esc(last?.arrival_airport?.id || "")}</div>
      </div>
      <div class="fc-price">${f.price != null ? "$" + Number(f.price).toLocaleString() : "—"}<div style="font-size:9px;color:#9aa3a9;font-weight:normal">${esc(priceLabel)}</div></div>
    </div>
    <div class="fc-bottom">
      <span class="fc-stops ${legs.length === 1 ? "nonstop" : ""}">${esc(stopsText(f))}</span>
      <span>${esc(fmtDuration(f.total_duration))}</span>
      <span class="fc-airline">${esc(airlines)}</span>
    </div>`;
  card.querySelector(".fc-logo").src = f.airline_logo || first?.airline_logo || "";
  card.addEventListener("click", () => onSelect(f, card));
  return card;
}

function sortFlights(flights, mode) {
  const arr = [...flights];
  if (mode === "price") arr.sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9));
  else if (mode === "duration") arr.sort((a, b) => (a.total_duration ?? 1e9) - (b.total_duration ?? 1e9));
  return arr; // "best": SerpApi order, best_flights first
}

function markSelected(card, direction) {
  const selector = direction ? `.flight-card[data-dir="${direction}"].selected` : ".flight-card.selected";
  $("resultsList").querySelectorAll(selector).forEach((item) => item.classList.remove("selected"));
  card.classList.add("selected");
}

export function showResultsView(state, onSelect) {
  const panel = $("resultsPanel");
  panel.classList.remove("hidden");
  $("sortSelect").classList.remove("hidden");
  // Undo explore-mode's collapsed sample toggle.
  const title = $("resultsTitle");
  title.classList.remove("results-title-toggle");
  title.onclick = null;
  const list = $("resultsList");
  list.classList.remove("hidden");

  const outbound = state.view === "outbound";
  const result = outbound ? state.outbound : state.returns;
  const selected = outbound ? state.selectedOutbound : state.selectedReturn;
  const { needsReturn } = state;
  title.textContent = outbound
    ? (state.roundTrip ? "Outbound — pick a flight" : "Flights — pick one")
    : "Return — pick a flight";
  $("backBtn").classList.toggle("hidden", outbound);

  list.replaceChildren();
  for (const flight of sortFlights(result.flights, $("sortSelect").value)) {
    const card = buildFlightCard(flight, {
      priceLabel: outbound ? (state.roundTrip ? "round trip" : "one way") : "total",
      onSelect: (choice, element) => {
        if (!needsReturn) markSelected(element);
        onSelect(choice);
      },
    });
    if (!needsReturn && flight === selected) card.classList.add("selected");
    list.appendChild(card);
  }
  showGfLink(state.bookingUrl);
  renderTripSummary(state.summary);
}

export function renderExplore({ probes, allAirlinesProbe }, onSelect) {
  const panel = $("resultsPanel");
  panel.classList.remove("hidden");
  $("backBtn").classList.add("hidden");
  $("sortSelect").classList.add("hidden");
  const list = $("resultsList");
  list.innerHTML = "";

  // The assessment is the answer — sampled days stay tucked behind a toggle.
  const title = $("resultsTitle");
  list.classList.add("hidden");
  title.classList.add("results-title-toggle");
  const setTitle = () => {
    const open = !list.classList.contains("hidden");
    title.textContent = `${open ? "▾" : "▸"} Days checked (${probes.length}${allAirlinesProbe ? "+1" : ""})`;
  };
  title.onclick = () => {
    list.classList.toggle("hidden");
    setTitle();
  };
  setTitle();

  const addGroup = (p, note) => {
    const h = document.createElement("div");
    h.className = "probe-heading";
    h.textContent = `${p.from} → ${p.to} · ${dayLabel(p.date)}${note ? ` · ${note}` : ""}`;
    list.appendChild(h);
    if (!p.flights.length) {
      const none = document.createElement("div");
      none.className = "probe-empty";
      none.textContent = "No matching flights this day.";
      list.appendChild(none);
      return;
    }
    for (const f of p.flights.slice(0, 3)) {
      const card = buildFlightCard(f, {
        onSelect: (flight, element) => {
          markSelected(element, p.dir);
          onSelect(flight, p);
        },
        priceLabel: "one way",
      });
      card.dataset.dir = p.dir;
      list.appendChild(card);
    }
  };

  for (const p of probes) addGroup(p, p.dir === "ret" ? "return direction" : null);
  if (allAirlinesProbe) addGroup(allAirlinesProbe, "all airlines");
}

function tripLineText(f) {
  const legs = f.flights || [];
  const airlines = [...new Set(legs.map((l) => l.airline))].join(" + ");
  return `${fmtTime(legs[0]?.departure_airport?.time)} ${legs[0]?.departure_airport?.id || ""} → ${legs.at(-1)?.arrival_airport?.id || ""} · ${stopsText(f)} · ${airlines}`;
}

export function renderTripSummary({ legs, complete, total, priceLabel }) {
  $("tripSummary").classList.toggle("hidden", !legs.length);
  $("bookTripBtn").classList.toggle("hidden", !complete);
  const lines = $("tripLines");
  lines.replaceChildren();
  for (const { label, date, flight } of legs) {
    const line = document.createElement("div");
    line.className = "trip-line";
    const prefix = document.createElement("b");
    prefix.textContent = label + ":";
    const day = date ? dayLabel(date) + " · " : "";
    line.append(prefix, " " + day + tripLineText(flight));
    lines.appendChild(line);
  }
  if (total != null) {
    const amount = document.createElement("div");
    amount.className = "trip-total";
    amount.textContent = `Total: $${Number(total).toLocaleString()} ${priceLabel}`.trimEnd();
    lines.appendChild(amount);
  }
}
