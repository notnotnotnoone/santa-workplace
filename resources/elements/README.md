# Stored Elements

This folder is where humans and agents store curated UI elements, component references, and zero-dependency vanilla HTML/CSS/JS ports adapted from the libraries in [resources/README.md](../README.md).

## How to use this folder

- **Saving an element port:** Drop a clean, self-contained HTML/CSS/JS snippet or note here (using `core/tokens.css` variables, no raw colors, no `import`/`export`) so teammates can reuse it across apps.
- **Promoting to core:** If an element becomes shared across multiple apps, Daniel can promote it into `core/ui/`.
- **App-specific elements:** Keep app-only elements inside `apps/<id>/` and list your **handpicked elements** (and **exactly where each goes**) in the app's issue spec.
