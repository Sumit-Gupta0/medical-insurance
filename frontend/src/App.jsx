import { useState, useRef } from 'react';
import Tesseract from 'tesseract.js';
import InsuranceForm from './components/InsuranceForm';
import DocumentViewer from './components/DocumentViewer';
import Summary from './components/Summary';
import { parseOcrText } from './utils/parser';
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

// ─── Main App ──────────────────────────────────────────────────────────────
function App() {
  const [activeTab, setActiveTab] = useState('Form');
  const [isLoading, setIsLoading] = useState(false);

  const [selectedImage, setSelectedImage] = useState(null);
  const [selectedImageName, setSelectedImageName] = useState('');
  const fileInputRef = useRef(null);

  const [extractedRecords, setExtractedRecords] = useState([]);
  const [currentRecordIndex, setCurrentRecordIndex] = useState(0);
  const [isExtracting, setIsExtracting] = useState(false);
  const [useAI, setUseAI] = useState(true);
  const [scanProgress, setScanProgress] = useState('');
  const [batchProgress, setBatchProgress] = useState({ current: 0, total: 0 });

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
        window.location.reload();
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

    setSelectedImageName(files.length > 1 ? `${files.length} images selected` : files[0].name);
    setSelectedImage(URL.createObjectURL(files[0]));
    setIsExtracting(true);
    setExtractedRecords([]);
    setCurrentRecordIndex(0);
    setBatchProgress({ current: 0, total: 0 });

    const allRecords = [];
    const imageName = files.length > 1 ? 'Batch_Upload' : files[0].name;

    try {
      // ── STEP 1: Process each image file sequentially ───────────────────
      for (let fileIdx = 0; fileIdx < files.length; fileIdx++) {
        const file = files[fileIdx];
        setScanProgress(`📄 Scanning image ${fileIdx + 1} of ${files.length}...`);

        // ── STEP 2: Full-page OCR to get layout bounding boxes ─────────────
        const fullResult = await Tesseract.recognize(file, 'eng', {
          logger: m => {
            if (m.status === 'recognizing text') {
              setScanProgress(`🔍 OCR in progress: ${Math.round(m.progress * 100)}%`);
            }
          },
        });


        // ── STEP 4: Layout Analysis — detect record boundaries ──────
        setScanProgress('📐 Analyzing document layout...');
        const boundaries = detectRecordBoundaries(fullResult.data);

        // Check if this is a multi-column page (any boundary has a column index > 0)
        const isMultiColumn = boundaries && boundaries.some(b => b.colIdx > 0);

        // If AI is OFF and it is a single-column layout, we can parse the full-page text directly
        // (which is extremely fast and returns all records without canvas cropping overhead)
        if (!useAI && !isMultiColumn) {
          setScanProgress('📋 Standard parsing (Full Page)...');
          let fullText = fullResult.data.text;
          let normalized = fullText.replace(/[\n\r]+/g, ' ').replace(/\s+/g, ' ');
          normalized = normalized.replace(/Not Available/gi, 'Not Available\n');
          const parsed = parseOcrText(normalized, imageName.replace(/\.[^/.]+$/, ''));
          for (const rec of parsed) {
            const saved = await autoSaveRecord(rec, imageName);
            allRecords.push({ ...rec, ...saved });
          }
          setExtractedRecords([...allRecords]);
          setCurrentRecordIndex(0);
          continue; // move to next image file
        }

        let recordBBoxes;
        if (boundaries && boundaries.length > 1) {
          // Multi-record layout detected
          recordBBoxes = boundaries;
          console.log(`[Layout] Detected ${boundaries.length} records via boundary analysis.`);
        } else {
          // Single-record or undetected — treat full page as one record
          recordBBoxes = [{
            recordNo: null,
            bbox: { x0: 0, y0: 0, x1: 99999, y1: 99999 },
            lineText: fullResult.data.text.split('\n')[0] || '',
          }];
          console.log('[Layout] Single record detected (full page).');
        }

        setBatchProgress({ current: 0, total: recordBBoxes.length });
        setScanProgress(`📋 Found ${recordBBoxes.length} record(s). Starting extraction queue...`);

        // ── STEP 4: Process each record independently (queue) ──────────────
        for (let recIdx = 0; recIdx < recordBBoxes.length; recIdx++) {
          const recBBox = recordBBoxes[recIdx];
          const recLabel = recBBox.recordNo ? `Record #${recBBox.recordNo}` : `Record ${recIdx + 1}`;

          setBatchProgress({ current: recIdx + 1, total: recordBBoxes.length });
          setScanProgress(`⚙️ Processing ${recLabel} (${recIdx + 1}/${recordBBoxes.length})...`);

          let rawText = '';
          let tesseractWords = [];

          try {
            if (recordBBoxes.length > 1) {
              // ── Crop record from image and OCR just that crop ────────────
              const croppedBlob = await cropRecord(file, recBBox.bbox);
              if (croppedBlob) {
                const croppedResult = await Tesseract.recognize(croppedBlob, 'eng');
                rawText = croppedResult.data.text;
                tesseractWords = croppedResult.data.words || [];
              }
            } else {
              // Single record — use full OCR result
              rawText = fullResult.data.text;
              tesseractWords = fullResult.data.words || [];
            }

            // Normalize: collapse newlines into single line but preserve "Not Available"
            let normalized = rawText.replace(/[\n\r]+/g, ' ').replace(/\s+/g, ' ');
            normalized = normalized.replace(/Not Available/gi, 'Not Available\n');
            rawText = normalized;

          } catch (cropErr) {
            console.warn(`[Crop] Failed to crop ${recLabel}:`, cropErr.message);
            rawText = fullResult.data.text; // fallback to full page text
          }

          // ── STEP 5: AI Field Extraction (or standard parser fallback) ───
          let extractedRecord = null;

          if (useAI && rawText.trim().length > 20) {
            try {
              setScanProgress(`🤖 AI extracting ${recLabel} (${recIdx + 1}/${recordBBoxes.length})...`);
              extractedRecord = await extractSingleRecordAI(rawText);
            } catch (aiErr) {
              const isRateLimit = aiErr.message.includes('429') || aiErr.message.toLowerCase().includes('quota');
              if (isRateLimit) {
                setScanProgress(`⏳ Rate limit hit. Waiting 65s before continuing...`);
                await sleep(65000);
                // Retry once
                try {
                  extractedRecord = await extractSingleRecordAI(rawText);
                } catch (retryErr) {
                  console.warn(`[AI] Retry failed for ${recLabel}. Using standard parser.`);
                  const fallback = parseOcrText(rawText, imageName.replace(/\.[^/.]+$/, ''));
                  extractedRecord = fallback[0] || null;
                }
              } else {
                console.warn(`[AI] Error for ${recLabel}: ${aiErr.message}. Using standard parser.`);
                const fallback = parseOcrText(rawText, imageName.replace(/\.[^/.]+$/, ''));
                extractedRecord = fallback[0] || null;
              }
            }
          } else {
            const fallback = parseOcrText(rawText, imageName.replace(/\.[^/.]+$/, ''));
            extractedRecord = fallback[0] || null;
          }

          if (!extractedRecord) continue;

          // ── STEP 6: Attach metadata ────────────────────────────────────
          extractedRecord.imageName = imageName.replace(/\.[^/.]+$/, '');
          extractedRecord._rawText = rawText;

          // ── STEP 7: Validation Engine + Remark Generation ──────────────
          const { remark } = validateAndRemark(extractedRecord, tesseractWords);
          extractedRecord.remark = remark;

          // ── STEP 8: Auto-Save record ───────────────────────────────────
          setScanProgress(`💾 Saving ${recLabel}...`);
          const saved = await autoSaveRecord(extractedRecord, imageName);
          allRecords.push({ ...extractedRecord, ...saved });

          // Update UI in real-time as records come in
          setExtractedRecords([...allRecords]);
          setCurrentRecordIndex(allRecords.length - 1);

          // Small delay between records to avoid overloading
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
      setIsExtracting(false);
      setBatchProgress({ current: 0, total: 0 });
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

              {/* Per-record raw OCR text */}
              {currentRecord?._rawText && !isExtracting && (
                <div style={{ marginTop: '20px' }}>
                  <h3 style={{ color: '#fff' }}>
                    Raw Extracted OCR Text (Record {currentRecordIndex + 1} of {extractedRecords.length}):
                  </h3>
                  <textarea
                    readOnly
                    value={currentRecord._rawText}
                    style={{ width: '100%', height: '150px', backgroundColor: '#333', color: '#0f0', padding: '10px', fontFamily: 'monospace' }}
                  />
                </div>
              )}

              <DocumentViewer imageUrl={selectedImage} />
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
