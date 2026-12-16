// SerpApi is the source of fares for both dated searches and route samples.
async function serpApiSearch(apiKey, params) {
  const url = new URL("https://serpapi.com/search.json");
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== "") url.searchParams.set(k, v);
  }
  url.searchParams.set("api_key", apiKey);
  const res = await fetch(url.toString());
  const data = await res.json();
  if (data.error) throw new Error(`SerpApi: ${data.error}`);
  if (!res.ok) throw new Error(`SerpApi HTTP ${res.status}`);
  return {
    flights: combinedFlights(data),
    priceInsights: data.price_insights,
    url: data.search_metadata?.google_flights_url,
  };
}

function combinedFlights(data) {
  return [
    ...(data.best_flights || []).map((f) => ({ ...f, _best: true })),
    ...(data.other_flights || []),
  ];
}

// An empty route may warrant a broader search. Authentication, quota and
// network failures must still reach the caller without another request.
async function searchOrEmpty(apiKey, params) {
  try {
    return await serpApiSearch(apiKey, params);
  } catch (err) {
    if (/hasn't returned any results|no results/i.test(err.message)) return null;
    throw err;
  }
}

function airlineFilter(airlines) {
  return airlines.length > 0 && airlines.length < 3 ? airlines.join(",") : "DL,UA,AA";
}

function buildSearchParams(parsed, airlines) {
  const params = {
    engine: "google_flights",
    departure_id: parsed.origin,
    arrival_id: parsed.destination,
    outbound_date: parsed.outbound_date,
    currency: "USD",
    hl: "en",
    gl: "us",
    adults: parsed.adults || 1,
    travel_class: parsed.travel_class || 1,
    type: parsed.trip_type === "one_way" ? 2 : 1,
    stops: parsed.nonstop_only ? 1 : 0,
    deep_search: "true",
  };
  if (parsed.trip_type !== "one_way") params.return_date = parsed.return_date;
  params.include_airlines = airlineFilter(airlines);
  return params;
}

export async function searchOutbound(apiKey, parsed, airlines, onRetry) {
  const params = buildSearchParams(parsed, airlines);
  let result = await searchOrEmpty(apiKey, params);
  if (!result?.flights.length) {
    onRetry?.();
    delete params.include_airlines;
    result = await searchOrEmpty(apiKey, params);
  }
  if (!result?.flights.length) {
    throw new Error("Google Flights returned no results for this search. Try different dates, nearby airports, or a simpler route.");
  }
  // The departure token must travel with the exact filters that produced it.
  return { ...result, params, usedAllAirlines: !params.include_airlines };
}

export function searchReturns(apiKey, params, departureToken) {
  return serpApiSearch(apiKey, { ...params, departure_token: departureToken });
}

function parseISOLocal(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const toISO = (d) => d.toLocaleDateString("en-CA");

export function exploreSampleDates(parsed, today = new Date()) {
  let start = parsed.explore_window_start ? parseISOLocal(parsed.explore_window_start) : addDays(today, 14);
  let end = parsed.explore_window_end ? parseISOLocal(parsed.explore_window_end) : addDays(start, 10);
  if (start <= today) start = addDays(today, 2);
  if (end <= start) end = addDays(start, 7);
  const span = Math.round((end - start) / 864e5);
  const d1 = addDays(start, Math.floor(span * 0.3));
  const d2 = addDays(start, Math.floor(span * 0.8));
  return { start, end, dates: toISO(d1) === toISO(d2) ? [d1] : [d1, d2] };
}

function sampleParams(parsed, probe, filter) {
  const params = {
    engine: "google_flights",
    departure_id: probe.from,
    arrival_id: probe.to,
    outbound_date: toISO(probe.date),
    currency: "USD", hl: "en", gl: "us",
    adults: 1,
    travel_class: parsed.travel_class || 1,
    type: 2, // One-way samples, even if both directions were requested.
    stops: parsed.nonstop_only ? 1 : 0,
  };
  if (filter) params.include_airlines = filter;
  return params;
}

export async function searchSamples(apiKey, parsed, airlines, windowDates, { onProbe, onRetry } = {}) {
  const { dates, start, end } = windowDates;
  const filter = airlineFilter(airlines);
  const probes = dates.map((date) => ({
    dir: "out", from: parsed.origin, to: parsed.destination, date,
  }));
  if (parsed.check_both_directions) {
    probes.push({ dir: "ret", from: parsed.destination, to: parsed.origin, date: dates.at(-1) });
  }

  for (const probe of probes) {
    onProbe?.(probe);
    const result = await searchOrEmpty(apiKey, sampleParams(parsed, probe, filter));
    probe.flights = result?.flights || [];
    probe.url = result?.url;
  }

  // Limit the unfiltered retry to the first date, even for a two-way question.
  let allAirlinesProbe = null;
  if (probes.every((p) => !p.flights.length)) {
    onRetry?.();
    const result = await searchOrEmpty(apiKey, sampleParams(parsed, probes[0]));
    if (result) allAirlinesProbe = { ...probes[0], ...result };
  }

  const url = probes.find((p) => p.url)?.url || allAirlinesProbe?.url;
  return { start, end, probes, allAirlinesProbe, url };
}
