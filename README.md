# PocketSchool Progress Helper (Chrome Extension)

A standalone Chrome extension to track completion on www.pocketschool.academy without changing your site code. It overlays checkboxes next to items you choose via a CSS selector and saves progress per course (URL/path).

## Features
- Injects checkboxes next to matched items (via CSS selector).
- Saves completion per course key (defaults to current path).
- Mark all / clear all / clear stored progress.
- Works on production: https://www.pocketschool.academy/*

## Install (Load Unpacked)
1. Open `chrome://extensions` in Chrome.
2. Enable `Developer mode` (top-right).
3. Click `Load unpacked` and select `K:\ps-progress-helper`.

## Usage on Production
1. Visit your course page on https://www.pocketschool.academy/
2. A floating panel “Progress Helper (Overlay)” appears.
3. Set:
   - Course Key (optional): defaults to the current path. Use this to group progress by course.
   - Item CSS Selector: a selector that matches each content/topic title element (e.g. `.lesson-title`, `.resource-item a`, `li a`).
4. Click “Apply selector & scan”. Checkboxes appear next to matched items. Toggle to mark complete. Completed items are slightly faded and struck through.
5. Buttons:
   - “Mark all complete” / “Clear all marks”: affect current page match results.
   - “Clear course progress (storage)”: resets saved data for the current Course Key.

## Tips
- Start with a broad selector like `li a` then narrow (e.g., `.course-outline li a`).
- The extension computes item IDs from link href or text; keep titles stable to preserve progress.
- Progress is stored in Chrome storage under `ps_ext_progress_<host>_<courseKey>`.

## Configuration Persistence
- The last Item CSS Selector you used on this domain is remembered.

## Development
- Edit `src/content.js`, then hard-reload the extension in `chrome://extensions`.
- To add more domains, edit `manifest.json` → `content_scripts.matches`.
