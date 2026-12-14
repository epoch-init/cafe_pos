/**
 * Zero-dependency, client-side vector PDF 1.4 generator for 80mm thermal receipts.
 * Calculates exact bounding box height to fit the receipt tightly without wasted paper.
 */

function escapePdfString(str) {
  return (str || '').replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

export function generateReceiptPdfBytes({
  venueName = 'ZEMEN POS',
  tableName = 'Walk-in',
  serverName = 'Cashier',
  saleId = null,
  items = [],
  subtotal = 0,
  tax = 0,
  total = 0,
  footerText = 'Thank you for dining with us!'
}) {
  const now = new Date();
  const dateStr = `${now.toLocaleDateString()} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;

  // Standard 80mm thermal receipt width: 80mm = ~226.77 points
  const pageWidth = 226;
  const itemHeight = items.length * 22;
  const pageHeight = Math.max(340, 210 + itemHeight);

  const leftMargin = 12;
  const rightMargin = 214;
  const usableWidth = rightMargin - leftMargin;

  const getCharWidth = (fontSize) => fontSize * 0.6;

  let stream = '';

  const writeText = (text, x, y, font = 'F1', size = 8.5) => {
    stream += `BT /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdfString(text)}) Tj ET\n`;
  };

  const writeCentered = (text, y, font = 'F1', size = 8.5) => {
    const textWidth = text.length * getCharWidth(size);
    const x = Math.max(leftMargin, leftMargin + (usableWidth - textWidth) / 2);
    writeText(text, x, y, font, size);
  };

  const writeRow = (leftText, rightText, y, font = 'F1', size = 8.5) => {
    writeText(leftText, leftMargin, y, font, size);
    const rightWidth = rightText.length * getCharWidth(size);
    const x = rightMargin - rightWidth;
    writeText(rightText, x, y, font, size);
  };

  const drawDashedLine = (y) => {
    stream += `[2 2] 0 d 0.5 w ${leftMargin} ${y.toFixed(2)} m ${rightMargin} ${y.toFixed(2)} l S [] 0 d\n`;
  };

  let curY = pageHeight - 20;

  // 1. Establishment Header
  writeCentered(venueName.toUpperCase(), curY, 'F2', 12);
  curY -= 13;
  writeCentered('HOSPITALITY RECEIPT', curY, 'F2', 8);
  curY -= 10;
  writeCentered('Asmara, Eritrea', curY, 'F1', 7.5);
  curY -= 11;

  drawDashedLine(curY);
  curY -= 11;

  // 2. Metadata Lines
  writeRow('Date:', dateStr, curY, 'F1', 7.5);
  curY -= 10;
  writeRow('Server:', `@${serverName}`, curY, 'F1', 7.5);
  curY -= 10;
  writeRow('Destination:', tableName, curY, 'F2', 7.5);
  if (saleId) {
    curY -= 10;
    writeRow('Order #:', `#${saleId}`, curY, 'F1', 7.5);
  }
  curY -= 9;

  drawDashedLine(curY);
  curY -= 11;

  // 3. Items Header
  writeRow('ITEM', 'QTY   PRICE   TOTAL', curY, 'F2', 7.5);
  curY -= 10;

  // 4. Line Items
  items.forEach((item) => {
    const qty = parseFloat(item.qty || 1);
    const price = parseFloat(item.price || item.unit_price || 0);
    const lineTotal = (qty * price).toFixed(2);
    const itemName = item.receipt_name || item.name;

    const maxChars = 22;
    const nameStr = itemName.length > maxChars
      ? itemName.substring(0, maxChars - 2) + '..'
      : itemName;

    writeText(nameStr, leftMargin, curY, 'F2', 8);
    curY -= 9;

    writeRow(`  ${qty}x @${price.toFixed(2)}`, `${lineTotal} Nfk`, curY, 'F1', 7.5);
    curY -= 10;
  });

  drawDashedLine(curY);
  curY -= 12;

  // 5. Totals Section
  writeRow('Subtotal:', `${subtotal.toFixed(2)} Nfk`, curY, 'F1', 8);
  curY -= 10;
  writeRow('Sales Tax (15%):', `${tax.toFixed(2)} Nfk`, curY, 'F1', 8);
  curY -= 13;

  // Highlighted Grand Total Box
  stream += `0.75 w ${leftMargin} ${(curY - 3).toFixed(2)} ${usableWidth} 16 re S\n`;
  writeText('TOTAL DUE:', leftMargin + 4, curY, 'F2', 9.5);
  const totalStr = `${total.toFixed(2)} Nfk`;
  const totalWidth = totalStr.length * getCharWidth(9.5);
  writeText(totalStr, rightMargin - totalWidth - 4, curY, 'F2', 9.5);
  curY -= 18;

  // 6. Footer Note
  drawDashedLine(curY);
  curY -= 12;
  writeCentered(footerText, curY, 'F1', 7);
  curY -= 9;
  writeCentered('*** THANK YOU & COME AGAIN ***', curY, 'F2', 7.5);

  const objects = [];
  const addObject = (content) => {
    objects.push(content);
    return objects.length;
  };

  addObject(`<< /Type /Catalog /Pages 2 0 R >>`);
  addObject(`<< /Type /Pages /Kids [3 0 R] /Count 1 >>`);
  addObject(
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] ` +
    `/Resources << /Font << ` +
    `/F1 << /Type /Font /Subtype /Type1 /BaseFont /Courier >> ` +
    `/F2 << /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold >> ` +
    `>> >> /Contents 4 0 R >>`
  );
  addObject(`<< /Length ${stream.length} >>\nstream\n${stream}endstream`);

  let body = `%PDF-1.4\n%âãÏÓ\n`;
  const xrefOffsets = [];

  for (let i = 0; i < objects.length; i++) {
    xrefOffsets.push(body.length);
    body += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }

  const startXref = body.length;
  body += `xref\n0 ${objects.length + 1}\n`;
  body += `0000000000 65535 f \n`;

  for (let i = 0; i < xrefOffsets.length; i++) {
    body += `${xrefOffsets[i].toString().padStart(10, '0')} 00000 n \n`;
  }

  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${startXref}\n%%EOF\n`;

  return new TextEncoder().encode(body);
}

export function downloadReceiptPdf(receiptData) {
  const bytes = generateReceiptPdfBytes(receiptData);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);

  const destName = (receiptData.tableName || 'WalkIn').replace(/\s+/g, '_');
  const fileName = `Receipt_${destName}_${Date.now()}.pdf`;

  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}