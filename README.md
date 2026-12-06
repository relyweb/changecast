# changecast

Hosted changelog + What's-new widget, auto-fed by GitHub releases — open-source Beamer/Headway alternative

**Open source (AGPL-3.0), self-host free forever — or use the hosted version.** Replaces: Beamer ($49+/mo), Headway, LaunchNotes.

## Self-host in 3 minutes (Cloudflare free tier, $0)
```bash
npm i -g wrangler && wrangler login
wrangler d1 create changecast            # paste the database_id into wrangler.toml
wrangler d1 execute changecast --remote --file schema.sql
wrangler secret put WEBHOOK_SECRET
wrangler deploy
```
Then: `curl -X POST https://<your-worker>/api/projects -H 'content-type: application/json' -d '{"email":"you@example.com"}'`
— the response has your embed snippet / links and a private admin key.

## Hosted pricing
Free tier with a small "Powered by" badge and a monthly cap. $12/mo Pro (unlimited entries, no badge), $29/mo Team.
Payments via Polar.sh: point a Polar webhook at `/webhook?secret=WEBHOOK_SECRET` and the plan flips to `pro` automatically for the matching email.

## Stack
One file (`worker.js`), Cloudflare Workers + D1. No build step, no dependencies.

## License
AGPL-3.0. Built by [Relyweb](https://github.com/relyweb).
