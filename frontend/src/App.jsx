import { useState, useRef, useEffect } from 'react';
import Tesseract from 'tesseract.js';
import InsuranceForm from './components/InsuranceForm';
import DocumentViewer from './components/DocumentViewer';
import Summary from './components/Summary';
import { parseOcrText } from './utils/parser';
import { generateSpatialText } from './utils/spatialFormatter';
import {
  detectRecordBoundaries,
  cropRecordFromImage,
  validateAndRemark,
  sleep,
} from './utils/documentIntelligence';

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5555';

// ─── Helper: crop an image file using bounding box ────────────────────────
async function cropRecord(imageFile, bbox, imgWidth, imgHeight) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(imageFile);
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const x0 = Math.max(0, bbox.x0);
      const y0 = Math.max(0, bbox.y0);
      const x1 = Math.min(img.width, bbox.x1 === 99999 ? img.width : bbox.x1);
      const y1 = Math.min(img.height, bbox.y1);
      canvas.width = Math.max(x1 - x0, 1);
      canvas.height = Math.max(y1 - y0, 1);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, x0, y0, canvas.width, canvas.height, 0, 0, canvas.width, canvas.height);

      // OpenCV image preprocessing to improve character recognition
      if (window.cv && window.cv.Mat) {
        try {
          const cv = window.cv;
          let src = cv.imread(canvas);
          let gray = new cv.Mat();
          cv.cvtColor(src, gray, cv.COLOR_RGBA2GRAY, 0);

          // Resize (2x upscale using cubic interpolation)
          let dsize = new cv.Size(gray.cols * 2, gray.rows * 2);
          let resized = new cv.Mat();
          cv.resize(gray, resized, dsize, 0, 0, cv.INTER_CUBIC);

          // Adaptive Thresholding (yielding high contrast binary B&W image)
          let binarized = new cv.Mat();
          cv.adaptiveThreshold(
            resized,
            binarized,
            255,
            cv.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv.THRESH_BINARY,
            11,
            2
          );

          const processedCanvas = document.createElement('canvas');
          cv.imshow(processedCanvas, binarized);

          // Clean up Mat structures to avoid WASM memory leaks
          src.delete();
          gray.delete();
          resized.delete();
          binarized.delete();

          processedCanvas.toBlob(blob => {
            URL.revokeObjectURL(url);
            resolve(blob);
          }, 'image/png');
          return;
        } catch (cvErr) {
          console.error('[OpenCV Preprocess Error] Falling back to standard crop:', cvErr);
        }
      }

      // Standard fallback (no OpenCV)
      canvas.toBlob(blob => {
        URL.revokeObjectURL(url);
        resolve(blob);
      }, 'image/png');
    };
    img.onerror = reject;
    img.src = url;
  });
}

