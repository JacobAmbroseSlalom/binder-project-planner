---
description: 'Write an implementation plan and append it to the selected story file.'
argument-hint: '[story-number]'
agent: 'agent'
tools: [read, edit, search, execute, todo, web, browser]
---

Write an implementation plan for a story and edit its file directly. Do not switch to
plan mode or create/update `plan.md`, `docs/planning.md`, or any other standalone plan
file. The story file is the required destination; do not only return the plan in chat.

1. Determine the story number: use the argument passed to this prompt if one was
   given, otherwise infer it from the story currently under discussion in this
   conversation or currently open, otherwise ask which story.
2. Read the story's file under `docs/stories/` in full (Status should be
   `Ready for Dev`; if it's still `Needs Refinement`, say so and ask whether to
   proceed anyway). Also check `.github/copilot-instructions.md` and
   `.github/instructions/coding-conventions.instructions.md`/
   `.github/instructions/styling.instructions.md` for established conventions, and
   look at the actual workspace structure rather than assuming it.
3. Append a `## Implementation Plan` section to the bottom of the story file (after
   any existing content — never remove or rewrite existing sections) containing
   quick, concise bullet steps, grouped by layer/concern, e.g.:
   - `Step 1: Backend endpoint addition`
     - `Step 1a: database layer`
     - `Step 1b: integration layer`
   - `Step 2: Frontend shared filter component`
   - `Step 3: Frontend new page`
     Keep each bullet to a short phrase naming the layer/file/concern — not a full
     description of the code to write. Order steps in the sequence they should be
     implemented in (backend before frontend, lower layers before callers, etc.).
     One step per distinct piece of work (e.g. "Migrations", "backend," "frontend shared component" "frontend page", "frontend sub-component) — not one step per individual workload
     within that piece. Substeps break a step down by architectural layer (database,
     service, controller/routes; or sub-component, API wiring) — not one substep per
     file touched or per small task.
4. Verify that the plan is present in the story file, then report that file and the
   plan back. Stop without implementing anything — the user reviews and adjusts the
   plan first.

This plan is what the Developer agent works through step-by-step, pausing for code
review after each step/substep, per
[.github/agents/developer.agent.md](../agents/developer.agent.md).
