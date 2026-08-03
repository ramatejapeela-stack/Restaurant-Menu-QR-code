const form = document.getElementById('upload-form');
const fileInput = document.getElementById('menuFiles');
const filePreview = document.getElementById('file-preview');
const errorMessage = document.getElementById('error-message');
const submitBtn = document.getElementById('submit-btn');
const resultSection = document.getElementById('result');
const qrImage = document.getElementById('qr-image');
const menuLink = document.getElementById('menu-link');
const downloadQr = document.getElementById('download-qr');
const copyLinkBtn = document.getElementById('copy-link');
const startOverBtn = document.getElementById('start-over');

fileInput.addEventListener('change', () => {
  filePreview.innerHTML = '';
  Array.from(fileInput.files).forEach((file) => {
    const chip = document.createElement('span');
    chip.className = 'thumb';
    chip.textContent = file.name;
    filePreview.appendChild(chip);
  });
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  hideError();

  if (!fileInput.files.length) {
    showError('Please choose at least one file.');
    return;
  }

  const formData = new FormData();
  formData.append('restaurantName', document.getElementById('restaurantName').value);
  Array.from(fileInput.files).forEach((file) => formData.append('menuFiles', file));

  submitBtn.disabled = true;
  submitBtn.textContent = 'Generating…';

  try {
    const response = await fetch('/api/menus', { method: 'POST', body: formData });
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Something went wrong.');
    }

    qrImage.src = data.qrDataUrl;
    menuLink.href = data.menuUrl;
    menuLink.textContent = data.menuUrl;
    downloadQr.href = data.qrDataUrl;

    form.hidden = true;
    resultSection.hidden = false;
  } catch (err) {
    showError(err.message);
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Generate QR Code';
  }
});

copyLinkBtn.addEventListener('click', async () => {
  await navigator.clipboard.writeText(menuLink.href);
  copyLinkBtn.textContent = 'Copied!';
  setTimeout(() => (copyLinkBtn.textContent = 'Copy Link'), 1500);
});

startOverBtn.addEventListener('click', () => {
  form.reset();
  filePreview.innerHTML = '';
  form.hidden = false;
  resultSection.hidden = true;
});

function showError(message) {
  errorMessage.textContent = message;
  errorMessage.hidden = false;
}

function hideError() {
  errorMessage.hidden = true;
  errorMessage.textContent = '';
}
