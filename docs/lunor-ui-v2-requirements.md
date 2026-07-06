# Lunor UI v2 Requirements

Date: 2026-07-06.
Status: raw requirements from owner review, not yet designed or scheduled.
Pick this up with a brainstorming pass before implementing.
This file is the input, not a spec.
Context: this follows an initial redesign pass.
That pass included Inter font, a neutral Vercel/Geist-style dark palette, icons, a static-nav attempt, folder management, and a multi-select folder filter.
See `docs/superpowers/plans/2026-07-06-lunor-ui-redesign.md`.
That pass did not go far enough.
The items below are what is still wrong after it shipped.

---

## 1. "Recently Modified" section shows every repo, not just recently-modified ones

Where: Dashboard's "Recently Modified" card row (`Dashboard.tsx` `renderSection("Recently Modified", modified.data)`, backed by `GET /api/repos?filter=recently-modified`).
Symptom: the row currently renders the full repo list, not a filtered subset - defeats the purpose of the section.
Note for whoever picks this up: server-side filter logic is `recent(row.lastModifiedAt)`, which means modified within the last 14 days (`packages/server/src/routes/repos.ts`).
First verify whether this is a real filtering bug or whether the test/dev dataset happens to have every repo modified within 14 days.
If the filter is working correctly but matches everything locally, the section still needs a usage-scale UX decision.
Options include capping the count shown or redesigning the case where recently modified matches the full repo list.

## 2. Section itself is clunky, "too much"

Where: the horizontal card-row pattern used for Pinned / Recently Modified / Recently Opened / Cleanup Candidates on Dashboard.
Symptom: owner feels this whole section style needs a redesign, not just a data-correctness fix.
Current presentation reads as too heavy/dense for what should be a lightweight preview strip.

## 3. Wrong icon for "Stale" filter

Where: `FilterBar.tsx` `ICONS.stale = Flame`.
Symptom: `Flame` does not read as "stale" to the owner.
Needs a better icon that conveys dormancy, inactivity, or time.
Possible directions: hourglass, moon, or clock-with-slash rather than fire.
Fire usually signals "hot", "active", or "trending", which is the opposite of the intended meaning.

## 4. Folder/sort dropdowns are still too big and chunky

Where: `FolderMultiSelect.tsx` trigger button and the sort `<select>` in `FilterBar.tsx`.
Symptom: even after a padding reduction in the previous pass, these still read as oversized "select boxes" rather than the compact, minimal dropdown treatment Linear/Vercel use.
Needs a real visual redesign of the control itself, not just a padding tweak.
Review size, border treatment, chevron treatment, and label truncation for long folder paths.

## 5. Color scheme still not right - "black plus blue" still doesn't look good

Where: global tokens in `index.css` plus the accent (`--accent: #5e6ad2`) used across active states, focus rings, primary buttons.
Symptom: even after adopting Vercel's neutral gray tokens and restricting accent to active/primary states only, the overall feel is still described as off.
Needs a deeper redesign pass on the palette itself.
Do not only change where accent is applied.
Reconsider accent hue/saturation and possibly darker/richer surface blacks.
Owner explicitly wants "deeper blacks" and references Vercel, Railway, and Linear again.
It may be worth trying a different accent hue entirely or reducing accent usage even further.
Evaluate against real Vercel/Linear screenshots, not just published token docs.

## 6. Add Folder picker doesn't work

Where: `FolderManager.tsx` - the "Add Folder" popover's path input + submit form.
Symptom: functionally broken.
Submitting a path does not add the folder, or the popover/flow fails another way.
Needs live reproduction to pin down the exact failure.
**This is a functional bug, not a visual one - highest priority item in this list.**
Reproduce by opening the popover, typing an absolute path, and clicking "Add".
Check the network tab and server logs for the actual failure.
`POST /api/scan-folders` was verified working via raw `curl`/fetch during the original build.
The likely issue is component request wiring, state handling, or a race with query invalidation, not the server route itself.

## 7. Scan All button placement, and top nav still "disorganized"

Where: `AppHeader.tsx`'s `action` slot (only Dashboard passes a "Scan All" button; Cleanup passes nothing) and the nav links themselves.
Symptom: clicking into Cleanup makes the Scan All button disappear, which still reads as the nav "changing" even though the previous pass fixed the literal link-position shift.
Owner wants Scan All moved somewhere that is not screen-conditional at all.
Owner wants a hard guarantee: **zero elements ever appear/disappear/reflow in the header across any screen or state.**
Consider a persistent header action area that always renders the same controls on every screen, even if some are disabled/inactive on screens where they do not apply.
Also consider moving Scan All out of the header entirely, for example into the folder management popover, since it is a scan-folder-level action.

## 8. Scan progress strip overflows past the max-width layout

Where: `ScanStrip.tsx` - renders full-width, outside/underneath the `max-w-[1400px] mx-auto` containers used everywhere else.
Symptom: the scanning notification text overflows outside the max-width column that every other section respects.
Needs its own `mx-auto max-w-[1400px]` wrapper or should be moved inside the existing content container.

## 9. Scan progress messaging is unclear - no indication of real progress