// ─── AI extract single record via backend ─────────────────────────────────
async function extractSingleRecordAI(rawText) {
  const response = await fetch(`${API_URL}/api/extract-ai-single`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rawText }),
  });
  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${response.status}`);
  }
  const data = await response.json();
  return data.record;
}

// ─── Auto-save to backend ─────────────────────────────────────────────────
async function autoSaveRecord(record, imageName) {
  try {
    const res = await fetch(`${API_URL}/api/records`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...record, sourceImage: imageName }),
    });
    if (res.ok) return await res.json();
  } catch (e) {
    console.error('[AutoSave] Error:', e.message);
  }
  return record;
}

// ─── Reconstruct sequence lines exactly as they appear in source ──────────
function reconstructSequence(rawText) {
  if (!rawText) return [];
  return rawText
    .split('\n')
    .map(line => line.trim())
    .filter(line => line.length > 0);
}

// ─── Helper: Reconstruct flat words array from Tesseract blocks ───────────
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

// ─── Helper: Segment cropped OCR text into individual records ──────────────
// Rule: line starting with 1-3 digit number + name = new record start
//       "Not Available" or "Not Given" = record end (dataset complete)
// Returns: array of { recordNo, rawText, isComplete } objects
function segmentTextBySequence(fullText) {
  if (!fullText) return [];

  // ── Pre-processing: fix common OCR line-break issues ──────────────────────
  // OCR often splits phrases across two lines. Join them back:
  //   1. "Not Available" split:  "$191.00 Not" + "Available" → "$191.00 Not Available"
  //   2. Phone number split:     "TX 75559 (903)" + "667-3845 us" → "TX 75559 (903) 667-3845 us"
  let text = fullText
    // Fix "Not Available" / "Not Given" split across lines
    .replace(/\bNot\s*\r?\n\s*Available\b/gi, 'Not Available')
    .replace(/\bNot\s*\r?\n\s*Given\b/gi, 'Not Given')
    // Fix phone area code on one line, rest on next:
    //   "(903)\n667-3845"  → "(903) 667-3845"
    //   "(817)\n416-8858"  → "(817) 416-8858"
    .replace(/\((\d{3})\)\s*\r?\n\s*(\d{3}[-\s]\d{4})/g, '($1) $2');

  // Words that indicate an address line — never a record start
  const addressWords = /^(st|dr|ave|rd|blvd|ln|ct|pl|way|hwy|rte|route|po|box|north|south|east|west|suite|apt|unit)\b/i;

  const lines = text.split(/\r?\n/);
  const segments = [];
  let currentLines = [];
  let currentSeqNo = null;
  let inRecord = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // ── Sequence number detection ──
    const seqMatch = trimmed.match(/^(\d{1,3})\s+([A-Za-z].*)/);

    if (seqMatch) {
      const seqNo = parseInt(seqMatch[1], 10);
      const restOfLine = seqMatch[2].trim();
      const firstWord = restOfLine.split(/\s+/)[0];

      // ── Validity checks for a real sequence number ──
      const isAddressLine = addressWords.test(restOfLine);

      // Reject blood type tokens: words ending with + or - (e.g. At+, A+, B+, AB+, O+, B-)
      const isBloodType = /[+\-]$/.test(firstWord);

      // Reject OCR blood type misreads: OCR often reads "A+" as "At", "B+" as "Bt", "O+" as "Ot"
      // Pattern: single blood-type letter (A/B/O) optionally followed by t or B (OCR artefact for +)
      const isOCRBloodType = /^[AaBbOo][Bbt]?$/.test(firstWord);

      // First word must be at least 3 characters (2-char words are OCR noise or blood type artefacts)
      const isLongEnough = firstWord.length >= 3;

      const validSeqRange = seqNo >= 1 && seqNo <= 500;

      // Check if there is an email address within this line or the next 2 lines
      let hasEmail = false;
      for (let offset = 0; offset <= 2; offset++) {
        if (i + offset < lines.length) {
          const checkLine = lines[i + offset];
          if (/@/.test(checkLine) || /\b[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\b/i.test(checkLine) || /\.(com|net|org)\b/i.test(checkLine)) {
            hasEmail = true;
            break;
          }
        }
      }

      if (validSeqRange && !isAddressLine && !isBloodType && !isOCRBloodType && isLongEnough && hasEmail) {
        // Save previous record (incomplete — no Not Available yet)
        if (inRecord && currentLines.length > 0) {
          segments.push({ recordNo: currentSeqNo, rawText: currentLines.join('\n'), isComplete: false });
        }
        currentLines = [line];
        currentSeqNo = seqNo;
        inRecord = true;
        continue;
      }
    }

    if (inRecord) {
      currentLines.push(line);
      // "Not Available" or "Not Given" anywhere in line = dataset complete
      if (/not\s+available|not\s+given/i.test(trimmed)) {
        segments.push({ recordNo: currentSeqNo, rawText: currentLines.join('\n'), isComplete: true });
        currentLines = [];
        currentSeqNo = null;
        inRecord = false;
      }
    }
    // Lines before first sequence number are ignored
  }

  // Open/incomplete record at end of text (crop boundary cut the record)
  if (inRecord && currentLines.length > 0) {
    segments.push({ recordNo: currentSeqNo, rawText: currentLines.join('\n'), isComplete: false });
  }

  return segments;
}

// ─── Helper: Clean empty lines in crop raw text ───────────────────────────

function cleanRecordRawText(rawText, recordNo) {
  if (!rawText) return '';
  let lines = rawText.split('\n');
  
  // Find index of the line representing the sequence number start
  let startIndex = -1;
  if (recordNo) {
    const seqRegex = new RegExp(`^\\s*${recordNo}\\b`);
    startIndex = lines.findIndex(line => seqRegex.test(line));
  }
  if (startIndex === -1) {
    startIndex = lines.findIndex(line => line.trim().length > 0);
  }
  if (startIndex === -1) startIndex = 0;

  // Find index of the line containing ending keyword
  let endIndex = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (/available|given/i.test(lines[i])) {
      endIndex = i;
      break;
    }
  }
  if (endIndex === -1) endIndex = lines.length - 1;

  const resultLines = [];
  for (let i = 0; i < lines.length; i++) {
    if (i > startIndex && i < endIndex) {
      if (lines[i].trim() === '') {
        continue;
      }
    }
    resultLines.push(lines[i]);
  }
  
  return resultLines.join('\n');
}

// ─── Helper: Detect if a word is part of an STM code token (not a name word) ───
function isStmCodeToken(word) {
  if (/^\d+$/.test(word)) return true;               // All digits (trailing number)
  if (/^\d/.test(word)) return true;                  // Starts with digit (0OlaCp, 01aCp)
  if (word.length <= 4 && /^[A-Z][a-z][A-Z]/.test(word)) return true; // BaX pattern (<=4 chars)
  return false;
}

// ─── Helper: Post-process STM Name and STM Code fields using positional heuristics ───
function postProcessStmFields(record) {
  const rawText = record._rawText;
  if (!rawText) return record;
  const customerName = record.customerName || '';

  // Find all dates in the raw text
  const dateRegex = /\b\d{2}\/\d{2}\/\d{4}\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+[A-Za-z]+\s+\d{1,2}[,\s]+\d{4}\b/gi;
  const dateMatches = [];
  let m;
  while ((m = dateRegex.exec(rawText)) !== null) {
    dateMatches.push({ value: m[0], index: m.index, end: m.index + m[0].length });
  }

  // We need at least 3 dates: dBirth (1st), dbLifeAssure (2nd), dob (3rd)
  // Text block between 2nd date and 3rd date contains: [customer name] [stm name] [stm code]
  if (dateMatches.length >= 3) {
    const startIdx = dateMatches[1].end;
    const endIdx = dateMatches[2].index;
    if (startIdx < endIdx) {
      let textBetween = rawText.substring(startIdx, endIdx).trim();
      
      // Remove premium installment prefix (e.g. $150.00 or 150.00)
      textBetween = textBetween.replace(/^\$?\s*\d+\.\d{2}/, '').trim();

      // Strip customer name prefix from the start
      if (customerName) {
        const escapedCustName = customerName.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
        const custRegex = new RegExp('^\\s*' + escapedCustName + '\\b', 'i');
        if (custRegex.test(textBetween)) {
          textBetween = textBetween.replace(custRegex, '').trim();
        } else {
          const custWords = customerName.toLowerCase().split(/\s+/).filter(w => w.length > 0);
          const textWords = textBetween.split(/\s+/).filter(w => w.length > 0);
          if (custWords.length > 0 && textWords.length > 0 && textWords[0].toLowerCase() === custWords[0]) {
            let stripCount = 0;
            while (stripCount < custWords.length && stripCount < textWords.length) {
              const wLower = textWords[stripCount].toLowerCase();
              if (wLower === custWords[stripCount] ||
                  custWords.includes(wLower) ||
                  /^[a-zA-Z]$/.test(textWords[stripCount]) ||
                  /^[a-zA-Z]{2}$/.test(textWords[stripCount])) {
                stripCount++;
              } else {
                break;
              }
            }
            textBetween = textWords.slice(stripCount).join(' ').trim();
          }
        }
      }

      // textBetween is now: "[STM NAME] [STM CODE]"
      // STM CODE = alphanumeric code like "BaX_01aCp_22612" or "BaX 0OlaCp 12166"
      // STM NAME = person's name before the code (e.g. "Tammy Wright", "Thomas F. LeBlanc")

      // Strategy 1: Handle underscore-joined single token (e.g. BaX_01aCp_22612)
      const underscoreCodeMatch = /(\S*[A-Za-z]\S*_\S+)/.exec(textBetween);
      if (underscoreCodeMatch) {
        const codeToken = underscoreCodeMatch[1];
        const codeIdx = textBetween.indexOf(codeToken);
        record.stmName = textBetween.substring(0, codeIdx).trim();
        record.stmCode = textBetween.substring(codeIdx).trim();
        return record;
      }

      // Strategy 2: Handle space-separated code like "BaX 0OlaCp 12166"
      // Walk backwards from the last 4-6 digit number, collecting adjacent code tokens
      const words = textBetween.split(/\s+/).filter(w => w.length > 0);
      if (words.length === 0) return record;

      // Find last 4-6 digit number (terminal number = end of code)
      let numIdx = -1;
      for (let i = words.length - 1; i >= 0; i--) {
        if (/^\d{4,6}$/.test(words[i])) {
          numIdx = i;
          break;
        }
      }

      if (numIdx === -1) {
        // No terminal number found — put everything in stmName
        record.stmName = textBetween;
        return record;
      }

      // Walk back from numIdx collecting adjacent code tokens
      let codeStartIdx = numIdx;
      for (let i = numIdx - 1; i >= 0; i--) {
        if (isStmCodeToken(words[i])) {
          codeStartIdx = i;
        } else {
          break;
        }
      }

      record.stmName = words.slice(0, codeStartIdx).join(' ').trim();
      record.stmCode = words.slice(codeStartIdx).join(' ').trim();
    }
  }
  return record;
}

// ─── Main App ──────────────────────────────────────────────────────────────
function App() {
  const [activeTab, setActiveTab] = useState('Form');
  const [isLoading, setIsLoading] = useState(false);

  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedImageName, setSelectedImageName] = useState('');
  const fileInputRef = useRef(null);

  const [uploadedImages, setUploadedImages] = useState([]);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const [extractedRecords, setExtractedRecords] = useState([]);
  const [currentRecordIndex, setCurrentRecordIndex] = useState(0);
  const [isExtracting, setIsExtracting] = useState(false);
  const [useAI, setUseAI] = useState(true);
  const [scanProgress, setScanProgress] = useState('');
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });
  const [isOpenCvReady, setIsOpenCvReady] = useState(false);

  // Poll for OpenCV library readiness
  useEffect(() => {
    const checkOpenCv = setInterval(() => {
      if (window.cv && window.cv.Mat) {
        setIsOpenCvReady(true);
        clearInterval(checkOpenCv);
        console.log('[OpenCV] Library is fully loaded and ready.');
      }
    }, 100);
    return () => clearInterval(checkOpenCv);
  }, []);



  const handleSubmit = async (formData) => {
    setIsLoading(true);
    try {
      const isUpdate = !!formData._id;
      const url = isUpdate
        ? `${API_URL}/api/records/${formData._id}`
        : `${API_URL}/api/records`;
      const response = await fetch(url, {
        method: isUpdate ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, sourceImage: selectedImageName }),
      });
      if (response.ok) {
        const savedRecord = await response.json();
        alert(isUpdate ? 'Record updated successfully!' : 'Record saved successfully!');
        if (extractedRecords.length > 0) {
          const newRecords = [...extractedRecords];
          newRecords[currentRecordIndex] = { ...newRecords[currentRecordIndex], ...savedRecord };
          setExtractedRecords(newRecords);
        }
      } else {
        const errData = await response.json();
        alert('Failed to save record: ' + (errData.error || response.statusText));
      }
    } catch (error) {
      alert('Error saving record: ' + error.message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleChoosePicture = () => fileInputRef.current.click();

  // ─────────────────────────────────────────────────────────────────────────
  // MAIN PROCESSING PIPELINE
  // ─────────────────────────────────────────────────────────────────────────
  const handleFileChange = async (e) => {
    const files = Array.from(e.target.files);
    if (files.length === 0) return;

    uploadedImages.forEach(img => {
      if (img.url) URL.revokeObjectURL(img.url);
    });

    const imageObjects = files.map(file => ({
      name: file.name,
      url: URL.createObjectURL(file)
    }));

    setUploadedImages(imageObjects);
    setCurrentImageIndex(0);
    setSelectedImage(imageObjects[0].url);
    setSelectedImageName(imageObjects[0].name);
    setIsExtracting(true);
    setExtractedRecords([]);
    setCurrentRecordIndex(0);
    setBatchProgress({ current: 0, total: 0 });

    const allRecords = [];
    const imageName = files.length > 1 ? 'Batch_Upload' : files[0].name;
    let worker = null;

    try {
      // Create a shared Tesseract worker to reuse across the entire process
      worker = await Tesseract.createWorker('eng', 1, {
        logger: m => {
          if (m.status === 'recognizing text') {
            setScanProgress(`OCR in progress: ${Math.round(m.progress * 100)}%`);
          }
        }
      });

      // ── STEP 1: Process each image file sequentially ───────────────────
      for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
        const file = files[fileIdx];
        setScanProgress(`Scanning image ${fileIdx + 1} of ${files.length}...`);

        // ── STEP 2: Full-page OCR using worker to get layout data ───────────
        const fullResult = await worker.recognize(file, {}, { blocks: true });
        fullResult.data.words = getWordsFromBlocks(fullResult.data.blocks);

        // ── STEP 3: Layout Analysis — detect record boundaries ──────
        setScanProgress('📐 Analyzing document layout...');
        const boundaries = await detectRecordBoundaries(fullResult.data, file);

        // Check if this is a multi-column page (any boundary has a column index > 0)
        const isMultiColumn = boundaries && boundaries.some(b => b.colIdx > 0);

        // If AI is OFF and it is a single-column layout, we can parse the full-page text directly
        if (!useAI && !isMultiColumn) {
          setScanProgress('📋 Standard parsing (Full Page)...');
          let fullText = fullResult.data.text;
          let normalized = fullText.replace(/[\n\r]+/g, ' ').replace(/\s+/g, ' ');
          normalized = normalized.replace(/Not Available/gi, 'Not Available\n');
          const parsed = parseOcrText(normalized, imageName.replace(/\.[^/.]+$/, ''));
          for (const rec of parsed) {
            let processedRec = postProcessStmFields(rec);
            const saved = await autoSaveRecord(processedRec, imageName);
            allRecords.push({
              ...processedRec,
              ...saved,
              _structuredLines: reconstructSequence(processedRec._rawText || fullText)
            });
          }
          setExtractedRecords([...allRecords]);
          setCurrentRecordIndex(0);
          continue; // move to next image file
        }

        let recordBBoxes;
        if (boundaries && boundaries.length > 1) {
          recordBBoxes = boundaries;
          console.log(`[Layout] Detected ${boundaries.length} records via boundary analysis.`);
        } else {
          recordBBoxes = [{
            recordNo: null,
            bbox: { x0: 0, y0: 0, x1: 99999, y1: 99999 },
            lineText: fullResult.data.text.split('\n')[0] || '',
          }];
          console.log('[Layout] Single record detected (full page).');
        }

        setBatchProgress({ current: 0, total: recordBBoxes.length });
        setScanProgress(`📋 Found ${recordBBoxes.length} record(s). Starting extraction queue...`);

        // ── STEP 4: Process each cropped record ────────────────────────────
        // pendingIncomplete: tracks text from a crop whose record was NOT yet ended
        // with "Not Available". On the next crop we prepend this text and re-segment,
        // effectively merging the two crop halves into one complete record.
        let pendingIncomplete = null; // { rawText, recordNo } | null

        for (let recIdx = 0; recIdx < recordBBoxes.length; recIdx++) {
          const recBBox = recordBBoxes[recIdx];
          const recLabel = recBBox.recordNo ? `Record #${recBBox.recordNo}` : `Record ${recIdx + 1}`;

          setBatchProgress({ current: recIdx + 1, total: recordBBoxes.length });
          setScanProgress(`⚙️ Processing ${recLabel} (${recIdx + 1}/${recordBBoxes.length})...`);

          let rawText = '';
          let tesseractWords = [];

          try {
            const croppedBlob = await cropRecord(file, recBBox.bbox);
            if (croppedBlob) {
              const croppedResult = await worker.recognize(croppedBlob, {}, { blocks: true });
              rawText = croppedResult.data.text;
              tesseractWords = getWordsFromBlocks(croppedResult.data.blocks);
            } else {
              rawText = fullResult.data.text;
              tesseractWords = fullResult.data.words || [];
            }
          } catch (cropErr) {
            console.warn(`[Crop] Failed to crop ${recLabel}:`, cropErr.message);
            rawText = fullResult.data.text;
          }

          // ── STEP 5: Segmentation with crop-continuation merge ─────────────
          // Strategy:
          // - ALWAYS process crops that have a sequence number (no deferring)
          // - When a crop has ZERO sequence numbers (pure continuation, e.g. second
          //   half of record 50 after "162 At" was correctly rejected):
          //     → Merge with the pending text from the last incomplete record crop
          //     → Skip creating a new standalone record for this crop
          //     → Set enrichedIdx so the NEXT full extraction updates the last record
          //
          // This avoids: (a) missing records and (b) duplicate half-records

          // Segment the current crop's text alone (ignoring any pending)
          const currentCropSegs = segmentTextBySequence(rawText);
          const currentCropHasSeqNo = currentCropSegs.length >= 1;

          let subRecords;

          if (currentCropHasSeqNo) {
            // ── Normal crop: has its own sequence number(s) ────────────────
            // If pending from previous crop, try to make a merged complete segment
            const textForSeg = pendingIncomplete
              ? pendingIncomplete.rawText + '\n' + rawText
              : rawText;
            const innerSegments = segmentTextBySequence(textForSeg);
            const completeSegments = innerSegments.filter(s => s.isComplete);
            console.log(`[InnerSeg] ${recLabel}: seqFound=true, merged=${!!pendingIncomplete}, complete=${completeSegments.length}/${innerSegments.length}`);

            if (completeSegments.length >= 2) {
              pendingIncomplete = null;
              subRecords = completeSegments.map(seg => ({ rawText: seg.rawText, recordNo: seg.recordNo }));
            } else if (completeSegments.length === 1) {
              pendingIncomplete = null;
              subRecords = [{ rawText: completeSegments[0].rawText, recordNo: completeSegments[0].recordNo }];
            } else {
              // No complete segments — process current crop's own segments
              const incomplete = currentCropSegs;
              // Store last incomplete for potential merge with next crop
              if (incomplete.length > 0) {
                const lastInc = incomplete[incomplete.length - 1];
                pendingIncomplete = { rawText: lastInc.rawText, recordNo: lastInc.recordNo || recBBox.recordNo };
              } else {
                pendingIncomplete = null;
              }
              subRecords = incomplete.map(seg => ({ rawText: seg.rawText, recordNo: seg.recordNo }));
              if (subRecords.length === 0) subRecords = [{ rawText, recordNo: recBBox.recordNo }];
            }
          } else {
            // ── Continuation crop: NO sequence number found ────────────────
            // This is the second half of a split record (e.g. billing/medicine data
            // continued from the previous crop boundary).
            console.log(`[InnerSeg] ${recLabel}: seqFound=false → continuation crop.`);
            if (pendingIncomplete) {
              // Merge pending + current crop → try to get a complete segment
              const merged = pendingIncomplete.rawText + '\n' + rawText;
              const mergedSegs = segmentTextBySequence(merged);
              const mergedComplete = mergedSegs.filter(s => s.isComplete);
              if (mergedComplete.length >= 1) {
                // Merged text gave a complete record → enrich (replace) the last added record
                // and DON'T create a new standalone record for this crop
                pendingIncomplete = null;
                // Signal to enrichment logic below: replace last record instead of appending
                subRecords = [{ rawText: mergedComplete[0].rawText, recordNo: mergedComplete[0].recordNo, _enrichLast: true }];
              } else {
                // Still incomplete after merge → keep accumulating
                pendingIncomplete = { rawText: merged, recordNo: pendingIncomplete.recordNo };
                subRecords = []; // Nothing to emit yet
              }
            } else {
              // No pending → process as standalone (last resort)
              subRecords = [{ rawText, recordNo: recBBox.recordNo }];
            }
          }


          for (let subIdx = 0; subIdx < subRecords.length; subIdx++) {
            const sub = subRecords[subIdx];
            const subLabel = subRecords.length > 1
              ? `${recLabel} / Sub-record ${subIdx + 1}`
              : recLabel;

            // Clean empty lines
            let subRawText = cleanRecordRawText(sub.rawText, sub.recordNo);

            // Normalize for parsers: join all lines with spaces, then restore Not Available breaks
            let normalized = subRawText
              // Fix phone split before joining: "(903)\n667-3845" → "(903) 667-3845"
              .replace(/\((\d{3})\)\s*\r?\n\s*(\d{3}[-\s]\d{4})/g, '($1) $2')
              // Join all remaining lines
              .replace(/[\n\r]+/g, ' ')
              .replace(/\s+/g, ' ');
            normalized = normalized.replace(/Not Available/gi, 'Not Available\n');

            if (normalized.trim().length < 20) continue;

            // ── STEP 5b: AI Field Extraction (or standard parser fallback) ──
            let extractedRecord = null;

            if (useAI) {
              setScanProgress(`🧠 AI Extracting ${subLabel}...`);
              try {
                let finalAiText = sub.rawText;
                if (tesseractWords.length > 0 && subRecords.length === 1) {
                  finalAiText = generateSpatialText(tesseractWords, sub.rawText);
                  console.log(`[AI] Using spatial text for ${subLabel}`);
                }
                
                extractedRecord = await extractSingleRecordAI(finalAiText);
              } catch (aiErr) {
                const isRateLimit = aiErr.message.includes('429') || aiErr.message.toLowerCase().includes('quota');
                if (isRateLimit) {
                  setScanProgress(`⏳ Rate limit hit. Waiting 65s before continuing...`);
                  await sleep(65000);
                  try {
                    extractedRecord = await extractSingleRecordAI(normalized);
                  } catch (retryErr) {
                    console.warn(`[AI] Retry failed for ${subLabel}. Using standard parser.`);
                    const fallback = parseOcrText(normalized, imageName.replace(/\.[^/.]+$/, ''));
                    extractedRecord = fallback[0] || null;
                  }
                } else {
                  console.warn(`[AI] Error for ${subLabel}: ${aiErr.message}. Using standard parser.`);
                  const fallback = parseOcrText(normalized, imageName.replace(/\.[^/.]+$/, ''));
                  extractedRecord = fallback[0] || null;
                }
              }
            } else {
              const fallback = parseOcrText(normalized, imageName.replace(/\.[^/.]+$/, ''));
              extractedRecord = fallback[0] || null;
            }

            if (!extractedRecord) continue;

            // ── STEP 6: Attach metadata ──────────────────────────────────
            extractedRecord.imageName = imageName.replace(/\.[^/.]+$/, '');
            extractedRecord._rawText = subRawText;
            extractedRecord._structuredLines = reconstructSequence(subRawText);
            if (sub.recordNo) {
              extractedRecord.recordNo = String(sub.recordNo);
            }

            // Post-process STM fields
            extractedRecord = postProcessStmFields(extractedRecord);

            // ── STEP 7: Validation + Remark ──────────────────────────────
            const { remark } = validateAndRemark(extractedRecord, tesseractWords);
            extractedRecord.remark = remark;

            // ── STEP 8: Auto-Save ─────────────────────────────────────────
            setScanProgress(`💾 Saving ${subLabel}...`);
            const saved = await autoSaveRecord(extractedRecord, imageName);
            const finalRec = { ...extractedRecord, ...saved };

            if (sub._enrichLast && allRecords.length > 0) {
              // Continuation crop: replace the last partial record with this enriched version
              allRecords[allRecords.length - 1] = finalRec;
              console.log(`[Enrich] Replaced last record with merged complete record #${extractedRecord.recordNo}`);
            } else {
              allRecords.push(finalRec);
            }

            setExtractedRecords([...allRecords]);
            setCurrentRecordIndex(allRecords.length - 1);


            if (subIdx < subRecords.length - 1) await sleep(300);
          }

          if (recIdx < recordBBoxes.length - 1) await sleep(300);
        }
      }

      // ── STEP 9: Final state ─────────────────────────────────────────────
      if (allRecords.length > 0) {
        setExtractedRecords(allRecords);
        setCurrentRecordIndex(0);
        setScanProgress('');
      } else {
        alert('Could not find recognizable records in this image.');
      }
    } catch (err) {
      console.error('[Pipeline] Fatal error:', err);
      alert('Processing failed: ' + err.message);
    } finally {
      if (worker) {
        await worker.terminate();
      }
      setIsExtracting(false);
      setBatchProgress({ current: 0, total: 0 });
    }
  };

  const handleNextImage = () => {
    setCurrentImageIndex(idx => {
      const nextIdx = Math.min(idx + 1, uploadedImages.length - 1);
      setSelectedImage(uploadedImages[nextIdx].url);
      setSelectedImageName(uploadedImages[nextIdx].name);
      return nextIdx;
    });
  };

  const handlePrevImage = () => {
    setCurrentImageIndex(idx => {
      const prevIdx = Math.max(idx - 1, 0);
      setSelectedImage(uploadedImages[prevIdx].url);
      setSelectedImageName(uploadedImages[prevIdx].name);
      return prevIdx;
    });
  };

  const handleExitClick = () => {
    if (window.confirm("Are you sure you want to clear current session and exit?")) {
      uploadedImages.forEach(img => {
        if (img.url) URL.revokeObjectURL(img.url);
      });
      setUploadedImages([]);
      setCurrentImageIndex(0);
      setExtractedRecords([]);
      setSelectedImage(null);
      setSelectedImageName('');
      setCurrentRecordIndex(0);
      setActiveTab('Form');
    }
  };

  // ─── Render ──────────────────────────────────────────────────────────────
  const currentRecord = extractedRecords.length > 0 ? extractedRecords[currentRecordIndex] : null;

  return (
    <div className="app-container">
      {/* Header */}
      <header className="app-header">
        <div className="logo">
          <h1>Medical Insurance</h1>
        </div>
        {activeTab === 'Form' && (
          <div className="top-controls">
            <div className="input-group-row">
              <input
                type="text"
                id="top-image-name"
                value={selectedImageName}
                onChange={(e) => setSelectedImageName(e.target.value)}
                style={{ width: '150px' }}
              />
              <button type="button" className="btn" onClick={handleChoosePicture} disabled={isExtracting}>
                {isExtracting ? 'Processing...' : 'Choose Picture'}
              </button>
              <label style={{ color: '#fff', fontSize: '14px', marginLeft: '10px', display: 'flex', alignItems: 'center', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={useAI}
                  onChange={(e) => setUseAI(e.target.checked)}
                  style={{ marginRight: '5px' }}
                />
                Use AI (100% Accuracy)
              </label>
              {!isOpenCvReady ? (
                <span style={{ color: '#ffeb3b', fontSize: '12px', marginLeft: '12px', alignSelf: 'center' }}>⏳ Loading OpenCV...</span>
              ) : (
                <span style={{ color: '#00e676', fontSize: '12px', marginLeft: '12px', alignSelf: 'center' }}>⚡ OpenCV Ready</span>
              )}
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                accept="image/*"
                multiple
                onChange={handleFileChange}
              />
            </div>
            <div className="input-group-row" style={{ alignItems: 'center' }}>
              <label htmlFor="top-source" style={{ fontSize: '12px', color: '#fff', marginRight: '5px' }}>Source</label>
              <input type="text" id="top-source" style={{ width: '150px' }} />
            </div>
          </div>
        )}
      </header>

      <div className="main-content">
        {/* Sidebar */}
        <aside className="sidebar">
          <nav>
            <button className="nav-btn" onClick={() => setActiveTab('Form')} style={activeTab === 'Form' ? { backgroundColor: '#e0e0e0' } : {}}>Form</button>
            <button className="nav-btn" onClick={() => setActiveTab('Summary')} style={activeTab === 'Summary' ? { backgroundColor: '#e0e0e0' } : {}}>Summary</button>
            <button className="nav-btn" onClick={() => setActiveTab('Exit')} style={activeTab === 'Exit' ? { backgroundColor: '#e0e0e0' } : {}}>Exit</button>
          </nav>
        </aside>

        {/* Form Section */}
        <section className="form-section">
          {activeTab === 'Form' ? (
            <>
              {isExtracting ? (
                <div style={{ color: '#fff', padding: '20px', border: '1px solid #999', textAlign: 'center' }}>
                  <div style={{ marginBottom: '12px', fontSize: '15px' }}>{scanProgress || 'Processing...'}</div>
                  {batchProgress.total > 0 && (
                    <div style={{ marginTop: '8px' }}>
                      <div style={{
                        background: '#444', borderRadius: '8px', height: '16px', width: '100%', overflow: 'hidden'
                      }}>
                        <div style={{
                          background: 'linear-gradient(90deg, #00c853, #69f0ae)',
                          width: `${(batchProgress.current / batchProgress.total) * 100}%`,
                          height: '100%',
                          transition: 'width 0.4s ease',
                          borderRadius: '8px',
                        }} />
                      </div>
                      <div style={{ color: '#aaa', fontSize: '12px', marginTop: '4px' }}>
                        {batchProgress.current} of {batchProgress.total} records processed
                      </div>
                      {extractedRecords.length > 0 && (
                        <div style={{ color: '#0f0', fontSize: '12px', marginTop: '4px' }}>
                          ✓ {extractedRecords.length} record(s) saved so far
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <InsuranceForm
                  onSubmit={handleSubmit}
                  isLoading={isLoading}
                  initialData={currentRecord}
                  recordIndex={currentRecordIndex}
                  totalRecords={extractedRecords.length}
                  onNext={() => setCurrentRecordIndex(i => Math.min(i + 1, extractedRecords.length - 1))}
                  onPrev={() => setCurrentRecordIndex(i => Math.max(i - 1, 0))}
                />
              )}

              {/* Extracted Data Section */}
              {currentRecord && !isExtracting && (
                <div className="ocr-text-section">
                  <h3 className="ocr-text-title">
                    Raw Extracted OCR Text (Record {currentRecordIndex + 1} of {extractedRecords.length}):
                  </h3>
                  <textarea
                    readOnly
                    className="ocr-text-box"
                    value={currentRecord._rawText || ''}
                  />
                </div>
              )}

              <DocumentViewer 
                imageUrl={selectedImage} 
                showImageNav={uploadedImages.length > 1}
                currentImageIndex={currentImageIndex}
                totalImages={uploadedImages.length}
                onPrevImage={handlePrevImage}
                onNextImage={handleNextImage}
              />
            </>
          ) : activeTab === 'Summary' ? (
            <Summary onExit={() => setActiveTab('Exit')} />
          ) : null}
        </section>
      </div>
    </div>
  );
}

export default App;
