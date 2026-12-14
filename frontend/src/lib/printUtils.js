/**
 * Standalone receipt printing & unique naming engine.
 * Dynamically measures content height in pixels, converts to millimeters,
 * and sets an exact `@page { size: 80mm <measured_height>mm }` rule.
 * This forces Chrome, Edge, and Safari to size the print sheet/PDF to the
 * exact content height rather than falling back to A4 or Letter.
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
  iframe.style.width = '80mm';
  iframe.style.height = '600px';
  iframe.style.border = 'none';
  iframe.style.visibility = 'hidden';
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
        <style id="page-style">
          @page {
            size: 80mm 200mm;
            margin: 0;
          }
          html, body {
            margin: 0;
            padding: 0;
            background: #ffffff;
            color: #000000;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            box-sizing: border-box;
            width: 76mm;
          }
          * {
            box-sizing: border-box;
            color: #000000 !important;
            background: transparent !important;
          }
        </style>
      </head>
      <body>
        <div id="receipt-container" style="width: 76mm; max-width: 76mm; margin: 0 auto; padding: 2mm 0;">
          ${htmlContent}
        </div>
      </body>
    </html>
  `);
  doc.close();

  setTimeout(() => {
    try {
      const container = doc.getElementById('receipt-container');
      const scrollHeightPx = container ? container.scrollHeight : doc.body.scrollHeight;

      // Convert measured pixel height to millimeters (1px ≈ 0.264583 mm at 96 DPI)
      // Add 6mm buffer for thermal cutter margin and bottom tear line
      const heightMm = Math.max(45, Math.ceil(scrollHeightPx * 0.264583) + 6);

      const styleEl = doc.getElementById('page-style');
      if (styleEl) {
        styleEl.innerHTML = `
          @page {
            size: 80mm ${heightMm}mm !important;
            margin: 0 !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            width: 76mm !important;
            background: #ffffff !important;
            color: #000000 !important;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace !important;
          }
          * {
            box-sizing: border-box !important;
            color: #000000 !important;
            background: transparent !important;
          }
        `;
      }

      iframe.contentWindow.focus();
      iframe.contentWindow.print();
    } catch (e) {
      window.print();
    } finally {
      setTimeout(() => {
        if (document.body.contains(iframe)) {
          document.body.removeChild(iframe);
        }
      }, 2500);
    }
  }, 250);
}