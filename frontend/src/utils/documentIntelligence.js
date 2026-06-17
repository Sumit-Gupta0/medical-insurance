/**
 * Document Intelligence Platform
 * Handles layout analysis, record segmentation, confidence scoring,
 * and semantic validation for medical insurance documents.
 */

// ─────────────────────────────────────────────────────────────────
// 1. LAYOUT & RECORD SEGMENTATION
// ─────────────────────────────────────────────────────────────────

/**
 * Detect record boundaries using Tesseract's word-level bounding boxes.
 * Strategy: A new record starts when a line begins with a 1-3 digit number
 * (or an OCR near-miss: a single char like 'e','o','s' that looks like a digit)
 * followed by a name-like word.
 *
 * Returns an array of { recordNo, bbox:{x0,y0,x1,y1}, lineText }
 */
export function detectRecordBoundaries(tesseractData) {
  const { words, lines } = tesseractData;
  if (!lines || lines.length === 0) return null;

  const recordStarts = []; // { lineIndex, recordNo, y0 }

  lines.forEach((line, idx) => {
    const lineText = line.text.trim();
    // Match: starts with 1-3 digits OR OCR-typo single letter, then a space + letter
    const match = lineText.match(/^([0-9]{1,3}|[oOeEsSlI])\s+[A-Za-z]/);
    if (match) {
      // Determine if it really looks like a sequence number (not middle of text)
      const candidate = match[1];
      const num = parseInt(candidate, 10);
      // Accept if digit OR if single-letter that maps to digit (ocr typo)
      const isDigit = /^[0-9]+$/.test(candidate);
      const isOcrTypo = /^[oOeEsSlI]$/.test(candidate); // 0→o, 6→e/G, 5→s/S, 1→l/I
      if (isDigit || isOcrTypo) {
        recordStarts.push({
          lineIndex: idx,
          recordNo: isDigit ? num : null,
          y0: line.bbox.y0,
          x0: line.bbox.x0,
          lineText,
        });
      }
    }
  });

  if (recordStarts.length === 0) return null;

  // Build bounding boxes per record
  const imageHeight = tesseractData.hocr ? 9999 : (words.length > 0 ? Math.max(...words.map(w => w.bbox.y1)) + 20 : 9999);

  const recordBBoxes = recordStarts.map((start, i) => {
    const nextStart = recordStarts[i + 1];
    const y1 = nextStart ? nextStart.y0 - 2 : imageHeight;
    return {
      recordNo: start.recordNo,
      bbox: { x0: 0, y0: start.y0, x1: 99999, y1 },
      lineText: start.lineText,
    };
  });

  return recordBBoxes;
}

/**
 * Crop a record from an image file using HTML5 Canvas.
 * Returns a Blob (PNG).
 */
export async function cropRecordFromImage(imageFile, bbox) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(imageFile);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const x0 = Math.max(0, bbox.x0);
      const y0 = Math.max(0, bbox.y0);
      const x1 = Math.min(img.width, bbox.x1 === 99999 ? img.width : bbox.x1);
      const y1 = Math.min(img.height, bbox.y1);
      const w = x1 - x0;
      const h = y1 - y0;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, x0, y0, w, h, 0, 0, w, h);
      canvas.toBlob(blob => {
        URL.revokeObjectURL(url);
        resolve(blob);
      }, 'image/png');
    };
    img.onerror = reject;
    img.src = url;
  });
}

// ─────────────────────────────────────────────────────────────────
// 2. CONFIDENCE SCORING
// ─────────────────────────────────────────────────────────────────

/**
 * Given a Tesseract result and an extracted field value,
 * find the words in Tesseract output that match and average their confidence.
 * Returns 0–100.
 */
export function computeFieldConfidence(tesseractWords, fieldValue) {
  if (!fieldValue || !tesseractWords || tesseractWords.length === 0) return 0;
  const val = fieldValue.toString().trim().toLowerCase();
  if (val === '' || val === 'not available' || val === 'not given') return 100;

  // Find tesseract words that appear in the field value
  const matched = tesseractWords.filter(w =>
    val.includes(w.text.trim().toLowerCase()) && w.text.trim().length > 1
  );

  if (matched.length === 0) return 75; // AI inferred, no direct match, give moderate confidence
  const avg = matched.reduce((sum, w) => sum + w.confidence, 0) / matched.length;
  return Math.round(avg);
}

/**
 * Build a confidence map for all fields in a record.
 */
export function buildConfidenceMap(record, tesseractWords) {
  const confidenceMap = {};
  const keys = Object.keys(record).filter(k => !k.startsWith('_'));
  keys.forEach(key => {
    confidenceMap[key] = computeFieldConfidence(tesseractWords, record[key]);
  });
  return confidenceMap;
}

// ─────────────────────────────────────────────────────────────────
// 3. VALIDATION ENGINE
// ─────────────────────────────────────────────────────────────────

