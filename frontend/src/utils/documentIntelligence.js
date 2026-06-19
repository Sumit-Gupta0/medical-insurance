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
 * Load an image file into canvas and read it as a cv.Mat.
 */
async function loadImageToMat(imageFile) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(imageFile);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      try {
        const src = window.cv.imread(canvas);
        resolve({ src, width: img.width, height: img.height });
      } catch (err) {
        reject(err);
      }
    };
    img.onerror = reject;
    img.src = url;
  });
}

/**
 * Merge adjacent coordinate peaks within a gap threshold.
 */
function mergeLineCoordinates(coords, maxGap) {
  if (coords.length === 0) return [];
  coords.sort((a, b) => a - b);
  
  const merged = [];
  let currentGroup = [coords[0]];
  
  for (let i = 1; i < coords.length; i++) {
    const val = coords[i];
    const prev = coords[i - 1];
    if (val - prev <= maxGap) {
      currentGroup.push(val);
    } else {
      const avg = currentGroup.reduce((sum, v) => sum + v, 0) / currentGroup.length;
      merged.push(avg);
      currentGroup = [val];
    }
  }
  if (currentGroup.length > 0) {
    const avg = currentGroup.reduce((sum, v) => sum + v, 0) / currentGroup.length;
    merged.push(avg);
  }
  
  return merged;
}

/**
 * Segment page into column/row grid cells using OpenCV morphological line extraction.
 */
