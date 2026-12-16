// Run with node --test dev/sidepanel.test.mjs. All provider calls are local mocks.
import assert from "node:assert/strict";
import test from "node:test";
import { parseQuery, summarizeResults, summarizeExplore } from "../src/claude.js";
import { exploreSampleDates, searchOutbound, searchReturns, searchSamples } from "../src/flights.js";
import { SearchState } from "../src/state.js";
import { speak, transcribeAudio } from "../src/voice.js";

const trip = {
  intent: "book", origin: "SLC", destination: "AUS", trip_type: "round_trip",
  outbound_date: "2030-08-09", return_date: "2030-08-11", nonstop_only: true,
};
const explore = {
  intent: "explore", origin: "PHL", destination: "ATH", check_both_directions: true,
};
const sampleWindow = exploreSampleDates(explore, new Date(2030, 0, 1));
const settings = { model: "claude-opus-5-5", anthropicKey: "mock-anthropic" };

function mockFlights(t, ...replies) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    calls.push(Object.fromEntries(new URL(url).searchParams));
    assert.ok(replies.length, "Unexpected SerpApi request");
    const reply = replies.shift();
    return Response.json(reply, { status: reply.error ? 400 : 200 });
  });
  return calls;
}

test("a clarification is remembered as structured context, capped at eight exchanges", () => {
  const state = new SearchState();
  const question = { clarification_needed: "Where are you flying from?" };
  state.remember(state.messagesFor("Austin on Friday"), question);
  assert.deepEqual(state.messagesFor("SLC"), [
    { role: "user", content: "Austin on Friday" },
    { role: "assistant", content: JSON.stringify(question) },
    { role: "user", content: "SLC" },
  ]);
  for (let i = 0; i < 9; i++) state.remember(state.messagesFor(String(i)), trip);
  assert.equal(state.history.length, 16);
  assert.equal(state.history[0].content, "1");
  assert.deepEqual(new SearchState().history, []);
});

test("Claude parses structured input and receives only condensed flights for summaries", async (t) => {
  const bodies = [];
  t.mock.method(globalThis, "fetch", async (url, { headers, body }) => {
    assert.equal(url, "https://api.anthropic.com/v1/messages");
    assert.equal(headers["x-api-key"], settings.anthropicKey);
    bodies.push(JSON.parse(body));
    const text = bodies.length === 1 ? JSON.stringify(trip) : "Quick take";
    return Response.json({ content: [{ type: "text", text }] });
  });
  const messages = [{ role: "user", content: "SLC to Austin" }];
  const parsed = await parseQuery({ ...settings, model: "claude-sonnet-5-5" }, messages);
  assert.deepEqual(parsed, trip);
  assert.deepEqual(bodies[0].messages, messages);
  assert.equal(bodies[0].output_config.format.type, "json_schema");
  assert.equal(bodies[0].model, "claude-sonnet-5-5");
  assert.equal(bodies[0].output_config.effort, "low");

  const flights = Array(10).fill({ price: 230, departure_token: "private-selection" });
  await summarizeResults(settings, trip, { flights });
  await summarizeExplore(settings, explore, {
    ...sampleWindow, probes: [{ dir: "out", date: sampleWindow.start, flights }],
  });
  const [booking, samples] = bodies.slice(1).map((b) => JSON.parse(b.messages[0].content));
  assert.equal(booking.options.length, 8);
  assert.equal(booking.options[0].price_usd, 230);
  assert.equal(samples.sampled_days[0].flights.length, 6);
  assert.equal(samples.sampled_days[0].flights[0].price_usd_one_way, 230);
  assert.doesNotMatch(JSON.stringify(bodies), /private-selection|mock-anthropic/);
});