Where: `ScanStrip.tsx` - currently renders only `"Scanning… {reposFound} repos found"` with a text-only "Cancel" link, no visual loading indicator.
Symptom: owner does not know what "scanning" means in terms of progress.
There is no percentage, no ETA, and not even a spinner.
Needs at minimum a spinner/animated indicator.
Ideally this should show a real progress signal if the scan queue can expose one, such as folders walked vs. total enabled folders.
If real progress is not available, use a clearly labeled indeterminate state so it does not read as frozen or stuck.
Example: "Scanning your folders - this can take a few minutes" plus a spinner.

## 10. No animations anywhere - app feels static

Where: whole app.
`docs/design.md`'s original Motion section specifies panel-slide (240ms), dialog fade+scale (from 0.98), card hover lift, and a `prefers-reduced-motion` kill-switch.
None of this was ever actually implemented in the shipped components.
Only color/border transitions exist, added in the first redesign pass.
Symptom: reads as completely static, contributing to the "terminal app with no polish" feeling.
Needs a real motion pass: panel/modal enter-exit transitions, dialog fade+scale, subtle list/card stagger on load, and hover micro-interactions beyond color.
Must respect `prefers-reduced-motion` per the existing global CSS rule.

## 11. Cleanup's "Ranked Candidates" mixes two different card shapes

Where: `Cleanup.tsx` - each candidate renders a `RepoCard` stacked directly above a second, differently-styled info box (stale days / dependency folder count / Clean button) in `space-y-3`.
Symptom: two visually distinct card languages stacked on top of each other in the same list.
This reads as unfinished, not one cohesive component.
Needs a single unified "cleanup candidate" card design.
Fold the stale-days/dep-count/Clean-button content into the same visual language as the repo info, not a card-on-top-of-a-card.

## 12. RepoCard needs a full visual redesign

Where: `RepoCard.tsx`.
Symptom: called out directly as one of the worst-designed elements in the app.
Needs a ground-up visual redesign, not incremental tweaks.
Candidate direction: rethink information hierarchy, spacing, and whether every current data point earns its place on the default card view.
Review stack markers, the activity+branch line, and the metadata line.

## 13. Side panel should become a modal, not a side drawer

Where: `SidePanel.tsx` - currently a fixed-position right-side drawer.
Symptom: owner wants a centered modal treatment instead of the side-drawer pattern.
This is a meaningful UX direction change from the original `docs/design.md` decision D11, which explicitly chose a side panel over a modal for keyboard/note-editor reasons.
Revisit that rationale explicitly during the next brainstorming pass rather than silently reversing it.
The original reasons may still apply to a modal implementation too.
Those reasons include hover overlays misfiring and the need for a stateful, escapable, deep-linkable surface.
Re-validate those reasons against a modal instead of assuming they only work as a side panel.

## 14. Side panel/modal has no open/close animation

Where: `SidePanel.tsx` - appears/disappears instantly, no slide or fade.
Symptom: same root cause as item 10.
No motion is implemented anywhere.
Whatever replaces the side panel per item 13 needs a real enter/exit transition.

## 15. Side panel backdrop is cut off at the top when the page is scrolled

Where: `SidePanel.tsx` - both the backdrop (`<div className="fixed inset-0 z-30 bg-black/40" style={{ top: "var(--header-h)" }} />`) and the panel itself are `position: fixed` with `top: var(--header-h)`, which is correct relative to the *viewport*, not the document.
But the header (`AppHeader.tsx`) is `position: relative` and scrolls away with the page content instead of staying pinned to the viewport top.
Root cause is confirmed in code, not just a guess.
Once the user scrolls the page down, the header scrolls out of view.
The backdrop/panel's `top: var(--header-h)` offset stays fixed relative to the *viewport* top.
That opens a gap above the backdrop where the now-scrolled-away header used to be, exposing page content there instead of backdrop.
Two possible fixes should be weighed next time this is picked up.
Option A: make the header itself `position: sticky`/`fixed` so it and the backdrop stay in sync.
Option B: stop offsetting the backdrop/panel by header height and instead give the header a z-index high enough to render above the backdrop wherever it currently sits in scroll position.
Needs a decision, not just a patch.

## 16. Overall direction: redesign to genuinely match Vercel/Linear polish

Where: whole app.
Symptom, in the owner's words: currently "looks like a terminal app built with no polish at all."
The first redesign pass with fonts, neutral tokens, and icons was a step in the right direction but insufficient.
Next pass needs to treat this as a real visual redesign project.
Run a fresh brainstorming session scoped specifically to visual language, not just token swaps.
Consider using the `impeccable` or `design-taste-frontend` skill audit flow against real Vercel/Linear screenshots rather than published design-token docs.
Tokens alone do not capture spacing rhythm, shadow use, motion, or information density, which are as much a part of "looks premium" as color.

---

## Suggested next step

Do not implement directly from this list.
Run a brainstorming pass scoped to "Lunor UI v2" using this file as input.
Produce a proper design doc before writing implementation code.
That design doc must resolve the side-panel-vs-modal question in item 13 and the header/backdrop architecture question in item 15.
After that, write an implementation plan with verifiable steps.