export async function detectGridUsingOpenCV(imageFile, tesseractData) {
  if (typeof window === 'undefined' || !window.cv || !window.cv.Mat) {
    console.warn('[OpenCV] cv is not initialized/loaded yet.');
    return null;
  }
  const cv = window.cv;
  
  let srcMatData;
  try {
    srcMatData = await loadImageToMat(imageFile);
  } catch (err) {
    console.warn('[OpenCV] Failed to load image to cv.Mat:', err.message);
    return null;
  }
  
  const { src, width, height } = srcMatData;
  
  try {
    let gray = new cv.Mat();
    cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY, 0);
    
    let thresh = new cv.Mat();
    cv.adaptiveThreshold(gray, thresh, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, 15, 2);
    
    // Find vertical lines
    let vertical = thresh.clone();
    let verticalSize = Math.max(5, Math.round(vertical.rows / 60)); // Robust ~1.6% of page height
    let verticalStructure = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(1, verticalSize));
    cv.erode(vertical, vertical, verticalStructure);
    cv.dilate(vertical, vertical, verticalStructure);
    
    // Find horizontal lines
    let horizontal = thresh.clone();
    let horizontalSize = Math.max(5, Math.round(horizontal.cols / 60)); // Robust ~1.6% of page width
    let horizontalStructure = cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(horizontalSize, 1));
    cv.erode(horizontal, horizontal, horizontalStructure);
    cv.dilate(horizontal, horizontal, horizontalStructure);
    
    // X-Projection
    const xProj = new Array(width).fill(0);
    for (let c = 0; c < width; c++) {
      let sum = 0;
      for (let r = 0; r < height; r++) {
        if (vertical.ucharPtr(r, c)[0] > 0) {
          sum++;
        }
      }
      xProj[c] = sum;
    }
    
    // Y-Projection
    const yProj = new Array(height).fill(0);
    for (let r = 0; r < height; r++) {
      let sum = 0;
      for (let c = 0; c < width; c++) {
        if (horizontal.ucharPtr(r, c)[0] > 0) {
          sum++;
        }
      }
      yProj[r] = sum;
    }
    
    gray.delete();
    thresh.delete();
    vertical.delete();
    horizontal.delete();
    verticalStructure.delete();
    horizontalStructure.delete();
    src.delete();
    
    const vDividerThreshold = height * 0.35; // 35% — only detect actual printed grid lines, not text-stroke noise
    const rawVDividers = [];
    for (let x = 0; x < width; x++) {
      if (xProj[x] > vDividerThreshold) {
        rawVDividers.push(x);
      }
    }
    
    const hDividerThreshold = width * 0.35; // 35% — only detect actual printed horizontal borders
    const rawHDividers = [];
    for (let y = 0; y < height; y++) {
      if (yProj[y] > hDividerThreshold) {
        rawHDividers.push(y);
      }
    }
    
    const vDividers = mergeLineCoordinates(rawVDividers, width * 0.05);
    const hDividers = mergeLineCoordinates(rawHDividers, height * 0.05);
    
    console.log('[OpenCV] Merged vertical dividers:', vDividers);
    console.log('[OpenCV] Merged horizontal dividers:', hDividers);
    
    if (vDividers.length === 0) {
      console.log('[OpenCV] No vertical split lines detected. Falling back.');
      return null;
    }
    
    const xSplits = [0, ...vDividers, width];
    xSplits.sort((a, b) => a - b);
    
    const ySplits = [0, ...hDividers, height];
    ySplits.sort((a, b) => a - b);
    
    const cells = [];
    const numColumns = xSplits.length - 1;
    const numRows = ySplits.length - 1;
    
    for (let colIdx = 0; colIdx < numColumns; colIdx++) {
      for (let rowIdx = 0; rowIdx < numRows; rowIdx++) {
        const x0 = xSplits[colIdx];
        const x1 = xSplits[colIdx + 1];
        const y0 = ySplits[rowIdx];
        const y1 = ySplits[rowIdx + 1];
        
        if ((x1 - x0) < 40 || (y1 - y0) < 40) continue;
        
        cells.push({
          bbox: {
            x0: Math.round(x0),
            y0: Math.round(y0),
            x1: Math.round(x1),
            y1: Math.round(y1)
          },
          colIdx,
          rowIdx,
          recordNo: null
        });
      }
    }
    
    cells.sort((a, b) => {
      if (a.colIdx !== b.colIdx) return a.colIdx - b.colIdx;
      return a.bbox.y0 - b.bbox.y0;
    });
    
    // Map record number from tesseract anchors if provided
    if (tesseractData && tesseractData.words) {
      cells.forEach(cell => {
        const box = cell.bbox;
        const matchingWords = tesseractData.words.filter(w => {
          const wx = (w.bbox.x0 + w.bbox.x1) / 2;
          const wy = (w.bbox.y0 + w.bbox.y1) / 2;
          return wx >= box.x0 && wx <= box.x1 && wy >= box.y0 && wy <= box.y1;
        });
        
        for (let i = 0; i < matchingWords.length; i++) {
          const w = matchingWords[i];
          const text = w.text.trim();
          const numMatch = text.match(/^(\d{1,3})(.*)$/);
          if (numMatch) {
            const num = parseInt(numMatch[1], 10);
            if (num > 0 && num <= 300) {
              cell.recordNo = num;
              break;
            }
          }
        }
      });
    }
    
    // Fill sequentially
    for (let i = 0; i < cells.length; i++) {
      if (!cells[i].recordNo) {
        if (i > 0 && cells[i - 1].recordNo) {
          cells[i].recordNo = cells[i - 1].recordNo + 1;
        } else {
          cells[i].recordNo = i + 1;
        }
      }
    }
    
    return cells;
  } catch (err) {
    console.error('[OpenCV] Error during grid detection:', err);
    return null;
  }
}

function isNameLike(text) {
  if (!text) return false;
  // Clean word by stripping leading/trailing punctuation and symbols
  const t = text.replace(/^[\s.,\-()[\]|\\/:_]+/, '').replace(/[\s.,\-()[\]|\\/:_]+$/, '').trim();
  if (t.length < 2) return false;
  // Reject numbers/dates/currency
  if (/^\d+$/.test(t) || /^\d{2}\/\d{2}\/\d{4}$/.test(t) || /^\$\d+/.test(t)) return false;
  
  const upper = t.toUpperCase();
  const blacklist = [
    'YES', 'NO', 'US', 'UK', 'CA', 'TX', 'GA', 'NY', 'FL', 'IL',
    'MALE', 'FEMALE', 'NOT', 'AVAILABLE', 'GIVEN', 'COM', 'NET', 'ORG',
    'AND', 'THE', 'FOR', 'HEIGHT', 'WEIGHT', 'TOTAL', 'AMT', 'REMARK'
  ];
  if (blacklist.includes(upper)) return false;
  
  // As long as it contains some letters, it is name-like (handles OCR typos like B4RRY)
  return /[a-zA-Z]/.test(t);
}

