# Flight Deck

Search for flights by typing or speaking in a Chrome side panel. Flight Deck starts with Delta, United, and American, shows fares from Google Flights via SerpApi, and uses Claude to recommend an option.

**[Read the architecture guide](docs/architecture.md)** · **[Watch the 2-minute explainer](https://ericediger.github.io/flight-deck/media/flight-deck-explainer.mp4)**

[![Watch the two-minute explainer video](media/explainer-poster.jpg)](https://ericediger.github.io/flight-deck/media/flight-deck-explainer.mp4)

## Try a search

- **“SLC to Austin next Friday, back Sunday evening.”** Pick an outbound and a return to see the total. **Book This Trip** opens Google Flights, where you can confirm the itinerary and fare.
- **“Are there daily nonstop flights from Philadelphia to Athens?”** Flight Deck checks a few dates and summarizes what it finds. Expand **Days checked** to see the samples.

If details are missing, answer the follow-up by typing or speaking. Use ↺ to start a fresh conversation.

## Install (unpacked extension)

1. [Download Flight Deck (ZIP)](https://github.com/ericediger/flight-deck/archive/refs/heads/main.zip) and unzip it. Keep the extracted folder in place while you use the extension.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted `flight-deck-main` folder containing `manifest.json`.
4. Open Flight Deck from the Chrome toolbar and click the gear (⚙) to enter your API keys.
   - **Anthropic API key** for Claude Opus 5.5 (default) or Claude Sonnet 5.5
   - **SerpApi key** for Google Flights data
5. Click **Save**. You can now type a flight search.

### Optional voice settings

- **Creator’s voice** — Enter an ElevenLabs API key with access to the creator’s voice. This selects **Creator (ElevenLabs)**. You can type a search and hear the answer without an OpenAI key.
- **Microphone and OpenAI voices** — Enter an OpenAI API key to speak your searches or choose an OpenAI voice. Chrome opens a permission tab the first time you use the mic. You can use the mic with either playback provider.

To hear follow-up questions and recommendations, check **Speak results aloud** and click **Save**. To read answers silently, uncheck it and save.

Flight Deck stores keys in `chrome.storage.local` and sends each key only to its provider. OpenAI transcribes microphone recordings. The selected voice provider receives the text to read aloud.

## Preview without API keys

Clone the repository for the source, documentation and tests. The download ZIP contains only the extension and its license.

Run `python3 -m http.server --bind 127.0.0.1` from the repository root and open [the dev page](http://127.0.0.1:8000/dev/dev.html). It loads the real panel with simulated storage, microphone and API responses. Try the Austin example above to step through a round trip.

To run the [module tests](dev/sidepanel.test.mjs) with Node.js, use `node --test dev/*.test.mjs`. They use built-in Node tools and simulated responses, so you can run them without Chrome or API keys.
