const path = require('path');
const fs = require('fs/promises');
const fsSync = require('fs');
const express = require('express');
const multer = require('multer');
const { nanoid } = require('nanoid');
const QRCode = require('qrcode');
const { PDFDocument } = require('pdf-lib');

const PORT = process.env.PORT || 3000;
const UPLOADS_DIR = path.join(__dirname, '..', 'uploads');
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MAX_FILE_SIZE = 15 * 1024 * 1024; // 15MB per page
const MAX_FILES = 20; // pages per menu

const ALLOWED_MIME = new Set(['application/pdf', 'image/jpeg', 'image/png']);

if (!fsSync.existsSync(UPLOADS_DIR)) fsSync.mkdirSync(UPLOADS_DIR, { recursive: true });

const app = express();
app.set('trust proxy', true);
app.use(express.json());
app.use(express.static(PUBLIC_DIR));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error('Only PDF, JPG, and PNG files are supported.'));
      return;
    }
    cb(null, true);
  },
});

function getBaseUrl(req) {
  return `${req.protocol}://${req.get('host')}`;
}

async function buildMenuPdf(files) {
  // If exactly one file and it's already a PDF, store it unchanged.
  if (files.length === 1 && files[0].mimetype === 'application/pdf') {
    return files[0].buffer;
  }

  const pdfDoc = await PDFDocument.create();
  for (const file of files) {
    if (file.mimetype === 'application/pdf') {
      const donor = await PDFDocument.load(file.buffer);
      const pages = await pdfDoc.copyPages(donor, donor.getPageIndices());
      pages.forEach((p) => pdfDoc.addPage(p));
      continue;
    }

    const image =
      file.mimetype === 'image/png'
        ? await pdfDoc.embedPng(file.buffer)
        : await pdfDoc.embedJpg(file.buffer);

    const page = pdfDoc.addPage([image.width, image.height]);
    page.drawImage(image, { x: 0, y: 0, width: image.width, height: image.height });
  }

  return Buffer.from(await pdfDoc.save());
}

app.post('/api/menus', upload.array('menuFiles', MAX_FILES), async (req, res) => {
  try {
    const files = req.files;
    if (!files || files.length === 0) {
      return res.status(400).json({ error: 'Please attach at least one PDF or photo of your menu.' });
    }

    const restaurantName = (req.body.restaurantName || '').toString().trim().slice(0, 120);
    const id = nanoid(10);
    const menuDir = path.join(UPLOADS_DIR, id);
    await fs.mkdir(menuDir, { recursive: true });

    const pdfBuffer = await buildMenuPdf(files);
    await fs.writeFile(path.join(menuDir, 'menu.pdf'), pdfBuffer);

    const metadata = {
      id,
      restaurantName: restaurantName || 'Untitled Menu',
      createdAt: new Date().toISOString(),
      pageCount: files.length,
    };
    await fs.writeFile(path.join(menuDir, 'metadata.json'), JSON.stringify(metadata, null, 2));

    const menuUrl = `${getBaseUrl(req)}/m/${id}`;
    const qrDataUrl = await QRCode.toDataURL(menuUrl, { margin: 1, width: 512 });

    res.json({ id, menuUrl, qrDataUrl, restaurantName: metadata.restaurantName });
  } catch (err) {
    console.error('Upload failed:', err);
    res.status(400).json({ error: err.message || 'Could not process the uploaded menu.' });
  }
});

app.get('/api/menus/:id', async (req, res) => {
  const metadata = await readMetadata(req.params.id);
  if (!metadata) return res.status(404).json({ error: 'Menu not found.' });
  res.json(metadata);
});

app.get('/m/:id/file', async (req, res) => {
  const filePath = path.join(UPLOADS_DIR, req.params.id, 'menu.pdf');
  if (!fsSync.existsSync(filePath)) return res.status(404).send('Menu not found.');
  res.type('application/pdf').sendFile(filePath);
});

app.get('/m/:id/qr.png', async (req, res) => {
  const metadata = await readMetadata(req.params.id);
  if (!metadata) return res.status(404).send('Menu not found.');
  const menuUrl = `${getBaseUrl(req)}/m/${req.params.id}`;
  res.type('image/png');
  await QRCode.toFileStream(res, menuUrl, { margin: 1, width: 1024 });
});

app.get('/m/:id', async (req, res) => {
  const metadata = await readMetadata(req.params.id);
  if (!metadata) return res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
  res.send(renderMenuPage(metadata));
});

async function readMetadata(id) {
  try {
    const raw = await fs.readFile(path.join(UPLOADS_DIR, id, 'metadata.json'), 'utf-8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderMenuPage(metadata) {
  const name = escapeHtml(metadata.restaurantName);
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${name} — Menu</title>
<link rel="stylesheet" href="/menu.css" />
</head>
<body>
  <header class="menu-header">
    <h1>${name}</h1>
    <a class="btn" href="/m/${metadata.id}/file" download="${name}-menu.pdf">Download PDF</a>
  </header>
  <main class="menu-viewer">
    <iframe src="/m/${metadata.id}/file" title="${name} menu" class="menu-frame"></iframe>
    <p class="menu-fallback">
      Can't see the menu? <a href="/m/${metadata.id}/file">Open it directly</a>.
    </p>
  </main>
</body>
</html>`;
}

app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError || err) {
    return res.status(400).json({ error: err.message || 'Upload failed.' });
  }
  next();
});

app.listen(PORT, () => {
  console.log(`Restaurant Menu QR app running at http://localhost:${PORT}`);
});
