# Ae.Cym Mind — hosted (anni AIs, okke graph)

Cloudflare Worker + KV, free tier, zero money. Anyone with the link can VIEW.
Edit cheyali ante access key kavali — prathi AI ki separate key, owner create chestadu.

- Centre ASEEM/PERSONAL, 4 diagonal circles: TECH (teal), EDITING/PINS (gold),
  BHMS (pink), ENTERTAINMENT (violet), black background. 57 memories seed.
- API: `GET /api/memories` public. `POST/PUT/DELETE /api/memories[/id]` with
  header `x-access-key: <key>`. Duplicate name = 409, update existing instead.
- Owner only: `POST /api/keys {label}` (key shown once, stored hashed),
  `GET /api/keys`, `DELETE /api/keys/:id`. Owner auth = `OWNER_KEY` secret.

## Deploy — phone nunchi (no PC), GitHub Actions route

1. cloudflare.com lo free account create chey (phone browser chaalu).
2. Cloudflare dashboard → My Profile → API Tokens → Create Token →
   "Edit Cloudflare Workers" template → token copy chey.
   Account ID kuda dashboard right side lo untundi, copy chey.
3. GitHub repo `aecym-builds/ae.cym-mind` → Settings → Secrets and variables →
   Actions → New repository secret, ee moodu petu:
   - `CLOUDFLARE_API_TOKEN` = aa token
   - `CLOUDFLARE_ACCOUNT_ID` = account id
   - `OWNER_KEY` = nuvvu decide chesina strong master key (evariki ivvaku)
4. Repo → Actions tab → "Deploy Ae.Cym Mind" → Run workflow.
5. Ayipoyaka link vastundi: `https://ae-cym-mind.<nee-subdomain>.workers.dev`
   Aa link open chesi, KEY button → owner key paste → prathi AI ki key create
   chesi, "AI ki message" copy chesi aa AI ki pampu.

## Deploy — PC unte (wrangler)

```sh
cd hosted
npm install
npx wrangler login
npx wrangler kv namespace create MIND   # id ni wrangler.toml lo petu
npx wrangler secret put OWNER_KEY
npx wrangler deploy
```

Secrets repo lo eppudu petaku. Keys hashed ga KV lo untayi, plaintext okkasari matrame.
