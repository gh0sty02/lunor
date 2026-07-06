# Product

## Register

product

## Users

Lunor is for developers who keep many local Git repositories on one machine and need to find, open, annotate, and clean them without remembering paths.
They use it during day-to-day development, usually while switching context between projects or reclaiming disk space.
The primary task is to understand the current local repo landscape quickly, then act on one repo or a small set of cleanup candidates.

## Product Purpose

Lunor indexes scan folders, discovers Git repositories, shows useful repo status, and provides fast actions for opening, annotating, archiving, and cleaning dependency folders.
Success means the user trusts the list, understands what changed, and can take disk-affecting actions with clear feedback and no surprise.

## Brand Personality

Calm, exact, and polished.
The product should feel like a serious developer tool in the family of Linear, Vercel, Railway, and Raycast, without copying any one of them.
The voice is terse and operational: name the object, name the state, name the consequence.

## Anti-references

Do not make the UI feel like a raw terminal, admin template, or generic black-and-blue dashboard.
Avoid oversized form controls, card stacks that compete for attention, decorative gradients, noisy glows, and section labels that look like scaffolding.
Do not hide uncertainty with vague copy such as "Something went wrong" or "Scanning" without context.

## Design Principles

Show the repo first.
Every surface should make repository identity, location, state, and next action easier to read.

Keep actions stable.
Header, navigation, and core controls should not appear, disappear, or reflow between screens unless the user explicitly opened a temporary surface.

Make system work visible.
Scanning, sizing, opening, cleaning, archiving, saving notes, and removing from index all need clear in-progress, success, and failure states.

Separate disk consequences from index consequences.
"Clean" deletes dependency folders from disk.
"Archive" changes default visibility.
"Remove from index" stops tracking a missing or unwanted repo without touching the repo on disk.

Use polish in service of speed.
Motion, color, spacing, and copy should reduce hesitation, not add ceremony.

## Accessibility & Inclusion

Target WCAG AA contrast for text and controls.
Every action must be reachable by keyboard and keep a visible focus state.
Reduced motion must disable nonessential animation.
Do not rely on color alone for repo state, destructive risk, or scan progress.
