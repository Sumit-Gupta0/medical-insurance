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
/**
 * Detect vertical columns by analyzing word horizontal density projection.
 */
function detectColumnSplits(words, pageWidth) {
  if (!words || words.length === 0) return [];

  const numBins = 100;
  const bins = new Array(numBins).fill(0);

  words.forEach(w => {
    const x0 = Math.max(0, Math.min(numBins - 1, Math.floor((w.bbox.x0 / pageWidth) * numBins)));
    const x1 = Math.max(0, Math.min(numBins - 1, Math.ceil((w.bbox.x1 / pageWidth) * numBins)));
    const weight = w.bbox.y1 - w.bbox.y0;
    for (let i = x0; i <= x1; i++) {
      bins[i] += weight;
    }
  });

  // Smooth horizontal projections
  const smoothed = [...bins];
  for (let i = 1; i < numBins - 1; i++) {
    smoothed[i] = (bins[i - 1] + bins[i] + bins[i + 1]) / 3;
  }

  const splits = [];
  const threshold = Math.max(...smoothed) * 0.15; // 15% of peak density
  
  let inValley = false;
  let valleyStart = -1;

  for (let i = 15; i <= 85; i++) {
    if (smoothed[i] < threshold) {
      if (!inValley) {
        inValley = true;
        valleyStart = i;
      }
    } else {
      if (inValley) {
        const valleyCenter = Math.round((valleyStart + i - 1) / 2);
        splits.push((valleyCenter / numBins) * pageWidth);
        inValley = false;
      }
    }
  }
  if (inValley) {
    const valleyCenter = Math.round((valleyStart + 85) / 2);
    splits.push((valleyCenter / numBins) * pageWidth);
  }

  // Filter splits that are too close (at least 20% of page width gap)
  const finalSplits = [];
  splits.forEach(s => {
    if (finalSplits.length === 0 || (s - finalSplits[finalSplits.length - 1]) > pageWidth * 0.2) {
      finalSplits.push(s);
    }
  });

  return finalSplits;
}

/**
 * Detect record boundaries using Tesseract's word-level bounding boxes.
 * Handles single-column layouts and multi-column grid layouts dynamically.
 */
/**
 * Detect record boundaries using Tesseract's word-level bounding boxes.
 * Strategy: Locate sequence numbers (e.g. 1 to 10, or 43 to 51) followed by capitalized names.
 * Cluster them into columns and sort vertically to compute clean grid box boundaries.
 */
