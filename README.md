# Restaurant Menu → QR Code

Upload a paper or PDF restaurant menu and get a shareable QR code that customers can scan to view it on their phones.

## How it works

1. Upload a single PDF, or multiple photos (one per page — JPG/PNG).
2. The server combines everything into one PDF and stores it under a unique ID.
3. A QR code is generated pointing to `/m/:id`, a mobile-friendly page that displays the menu.
4. Download the QR code (PNG) to print on table tents, stickers, or signage.

## Running locally

```bash
npm install
npm start
```

Then open http://localhost:3000.

## Project structure

- `src/server.js` — Express app: upload handling, PDF assembly, QR generation, menu page rendering.
- `public/` — upload form, styles, and client-side script.
- `uploads/` — generated menus (each in its own folder with `menu.pdf` + `metadata.json`), gitignored.

## Notes

- Accepted file types: PDF, JPG, PNG. Max 15 MB per file, 20 pages per menu.
- Menus are stored on local disk — for production use, swap the storage layer for cloud object storage (S3, GCS, etc.) and add expiry/cleanup as needed.
