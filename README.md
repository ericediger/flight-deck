# Flight Deck

[![Watch the two-minute explainer video](media/explainer-poster.jpg)](https://ericediger.github.io/flight-deck/media/flight-deck-explainer.mp4)

**[▶ Watch the 2-minute explainer](https://ericediger.github.io/flight-deck/media/flight-deck-explainer.mp4)**

A Chrome side-panel extension for quick natural-language and **voice** flight lookups on **Delta, United, and American**. Type or speak a request — Claude parses it, SerpApi's Google Flights engine returns real fares, and a short conversational recommendation (spoken aloud if you like) sits on top.

Ask two kinds of questions:

- **Booking** — "SLC to Austin next Friday, back Sunday evening": pick an outbound, pick a return, and your selections pin to a trip summary. **Book This Trip** opens the same search on Google Flights.
- **Exploring** — "Are there daily nonstop flights from Philadelphia to Athens?": samples a few representative days and answers conversationally, with the sampled days behind a toggle.

If details are missing it asks one question and keeps the conversation context (typed or spoken). The ↺ button starts fresh.

## Install (unpacked extension)

1. [Download Flight Deck (ZIP)](https://github.com/ericediger/flight-deck/archive/refs/heads/main.zip) and unzip it. Keep the extracted folder in place while you use the extension.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted `flight-deck-main` folder containing `manifest.json`.
4. Open Flight Deck from the Chrome toolbar and click the gear (⚙) to enter your API keys.
   - **Anthropic API key** for Claude Opus 5.5 (default) or Claude Sonnet 5.5
   - **SerpApi key** (flight data; free plan is 250 searches/month)
5. Click **Save**. You can now type a flight search.

### Optional voice settings

- **Creator’s voice** — Enter an ElevenLabs API key with access to the creator’s voice. This selects **Creator (ElevenLabs)**. You can type a search and hear the answer without an OpenAI key.
- **Microphone and OpenAI voices** — Enter an OpenAI API key to speak your searches or choose an OpenAI voice. Chrome opens a permission tab the first time you use the mic. You can use the mic with either playback provider.

To hear follow-up questions and recommendations, check **Speak results aloud** and click **Save**. To read answers silently, uncheck it and save.

Flight Deck stores keys in `chrome.storage.local` and sends each key only to its provider. OpenAI transcribes microphone recordings. The selected voice provider receives the text to read aloud.

## Development

Clone the repository to get the development files. The ZIP contains only the extension and its license.

`dev/dev.html` runs the real UI against stubbed storage/mic and mocked API responses — serve the folder (`python3 -m http.server`) and open `/dev/dev.html`.
