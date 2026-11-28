# Counterfile design

## System

Counterfile is an editorial workbench styled as a claims register. Dark pine identifies the workspace and anchors decisions. Cream sheets and ruled rows organize claim material. Oxblood marks the primary action, current selection, or a field that needs attention.

The main object on each screen follows the clerk’s job.

- Workbench shows two source excerpts alongside a case index.
- Review puts the next action, deadline, and source evidence at the top.
- Queue leads with a filterable ledger of saved files.
- Rules pairs a searchable index with the relevant policy text.
- Quick start pairs the original video with its transcript.
- Status presents service checks as labeled records.

## Tokens

`app/tokens.css` defines the palette, fonts, spacing and content width. `app/base.css` defines focus, reduced motion and basic legibility. Component styles use the same palette and content width. Instrument Serif is reserved for headings and the wordmark. DM Sans serves controls, labels and explanatory text. Monospace is for identifiers, source excerpts and document text.

## Controls

Use solid oxblood for the primary action and an outline or text link for secondary controls. Use a clear border and a color change for the selected item. Status always appears in text. Focus rings appear on keyboard navigation. Keep hit targets large enough for touch.

## Motion

Use motion for interaction feedback and progress. Respect reduced motion and keep the content visible by default.
