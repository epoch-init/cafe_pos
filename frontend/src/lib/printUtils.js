/**
 * Isolated iframe print engine.
 * Spawns an off-screen, completely painted iframe before triggering the print
 * dialog to prevent blank white screens in WebKit and Chromium engines.
 */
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
        <title>${cleanTitle}</title>
        <style>
          @page {
            size: 80mm auto;
            margin: 3mm;
          }
          body {
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 11px;
            line-height: 1.35;
            color: #000000;
            background: #ffffff;
            margin: 0;
            padding: 3mm;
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
    }, 2000);
  }, 250);
}