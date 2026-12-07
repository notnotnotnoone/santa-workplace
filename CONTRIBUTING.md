# How to contribute (fast version)

> **Heads-up:** the desk is being rebuilt in 3D (`index.html?desk=3d`). Make apps work **full screen at any
> size** (use `ctx.onResize`). See [docs/desk-concept.md](docs/desk-concept.md) for the vibe.

Everything you need to go from an idea in the Google Meet to a merged app on `main`. Your AI agent does the
typing; you bring the taste and verify it with your own eyes.

---

## 1. The four words you need

| Word | What it actually is |
| --- | --- |
| **Repo** | This project's folder on GitHub. Everyone has a copy; GitHub's copy is the real one. |
| **`main`** | The official live version of the project. Always branch off it rather than editing it directly. |
| **Branch** | Your own parallel copy of `main` where you build one thing (`app/sleigh-sim`). Safe to experiment on. |
| **Pull request (PR)** | "Merge my branch into `main`." Gets a live preview link + automatic check, then Daniel merges it. |

That's the whole loop: **talk in the Meet → branch → build & test → PR → preview → merged to `main` → live.**
*(GitHub Issues are totally optional — use them only if you want written handoff notes.)*

## 2. One-time setup (10 minutes)

1. Make a GitHub account and accept the repo invite.
2. Install **Git** (git-scm.com), **Node.js 22** (nodejs.org), and the **GitHub CLI** (cli.github.com).
3. Sign in with `gh auth login` (GitHub.com → HTTPS → browser).
4. Clone and install:
   ```sh
   gh repo clone notnotnotnoone/santa-workplace
   cd santa-workplace
   npm install
   npx playwright install chromium
   ```
5. Double-click `index.html` — you should see the aurora.

> Stuck? Tell your agent: *"Set up git, Node 22 and `gh` on this machine, sign me in, clone
> `notnotnotnoone/santa-workplace`, and run `npm install` + `npx playwright install chromium`."*

## 3. Building an app (no paperwork)

1. **Align in the Meet (2 minutes):** pitch the idea, agree on the 5-second wow and vibe.
2. **Tell your agent to build it on a fresh branch:**
   > Read `AGENTS.md`. Switch to `main`, pull the latest, and create branch `app/<id>`. Add my slot line to
   > `core/manifest.js` and build the app in `apps/<id>/`. Then test it, run `npm run check -- --app <id>`
   > until it passes, and open a PR.
   >
   > (Only code changes need the check. Changing just words, prices or pictures? Skip it and look in the browser.)
3. **Check it like a judge:** double-click `index.html` (and try `index.html?desk=3d`) and click around yourself.
   Never take an agent's word that it looks good.
4. **Watch the PR preview:** every PR gets a live link (`.../pr-preview/pr-N/`) within a couple of minutes.
   Share it in the Meet, tweak anything that feels off by pushing to the same branch, and Daniel merges it.

## 4. Staying in sync

Before starting new work:

> Switch to `main`, pull the latest changes, then create my new branch from it.

If GitHub says **"This branch has conflicts"**, tell your agent:
*"Merge the latest `main` into my branch and resolve conflicts cleanly."*

## 5. The four habits that make this work

- **Think before you prompt.** Two minutes of clarity saves an hour of AI thrash.
- **Keep clean boundaries.** Put your app in `apps/<id>/`, use `ctx.*` so nothing leaks on close, keep
  `core/contract.js` add-only, and mention in your PR if you touched anything outside your app.
- **Keep it double-click offline.** No `import`/`export`, no `fetch`, no CDNs, no internet fonts.
- **Taste beats clutter.** Something should move and invite a click in the first 5 seconds. No emoji in the UI,
  no purple-gradient slop. Browse [resources/README.md](resources/README.md) whenever you want inspiration.

## 6. Compute Handoff (bad model taste, low usage, or brainstorm → build)

Don't waste 20 minutes screaming at a stubborn model with bad taste or waiting for AI limits to reset — pass it to Jeremy's Opus:

- **Handing off:** tell your agent *"Package a compute handoff for this."* It commits/pushes your branch and writes down **only the vibe, taste calls, and what felt wrong** (no technical babysitting — all heavy reasoning and design craft are left to the frontier model), tags it `handoff`, and gives you a 1-line link for the Meet.
- **Picking up:** paste *"Pick up handoff #N"* to your agent. It pulls the branch, makes its own frontier-level architecture & design calls, runs `npm run check`, pushes back to the same PR, and pings the Meet.

## 7. Cheat sheet

| I want to... | Tell your agent |
| --- | --- |
| Start a new app | "Pull `main`, branch `app/<id>`, add my slot to `core/manifest.js`, build in `apps/<id>/`" |
| Hand off to heavy compute | "Package a compute handoff for this" |
| Pick up someone's handoff | "Pick up handoff #N" |
| Check my app | `npm run check -- --app <id>` |
| See my PR's status | `gh pr status` |
| Fix PR comments | "Read the comments on my PR with `gh pr view --comments`, fix them, and push" |
| Panic | Stop. Don't delete anything. Drop your PR link in the Meet. |