test("empty filtered results retry once and returns reuse the successful search filters", async (t) => {
  const calls = mockFlights(t,
    { error: "Google Flights hasn't returned any results for this query." },
    { best_flights: [{ price: 240, departure_token: "choice" }], other_flights: [{ price: 225 }] },
    { best_flights: [{ price: 260 }] },
  );
  const outbound = await searchOutbound("mock", trip, ["DL"]);
  assert.equal(calls[0].include_airlines, "DL");
  assert.equal(calls[0].stops, "1");
  assert.equal(calls[1].include_airlines, undefined);
  assert.equal(outbound.usedAllAirlines, true);
  assert.equal(outbound.flights[0]._best, true);
  assert.equal(outbound.flights[1].price, 225);
  await searchReturns("mock", outbound.params, outbound.flights[0].departure_token);
  assert.deepEqual(calls[2], { ...calls[1], departure_token: "choice" });
  assert.equal(outbound.params.departure_token, undefined);
  assert.equal(outbound.params.api_key, undefined);
});

test("a provider error is never retried as an empty route", async (t) => {
  const calls = mockFlights(t, { error: "Invalid API key" });
  await assert.rejects(searchOutbound("mock", trip, ["AA"]), /Invalid API key/);
  assert.equal(calls.length, 1);
});

test("exploration samples each direction and broadens just the first date if all are empty", async (t) => {
  const calls = mockFlights(t, {}, {}, {}, { best_flights: [{ price: 400 }] });
  const result = await searchSamples("mock", explore, ["UA"], sampleWindow);
  assert.deepEqual(calls.map((p) => [p.departure_id, p.arrival_id, p.include_airlines]), [
    ["PHL", "ATH", "UA"], ["PHL", "ATH", "UA"], ["ATH", "PHL", "UA"], ["PHL", "ATH", undefined],
  ]);
  assert.ok(calls.every((p) => p.type === "2" && !p.return_date));
  assert.equal(calls[2].outbound_date, calls[1].outbound_date);
  assert.equal(calls[3].outbound_date, calls[0].outbound_date);
  assert.equal(result.allAirlinesProbe.flights[0].price, 400);
  assert.equal(result.probes[0].flights.length, 0);
});

test("round trips use the return total and a new outbound clears the old return", () => {
  const state = new SearchState();
  state.remember(state.messagesFor("Austin"), trip);
  state.showOutbound({ url: "outbound" });
  state.showReturns({ price: 240 }, { url: "return" });
  assert.equal(state.summary.complete, false);
  state.selectFlight({ price: 260 });
  assert.equal(state.summary.total, 260);
  assert.equal(state.bookingUrl, "return");
  state.showOutbound();
  assert.equal(state.bookingUrl, "outbound");
  state.showReturns({ price: 280 }, {});
  assert.equal(state.selectedReturn, null);
  assert.equal(state.summary.complete, false);
});

test("one-way samples add together and follow-ups start with a fresh selection", () => {
  const state = new SearchState();
  state.remember(state.messagesFor("Athens"), explore);
  state.selectSample({ price: 400 }, { dir: "out", date: sampleWindow.start });
  state.selectSample({ price: 460 }, { dir: "ret", date: sampleWindow.end });
  assert.equal(state.summary.total, 860);
  const next = new SearchState(state.history);
  assert.equal(next.messagesFor("One way").length, 3);
  next.remember(next.messagesFor("One way"), { ...trip, trip_type: "one_way" });
  assert.equal(next.summary.legs.length, 0);
  next.selectFlight({ price: 100 });
  assert.equal(next.summary.total, 100);
  assert.equal(next.summary.complete, true);
});

test("voice input sends audio, and disabling speech skips the playback request", async (t) => {
  const calls = t.mock.method(globalThis, "fetch", async (url, { body }) => {
    assert.equal(url, "https://api.openai.com/v1/audio/transcriptions");
    assert.equal(body.get("file").type, "audio/webm");
    return Response.json({ text: "Austin" });
  });
  const text = await transcribeAudio("mock", new Blob(["mock"], { type: "audio/webm" }));
  assert.equal(text, "Austin");
  await speak({ openaiKey: "mock", speakResults: false }, "Sample");
  assert.equal(calls.mock.callCount(), 1);
});
