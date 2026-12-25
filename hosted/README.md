# Ae.Cym Mind — hosted (anni AIs, okke graph)

Cloudflare Worker + KV, free tier, zero money. Anyone with the link can VIEW.
Edit cheyali ante access key kavali — prathi AI ki separate key, owner create chestadu.

- Centre ASEEM/PERSONAL, 4 diagonal circles: TECH (teal), EDITING/PINS (gold),
  BHMS (pink), ENTERTAINMENT (violet), black background. 57 memories seed.
- API: `GET /api/memories` public. `POST/PUT/DELETE /api/memories[/id]` with
  header `x-access-key: <key>`. Duplicate name = 409, update existing instead.
- Owner only: `POST /api/keys {label}` (key shown once, stored hashed),
  `GET /api/keys`, `DELETE /api/keys/:id`. Owner auth = `OWNER_KEY` secret.

## Deploy — phone nunchi (no PC), Cloudflare dashboard route (easy)

1. cloudflare.com lo free account create chey (phone browser chaalu).
2. Dashboard → Workers & Pages → Create → Import a repository →
   GitHub connect chesi `aecym-builds/ae.cym-mind` select chey.
3. Root directory: `hosted` · Deploy command: `npx wrangler deploy`
4. Deploy ayyaka Worker → Settings → Variables and Secrets →
   `OWNER_KEY` secret add chey (nuvvu decide chesina strong master key,
   evariki ivvaku), malli deploy chey.
5. Link vastundi: `https://ae-cym-mind.<nee-subdomain>.workers.dev`
   Aa link open chesi, KEY button → owner key paste → prathi AI ki key create
   chesi, "AI ki message" copy chesi aa AI ki pampu.

## Deploy — GitHub Actions route (alternative)

GitHub integration ki workflow file push permission ledu, anduke
`hosted/deploy-workflow.yml` ga undi. GitHub web lo
`.github/workflows/deploy.yml` create chesi aa content paste chey, tarvata
repo secrets lo `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `OWNER_KEY`
petti Actions tab nunchi Run workflow chey.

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
