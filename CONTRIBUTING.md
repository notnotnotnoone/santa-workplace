# GitHub crash course: how to contribute

> **Heads-up: the desk is being rebuilt as a 3D scene (not built yet).** Read [docs/desk-concept.md](docs/desk-concept.md).
> Interim rule: **Apps go ahead, but must work full screen at any size** (no reliance on the window frame or the
> manifest `size`). **Toys and Gadgets can be pitched, not built.** This notice is temporary. The **App design rules** in that doc are in effect now.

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
| **Pull request (PR)** | "Please merge my branch into `main`." Daniel reviews it, then merges it or asks for changes. |

That's the whole system: **issue → branch → pull request → review → merged to `main` → live.**

## 2. One-time setup (10 minutes)

1. Make a GitHub account at github.com and send your username to Daniel. You'll get an invite;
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
6. **Install skill packs:** See [resources/README.md](resources/README.md#skill-packs-github-install-links) to install the recommended agent skills (**Superpowers is required**: it drives your specs and plans inside GitHub issues).

> Stuck? Paste this to your agent: *"Set up git, Node 22 and the GitHub CLI on this machine, sign me in
> with `gh auth login`, clone notnotnotnoone/santa-workplace, and run `npm install` and
> `npx playwright install chromium` inside it."*

## 3. The life of an app: five stages

Every app is **one GitHub issue** from pitch to merge. A label on it (`stage:idea`, `stage:brief`...) shows where
it is.

| # | Stage | Who | What happens |
| --- | --- | --- | --- |
| 1 | **Idea** | you | **Issues → New issue → App idea.** 3-5 paragraphs: what it is, the five-second wow, how it feels, how it connects to the desk. No code, no file structure. |
| 2 | **Brief** | Daniel | Replies on your issue with a **brief**: direction, look and feel, connections, scope. It is not a spec. |
| 3 | **Spec** | you | You and your agent write the **spec** as a comment (with `superpowers:brainstorming`), from the brief ([template](docs/templates/spec.md)), listing **handpicked elements** from [resources/README.md](resources/README.md) and **exactly where each goes** (see [resources/design-for-humans.md](resources/design-for-humans.md)). Label it `stage:spec`. Daniel approves it (`stage:approved`) or sends it back (`stage:changes`). |
| 4 | **Build** | you | Only after approval. Slot PR, then the app PR (below). |
| 5 | **Final pass** | Daniel | Design sync and polish (may take your branch over), then merge. |

**Words:** **Brief** = Daniel's direction comment. **Spec** = the builder's design comment. **Plan** = the agent's private step-by-step build list (superpowers). Your agent writes the plan privately before coding; you don't post it.

Paste this to your agent for stage 3:

> Read AGENTS.md and constitution.md. Then run `gh issue view N --comments` for issue #**N**, read the
> Daniel's brief, and write the spec using docs/templates/spec.md. Post it as a comment with
> `gh issue comment N`, then add the label `stage:spec`.

If the spec comes back with `stage:changes`, tell your agent: *"Read the new comments on issue #N and
revise the spec."*

You can always comment on and 👍 other people's ideas.

## 4. Building an approved app

Once the spec is `stage:approved`, open your agent **inside the project folder** and paste:

> Read AGENTS.md and constitution.md. Then work GitHub issue #**N**: run `gh issue view N --comments`.
> First open a small **slot PR** (branch `slot/<id>`) that adds my slot line to `core/manifest.js`, plus any
> contract additions and vendor libraries the spec lists. Once that is merged, create `app/<id>` from an
> up-to-date main, build the app only inside `apps/<id>/`, open `index.html` and test it like a judge would,
> run `npm run check -- --app <id>` until it passes, then open a pull request whose description says `Closes #N`.

Then, for each PR:

1. **Your PR gets a live preview link** posted on it within a couple of minutes (`.../pr-preview/pr-N/`).
   Open it on your laptop and your phone and play with it.
2. **The check runs automatically.** A red ✗ means something broke: click *Details*, or just tell
   your agent *"the check failed on my PR, fix it"*.
3. **Daniel reviews.** Either it's merged (🎉 it's live), or you get comments. Tell your agent:
   > Read the review comments on my PR with `gh pr view --comments` and fix every one, then push.
4. Repeat 3 until it merges. Pushing to the same branch updates the same PR. Never open a second one.

Daniel does the final design pass after your app PR is in good shape, and may push to your branch.

## 5. Staying in sync

Other people's apps land on `main` all the time. Before starting new work:

> Switch to main, pull the latest changes, then create my new branch from it.

If your PR says **"This branch has conflicts"**, you probably edited a file outside your app folder.
Tell your agent: *"Merge the latest main into my branch and resolve conflicts, keeping only changes
inside apps/<id>/."*

## 6. The things most likely to get a PR sent back

Tip: your agent will offer to install three recommended design skills (look, motion, game feel). See "Design skills" in [AGENTS.md](AGENTS.md).

- Mixing concerns: an app PR touching things outside `apps/<id>/`, or a core fix bundled with an app. You *can*, but say why in the PR.
- Building before the spec is approved.
- Raw colours outside your palette block (the `.app-<id>` rule at the top of `app.css`), or unscoped CSS.
- `import`, `fetch`, CDNs, anything needing internet. It must run from a double-clicked file.
- Leaving listeners or loops running after the window closes (use `ctx.*`).
- Generic "AI slop": emoji, purple gradients, an app that looks like every other app. (Card grids and red/green clichés are discouraged: fine if you say why in the PR.)
- It doesn't feel like it could win the competition on its own.

## 7. Needing something from the core

Nothing in this repo is locked. You *can* edit any file, including the core, and your agent will help
you, but some things are **discouraged** because they cause pain later.

Need a shared value or event that doesn't exist yet (say, `audio.level` so the aurora pulses to your music)?
Put it in your spec, then **add it yourself in your slot PR**, add-only: renaming or reshaping what exists
breaks merged apps. Found a bug in `core/`, or want a small improvement? Open a separate `core/<topic>` PR
that does one thing. The look of the desk (`tokens.css`, the chrome), the constitution and `.github/` are
Daniel's call, so ask first. Whenever you step off the default path, **say so in your PR description**.
Daniel reviews everything and may ask you to rework, split, or drop it.

## 8. Cheat sheet

| I want to... | Tell your agent |
| --- | --- |
| See open tasks | `gh issue list` |
| Read a task | `gh issue view N` |
| See my PR's status | `gh pr status` |
| Read review comments | `gh pr view --comments` |
| Re-run the check | `npm run check -- --app <id>` |
| Start fresh from main | "switch to main, pull, make a new branch app/<id>" |
| Panic | Stop. Don't delete anything. Message Daniel with your PR link. |
