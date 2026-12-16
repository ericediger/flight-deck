# How Flight Deck works

Flight Deck is a Manifest V3 Chrome extension. **The side panel runs the search.** It calls the APIs directly, keeps the current trip in memory and displays the results. The extension needs only [manifest.json](../manifest.json) and the files in `src/`. It runs without a build step or a Flight Deck server.

```text
Chrome toolbar → Side panel
                    │
                    ├── Anthropic (Claude)   Parse requests and summarize results
                    ├── SerpApi              Look up fares and schedules
                    ├── OpenAI (optional)    Transcribe speech and read answers aloud
                    ├── ElevenLabs (optional) Read answers in the creator’s voice
                    │
                    └─→ Google Flights       Open the search in a new tab
```

## Follow a lookup

For “SLC to Austin next Friday, back Sunday evening,” follow `runSearch()` in [src/sidepanel.js](../src/sidepanel.js). It coordinates the lookup and hands each step to a separate module.

1. **Typed and spoken requests use the same search.** For voice input, the panel sends a recorded clip to OpenAI and puts the transcript in the text box.
2. **Claude interprets the request.** `parseQuery()` sends the text, recent conversation and current date to Claude. The reply follows `PARSE_SCHEMA`, which specifies airports, dates, filters and an intent (`book` or `explore`). If details are missing, the panel asks a question and waits for a reply.
3. **SerpApi supplies the flights.** The panel builds a Google Flights query using the parsed trip and selected airlines. For Austin it requests round-trip fares and displays outbound options first.
4. **Claude recommends a flight.** The panel sends Claude a condensed list of options and any price insights. With spoken results enabled, the panel sends the answer to OpenAI or ElevenLabs. For the creator’s voice, it spells out fares, times and flight numbers in the spoken copy only. The flight cards remain available if either step fails.

Selecting an outbound sends its `departure_token` back to SerpApi for compatible returns. After you pick a return, **Book This Trip** opens the Google Flights search URL from SerpApi, or the Google Flights home page if the URL is missing. Selections stay in the panel. The traveler confirms the itinerary and completes any purchase outside Flight Deck.

## Two ways to search

| Behavior | Plan a trip (`book`) | Explore a route (`explore`) |
| --- | --- | --- |
| Question | Which flight should I take on these dates? | How often does this route have nonstops? |
| Searches | One dated search. A round trip adds a return lookup when you pick an outbound. | One or two outbound dates and, if requested, one date in the reverse direction. Each search is one way. |
| No matches on selected airlines | Retry the outbound search once across all airlines. | If every sample is empty, repeat the first sample across all airlines. |
| Price | For round trips, the selected return shows the full fare for both legs. | The total adds the selected one-way fares. |

Expand **Days checked** to inspect the samples. A nonstop on every sampled date suggests daily service, but other days can differ.

## What the panel remembers

- **Saved settings** in `chrome.storage.local` include API keys, the Claude model, voice and playback preference. The panel sends each key to its corresponding service.
- **Conversation history** stays in panel memory along with results and selections. Each search starts with a fresh itinerary and carries over up to 16 messages, counting both requests and structured replies. **Start over** (↺) clears the conversation and trip while preserving saved settings.

## How the modules fit together

Chrome loads [sidepanel.html](../src/sidepanel.html) with its [stylesheet](../src/sidepanel.css) and a single JavaScript entry point, [sidepanel.js](../src/sidepanel.js). The entry point connects user actions to five native modules. Each module can do its work without importing the entry point.

| Module | Responsibility |
| --- | --- |
| [claude.js](../src/claude.js) | Turns the conversation into a structured request. Sends a condensed set of fares to Claude for a recommendation or route assessment. |
| [flights.js](../src/flights.js) | Builds SerpApi queries, picks sample dates, handles airline fallback and looks up returns with the original search parameters. |
| [voice.js](../src/voice.js) | Requests microphone access, records audio, sends clips to OpenAI for transcription and plays speech from OpenAI or ElevenLabs. |
| [state.js](../src/state.js) | Reads and saves preferences. `SearchState` tracks conversation history, flight selections, the booking URL and fare totals. |
| [ui.js](../src/ui.js) | Binds panel controls to actions and displays settings, search progress, cards and the trip summary. |

To trace a round trip, follow `runBooking()` → `searchOutbound()`, then `loadReturnFlights()` → `searchReturns()` after a selection. For a route question, follow `runExplore()` → `searchSamples()`. Both paths display results before waiting for Claude’s summary.

## Supporting files

- The [service worker](../src/background.js) sets the toolbar button to open the panel. When microphone access is needed, [permission.html](../src/permission.html) opens in a full tab. [permission.js](../src/permission.js) requests access and immediately stops the stream. Recording happens back in the panel.
- The [dev page](../dev/dev.html) installs mocks, loads the panel markup and imports the same entry point. The published explainer and its poster live in `media/`.
- The [module tests](../dev/sidepanel.test.mjs) use simulated provider responses. The [speech tests](../dev/speech.test.mjs) check the spoken form of prices, times and flight numbers. See the [README](../README.md#preview-without-api-keys) for test and preview commands.
- [.gitattributes](../.gitattributes) limits the download ZIP to the manifest, `src/` and license. The guide, developer tools and `docs/coordination/` task records are available in the repository.
