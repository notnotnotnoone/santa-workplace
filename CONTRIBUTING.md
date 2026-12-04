# GitHub crash course: how to contribute

Everything you need to go from zero to a merged app. Your AI agent does the typing; you need to
understand the loop well enough to point it in the right direction.

---

## 1. The five words you need

| Word | What it actually is |
| --- | --- |
| **Repo** | This project's folder, stored on GitHub. Everyone has a copy; GitHub's copy is the real one. |
| **`main`** | The official version of the project. What's on `main` is what's live on the website. Nobody edits it directly. |
| **Branch** | Your own parallel copy of `main` where you build one thing (`app/sleigh-sim`). You can't break anyone else's work on a branch. |
| **Issue** | A to-do card on GitHub: an app idea, a bug, or a fully specced task. Each has a number (`#12`). |
| **Pull request (PR)** | "Please merge my branch into `main`." The Architect reviews it, then merges it or asks for changes. |

That's the whole system: **issue → branch → pull request → review → merged to `main` → live.**

## 2. One-time setup (10 minutes)

1. Make a GitHub account at github.com and send your username to the Architect. You'll get an invite;
   accept it from the email or from github.com/notifications.
2. Install **Git** (git-scm.com), **Node.js 22** (nodejs.org), and the **GitHub CLI** (cli.github.com).
3. Sign in: open a terminal and run `gh auth login`, then choose GitHub.com → HTTPS → log in with a browser.
4. Get the project:
   ```sh
   gh repo clone notnotnotnoone/santa-workplace
   cd santa-workplace
   npm install
   npx playwright install chromium
   ```
5. Open `index.html` by double-clicking it. You should see the aurora.

> Stuck? Paste this to your agent: *"Set up git, Node 22 and the GitHub CLI on this machine, sign me in
> with `gh auth login`, clone notnotnotnoone/santa-workplace, and run `npm install` and
> `npx playwright install chromium` inside it."*

## 3. Suggesting an app or feature (anyone can do this)

Go to **Issues → New issue → App idea**, fill it in, and submit. Good ideas answer: *what's the five-second
wow?* and *how does it connect to the other apps?* The Architect picks ideas, turns them into a full
**App spec** issue, registers a slot for it, and assigns someone.

You can also comment on and 👍 other people's ideas.

## 4. Building an assigned app (the loop)

When an **App spec** issue is assigned to you, open your agent **inside the project folder** and paste:

> Read AGENTS.md and constitution.md. Then work GitHub issue #**N**: run `gh issue view N`, create the branch
> `app/<id>` from an up-to-date main, build the app only inside `apps/<id>/`, open `index.html` and test it
> like a judge would, run `npm run check -- --app <id>` until it passes, then open a pull request whose
> description says `Closes #N`.

Then:

1. **Your PR gets a live preview link** posted on it within a couple of minutes (`.../pr-preview/pr-N/`).
   Open it on your laptop and your phone and play with it.
2. **The check runs automatically.** A red ✗ means something broke: click *Details*, or just tell
   your agent *"the check failed on my PR, fix it"*.
3. **The Architect reviews.** Either it's merged (🎉 it's live), or you get comments. Tell your agent:
   > Read the review comments on my PR with `gh pr view --comments` and fix every one, then push.
4. Repeat 3 until it merges. Pushing to the same branch updates the same PR. Never open a second one.

## 5. Staying in sync

Other people's apps land on `main` all the time. Before starting new work:

> Switch to main, pull the latest changes, then create my new branch from it.

If your PR says **"This branch has conflicts"**, you probably edited a file outside your app folder.
Tell your agent: *"Merge the latest main into my branch and resolve conflicts, keeping only changes
inside apps/<id>/."*

## 6. The rules that get PRs rejected instantly

- Touching anything outside `apps/<id>/` (core, manifest, other apps, `index.html`).
- Raw colours or unscoped CSS. Use the variables in `core/tokens.css`.
- `import`, `fetch`, CDNs, anything needing internet. It must run from a double-clicked file.
- Leaving listeners or loops running after the window closes (use `ctx.*`).
- Generic "AI slop": stock card grids, emoji, purple gradients, red/green Christmas clichés.
- It doesn't feel like it could win the competition on its own.

## 7. Needing something from the core

Your app needs a shared value or event that doesn't exist yet (say, `audio.level` so the aurora pulses
to your music)? **Don't edit `core/`.** Open **Issues → New issue → Contract request**, or say it in your
PR. The Architect adds it on `main`, and you pull it in.

## 8. Cheat sheet

| I want to... | Tell your agent |
| --- | --- |
| See open tasks | `gh issue list` |
| Read a task | `gh issue view N` |
| See my PR's status | `gh pr status` |
| Read review comments | `gh pr view --comments` |
| Re-run the check | `npm run check -- --app <id>` |
| Start fresh from main | "switch to main, pull, make a new branch app/<id>" |
| Panic | Stop. Don't delete anything. Message the Architect with your PR link. |
