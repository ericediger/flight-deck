// Claude parses the conversation and summarizes a small subset of the results.
const toISO = (d) => d.toLocaleDateString("en-CA");

async function callClaude({ anthropicKey, model }, { system, messages, schema, maxTokens }) {
  const body = {
    model,
    max_tokens: maxTokens,
    system: [{ type: "text", text: system }],
    messages,
    output_config: { effort: "low" },
  };
  if (schema) body.output_config.format = { type: "json_schema", schema };

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": anthropicKey,
      "anthropic-version": "2023-06-01",
      "anthropic-dangerous-direct-browser-access": "true",
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Anthropic API error: ${data?.error?.message || res.status}`);
  }
  if (data.stop_reason === "refusal") {
    throw new Error("The model declined this request.");
  }
  const text = (data.content || []).find((b) => b.type === "text")?.text;
  if (!text) throw new Error("Empty response from Claude.");
  return text;
}

const PARSE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    intent: {
      type: "string",
      enum: ["book", "explore"],
      description: "book = a concrete trip search with dates. explore = a general question about a route (availability, nonstop service, schedules) with open/flexible dates.",
    },
    origin: { type: ["string", "null"], description: "IATA airport code of origin, or comma-separated codes for multi-airport cities (e.g. JFK,EWR,LGA). Never metro codes like NYC or LON." },
    destination: { type: ["string", "null"], description: "IATA airport code of destination, or comma-separated codes for multi-airport cities (e.g. LHR,LGW). Never metro codes." },
    outbound_date: { type: ["string", "null"], description: "book intent: departure date, YYYY-MM-DD. explore intent: null" },
    return_date: { type: ["string", "null"], description: "Return date YYYY-MM-DD, or null" },
    trip_type: { type: "string", enum: ["round_trip", "one_way"] },
    nonstop_only: { type: "boolean" },
    travel_class: { type: "integer", enum: [1, 2, 3, 4], description: "1 economy, 2 premium economy, 3 business, 4 first" },
    adults: { type: "integer", enum: [1, 2, 3, 4, 5, 6] },
    airlines: {
      type: ["array", "null"],
      items: { type: "string", enum: ["DL", "UA", "AA"] },
      description: "Only if the user explicitly named airlines; otherwise null",
    },
    explore_window_start: { type: ["string", "null"], description: "explore intent: start of the implied date window, YYYY-MM-DD ('next couple of weeks' -> today through +14 days; 'end of September' -> the last ~10 days of September). Null if no window implied." },
    explore_window_end: { type: ["string", "null"], description: "explore intent: end of the implied date window, YYYY-MM-DD. Null if none." },
    explore_question: { type: ["string", "null"], description: "explore intent: the user's actual question in one sentence, e.g. 'Are there daily nonstop flights in both directions between PHL and ATH?'. Null for book intent." },
    check_both_directions: { type: "boolean", description: "explore intent: true if the user asked about (or would clearly benefit from) return-direction service too" },
    clarification_needed: {
      type: ["string", "null"],
      description: "A short question for the user ONLY if truly required info is missing. book: origin, destination, or departure date. explore: origin or destination only — NEVER ask for dates on explore. Otherwise null.",
    },
  },
  required: [
    "intent", "origin", "destination", "outbound_date", "return_date", "trip_type",
    "nonstop_only", "travel_class", "adults", "airlines",
    "explore_window_start", "explore_window_end", "explore_question", "check_both_directions",
    "clarification_needed",
  ],
};

function parseSystemPrompt() {
  const now = new Date();
  const dayName = now.toLocaleDateString("en-US", { weekday: "long" });
  const dateStr = toISO(now);
  return [
    "You convert a natural-language flight request into structured search parameters.",
    `Today is ${dayName}, ${dateStr}.`,
    "Rules:",
    "- intent: 'explore' when the user asks a general question about a route — whether nonstop service exists, how often it runs, what's available — with open, flexible, or unstated dates ('at some point', 'dates are still open', 'just looking', 'general information'). 'book' when they describe a concrete trip to search.",
    "- Convert cities/airports to IATA AIRPORT codes. The search API does NOT accept metro/city codes (NYC, LON, WAS, CHI, TYO). For multi-airport cities, list the major airports comma-separated: New York -> JFK,EWR,LGA; London -> LHR,LGW; Paris -> CDG,ORY; Chicago -> ORD,MDW; Washington DC -> IAD,DCA; Tokyo -> HND,NRT; Milan -> MXP,LIN; Houston -> IAH,HOU. Otherwise use the single main airport code.",
    "- Resolve relative dates ('next Friday', 'tomorrow') to actual future dates. Never return a date in the past.",
    "- book intent: if a return trip is implied (a return day, 'back', 'round trip'), set trip_type to round_trip and fill return_date. If only one direction is mentioned, use one_way and return_date null.",
    "- explore intent: leave outbound_date/return_date null; instead fill explore_window_start/end from any implied timeframe ('next couple of weeks' -> today through +14 days; 'end of September' -> ~Sep 20-30), or null if none. Fill explore_question with the user's actual question. Set check_both_directions true when they ask about flights back too, or asked generally about 'flights between' the cities.",
    "- nonstop_only: true when the question is specifically about nonstop/direct flights, or the user requires nonstop. 'Nonstop if possible' on a book search is a preference, not a requirement: false.",
    "- Default: 1 adult, economy (travel_class 1).",
    "- Set airlines only when the user explicitly names carriers (Delta -> DL, United -> UA, American -> AA). Otherwise null.",
    "- clarification_needed: for book intent, ask only if origin, destination, or departure date is missing. For explore intent, ask only if origin or destination is missing — NEVER ask for dates on an explore question; open dates are the point.",
    "- This is an ongoing conversation: earlier turns may contain prior requests, your parses (as JSON), and clarifying questions. Interpret the latest message in that context — it may answer a question, refine the previous trip ('make it business class', 'what about the following week'), or follow up on an exploration ('okay, book the Sept 28 one'). Merge accordingly. If it is instead an unrelated new request, parse it fresh.",
  ].join("\n");
}

export async function parseQuery(settings, messages) {
  const text = await callClaude(settings, {
    system: parseSystemPrompt(),
    messages,
    schema: PARSE_SCHEMA,
    maxTokens: 2000,
  });
  return JSON.parse(text);
}

function flightDetails(f) {
  return {
    airlines: [...new Set((f.flights || []).map((l) => l.airline))],
    depart: f.flights?.[0]?.departure_airport?.time,
    arrive: f.flights?.at(-1)?.arrival_airport?.time,
    duration_min: f.total_duration,
    stops: (f.flights || []).length - 1,
  };
}

export async function summarizeResults(settings, parsed, { flights, priceInsights }) {
  const condensed = flights.slice(0, 8).map((f) => ({
    best: !!f._best,
    ...flightDetails(f),
    layovers: (f.layovers || []).map((l) => l.id),
    price_usd: f.price,
  }));
  const user = JSON.stringify({
    route: `${parsed.origin} -> ${parsed.destination}`,
    dates: { out: parsed.outbound_date, back: parsed.return_date },
    leg: parsed.trip_type === "one_way" ? "one-way" : "outbound leg of a round trip (prices shown are round-trip totals)",
    price_insights: priceInsights || null,
    options: condensed,
  });
  return callClaude(settings, {
    system:
      "You are a concise travel assistant. Given flight search results (JSON), reply with 2-3 plain sentences: the best pick and why, one notable alternative if relevant, and price context if price_insights is present. No preamble, no markdown, no lists.",
    messages: [{ role: "user", content: user }],
    schema: null,
    maxTokens: 1000,
  });
}

function condenseProbe(p) {
  return {
    direction: p.dir === "ret" ? "return" : "outbound",
    route: `${p.from} -> ${p.to}`,
    date: toISO(p.date),
    flights: (p.flights || []).slice(0, 6).map((f) => ({
      ...flightDetails(f),
      price_usd_one_way: f.price,
    })),
  };
}

export async function summarizeExplore(settings, parsed, { probes, allAirlinesProbe, start, end }) {
  const payload = {
    question: parsed.explore_question || "What does service look like on this route?",
    route: `${parsed.origin} <-> ${parsed.destination}`,
    window: { start: toISO(start), end: toISO(end) },
    carrier_filter: "results were filtered to Delta/United/American unless noted",
    sampled_days: probes.map(condenseProbe),
    all_airlines_sample: allAirlinesProbe ? condenseProbe(allAirlinesProbe) : null,
  };
  return callClaude(settings, {
    system: [
      "You are a concise travel assistant answering a general route question from live Google Flights samples (prices are one-way).",
      "Reply in 2-4 short, conversational sentences, leading with the direct answer to their question.",
      "Describe patterns, not schedules: 'flights leave in the evening', 'returns leave at several times through the day' — never list individual flight times or enumerate flights.",
      "Use at most two numbers: a round-trip price ballpark (roughly double the one-way samples when both directions were sampled) and, only if helpful, the flight duration. Skip airline-alliance or joint-venture trivia.",
      "Close with a brief clause (not a full sentence of methodology) noting fares vary with exact dates. If no nonstops were found on their carriers, say so plainly and note what the all-airlines sample shows.",
      "No preamble, no markdown, no lists.",
      "Example of the desired style: \"You've got good nonstop options between Philadelphia and London, with multiple flights each day on American and British Airways. Flights to London leave in the evening and arrive the next morning, while return flights leave London at several times throughout the day. Based on the dates checked, expect around $2,100–$2,200 round trip, though fares may vary depending on your exact travel dates.\"",
    ].join(" "),
    messages: [{ role: "user", content: JSON.stringify(payload) }],
    schema: null,
    maxTokens: 1000,
  });
}
