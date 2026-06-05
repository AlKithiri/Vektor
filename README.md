# BreachFeed - Global Cybersecurity Incident Tracker

BreachFeed is a dark, real-time cybersecurity dashboard for tracking public hacking incidents, data breaches, vulnerabilities, ransomware campaigns, and cyberattack activity worldwide.

The app fetches open RSS intelligence feeds in the browser through the free rss2json proxy, merges and deduplicates incidents, assigns severity based on incident keywords, detects mentioned countries, and plots mapped events on an animated 3D globe.

## Tech Stack

- React
- TypeScript
- Vite
- Tailwind CSS
- shadcn/ui-style local primitives
- lucide-react
- react-globe.gl
- Framer Motion

## Data Sources

- The Hacker News
- Bleeping Computer
- Krebs on Security
- CISA Alerts

RSS proxy format:

```text
https://api.rss2json.com/v1/api.json?rss_url=ENCODED_URL
```

No database or API key is required.

## Local Setup

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Preview the production build:

```bash
npm run preview
```

## Screenshots

Add screenshots here after deployment or local capture:

- `docs/screenshots/dashboard-desktop.png`
- `docs/screenshots/dashboard-mobile.png`

## Notes

If the rss2json proxy or an upstream feed is temporarily unavailable, BreachFeed displays a small fallback incident set so the dashboard remains usable during local development.
