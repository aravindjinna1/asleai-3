# Quick Round AI

A small local experiment that controls a visible browser with Playwright and sends prompts to Gemini, ChatGPT, or Claude.

## Requirements
- Node.js 20.9 or newer
- Accounts that can access the AI services you want to use
- On Windows, Microsoft Edge or Google Chrome set as the default browser

## Run the desktop app
```bash
npm install
npm run dev
```

`npm run dev` starts the local server, waits for its health endpoint, and then opens the Electron desktop window. Closing the desktop app also stops the development server. On Windows, `start-app.bat` launches the same setup.

For browser-only development, run `npm run server` and open http://localhost:3000.

The app can use Gemini, ChatGPT, or Claude. The first selection opens the selected service in the default Edge or Chrome using the persistent AI Bridge profile. If Windows has no supported default-browser setting, the bridge uses Chrome.

On Windows, sign in to each service in the AI Bridge browser window when prompted; sign-ins are saved under `%LOCALAPPDATA%\AI-Bridge`. If that location is unavailable, profiles fall back to the ignored `data/AI-Bridge` folder. Set `AI_BRIDGE_PROFILE_ROOT` in `.env` to choose another writable profile location. Your regular browser profile remains separate. If Claude displays a security verification challenge, complete it manually in the AI Bridge browser and retry; the bridge does not bypass verification. Gemini, ChatGPT, and Claude may change their page structure or automation policies, so browser selectors may need updates.

To explicitly use Edge instead, set `AI_BRIDGE_BROWSER=msedge` before starting the bridge. Use `AI_BRIDGE_BROWSER=chrome` to explicitly select Chrome.
On non-Windows systems, install Playwright's Chromium browser with `npx playwright install chromium`.

## Project Structure
- `app/` — Next.js App Router entry routes (`layout.tsx`, `/`, `/auth`, `/workspace`, `/profile`, `/contact`, `/admin`)
- `client/` — Frontend UI components (`components/`), browser hooks/utilities (`lib/`), and global styles (`styles/globals.css`)
- `server/` — Backend Express API (`app.ts`, `index.ts`), `routes/`, `controllers/`, `services/`, `db/`, `middleware/`, `ws/`, `config/`, and `utils/`
- `shared/` — Shared TypeScript types, Zod schemas, pricing, timer, opacity, and interview helper logic used by both client and server
- `electron/` — Desktop Electron wrapper (`main.js`, `preload.js`, `electron-shortcuts.js`, `electron-opacity-policy.js`, `ocr-service.js`)
- `scripts/` — Dev launcher (`dev-runner.js`) and desktop batch scripts
- `public/` — Static assets and AudioWorklet scripts
- `tests/` — Vitest unit and API integration tests
- `server.ts` — Root server entrypoint delegating to `server/index.ts` (builds to `dist/server.js`)

## Notes
- Browser automation selectors live in `server/services/ai-providers.service.ts` and may require updates if provider DOM structures change.
- Keep the browser visible. Do not store or share browser profiles/cookies.
- Use only in ways permitted by provider terms and policies. Do not bypass CAPTCHA, login controls, or anti-bot protections.
