# Lunor UI v2 Style and Copy

Date: 2026-07-06.
Status: design direction for the next UI pass.
Source material: `docs/design.md`, `docs/lunor-ui-v2-requirements.md`, current `packages/web/src` UI components, Layers of Product Design, and the globally installed taste/impeccable skills.

---

## Design Read

This is a product UI for developers managing local repositories.
It should feel calm, fast, exact, and expensive in the way a great dev tool feels expensive: not decorative, just sharply composed.
The reference family is Linear, Vercel, Railway, and Raycast.
The current failure is not that the app lacks enough decoration.
The failure is that the object hierarchy, control rhythm, and feedback language do not yet feel deliberate.

Design dials:

- Variance: 4/10.
- Motion: 3/10.
- Density: 6/10.
- Color strategy: restrained.
- Surface strategy: deep neutral shell, quiet panels, one small accent, semantic colors only where state matters.

## Layers Decisions

### Conceptual Model

Keep the existing object vocabulary.
Do not rename these casually:

- Scan Folder.
- Repo.
- Dependency Folder.
- Note.
- Scan.
- Event.

The UI must keep disk consequences distinct from index consequences.
"Clean" means delete dependency folders from disk.
"Archive" means hide from default views without touching disk.
"Remove from index" means stop tracking a repo record without deleting the repo.

Repo state should read as a compact state sentence, not scattered tags.
Examples:

- `Active - modified 2 days ago`.
- `Stale - last modified 47 days ago`.
- `Missing on disk`.
- `Dirty working tree`.

### Interaction Flow

The app has four primary places:

- Dashboard: find and act on repos.
- Cleanup: review disk impact and clean dependency folders.
- Repo detail modal: inspect one repo and take repo-level actions.
- Scan Folder popover: manage indexed roots and start scan-level actions.

The next design pass should move repo detail from side drawer to centered modal unless live testing shows keyboard flow or note editing suffers.
The modal should be a stable task surface, not a transient alert.
It should open from repo cards/list rows, keep Esc close behavior, support deep linking with `repo=<id>`, and preserve scroll position behind it.

The header must be invariant.
Across Dashboard, Cleanup, empty states, loading states, and modal-open states, the same header controls should occupy the same slots.
Move scan actions into a persistent scan control, preferably near Scan Folders, instead of passing a screen-specific `action` slot.

### Surface

The surface should reduce the number of card languages.
A repo preview, a cleanup candidate, and a list row may have different density, but they should share the same data order and state treatment.
The current stacked `RepoCard` plus cleanup info box should become one cleanup candidate component.

Prominence order for a repo preview:

1. Repo name.
2. Repo state.
3. Path or parent folder.
4. Last modified/opened.
5. Size and dependency weight.
6. Stack markers, only when useful.
7. Actions, visible on hover/focus or in a clear action cluster.

## Visual Language

### Color

Use deeper blacks, but avoid pure black everywhere.
The background should be almost black.
Surfaces should rise by small lightness steps, not by blue tint.
Accent should be cooler and less saturated than the current blue, and it should appear only for selected controls, focus, primary scan action, and pinned state.

Recommended token direction:

```css
:root {
  --bg: #050506;
  --surface-1: #0d0d0f;
  --surface-2: #141416;
  --surface-3: #1b1b1f;
  --border: #27272c;
  --border-strong: #3a3a42;
  --text-1: #f3f3f4;
  --text-2: #a4a4aa;
  --text-3: #73737c;
  --accent: #8b93ff;
  --accent-soft: rgba(139, 147, 255, 0.13);
  --ok: #53c990;
  --warn: #e3ad46;
  --danger: #ef6a68;
}
```

Rules:

- No blue glow.
- No gradient text.
- No colored card backgrounds for status.
- Use status color as a dot, icon, or small text accent paired with a label.
- Primary buttons use accent sparingly and must pass contrast.

### Typography

