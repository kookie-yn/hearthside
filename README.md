# Hearthside

A Christmas fireplace where every visitor hangs and decorates their own stocking, then leaves a text, photo, or voice note. Gifts always stay sealed until Christmas morning.

## Live link

Open `start-public.cmd`. It starts the local server and a Cloudflare Quick Tunnel, then prints a public `https://...trycloudflare.com` URL.

**Note:** Quick Tunnel URLs are temporary. Every restart gives a new URL and the link stops working while your computer is off or the script is closed. Create a hearth *after* starting the tunnel so shared links use the current URL.

For a permanent address, point a domain at a named Cloudflare Tunnel instead.

## Local only

```powershell
node server.js
```

Then visit `http://localhost:3000`.

## How it works

1. You create a hearth with a name. Gifts open automatically on Christmas morning. You get an owner link with a secret key.
2. Share the plain link. Each visitor customizes their own stocking first.
3. They add messages, photos, or recorded voice notes to their stocking.
4. Guests cannot read gifts until unlock; the owner can preview anytime.
5. Shared links get a personalized social preview image generated from `public/og-card.svg`.

## Files

- `server.js` — HTTP server, JSON storage, uploads, social previews
- `public/` — homepage, fireplace, styles, SVG art
- `data/hearths.json` — fireplaces and stockings
- `uploads/` — gift media
- `data/og/` — generated preview images (cached)
- `tools/cloudflared.exe` — tunnel binary used by `start-public.cmd`

No npm install or API keys are needed. Requires Node 18+.
