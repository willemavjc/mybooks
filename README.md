# 📚 Personal Library (MyLib)

A lightweight, portable, and privacy-first web application for managing your personal collection of **Manga**, **Comics**, **Franco-Belgian BDs**, and **Books**.

Zero servers, zero complex databases, zero frameworks: **pure HTML, CSS, and Vanilla JavaScript**. Double-click `index.html` to run it in any modern browser.

Made with Claude Code x Gemini 3.8 Flash.

---

## ✨ Features

- **⚡ Zero Installation & 100% Offline :** No Node.js, Python, or database engine required. Runs directly from your local filesystem in Microsoft Edge, Google Chrome, Firefox, or Safari.
- **🏷️ Designed for Collectors :** First-class support for Manga, BDs, Comics, and Novels, with fields for Volume, Publisher/Editor, Author/Artist, ISBN, Publication Date, Notes, and complete inventory status tracking (*Owned*, *Wishlist*, *Lent*, *Borrowed*).
- **💡 Smart Self-Learning Autocomplete :** Real-time, accent-tolerant, custom-styled suggestions on **Publisher/Editor** and **Author/Artist** fields based on your existing library, with keyboard navigation (`↑`/`↓`, `Enter`/`Tab`, `Escape`) and frequency indicators.
- **📦 Batch Volume Creation :** Add an entire series run in a single submission:
  - Numeric ranges: `1-10` automatically creates 10 distinct volume entries (Tome 1 to 10).
  - Semicolon lists: `1;3;5` creates volumes 1, 3, and 5.
  - Combined syntax: `1-3; 5; 7-9`.
  - Safety guard: Batch creation is capped at 500 volumes per action to protect browser responsiveness.
- **🎨 Modern Dark Aesthetic :** Deep obsidian and charcoal palette (`#0b0b0e`) with refined violet accents (`#8b5cf6`), customized rounded dropdown menus, and subtle animations.
- **🔍 Instant Search & Multi-Filters :**
  - Real-time search across titles, authors, publishers, notes, and **ISBNs** (hyphen-tolerant: matches `978-2-87695-205-8` even if typed `9782876952058`).
  - **Smart ISBN Formatting & ISO 2108 Validation :** Automatic mask calculation, structural verification, and official checksum validation (Modulo 10 / Modulo 11) preventing typos and missing digits.
  - Filter by category (*Manga*, *BD*, *Comic*, *Other*) and status (*Owned*, *Wishlist*, *Lent*, *Borrowed*).
  - Sort by recently added, oldest, title (A-Z / Z-A), and natural volume numbering.
- **🗂️ Triple View Modes :**
  - **Series View :** Compact collector's matrix grouping titles that have 2 or more volumes. Shows a scrollable grid of color-coded volume pastilles reusing status colors (*Owned*, *Wishlist*, *Lent*, *Borrowed*). Clicking a series card switches immediately to the Cards view with strict filters pre-filled.
  - **Cards View :** Elegant visual cards featuring volume numbers, detailed metadata, notes, and quick 1-click status switching.
  - **Table View :** Dense, spreadsheet-like tabular layout for reviewing large inventories at a glance, with **multi-selection checkboxes**, Shift+Click range selection, and a **floating batch action bar** for mass deletion.
- **💾 Local Persistence & Portable Backup :**
  - Saves instantly to browser `localStorage`.
  - **Export JSON :** Generates a timestamped backup file (`books.bkup.YYYYMMDDHH24MISS.json`).
  - **Sparse JSON Optimization :** Automatically strips empty/unfilled fields during export to reduce file size by up to 50% and maximize human readability.
  - **Visual Backup Alert :** The *Export JSON* button automatically turns red whenever you add, edit, or delete items, reminding you to back up your changes. Clicking it exports the file and restores its neutral dark appearance.
  - **Strict Import :** Importing a JSON backup replaces the local library cleanly with zero unexpected merges.
