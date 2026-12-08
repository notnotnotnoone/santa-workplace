# The Wonderville Foyer Pivot — New Codebase Mentality

**Date:** 2026-12-07
**Status:** Active law for all humans and agents working in this repo (see also [constitution.md](../constitution.md) and Compute Handoff #91).

---

## 1. What Happened (The Bad News)

We originally built Santa's Workplace assuming **Wonderville** meant a full-school live presentation on the big screen inside the Kay Meek Centre theater — with hundreds of students scanning QR codes simultaneously while we ran a choreographed stage show.

**What we confirmed today from Mr. E (the 9th-grade CS teacher and sole judge):**
- **Contest format:** Top **4** websites win and go to Wonderville — **2 non-AI** and **2 AI** (our bracket).
- **Turn-in / Grading (Dec 8):** Offline folder double-clicked on Mr. E's laptop (`file://`, zero internet assumed).
- **Wonderville (last Thursday before Christmas, Kay Meek Centre):** **There is NO live presentation.** Instead, the 4 winning websites will be displayed on **4 school Chromebooks on a table in the foyer** as the whole school walks through before, between, and after acts.
- **Our counter-move:** Daniel is bringing his own laptop (and physical mice) to set up right beside the school Chromebook, running **2–3 demo laptops** side-by-side in the foyer, connected to Daniel's **phone hotspot** when available (with pure offline as the rare worst-case fallback).
- **In-class demo:** We still get to showcase live in front of our CS class — **that** is where the live phone/crowd stage interactivity lives now.

---

## 2. The Mentality Shift (Read Before Building Anything)

Previously, **offline / single-player** was treated as throwaway judge bait (*"we'll win anyway, all the real fun is on stage with 300 phones"*). **That assumption is dead.**

Every decision from here forward follows **five new rules**:

### 1. Single-Player Walk-Up IS the Primary Experience
- A stranger walking up to a foyer Chromebook **alone**, with **zero presenter explaining anything**, must be hooked in 5 seconds and have a complete, genuinely fun time on their own.
- Online features (hotspot sync across our foyer laptops + live AI moderation flex) **amplify** single-player into an asynchronous all-day competition — they are never a crutch required for an app to be fun.
- If the hotspot dies (or Mr. E opens the offline folder), the exact same single-player experience must work seamlessly with zero errors, simply dropping cross-laptop sync.

### 2. Design for Asynchronous All-Day Energy (Not Simultaneous Crowds)
- Don't design foyer features that require 30 people clicking at the exact same second.
- Design for **Visitor #1 at 1:05 PM leaving a mark that Visitor #2 discovers at 1:12 PM**:
  - **Claus Street:** Skill-based solo **Insider Trading** (vague breaking North Pole rumors with a visible countdown before the elves react) feeding an **All-Day "Wolf of Wonderville" Leaderboard** (synced across laptops online, local offline).
  - **Wishlist Globe:** On-laptop **"Leave a Wish"** + **"Human-Written Only"** browser + **Mailbox Flex** (your name painted on your glowing 3D doorstep mailbox) + live **AI Shield** moderation stats flex when online.
  - **Visitor Sign-In:** One username + **optional 4-digit PIN** (never a real password!) shared across apps so visitors can even sign back in at home later, paired with an optional foyer idle **"Still here?"** prompt and clean auto sign-out back to the glowing desk.

### 3. School Chromebooks Are the Hardware Target
- **Viewport:** Design and verify at **1366×648** (typical 1366×768 Chromebook minus Chrome OS shelf and browser tabs). Nothing important may get clipped or collide with the top-left `Put down` back button.
- **Anti-Lag-Spike Discipline:** School Chromebooks have weak integrated GPUs / Celeron CPUs. Our main enemy isn't steady low FPS — it's **lag spikes** (synchronous 3D asset/house builds in a single frame, rebuilding WebGL contexts/shaders from scratch on every open, oversized pixel ratios). Keep interactions snappy and stutter-free.

### 4. Kiosk-Proof Every Corner
- Strangers walk away mid-app. In optional foyer/kiosk mode (`?kiosk=1`), abandoned screens must cleanly prompt **"Still here?"** and return to the glowing desk (while preserving saved wishes & high scores), and exiting an app back to the desk must be unmistakable.
- Keep kiosk timers strictly opt-in so they **never** interrupt Mr. E during offline grading or Daniel during the in-class demo.

### 5. Phone / Stage Code Is Reserved for Class Only
- Keep all declared `stage:*` hooks in `core/contract.js` and `stage-live` clean and intact so the site stays ready to receive phone signals during the **in-class presentation**.
- Do **not** prioritize phone controller UIs ahead of single-player Chromebook polish.

---

## 3. Related Links

- **Compute Handoff (Full Foyer & Claus Street Upgrade Spec):** GitHub Issue **#91**
- **Core Technical Law & Offline Guarantees:** [constitution.md](../constitution.md)
- **Agent Guidelines:** [AGENTS.md](../AGENTS.md)
