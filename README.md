# BimaVani

Vernacular voice-and-document health insurance advisor powered by Sarvam AI. Compare Indian health plans and decode policy fine print in your own language.

BimaVani runs locally for one user. Attach policies, ask questions in text or by voice, and open numbered passages to verify an answer.

## Run from GitHub

Install Python 3.12 and Node.js 24 with npm. Clone the repository or extract the source archive. This checkout includes the application source. The policy catalog, personal documents and credentials are excluded. To start with your own documents, use **Attach**. The policy library stays empty until you add a catalog.

### Windows

1. Double-click **start.bat** in the project folder. The first launch installs the Python and npm dependencies and builds the interface. Keep the console open.
2. Enter your Sarvam API key at the hidden prompt or press Enter for local keyword search. The browser opens at http://127.0.0.1:8000. Stop the server with Ctrl+C.

### macOS and Linux

Run these commands from the repository root.

```sh
python3 -m venv .venv
. .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm run build
python server.py --open
```

Use `python server.py --local` to force offline search. The prompt keeps the API key in the server process only. Alternatively, copy `.env.example` to `.env` locally and set `SARVAM_API_KEY`. Keep that file private.

### Try a conversation

Attach two policy wordings, click **Compare plans** and send. Open a numbered result to read the excerpt. Select Telugu, Hindi or another language in the header. The microphone dictates into the composer. The waveform starts voice chat. Grant microphone access when prompted. Pause after each question or press **Finish turn**. End voice to return to the written thread.

## What happens to the data

- Catalog: 60 public sample PDFs from five insurers, 2,043 pages, from the project's 25 December 2026 collection. If you have the private build, copy its `data/catalog.json.gz` into the same path in this checkout and restart the server. PDFs remain in the original collection. Links open the insurer's website. Matching policy versions and coverage require the issued schedule and any endorsements.
- Documents: up to four at a time per chat, 25 MB each, 400 PDF pages and 2 million extracted characters per file. Use searchable PDF, DOCX or UTF-8 TXT. Legacy DOC needs Antiword on PATH. English scan recognition uses Tesseract if installed, on up to ten low-text pages per PDF. The app flags low-text pages. Check tables, scans and footnotes in the original. Word and text excerpts have no reliable PDF page number.
- Uploaded text is kept in RAM on the local server for up to an hour of inactivity, with cleanup every minute. File handling may use temporary disk space during parsing. Removing a document or deleting a conversation releases its server copy. Already displayed excerpts stay in that chat until it is deleted or refreshed. Chats live in the current tab only. Use a separate chat when changing subjects.
- Local search runs without Sarvam. It matches terms in the document language. With AI on, relevant text, filenames, recent conversation, questions and audio for requested voice actions go to Sarvam. Redact identifying information. Avoid real customer information in hackathon demos. Access may incur API charges. Turn on **Privacy & data → Local search only** to disable calls.
- The model can make mistakes. Citations are validated against retrieved passage IDs, not independently fact-checked. Treat the app as a reading aid. Check every condition with the document or the insurer before acting. This build has no accounts, public-hosting security controls or persistent customer storage. Do not expose it on a public network.

## Developer notes

FastAPI serves the exported frontend and same-origin API. The server binds to loopback, with one worker so uploads stay in the same memory store. Search ranks overlapping passages per policy and resolves multilingual or follow-up terms with Sarvam when enabled. The voice loop uses the browser MediaRecorder and automatic pause detection. It records turns up to 27 seconds and reads up to 2,500 characters per reply. The interface controls are in English. Responses and speech support English, Telugu, Hindi, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi and Odia.

- Rebuild the frontend with Node 24, npm ci and npm run build. Restart the Python server. npm run dev builds and serves locally.
- To regenerate the private catalog run python documents.py "../BimaVani - Health Insurance Documents" with the original manifest and PDF directory. The script verifies SHA-256 and page counts. The catalog and build outputs are ignored by Git. Source-only checkouts can still work with uploads after building.
- Run python -m unittest -v for local API tests. Run npm test for browser-side attachment validation. To verify the three paid endpoints with a fictional policy and generated speech, run .venv\Scripts\python.exe check_sarvam.py on Windows. This optional check uses a small amount of API credit. No user documents are sent.
- Sarvam docs: https://docs.sarvam.ai/api-reference/chat/chat-completions-v1 , https://docs.sarvam.ai/api-reference/speech-to-text/transcribe and https://docs.sarvam.ai/api-reference/text-to-speech/convert .