Keep one sans family.
Inter is acceptable because this is a product UI and it is already installed.
If changing fonts, use Geist plus Geist Mono as a pair.

Rules:

- Product headings stay small and fixed, not hero-sized.
- Section labels should not be uppercase tracking by default.
- Use sentence case for labels and section names.
- Use mono only for paths, branch names, sizes, commands, and counts.
- Cap explanatory copy at one short sentence unless it is a destructive confirmation.

Recommended type rhythm:

- Page title: 18px / 24px, 600.
- Section title: 13px / 18px, 600.
- Body/control text: 13px / 20px.
- Metadata: 12px / 18px.
- Mono metadata: 12px / 18px.

### Shape and Spacing

Use a tighter radius scale.
The current `rounded-2xl` pattern makes utilitarian panels feel inflated.

Recommended scale:

- Cards and repo previews: 8px.
- Buttons, inputs, and chips: 6px.
- Menus and modals: 10px.
- Pills only for true toggle chips or badges.

Layout rules:

- Header height should settle around 64-72px.
- Main content remains `max-w-[1400px]`.
- Scan strip aligns to the same content width.
- Avoid cards inside cards.
- Prefer dividers and quiet grouping over boxed panels for every small metric.

### Motion

Motion should communicate state.
Use 150-240ms ease-out transitions.
Respect `prefers-reduced-motion`.

Required motion:

- Modal backdrop fades in.
- Modal content fades and scales from 0.98.
- Dropdowns fade and translate 4px.
- Repo preview hover changes border, surface, and action opacity.
- Scan indicator loops subtly only while scanning.
- Toasts enter with a short vertical slide and fade.

Avoid:

- Page-load choreography.
- Scroll animation.
- Bouncy easing.
- Motion that delays the user from acting.

## Component Direction

### Header

Header structure:

- Left: Lunor wordmark plus current place.
- Center or left-adjacent: stable nav links.
- Right: stable controls in this order: Scan Folders, Scan status/action, view/help if needed.

Header copy:

- Wordmark: `Lunor`.
- Nav: `Dashboard`, `Cleanup`.
- Scan folders trigger: `Scan folders`.
- Scan action: `Scan now`.
- Disabled scan action while scanning: `Scanning`.

Do not use `Add Folder` as the persistent header label.
Adding is one action inside the Scan Folders popover, not the whole control.

### Dashboard Sections

Replace heavy horizontal sections with lightweight preview strips.
Each strip should show at most 6 repos and a small trailing action if more exist.

Section names:

- `Pinned`.
- `Recently modified`.
- `Recently opened`.
- `Cleanup candidates`.
- `All repos`.

Avoid uppercase tracking.
Avoid rendering a preview strip if it duplicates the full repo set without explanation.
If Recently modified matches everything, show the first 6 with supporting copy: `All repos were modified in the last 14 days.`

### Filters and Search

Search placeholder:

`Search repos, paths, notes`

Primary filters:

- `All`.
- `Pinned`.
- `Stale`.

Overflow trigger:

`More`.

Overflow filters:

- `Recently opened`.
- `Recently modified`.
- `Heavy`.
- `Cleanup candidates`.
- `Archived`.
- `No remote`.
- `Dirty`.
- `Missing`.

Sort labels:

- `Modified`.
- `Opened`.
- `Repo size`.
- `Dependency size`.
- `Name`.
- `Least opened`.
- `Most opened`.

Use an hourglass or moon-style icon for `Stale`.
Do not use flame.

### Repo Preview

Card copy and ordering:

```txt
repo-name
Stale - modified 47d ago
~/code/client-app
deps 1.2 GB - repo 2.4 GB
main - dirty
```

Action labels:

- `Code`.
- `Terminal`.
- `Files`.
- `Copy cd`.
- `Pin`.
- `Unpin`.

Empty stack markers should not say `no markers`.
Hide the row or use quiet copy in detail view: `No stack markers found`.

### Cleanup

Page title:

`Cleanup`.

Metric labels:

