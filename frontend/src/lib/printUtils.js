/**
 * Standalone receipt printing & unique naming engine.
 * Attaches receipt HTML directly to document.body, dynamically formats
 * document.title so browser's "Save as PDF" uses a clean, collision-free filename,
 * and launches the native print/PDF dialog.
 */

export function getUniqueFileTimestamp() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const dateStr = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const timeStr = `${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${dateStr}_${timeStr}_${rand}`;
}

export function generateUniqueFileName(prefix, extension = 'pdf') {
  const cleanPrefix = (prefix || 'Document').replace(/[^a-zA-Z0-9_-]/g, '_');
  const ts = getUniqueFileTimestamp();
  return `${cleanPrefix}_${ts}.${extension}`;
}

export function printReceipt(title, htmlContent) {
  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = 'none';
  document.body.appendChild(iframe);

  const cleanTitle = (title || 'Receipt').replace(/[^a-zA-Z0-9_-]/g, '_');

  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <meta charset="UTF-8">
        <title>${cleanTitle}</title>
        <style>
          @page {
            size: 80mm auto;
            margin: 0;
          }
          html, body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            box-sizing: border-box;
          }
          * {
            box-sizing: border-box;
            color: #000000 !important;
            background: transparent !important;
          }
        </style>
      </head>
      <body>
        ${htmlContent}
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
    setTimeout(() => {
      if (document.body.contains(iframe)) {
        document.body.removeChild(iframe);
      }
    }, 2500);
  }, 250);
}