export function detectRecordBoundaries(tesseractData) {
  const { words } = tesseractData;
  if (!words || words.length === 0) return null;

  // 1. Calculate page dimensions
  const pageWidth = Math.max(...words.map(w => w.bbox.x1)) + 10;
  const pageHeight = Math.max(...words.map(w => w.bbox.y1)) + 10;

  console.log(`[LayoutAnalysis] Page dimensions: ${pageWidth}x${pageHeight}. Total words: ${words.length}`);

  // 2. Identify candidate record header anchors
  // Note: We use Tesseract's natural word ordering (reading order flow) because global sorting
  // by coordinate thresholds breaks horizontal text reading flow, separating record numbers from names.
  const candidates = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const text = w.text.trim();
    
    // Find numeric prefix or standalone numbers
    const numMatch = text.match(/^(\d{1,3})(.*)$/);
    if (!numMatch) continue;

    const num = parseInt(numMatch[1], 10);
    if (num <= 0 || num > 300) continue; // Skip implausible sequence numbers

    let isFollowedByName = false;
    const rest = numMatch[2].replace(/[\s.,\-()[\]|\\/]+/g, '').trim();

    // Strategy A: Name is attached directly to the number in the same word (e.g., "43Charlor" or "43.Charlor")
    if (rest.length >= 2 && /^[a-zA-Z]+$/.test(rest)) {
      isFollowedByName = true;
    } else {
      // Strategy B: Name is in the next few words in reading order
      for (let j = 1; j <= 3; j++) {
        if (i + j < words.length) {
          const nextWord = words[i + j];
          const nextText = nextWord.text.trim();
          // Skip common formatting symbols
          if (/^[\s.,\-()[\]|\\/]+$/.test(nextText)) continue;
          
          // Exclude common keywords/states/units to avoid false-positive headers
          const upperText = nextText.toUpperCase();
          const blacklist = [
            'YES', 'NO', 'US', 'UK', 'CA', 'TX', 'GA', 'NY', 'FL', 'IL',
            'MALE', 'FEMALE', 'NOT', 'AVAILABLE', 'GIVEN', 'COM', 'NET', 'ORG',
            'AND', 'THE', 'FOR', 'HEIGHT', 'WEIGHT'
          ];
          if (blacklist.includes(upperText)) continue;

          // Check if name-like word (letters only, length >= 2)
          if (/^[a-zA-Z]{2,20}$/.test(nextText)) {
            isFollowedByName = true;
            break;
          }
        }
      }
    }

    if (isFollowedByName) {
      candidates.push({
        recordNo: num,
        x: (w.bbox.x0 + w.bbox.x1) / 2,
        y: (w.bbox.y0 + w.bbox.y1) / 2,
        bbox: w.bbox,
        wordIndex: i,
        text: text
      });
    }
  }

  // Filter duplicates: keep only the first candidate for each unique record number
  const uniqueCandidates = [];
  const seenNums = new Set();
  candidates.forEach(c => {
    if (!seenNums.has(c.recordNo)) {
      seenNums.add(c.recordNo);
      uniqueCandidates.push(c);
    }
  });

  console.log(`[LayoutAnalysis] Found ${uniqueCandidates.length} unique record header candidates:`, uniqueCandidates.map(c => `${c.recordNo}(x:${Math.round(c.x)},y:${Math.round(c.y)})`));

  if (uniqueCandidates.length === 0) {
    console.log('[LayoutAnalysis] No candidate record headers found.');
    return null;
  }

  // 3. Sequential Filtering (Dense sliding window of size 30 to remove age/zip/height outliers)
  let bestStart = 1;
  let maxCount = 0;
  const candidateNums = uniqueCandidates.map(c => c.recordNo);

  candidateNums.forEach(startVal => {
    const count = uniqueCandidates.filter(c => c.recordNo >= startVal && c.recordNo < startVal + 30).length;
    if (count > maxCount) {
      maxCount = count;
      bestStart = startVal;
    }
  });

  let activeAnchors = uniqueCandidates;
  if (maxCount >= 3) {
    activeAnchors = uniqueCandidates.filter(c => c.recordNo >= bestStart && c.recordNo < bestStart + 30);
    console.log(`[LayoutAnalysis] Filtered to dense sequence block [${bestStart} - ${bestStart+29}]. Kept ${activeAnchors.length} anchors.`);
  }

  if (activeAnchors.length === 0) return null;

  // 4. Cluster anchors into columns based on X coordinate
  const colClusters = [];
  activeAnchors.sort((a, b) => a.x - b.x);

  activeAnchors.forEach(anchor => {
    let added = false;
    for (const col of colClusters) {
      const avgX = col.reduce((sum, item) => sum + item.x, 0) / col.length;
      if (Math.abs(anchor.x - avgX) < pageWidth * 0.15) {
        col.push(anchor);
        added = true;
        break;
      }
    }
    if (!added) {
      colClusters.push([anchor]);
    }
  });

  // Sort columns left-to-right by average X coordinate
  colClusters.sort((colA, colB) => {
    const avgA = colA.reduce((sum, item) => sum + item.x, 0) / colA.length;
    const avgB = colB.reduce((sum, item) => sum + item.x, 0) / colB.length;
    return avgA - avgB;
  });

  const numColumns = colClusters.length;
  console.log(`[LayoutAnalysis] Clustered into ${numColumns} columns.`);

  // Assign column index and sort each column vertically (top-to-bottom)
  const columnsData = colClusters.map((col, colIdx) => {
    col.sort((a, b) => a.y - b.y);
    col.forEach(anchor => {
      anchor.colIdx = colIdx;
    });
    const avgX = col.reduce((sum, item) => sum + item.x, 0) / col.length;
    return { colIdx, avgX, anchors: col };
  });

  // 5. Compute dynamic bounding box bounds for each cell
  const allRecordBBoxes = [];

  // Compute column X-splits dynamically
  const colSplits = [];
  for (let i = 0; i < numColumns - 1; i++) {
    colSplits.push((columnsData[i].avgX + columnsData[i + 1].avgX) / 2);
  }

  columnsData.forEach((colData) => {
    const { colIdx, anchors } = colData;
    
    // Set X bounds for this column
    const x0 = colIdx === 0 ? 0 : Math.max(0, colSplits[colIdx - 1]);
    const x1 = colIdx === numColumns - 1 ? pageWidth : Math.min(pageWidth, colSplits[colIdx]);

    anchors.forEach((anchor, rowIdx) => {
      // Set Y bounds for this cell based on consecutive anchors in this column
      let y0 = 0;
      if (rowIdx === 0) {
        // Start slightly above the header anchor
        y0 = Math.max(0, anchor.y - 45);
      } else {
        const prevAnchor = anchors[rowIdx - 1];
        y0 = (prevAnchor.y + anchor.y) / 2;
      }

      let y1 = pageHeight;
      if (rowIdx < anchors.length - 1) {
        const nextAnchor = anchors[rowIdx + 1];
        y1 = (anchor.y + nextAnchor.y) / 2;
      } else {
        // Last row extends a bit further down, or up to page height
        y1 = Math.min(pageHeight, anchor.y + 400);
      }

      allRecordBBoxes.push({
        recordNo: anchor.recordNo,
        bbox: {
          x0: Math.round(x0),
          y0: Math.round(y0),
          x1: Math.round(x1),
          y1: Math.round(y1)
        },
        lineText: anchor.text,
        colIdx: colIdx,
        y0_sorting: anchor.y
      });
    });
  });

  // 6. Sort boxes in final reading order: Column-by-column, top-to-bottom
  allRecordBBoxes.sort((a, b) => {
    if (a.colIdx !== b.colIdx) return a.colIdx - b.colIdx;
    return a.y0_sorting - b.y0_sorting;
  });

  console.log(`[LayoutAnalysis] Calculated ${allRecordBBoxes.length} record cell boxes:`, allRecordBBoxes.map(b => `[Record #${b.recordNo}: col:${b.colIdx}, bbox:(${b.bbox.x0},${b.bbox.y0}) to (${b.bbox.x1},${b.bbox.y1})]`));

  return allRecordBBoxes;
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