- `Repo size`.
- `Dependency weight`.
- `Candidates`.

Section title:

`Ranked candidates`.

Cleanup candidate copy:

```txt
repo-name
Stale for 47 days
1.2 GB in 3 dependency folders
Clean dependencies
```

Empty state:

`No cleanup candidates right now. Lunor will list stale repos with sizable dependency folders here.`

Destructive button:

`Permanently delete 1.2 GB`.

Never label the final destructive action as only `Clean`.
Use `Clean dependencies` for opening the review flow, then consequence-specific copy inside the dialog.

### Repo Detail Modal

Modal title is the repo name.
Subtitle:

`Stale - modified 47d ago`.

Sections:

- `Location`.
- `Actions`.
- `Note`.
- `Storage`.
- `Activity`.
- `Visibility`.

Location actions:

- `Copy path`.
- `Copy cd`.

Primary open actions:

- `Code`.
- `Terminal`.
- `Files`.

Note placeholder:

`Add a note for future you`.

Storage empty states:

- Missing repo: `Repo is missing on disk, so dependency folders cannot be checked.`
- No dependency folders: `No dependency folders found.`

Activity empty state:

`No activity recorded yet.`

Visibility copy:

- Archive helper: `Archive hides this repo from default views. Nothing on disk changes.`
- Remove helper: `Remove from index only deletes Lunor's record. The repo stays on disk.`

### Scan Folders Popover

Trigger:

`Scan folders`.

Popover title:

`Scan folders`.

Input label:

`Folder path`.

Placeholder:

`/home/you/projects`.

Primary action:

`Add folder`.

Secondary action:

`Scan now`.

Empty state:

`No scan folders yet. Add a folder to start indexing repos.`

Folder status:

- `Enabled`.
- `Paused`.

Remove action title:

`Remove scan folder`.

Success toasts:

- `Scan folder added.`
- `Scan folder removed.`
- `Scan folder paused.`
- `Scan folder enabled.`

### Scan Progress Strip

Indeterminate copy:

`Scanning folders - repos appear as they are found.`

With count:

`Scanning folders - 18 repos found.`

With folder progress if available:

`Scanning folder 2 of 5 - 18 repos found.`

Cancel action:

`Cancel scan`.

Cancelled toast:

`Scan cancelled.`

Failure copy:

`Scan failed. Check the scan folder path and try again.`

### Toasts and Errors

Toast style should be direct and object-specific.
Use periods for completed actions.
Do not use exclamation marks.

Preferred messages:

- `Path copied.`
- `cd command copied.`
- `Note saved.`
- `Repo archived.`
- `Repo unarchived.`
- `Removed from index.`
- `Dependencies deleted.`
- `Could not add scan folder. Check the path and try again.`
- `Could not open repo. Check that the path still exists.`
- `Could not delete dependencies. Check permissions and try again.`

## Copy Rules

- Use sentence case.
- Prefer nouns from the conceptual model.
- Say `repo`, not `project`, when referring to discovered Git repositories.
- Say `scan folder`, not `source`, `root`, or `selected folder`.
- Say `dependency folder`, not `artifact`, `cache`, or `deps folder` in explanatory copy.
- `Deps` is acceptable only in dense metadata.
- Use `Clean dependencies` for the workflow and `Permanently delete` for the final destructive confirmation.
- Avoid cleverness.
- Avoid marketing language.
- Every error must explain what failed and what the user can do next.

## Open Decisions

The modal direction should be validated in implementation with keyboard use and note editing.
If the modal makes repeated repo-to-repo inspection slower than the drawer, keep the modal styling but add previous/next navigation inside it.

The scan progress copy depends on server capability.
If the queue can expose folders walked vs. total enabled folders, use determinate copy.
If not, use the indeterminate copy and spinner.

The accent token should be tested in-browser against real screenshots.
If `#8b93ff` still reads too blue, try a cooler white-violet around `#9b9cff` with lower usage before changing the whole palette again.
