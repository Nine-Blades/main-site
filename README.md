# Kingdom of the Nine Blades Website

## Project Overview
This is a redesigned version of the nineblades.ca website for the Kingdom of the Nine Blades Amtgard LARP community in Canada. The website serves as a hub for information about Amtgard, a medieval combat sport/LARP with chapters across North America.

## Project Structure

```
/
├── index.html              # Homepage
├── css/
│   ├── styles.css         # Main stylesheet
│   └── navbar.css         # Navbar-specific styles
├── js/
│   ├── main.js            # Main JavaScript functionality
│   └── navbar.js          # Navbar dynamic loading script
├── components/
│   └── navbar.html        # Reusable navbar component
├── about/
│   └── index.html         # About Amtgard page
├── guides/
│   ├── index.html         # Main guides listing page
│   └── scout/             # Example class guide
│       └── index.html     # Scout class guide
├── chapters/
│   ├── index.html         # Main chapters directory page
│   ├── bellhollow/        # Brantford chapter
│   │   └── index.html     # Bellhollow chapter page
│   ├── felfrost/          # Ottawa chapter
│   │   └── index.html     # Felfrost chapter page
│   ├── heathens-cove/     # Kingston chapter
│   │   └── index.html     # Heathens Cove chapter page
│   ├── legends-library/   # Barrie chapter
│   │   └── index.html     # Legends Library chapter page
│   ├── lichwood-grove/    # Kitchener chapter
│   │   └── index.html     # Lichwood Grove chapter page
│   ├── linnagond/         # Peterborough chapter
│   │   └── index.html     # Linnagond chapter page
│   ├── twilight-peak/     # Toronto chapter
│   │   └── index.html     # Twilight Peak chapter page
│   └── wolvenfang/        # Sudbury chapter
│       └── index.html     # Wolvenfang Library chapter page
└── getting-started/
    └── index.html         # Getting started guide
```

## Features
- Responsive design that works on mobile, tablet, and desktop
- Dark/light theme toggle with local storage persistence
- Dynamic navbar loading for consistent navigation across all pages
- Comprehensive guides and information about Amtgard
- Chapter directory with detailed information for each chapter
- Dynamic volunteer information pulled from ORK data

## Technologies Used
- HTML5
- CSS3 (with CSS variables for theming)
- Vanilla JavaScript (no frameworks)
- Google Fonts (Roboto and MedievalSharp)

## Setup and Development
1. Clone the repository
2. Open the project in your preferred code editor
3. Use a local development server to view the site (e.g., Live Server extension for VS Code)

## Deployment
Pushes to `main` are deployed automatically by DigitalOcean App Platform (static site behind Cloudflare). There is no manual deploy step; a change is live a couple of minutes after the push.

## Prerendered ORK data
A daily GitHub Actions workflow (`.github/workflows/build-events.yml`, also runnable on demand) pulls from the Amtgard ORK and commits the result, which triggers a deploy:

- `scripts/build-events.mjs` — upcoming Kingdom events into `index.html`, `events/index.html`, and each chapter page, between `<!-- EVENTS:START/END -->` (+ `EVENTS-JSONLD`) markers.
- `scripts/build-park-days.mjs` — each chapter's weekly schedule ("park days") and its park title (Duchy/Barony/Shire) into the chapter page, between `<!-- PARKDAYS:START/END -->` and `<!-- PARKTITLE:START/END -->` markers.

Anything between those markers is overwritten on the next build, so fix the data in the ORK rather than in the HTML. Both scripts share `scripts/lib/ork.mjs` (chapter list, ORK access, HTML helpers) and never blank a section: a failed or empty ORK response leaves the last good render in place. `scripts/ork-probe.mjs` (via the "ORK probe" workflow) prints any ORK method's response for inspection. Set `ORK_FIXTURE=path.json` to render offline from canned data; each script's header documents its fixture shape.

## Future Improvements
- Add more class guides beyond the Scout example
- Add all of the parks
- Add a calendar/events system for chapter meetups and kingdom events
- Add image galleries for past events