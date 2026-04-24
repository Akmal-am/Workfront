# Workfront Pipeline Dashboard — VS Code Guide

## Quick Start
1. Install **Live Server** extension in VS Code (ritwickdey.LiveServer)
2. Right-click `index.html` → **Open with Live Server**
3. Dashboard opens in browser with OE19 + OE26 pre-loaded

## Upload New Project Excel
- Click **Upload** in sidebar → drag your .xlsx/.xls/.xlsb file
- Dashboard auto-detects: project code (from OE## in filename), WMOE number, all columns
- All charts update instantly — no configuration needed

## Make Code Changes
| File | What to edit |
|------|-------------|
| `src/styles.css` | Colours, fonts, layout — edit `:root` variables at top |
| `src/app.js` | Chart logic, navigation, filtering, upload processing |
| `src/data.js` | Embedded project data (auto-generated — see below) |
| `index.html` | Page structure, sidebar items, modal fields |

## Update Embedded Data
Run `extract.py` (see below) with new Excel files to regenerate `src/data.js`

## Add a New Column to the Update Modal
In `index.html`, find `<!-- UPDATE STATUS MODAL -->` and add a new `<div class="fg">` block.
In `src/app.js`, find `function saveStatus()` and add `r['Column Name'] = document.getElementById('m-new').value;`

## Colour Theme
Edit `:root` in `src/styles.css`:
- `--acc` = accent blue (#0078d4)
- `--grn` = green (#107c10)  
- `--org` = orange (#ff8c00)
- `--red` = red (#c4262e)
- `--sb`  = sidebar background
