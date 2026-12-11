# NEXORA AI — Full-stack starter

Created by Suhail Magray.

## Included
- Responsive multi-workspace dashboard
- Gemini-powered AI Assistant endpoint
- Gemini-powered video script/storyboard planner (not video rendering)
- Gemini-powered app and website starter-code generation
- Server-side API key handling
- Basic security headers and rate limiting

## Run locally
1. Install Node.js 20 or newer.
2. Copy `.env.example` to `.env`.
3. Add your Gemini API key to `.env` as `GEMINI_API_KEY`.
4. Run `npm install`.
5. Run `npm start`.
6. Open `http://localhost:3000`.

## Google AI Studio Build Mode
Import this project into a full-stack environment. Keep `GEMINI_API_KEY` in the server-side Secrets panel. Never put the key in `public/index.html` or commit `.env`.

## Important
- Gemini free-tier availability and rate limits depend on model, account, and region. Check current pricing/limits before use.
- `gemini-3.8-flash` is configurable via `GEMINI_MODEL`; if unavailable or overloaded for your account, set another model that is enabled in AI Studio.
- Video Studio generates a production plan only. Real text-to-video/image-to-video rendering needs a separate provider and may have costs/limits.
- App Builder generates starter code and instructions; APK compilation and deployment are separate steps.
- This starter has no user accounts or cloud database yet.
