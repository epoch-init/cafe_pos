/**
 * Zero-dependency, standards-compliant ISO/IEC 18004 QR Code generator.
 * Encodes URLs and alphanumeric strings into scannable vector SVG matrices.
 */

// Galois Field GF(256) tables for Reed-Solomon computation
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(function initGaloisField() {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_EXP[i + 255] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 256) x ^= 0x11d; // Polynomial x^8 + x^4 + x^3 + x^2 + 1
  }
})();

function gfMultiply(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

// Version capacities (byte mode, ECC Level M) and RS block configurations
// [Version, Total Codewords, EC Codewords, Num Blocks]
const RS_SPECS = [
  null,
  [1, 26, 10, 1],
  [2, 44, 16, 1],
  [3, 70, 26, 1],
  [4, 100, 36, 2],
  [5, 134, 48, 2],
  [6, 172, 64, 4],
  [7, 196, 72, 4],
  [8, 242, 88, 4],
  [9, 292, 110, 5],
  [10, 346, 130, 5],
];

// Alignment pattern centers for versions 1 to 10
const ALIGNMENT_COORDS = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

function selectVersion(dataLength) {
  for (let v = 1; v <= 10; v++) {
    const spec = RS_SPECS[v];
    const dataCapacity = spec[1] - spec[2];
    // 4 bits mode + 8 bits char count + 8*dataLength <= capacity * 8
    if (dataLength + 2 <= dataCapacity) {
      return v;
    }
  }
  return 10;
}

function encodeData(dataStr, version) {
  const spec = RS_SPECS[version];
  const totalDataBytes = spec[1] - spec[2];
  const utf8Bytes = new TextEncoder().encode(dataStr);

  const bits = [];
  function pushBits(val, len) {
    for (let i = len - 1; i >= 0; i--) {
      bits.push((val >> i) & 1);
    }
  }

  // 1. Mode indicator: 0100 (Byte mode)
  pushBits(0b0100, 4);

  // 2. Character count indicator (8 bits for versions 1-9, 16 bits for version 10+)
  pushBits(utf8Bytes.length, version < 10 ? 8 : 16);

  // 3. Data bytes
  for (let i = 0; i < utf8Bytes.length; i++) {
    pushBits(utf8Bytes[i], 8);
  }

  // 4. Terminator (up to 4 zeroes)
  const maxDataBits = totalDataBytes * 8;
  const termLen = Math.min(4, maxDataBits - bits.length);
  pushBits(0, termLen);

  // 5. Pad to next byte boundary
  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  // 6. Pad bytes (alternating 0xEC and 0x11)
  const padPatterns = [0xec, 0x11];
  let padIdx = 0;
  while (bits.length < maxDataBits) {
    pushBits(padPatterns[padIdx % 2], 8);
    padIdx++;
  }

  // Convert bitstream to bytes
  const dataBytes = new Uint8Array(totalDataBytes);
  for (let i = 0; i < totalDataBytes; i++) {
    let byteVal = 0;
    for (let b = 0; b < 8; b++) {
      byteVal = (byteVal << 1) | bits[i * 8 + b];
    }
    dataBytes[i] = byteVal;
  }

  return dataBytes;
}

function computeReedSolomon(dataBytes, ecCount) {
  // Generate generator polynomial
  const genPoly = new Uint8Array(ecCount + 1);
  genPoly[0] = 1;
  for (let i = 0; i < ecCount; i++) {
    const factor = GF_EXP[i];
    for (let j = i + 1; j > 0; j--) {
      genPoly[j] = genPoly[j] ^ gfMultiply(genPoly[j - 1], factor);
    }
    genPoly[0] = gfMultiply(genPoly[0], factor);
  }
  genPoly.reverse();

  // Synthetic polynomial division
  const result = new Uint8Array(ecCount);
  for (let i = 0; i < dataBytes.length; i++) {
    const feedback = dataBytes[i] ^ result[0];
    for (let j = 0; j < ecCount - 1; j++) {
      result[j] = result[j + 1] ^ gfMultiply(feedback, genPoly[j + 1]);
    }
    result[ecCount - 1] = gfMultiply(feedback, genPoly[ecCount]);
  }

  return result;
}

function buildInterleavedCodewords(dataBytes, version) {
  const spec = RS_SPECS[version];
  const totalCodewords = spec[1];
  const totalEc = spec[2];
  const numBlocks = spec[3];
  const totalData = totalCodewords - totalEc;

  const dataBlockSize = Math.floor(totalData / numBlocks);
  const ecPerBlock = Math.floor(totalEc / numBlocks);

  const dataBlocks = [];
  const ecBlocks = [];

  for (let i = 0; i < numBlocks; i++) {
    const start = i * dataBlockSize;
    const end = i === numBlocks - 1 ? totalData : start + dataBlockSize;
    const slice = dataBytes.slice(start, end);
    dataBlocks.push(slice);
    ecBlocks.push(computeReedSolomon(slice, ecPerBlock));
  }

  const finalStream = [];
  // Interleave data blocks
  for (let byteIdx = 0; byteIdx <= dataBlockSize; byteIdx++) {
    for (let b = 0; b < numBlocks; b++) {
      if (byteIdx < dataBlocks[b].length) {
        finalStream.push(dataBlocks[b][byteIdx]);
      }
    }
  }

  // Interleave error correction blocks
  for (let byteIdx = 0; byteIdx < ecPerBlock; byteIdx++) {
    for (let b = 0; b < numBlocks; b++) {
      if (byteIdx < ecBlocks[b].length) {
        finalStream.push(ecBlocks[b][byteIdx]);
      }
    }
  }

  return finalStream;
}

function createMatrix(version) {
  const size = version * 4 + 17;
  const matrix = Array.from({ length: size }, () => Array(size).fill(null));
  const isReserved = Array.from({ length: size }, () => Array(size).fill(false));

  function setFinder(startR, startC) {
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 7; c++) {
        const isBorder = r === 0 || r === 6 || c === 0 || c === 6;
        const isCenter = r >= 2 && r <= 4 && c >= 2 && c <= 4;
        matrix[startR + r][startC + c] = isBorder || isCenter ? 1 : 0;
        isReserved[startR + r][startC + c] = true;
      }
    }
    // Separator border
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        if (r === -1 || r === 7 || c === -1 || c === 7) {
          const row = startR + r;
          const col = startC + c;
          if (row >= 0 && row < size && col >= 0 && col < size) {
            matrix[row][col] = 0;
            isReserved[row][col] = true;
          }
        }
      }
    }
  }

  // 1. Top-left, top-right, bottom-left finders
  setFinder(0, 0);
  setFinder(0, size - 7);
  setFinder(size - 7, 0);

  // 2. Timing patterns (Row 6 and Col 6)
  for (let i = 8; i < size - 8; i++) {
    const val = i % 2 === 0 ? 1 : 0;
    if (!isReserved[6][i]) {
      matrix[6][i] = val;
      isReserved[6][i] = true;
    }
    if (!isReserved[i][6]) {
      matrix[i][6] = val;
      isReserved[i][6] = true;
    }
  }

  // 3. Alignment patterns (version >= 2)
  const coords = ALIGNMENT_COORDS[version];
  for (let i = 0; i < coords.length; i++) {
    for (let j = 0; j < coords.length; j++) {
      const r = coords[i];
      const c = coords[j];
      // Skip if overlaps finder
      if (
        (r <= 8 && c <= 8) ||
        (r <= 8 && c >= size - 8) ||
        (r >= size - 8 && c <= 8)
      ) {
        continue;
      }

      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const isEdge = Math.abs(dr) === 2 || Math.abs(dc) === 2;
          const isCenter = dr === 0 && dc === 0;
          matrix[r + dr][c + dc] = isEdge || isCenter ? 1 : 0;
          isReserved[r + dr][c + dc] = true;
        }
      }
    }
  }

  // 4. Dark module (always at row 4*V + 9, col 8)
  matrix[size - 8][8] = 1;
  isReserved[size - 8][8] = true;

  // 5. Reserve format information areas
  for (let i = 0; i < 9; i++) {
    if (i !== 6) isReserved[8][i] = true;
    if (i !== 6) isReserved[i][8] = true;
  }
  for (let i = size - 8; i < size; i++) {
    isReserved[8][i] = true;
    isReserved[i][8] = true;
  }

  return { matrix, isReserved, size };
}