/**
 * Detect record boundaries using Tesseract's word-level bounding boxes.
 * Handles single-column layouts and multi-column grid layouts dynamically.
 * Attempts OpenCV-based grid line detection first.
 */
// Helper to reconstruct words from blocks if they are not pre-populated
function getWordsFromBlocks(blocks) {
  if (!blocks) return [];
  const words = [];
  blocks.forEach(block => {
    if (block.paragraphs) {
      block.paragraphs.forEach(para => {
        if (para.lines) {
          para.lines.forEach((line) => {
            if (line.words) {
              line.words.forEach((word, indexInLine) => {
                word.indexInLine = indexInLine;
                word.totalWordsInLine = line.words.length;
                words.push(word);
              });
            }
          });
        }
      });
    }
  });
  return words;
}

/**
 * Detect record boundaries using Tesseract's word-level bounding boxes.
 * Handles single-column layouts and multi-column grid layouts dynamically.
 * Attempts OpenCV-based grid line detection first.
 */
export async function detectRecordBoundaries(tesseractData, imageFile) {
  // Reconstruct words from blocks if missing or empty
  if ((!tesseractData.words || tesseractData.words.length === 0) && tesseractData.blocks) {
    tesseractData.words = getWordsFromBlocks(tesseractData.blocks);
  }

  // 1. Attempt OpenCV-based physical line segmentation
  if (imageFile) {
    try {
      const openCvBBoxes = await detectGridUsingOpenCV(imageFile, tesseractData);
      if (openCvBBoxes && openCvBBoxes.length > 0) {
        console.log(`[LayoutAnalysis] OpenCV successfully segmented ${openCvBBoxes.length} cells.`);
        return openCvBBoxes;
      }
    } catch (cvErr) {
      console.warn('[LayoutAnalysis] OpenCV segmented grid retrieval failed. Falling back to text anchors:', cvErr.message);
    }
  }

  // 2. Fallback to text anchors (Header-Anchor clustering)
  const { words } = tesseractData;
  if (!words || words.length === 0) return null;

  const pageWidth = Math.max(...words.map(w => w.bbox.x1)) + 10;
  const pageHeight = Math.max(...words.map(w => w.bbox.y1)) + 10;

  console.log(`[LayoutAnalysis] Page dimensions: ${pageWidth}x${pageHeight}. Total words: ${words.length}`);

  // Identify candidate record anchors (both Primary numbers and Secondary misreads)
  const candidates = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const text = w.text.trim();
    
    // Heuristic 1: Must be near the start of its line
    if (w.indexInLine > 1) continue;

    // Clean text by stripping leading/trailing non-alphanumeric chars (e.g. .2 or 3.)
    const cleanedText = text.replace(/^[^a-zA-Z\d]+/, '').replace(/[^a-zA-Z\d]+$/, '').trim();
    if (cleanedText.length === 0) continue;
    
    // Heuristic 2: For primary numeric anchors, must be strictly 1-3 digits (no dates/currency/policies)
    const isPrimaryNum = /^\d{1,3}$/.test(cleanedText);
    let isPrimary = false;
    let recordNo = null;
    
    if (isPrimaryNum) {
      recordNo = parseInt(cleanedText, 10);
      if (recordNo > 0 && recordNo <= 300) {
        isPrimary = true;
      }
    }
    
    // If not primary, check if it's a single-char potential misread (like 'e', 'o', 's', 'l', 'i', '*', '?')
    const isPotentialSecondary = !isPrimary && (cleanedText.length === 1 && /^[a-zA-Z?*]$/.test(cleanedText));
    
    if (!isPrimary && !isPotentialSecondary) continue;
    
    // Check if followed by a name-like word
    let isFollowedByName = false;
    for (let j = 1; j <= 3; j++) {
      if (i + j < words.length) {
        const nextWord = words[i + j];
        if (isNameLike(nextWord.text)) {
          isFollowedByName = true;
          break;
        }
      }
    }
    
    // Check if there is an email address within the next 10 words
    let hasEmailNear = false;
    for (let j = 1; j <= 10; j++) {
      if (i + j < words.length) {
        const wordText = words[i + j].text;
        if (wordText.includes('@') || /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/i.test(wordText) || /\.(com|net|org)\b/i.test(wordText)) {
          hasEmailNear = true;
          break;
        }
      }
    }
    
    if (isFollowedByName && hasEmailNear) {
      candidates.push({
        recordNo: recordNo,
        isPrimary: isPrimary,
        x: (w.bbox.x0 + w.bbox.x1) / 2,
        y: (w.bbox.y0 + w.bbox.y1) / 2,
        bbox: w.bbox,
        wordIndex: i,
        text: text
      });
    }
  }

  // Filter primary duplicates
  const primaryAnchors = candidates.filter(c => c.isPrimary);
  const uniquePrimary = [];
  const seenNums = new Set();
  primaryAnchors.forEach(c => {
    if (!seenNums.has(c.recordNo)) {
      seenNums.add(c.recordNo);
      uniquePrimary.push(c);
    }
  });

  // Sort primary anchors by X to cluster into columns
  uniquePrimary.sort((a, b) => a.x - b.x);
  const colClusters = [];
  uniquePrimary.forEach(anchor => {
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

  // Filter out noise clusters (stray numbers falsely detected as anchors)
  let validColClusters = [];
  if (colClusters.length > 0) {
    const maxClusterSize = Math.max(...colClusters.map(c => c.length));
    // A valid column should have a reasonable number of anchors compared to the largest column
    // Minimum 2 anchors to be considered a separate column, unless it's the only one
    validColClusters = colClusters.filter(c => c.length >= Math.max(2, maxClusterSize * 0.3));
    
    if (validColClusters.length === 0) {
      // Fallback: keep the largest cluster if all are too small
      validColClusters.push(colClusters.reduce((prev, curr) => (prev.length > curr.length) ? prev : curr));
    }
  }

  colClusters.sort((colA, colB) => {
    const avgA = colA.reduce((sum, item) => sum + item.x, 0) / colA.length;
    const avgB = colB.reduce((sum, item) => sum + item.x, 0) / colB.length;
    return avgA - avgB;
  });

  // ─── Single-Column line-based layout segmentation fallback ──────────────
  const isMultiColumnLayout = uniquePrimary.length > 0 && validColClusters.length > 1;

  // ─── Single-Column layout logic ───────────────────────────────────────────
  if (!isMultiColumnLayout) {
    console.log(`[LayoutAnalysis] Detected Single-Column Layout. Anchors: ${uniquePrimary.length}`);
    console.log('[LayoutAnalysis] Segmenting using Available/Given endings.');
    const allLines = [];
    if (tesseractData.blocks) {
      tesseractData.blocks.forEach(block => {
        if (block.paragraphs) {
          block.paragraphs.forEach(para => {
            if (para.lines) {
              para.lines.forEach(line => {
                allLines.push(line);
              });
            }
          });
        }
      });
    }

    if (allLines.length > 0) {
      const records = [];
      let currentRecordLines = [];
      for (let i = 0; i < allLines.length; i++) {
        const line = allLines[i];
        currentRecordLines.push(line);
        if (/available|given/i.test(line.text)) {
          records.push(currentRecordLines);
          currentRecordLines = [];
        }
      }
      if (currentRecordLines.length > 0) {
        records.push(currentRecordLines);
      }

      if (records.length > 0) {
        const allRecordBBoxes = [];
        records.forEach((recLines, idx) => {
          const y0 = Math.max(0, recLines[0].bbox.y0 - 10);
          const y1 = Math.min(pageHeight, recLines[recLines.length - 1].bbox.y1 + 10);
          
          let recordNo = null;
          const firstLineText = recLines[0].text.trim();
          const cleanFirstLineText = firstLineText.replace(/^[^a-zA-Z\d]+/, '');
          const numMatch = cleanFirstLineText.match(/^(\d{1,3})\b/);
          if (numMatch) {
            recordNo = parseInt(numMatch[1], 10);
          } else {
            recordNo = idx + 1;
          }

          allRecordBBoxes.push({
            recordNo: recordNo,
            bbox: {
              x0: 0,
              y0: Math.round(y0),
              x1: Math.round(pageWidth),
              y1: Math.round(y1)
            },
            lineText: firstLineText,
            colIdx: 0,
            y0_sorting: y0
          });
        });

        console.log(`[LayoutAnalysis] Generated ${allRecordBBoxes.length} single-column record boxes.`);
        return allRecordBBoxes;
      }
    }
  }

  // ─── Multi-Column layout propagation logic ──────────────────────────────
  if (uniquePrimary.length === 0) {
    console.log('[LayoutAnalysis] No solid primary numeric record anchors found in multi-column check.');
    return null;
  }

  // Sort columns left-to-right
  validColClusters.sort((colA, colB) => {
    const avgA = colA.reduce((sum, item) => sum + item.x, 0) / colA.length;
    const avgB = colB.reduce((sum, item) => sum + item.x, 0) / colB.length;
    return avgA - avgB;
  });

  // Assign secondary anchors to closest column
  const secondaryAnchors = candidates.filter(c => !c.isPrimary);
  secondaryAnchors.forEach(sec => {
    let bestColIdx = -1;
    let minDistance = Infinity;
    validColClusters.forEach((col, colIdx) => {
      const avgX = col.reduce((sum, item) => sum + item.x, 0) / col.length;
      const dist = Math.abs(sec.x - avgX);
      if (dist < minDistance && dist < pageWidth * 0.15) {
        minDistance = dist;
        bestColIdx = colIdx;
      }
    });
    if (bestColIdx !== -1) {
      sec.colIdx = bestColIdx;
    }
  });

  // Merge and sort vertically
  const columnsData = validColClusters.map((col, colIdx) => {
    const colSecondary = secondaryAnchors.filter(sec => sec.colIdx === colIdx);
    const allAnchorsInCol = [...col, ...colSecondary];
    allAnchorsInCol.sort((a, b) => a.y - b.y);
    return { colIdx, anchors: allAnchorsInCol };
  });

  // Propagate record numbers sequentially to fill missing (null) values in each column
  columnsData.forEach((colData, colIdx) => {
    const anchors = colData.anchors;
    if (anchors.length === 0) return;
    
    let firstKnownIdx = -1;
    for (let i = 0; i < anchors.length; i++) {
      if (anchors[i].recordNo !== null) {
        firstKnownIdx = i;
        break;
      }
    }
    
    if (firstKnownIdx !== -1) {
      for (let i = firstKnownIdx - 1; i >= 0; i--) {
        anchors[i].recordNo = anchors[i + 1].recordNo - 1;
      }
      for (let i = firstKnownIdx + 1; i < anchors.length; i++) {
        if (anchors[i].recordNo === null) {
          anchors[i].recordNo = anchors[i - 1].recordNo + 1;
        }
      }
    } else {
      let startNo = 1;
      if (colIdx > 0) {
        const prevCol = columnsData[colIdx - 1];
        if (prevCol.anchors.length > 0) {
          startNo = prevCol.anchors[prevCol.anchors.length - 1].recordNo + 1;
        }
      }
      anchors.forEach((anchor, idx) => {
        anchor.recordNo = startNo + idx;
      });
    }
  });

  // Build bounding boxes
  const allRecordBBoxes = [];
  const numColumns = columnsData.length;
  
  // Compute column X-splits dynamically
  const colSplits = [];
  for (let i = 0; i < numColumns - 1; i++) {
    const avgX_next = columnsData[i + 1].anchors.reduce((sum, item) => sum + item.x, 0) / columnsData[i + 1].anchors.length;
    // Split just before the next column starts (e.g., 2% of page width before the next anchor)
    colSplits.push(Math.max(0, avgX_next - (pageWidth * 0.02)));
  }

  columnsData.forEach((colData) => {
    const { colIdx, anchors } = colData;
    const x0 = colIdx === 0 ? 0 : Math.max(0, colSplits[colIdx - 1]);
    const x1 = colIdx === numColumns - 1 ? pageWidth : Math.min(pageWidth, colSplits[colIdx]);

    anchors.forEach((anchor, rowIdx) => {
      let y0 = 0;
      if (rowIdx === 0) {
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

  // Sort in final reading order: Column-by-column, top-to-bottom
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
          invalid = !/^[a-zA-Z.'\-\s&]+$/.test(val);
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
          const digitsOnly = val.replace(/[\s()\-]/g, '');
          invalid = !/^\d{7,11}$/.test(digitsOnly);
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

  let remark = '';
  if (isRejected) {
    remark = 'REJECT';
  } else if (totalIssues === 0) {
    remark = 'Available';
  } else {
    remark = issues.map(i => i.remark).join(', ');
  }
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
