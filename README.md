# MANDY

A clean, static, frontend-only AI chatbot powered by the **Google Gemini REST API** (`generateContent`) using pure **HTML, CSS, and Vanilla JavaScript** — zero backend, zero build step, and ready for **GitHub Pages**.

## Project Structure

```text
├── index.html       # Main entry point
├── styles.css       # Professional dark & light slate UI
├── app.js           # UI controller, chat history, actions & settings
├── gemini.js        # Direct Gemini REST API fetch() client
├── api-config.js    # Manual API key & default model configuration
├── markdown.js      # XSS-safe Markdown & syntax highlighting
├── orb.js           # Subtle welcome emblem canvas glow
├── storage.js       # localStorage persistence & export helpers
├── README.md
└── .gitignore
```

## Quick Start

1. **Open locally**: Double-click `index.html` in any modern browser (or serve with VS Code Live Server).
2. **Add your Gemini API key** (choose either option):
   - **Recommended for GitHub Pages**: Click **Settings** in the bottom-left sidebar and paste your key from [Google AI Studio](https://aistudio.google.com/apikey). It is saved locally in your browser's `localStorage` and never committed to git.
   - **Manual config (local/private)**: Open `api-config.js` and set `GEMINI_API_KEY: 'your_key_here'`.

## Deploying to GitHub Pages

1. Ensure `api-config.js` does **not** contain a private API key before pushing to a public repository.
2. Push this repository to GitHub.
3. Go to **Settings → Pages**, select your branch (`main` / `root`), and save. All asset paths are relative (`./`), so MANDY works from any GitHub Pages subdirectory.