- **🔒 Privacy First :** No tracking, no external analytics, no user accounts. Your data never leaves your computer.

---

## 🚀 Quick Start

1. Download or clone this repository:
   ```bash
   git clone https://github.com/your-username/personal-library.git
   cd personal-library
   ```
2. Double-click **`index.html`** or launch it from your terminal:
   ```powershell
   Start-Process index.html
   ```
3. That's it! Your library is ready to use immediately.

---

## 📂 Project Structure

```text
.
├── index.html        # Clean semantic interface structure
├── books.css         # Modern dark & violet styling (responsive, no frameworks)
├── app.js            # Core logic (CRUD, batch parser, filters, persistence)
├── books.demo.json   # Optional sample template file (e.g. Dragon Ball)
├── README.md         # Project documentation and user guide
└── .gitignore        # Ignores personal export backups and system files
```

---

## 📋 Data Model (JSON Schema)

Every exported book follows this clean, intuitive schema:

```json
[
  {
    "id": "book-1796990400000-d8b1-0",
    "title": "Dragon Ball",
    "kind": "Manga",
    "status": "Owned",
    "volume": "1",
    "editor": "Glénat",
    "author": "Akira Toriyama",
    "isbn": "978-2-87695-205-8",
    "published": "23/05/1993",
    "notes": "Edition originale",
    "addedAt": "2026-12-11T12:00:00.000Z"
  }
]
```

### Property Reference

| Property | Type | Required | Description |
| :--- | :--- | :---: | :--- |
| `id` | String | Yes | Unique identifier generated as `book-[timestamp]-[random]-[index]`. |
| `title` | String | Yes | Title of the work. |
| `subtitle` | String | No | Secondary title or volume/issue subtitle (e.g. `"Romance Dawn"`, `"Le Lotus Bleu"`, `"Night of the Owls"`). |
| `kind` | String | Yes | Category: `"Manga"`, `"BD"`, `"Comic"`, or `"Other"`. |
| `status` | String | Yes | Status: `"Owned"`, `"Wishlist"`, `"Lent"`, or `"Borrowed"`. |
| `volume` | String | No | Volume or issue number (e.g. `"1"`, `"23"`, or defaults to `"HS"` if unnumbered). |
| `editor` | String | No | Publisher or publishing house. |
| `author` | String | No | Author, mangaka, or artist. |
| `isbn` | String | No | ISBN-10 or ISBN-13 code. |
| `published` | String | No | Publication date formatted as `dd/mm/yyyy` (e.g. `"23/05/1993"`). |
| `notes` | String | No | Personal comments, condition, edition notes, etc. |
| `addedAt` | String | Yes | ISO 8601 creation timestamp. |

*Note: Unfilled optional fields are automatically omitted during export to produce compact, clean JSON files.*

---

## 💡 Tips & Best Practices

- **Backup Safety :** While your collection is saved automatically in your browser, clearing your browser's site data/cookies will clear the `localStorage`. Make it a habit to click **Export JSON** periodically—especially when the button glows red!
- **Interactive Stat Tiles :** Clicking on any statistic card (*Manga*, *BD*, *Comics*, *Others*, *Wishlist*, *Lent*, etc.) immediately filters the active Cards or Table view. Clicking an active tile again toggles it off, and clicking **Total Books** resets all filters and restores the default "Recently Added" sort order.
- **Fast Status Toggles :** You don't need to open the edit form to mark a wishlist item as purchased. Just click the **"Mark as Owned"** button directly on the card.
- **Ownership Tracking :** The **Owned** statistic reflects your total owned collection (*Owned at home* + *Lent out*), with **Lent** acting as a sub-status highlighting books currently borrowed by someone else.
- **Search Shortcuts :** Pressing `Escape` while typing in the search bar or clicking the cross icon `✕` instantly clears your search and restores the full catalog.

---

## 📄 License

This project is open-source and free to use under the [MIT License](https://opensource.org/licenses/MIT).