function placeCodewords(matrix, isReserved, size, codewords) {
  // Convert codewords to bits
  const bits = [];
  for (let i = 0; i < codewords.length; i++) {
    for (let b = 7; b >= 0; b--) {
      bits.push((codewords[i] >> b) & 1);
    }
  }

  let bitIdx = 0;
  let upwards = true;

  for (let right = size - 1; right > 0; right -= 2) {
    // Column 6 is the vertical timing pattern, skip it
    if (right === 6) right--;

    const rows = upwards
      ? Array.from({ length: size }, (_, i) => size - 1 - i)
      : Array.from({ length: size }, (_, i) => i);

    for (const r of rows) {
      for (const c of [right, right - 1]) {
        if (!isReserved[r][c]) {
          const bit = bitIdx < bits.length ? bits[bitIdx] : 0;
          matrix[r][c] = bit;
          bitIdx++;
        }
      }
    }
    upwards = !upwards;
  }
}

function applyMaskAndFormat(matrix, isReserved, size) {
  // Use standard Mask 0: (row + col) % 2 == 0
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!isReserved[r][c]) {
        if ((r + c) % 2 === 0) {
          matrix[r][c] ^= 1;
        }
      }
    }
  }

  // Precomputed 15-bit format information for ECC Level M, Mask 0: 0b101010000010010
  // Standard format string: Level M (00) + Mask 0 (000) with BCH and XOR 0x5412
  const formatBits = [1, 0, 1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0];

  // Write format info around top-left finder
  for (let i = 0; i < 6; i++) matrix[8][i] = formatBits[i];
  matrix[8][7] = formatBits[6];
  matrix[8][8] = formatBits[7];
  matrix[7][8] = formatBits[8];
  for (let i = 9; i < 15; i++) matrix[14 - i][8] = formatBits[i];

  // Write format info split between top-right and bottom-left finders
  for (let i = 0; i < 8; i++) matrix[size - 1 - i][8] = formatBits[i];
  for (let i = 0; i < 7; i++) matrix[8][size - 7 + i] = formatBits[8 + i];
}