const FIELD_LABELS = {
  imageName: 'IMAGE NAME',
  recordNo: 'RECORD NO',
  customerName: 'CUSTOMER NAME',
  emailAddress: 'EMAIL ADDRESS',
  resAddress: 'RES_ADDRESS',
  city1: 'CITY_1',
  state1: 'STATE_1',
  zip1: 'ZIP_1',
  phNo1: 'PH_NO1',
  country1: 'COUNTRY_1',
  sex1: 'SEX_1',
  dBirth: 'D_BIRTH',
  height: 'HEIGHT',
  weight: 'WEIGHT',
  bloodGp: 'BLOOD GP',
  billerName: 'BILLER NAME',
  shipperName: 'SHIPPER NAME',
  city2: 'CITY_2',
  state2: 'STATE_2',
  zip2: 'ZIP_2',
  country2: 'COUNTRY_2',
  phNo2: 'PH_NO2',
  alcoholic: 'ALCOHOLIC',
  smoker: 'SMOKER',
  pastSurg: 'PAST SURG',
  diabetic: 'DIABETIC',
  allergiesed: 'ALLERGIESED',
  policyNo: 'POLICY NO',
  dbLifeAssure: 'D_B_LIFE ASSURE',
  pInst: 'P_INST',
  namePHolder: 'NAME_P_HOLDER',
  stmName: 'STM NAME',
  stmCode: 'STM CODE',
  dob: 'DOB',
  sex2: 'SEX_2',
  cardName: 'CARD NAME',
  medicine: 'MEDICINE',
  dosage: 'DOSAGE',
  tablets: 'TABLETS',
  pillRate: 'PILL RATE',
  cost: 'COST',
  shippingCost: 'SHIPPING COST',
  totalAmt: 'TOTAL AMT',
};

const VALIDATION_ORDER = [
  'imageName', 'recordNo', 'customerName', 'emailAddress', 'resAddress',
  'city1', 'state1', 'zip1', 'phNo1', 'country1', 'sex1', 'dBirth',
  'height', 'weight', 'bloodGp', 'billerName', 'shipperName', 'city2',
  'state2', 'zip2', 'country2', 'phNo2', 'alcoholic', 'smoker',
  'pastSurg', 'diabetic', 'allergiesed', 'policyNo', 'dbLifeAssure',
  'pInst', 'namePHolder', 'stmName', 'stmCode', 'dob', 'sex2',
  'cardName', 'medicine', 'dosage', 'tablets', 'pillRate', 'cost',
  'shippingCost', 'totalAmt',
];

/**
 * Full Validation Engine — never modifies values, only generates remarks.
 * Returns { remark, issues, isRejected, confidenceMap }
 */
export function validateAndRemark(record, tesseractWords = []) {
  const issues = []; // { key, type: 'invalid'|'missing', label }
  const isBlank = v => !v || v.toString().trim() === '' || v.toString().trim().toLowerCase() === 'not given';

  VALIDATION_ORDER.forEach(key => {
    const label = FIELD_LABELS[key] || key;
    const blank = isBlank(record[key]);
    let invalid = false;

    if (!blank) {
      const val = record[key].toString().trim();
      switch (key) {
        case 'emailAddress':
          invalid = (val.match(/@/g) || []).length !== 1 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);
          break;
        case 'customerName':
        case 'billerName':
        case 'shipperName':
        case 'namePHolder':
        case 'city1':
        case 'city2':
          invalid = !/^[a-zA-Z.\s]+$/.test(val);
          break;
        case 'stmName':
          invalid = /@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val);
          break;
        case 'dBirth':
        case 'dob':
        case 'dbLifeAssure':
          invalid = !/^\d{2}\/\d{2}\/\d{4}$/.test(val) &&
            !/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+[A-Za-z]+\s+\d{1,2}[,\s]+\d{4}$/i.test(val);
          break;
        case 'alcoholic':
        case 'smoker':
        case 'pastSurg':
        case 'diabetic':
        case 'allergiesed':
          invalid = val.toUpperCase() !== 'YES' && val.toUpperCase() !== 'NO';
          break;
        case 'zip1':
        case 'zip2':
          invalid = !/^\d{4,7}$/.test(val);
          break;
        case 'phNo1':
        case 'phNo2':
          invalid = !/^\d{7,10}$/.test(val);
          break;
        default:
          break;
      }
    }

    if (blank) {
      issues.push({ key, type: 'missing', label, remark: `${label} Not Given` });
    } else if (invalid) {
      issues.push({ key, type: 'invalid', label, remark: `${label} Invalid` });
    }
  });

  const totalIssues = issues.length;
  const isRejected = totalIssues >= 4;

  let remarkParts = issues.map(i => i.remark);
  if (isRejected) remarkParts.push('REJECT');

  const remark = remarkParts.length === 0 ? 'Available' : remarkParts.join(', ');
  const confidenceMap = tesseractWords.length > 0 ? buildConfidenceMap(record, tesseractWords) : {};

  // Tag low-confidence fields (below 70%)
  const lowConfidenceFields = Object.entries(confidenceMap)
    .filter(([, score]) => score > 0 && score < 70)
    .map(([key]) => key);

  return { remark, issues, isRejected, confidenceMap, lowConfidenceFields, totalIssues };
}

// ─────────────────────────────────────────────────────────────────
// 4. BATCH QUEUE UTILITIES
// ─────────────────────────────────────────────────────────────────

/**
 * Sleep utility for rate-limit throttling.
 */
export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Retry wrapper with exponential backoff.
 * Handles 429 Too Many Requests by waiting 60s before retry.
 */
export async function withRetry(fn, retries = 3, label = 'operation') {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const is429 = err.message && (err.message.includes('429') || err.message.toLowerCase().includes('quota'));
      if (is429 && attempt < retries) {
        console.warn(`[DocumentIntelligence] Rate limit hit on ${label}. Waiting 65s before retry ${attempt}/${retries}...`);
        await sleep(65000);
      } else if (attempt < retries) {
        console.warn(`[DocumentIntelligence] Error on ${label} (attempt ${attempt}): ${err.message}. Retrying in 3s...`);
        await sleep(3000);
      } else {
        throw err;
      }
    }
  }
}