/**
 * Generates an ISO-compliant SVG string representing the text payload.
 * Includes a mandatory 4-module white quiet zone for smartphone camera detection.
 */
export function generateQrSvg(text, size = 200) {
  if (!text) return '';
  const cleanText = text.trim();
  const version = selectVersion(cleanText.length);
  const dataBytes = encodeData(cleanText, version);
  const codewords = buildInterleavedCodewords(dataBytes, version);

  const { matrix, isReserved, size: matrixSize } = createMatrix(version);
  placeCodewords(matrix, isReserved, matrixSize, codewords);
  applyMaskAndFormat(matrix, isReserved, matrixSize);

  // Mandatory 4-module quiet zone (white border) around the QR code
  const quietZone = 4;
  const fullSize = matrixSize + quietZone * 2;

  let rects = '';
  for (let r = 0; r < matrixSize; r++) {
    for (let c = 0; c < matrixSize; c++) {
      if (matrix[r][c] === 1) {
        rects += `<rect x="${c + quietZone}" y="${r + quietZone}" width="1" height="1" fill="#000000" />`;
      }
    }
  }

  return `
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fullSize} ${fullSize}" width="${size}" height="${size}" shape-rendering="crispEdges">
      <rect width="${fullSize}" height="${fullSize}" fill="#ffffff" />
      ${rects}
    </svg>
  `.trim();
}