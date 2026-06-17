require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const { GoogleGenerativeAI } = require('@google/generative-ai');
const InsuranceRecord = require('./models/InsuranceRecord');

const app = express();
const PORT = process.env.PORT || 5555;

// Middleware
app.use(cors());
app.use(express.json());

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/medical_insurance')
.then(() => console.log('MongoDB connected'))
.catch(err => console.error('MongoDB connection error:', err));

// Routes
app.get('/api/records', async (req, res) => {
  try {
    const records = await InsuranceRecord.find().sort({ createdAt: -1 });
    res.json(records);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/records', async (req, res) => {
  try {
    const newRecord = new InsuranceRecord(req.body);
    const savedRecord = await newRecord.save();
    res.status(201).json(savedRecord);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/records/:id', async (req, res) => {
  try {
    const updatedRecord = await InsuranceRecord.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updatedRecord) return res.status(404).json({ error: 'Record not found' });
    res.json(updatedRecord);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.delete('/api/records/:id', async (req, res) => {
  try {
    const deletedRecord = await InsuranceRecord.findByIdAndDelete(req.params.id);
    if (!deletedRecord) return res.status(404).json({ error: 'Record not found' });
    res.json({ message: 'Record deleted successfully' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Shared AI setup ───────────────────────────────────────────────────────
const GEMINI_PROMPT_SCHEMA = `
You are a highly accurate OCR Data Extraction Agent for medical insurance documents.
I will provide raw OCR text from exactly ONE medical insurance record.
Your job: extract all fields into a single JSON object (NOT an array) using EXACTLY these keys.
Preserve values EXACTLY as found in the text — never normalize, correct spelling, or infer missing data.
Use "" for any field not found.

Required JSON keys:
{
  "recordNo": "Sequence number at start of record (e.g. 9)",
  "customerName": "Full name of the customer",
  "emailAddress": "Email address",
  "resAddress": "Street address only (e.g. 6725 Sierra Terrace)",
  "city1": "City of residence (e.g. OAK PARK)",
  "state1": "2-letter state code (e.g. CA)",
  "zip1": "5-digit zip code of residence",
  "phNo1": "10-digit primary phone number",
  "dBirth": "Date of birth in MM/DD/YYYY",
  "height": "Height as a number",
  "weight": "Weight as a number",
  "bloodGp": "Blood group (e.g. A+, B-, O+)",
  "billerName": "Biller name",
  "shipperName": "Shipper name",
  "city2": "Second city (shipping/billing city)",
  "state2": "2-letter state code for city2",
  "zip2": "5-digit zip code for city2",
  "country1": "Country 1 (e.g. US)",
  "country2": "Country 2 (e.g. US)",
  "phNo2": "10-digit secondary phone number",
  "alcoholic": "YES or NO",
  "smoker": "YES or NO",
  "pastSurg": "YES or NO",
  "diabetic": "YES or NO",
  "allergiesed": "YES or NO",
  "policyNo": "Policy number — preserve exactly as found (e.g. Yt_i7-Un-8948)",
  "dbLifeAssure": "Date B Life Assure in MM/DD/YYYY",
  "pInst": "Premium installment amount (e.g. $250.00)",
  "namePHolder": "Policy holder name",
  "stmName": "STM name (a person's name, NOT an email)",
  "stmCode": "STM code — preserve exactly as found (e.g. BaX_01aCp_7047)",
  "dob": "Second date of birth in MM/DD/YYYY",
  "sex1": "MALE or FEMALE",
  "sex2": "MALE or FEMALE (second occurrence)",
  "cardName": "Card type (e.g. Visa, Master Card, Gas, Bank, American Express, Other)",
  "medicine": "Medicine name (e.g. XANAX, VALIUM)",
  "dosage": "Dosage (e.g. 37.5 MG, 2 MG)",
  "tablets": "Number of tablets (e.g. 90)",
  "pillRate": "Per pill cost (e.g. $1.90)",
  "cost": "Medicine cost (e.g. $171.00) or 'Not Available'",
  "shippingCost": "Shipping cost (e.g. $20.00)",
  "totalAmt": "Total amount (e.g. $191.00) or 'Not Available'",
  "remark": ""
}

CRITICAL RULES:
1. Output ONLY a single valid JSON object. No arrays, no markdown, no extra text.
2. Never invent data. If you cannot find a value, use "".
3. Preserve policy numbers and STM codes character-for-character.
4. Separate city1 from resAddress — the city is a standalone word, not part of the street address.
5. Do not include zip or state codes inside city1 or city2 fields.
`;

// ─── Single-Record AI Extraction ───────────────────────────────────────────
app.post('/api/extract-ai-single', async (req, res) => {
  try {
    const { rawText } = req.body;
    if (!rawText) return res.status(400).json({ error: 'No raw text provided' });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'YOUR_API_KEY_HERE') {
      return res.status(401).json({ error: 'GEMINI_API_KEY is not configured' });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = GEMINI_PROMPT_SCHEMA + '\n\nRaw OCR Text:\n' + rawText;

    let result;
    let retries = 3;
    while (retries > 0) {
      try {
        result = await model.generateContent(prompt);
        break;
      } catch (e) {
        retries--;
        if (retries === 0) throw e;
        // Parse exact retry delay from 429 error if available
        let wait = 3000;
        if (e.message && e.message.includes('429')) {
          const retryMatch = e.message.match(/retryDelay.*?(\d+)s/);
          wait = retryMatch ? (parseInt(retryMatch[1]) + 2) * 1000 : 65000;
        }
        console.warn(`[AI-Single] Retry after ${Math.round(wait/1000)}s... (${e.message.slice(0,80)})`);
        await new Promise(r => setTimeout(r, wait));
      }
    }

    let text = result.response.text().replace(/^```(?:json)?/im, '').replace(/```$/im, '').trim();

    // If AI returned an array with one element, unwrap it
    let parsed = JSON.parse(text);
    if (Array.isArray(parsed)) parsed = parsed[0];
    if (parsed && parsed.records) parsed = Array.isArray(parsed.records) ? parsed.records[0] : parsed.records;

    console.log(`[AI-Single] Extracted record: ${parsed.recordNo || '?'} — ${parsed.customerName || '?'}`);
    res.json({ record: parsed });
  } catch (err) {
    console.error('[AI-Single] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── Batch AI Extraction (kept for backwards compat) ───────────────────────
app.post('/api/extract-ai', async (req, res) => {
  try {
    const { rawText } = req.body;
    if (!rawText) return res.status(400).json({ error: 'No raw text provided' });

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey === 'YOUR_API_KEY_HERE') {
      return res.status(401).json({ error: 'GEMINI_API_KEY is not configured in backend/.env' });
    }

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const batchPrompt = GEMINI_PROMPT_SCHEMA.replace(
      'from exactly ONE medical insurance record.',
      'which may contain MULTIPLE medical insurance records.'
    ).replace(
      'extract all fields into a single JSON object (NOT an array)',
      'extract ALL records into a JSON object with key "records" containing an ARRAY of record objects'
    ).replace(
      'Output ONLY a single valid JSON object. No arrays, no markdown, no extra text.',
      'Output ONLY {"records": [...]} with all records. No markdown, no extra text. EXTRACT EVERY SINGLE RECORD — do not skip any.'
    ) + '\n\nRaw OCR Text:\n' + rawText;

    let result;
    let retries = 3;
    while (retries > 0) {
      try {
        result = await model.generateContent(batchPrompt);
        break;
      } catch (e) {
        retries--;
        if (retries === 0) throw e;
        const wait = e.message && e.message.includes('429') ? 65000 : 3000;
        await new Promise(r => setTimeout(r, wait));
      }
    }

    let text = result.response.text().replace(/^```(?:json)?/im, '').replace(/```$/im, '').trim();
    const parsedData = JSON.parse(text);
    const finalRecords = Array.isArray(parsedData)
      ? parsedData
      : (parsedData.records || [parsedData]);

    console.log(`[AI-Batch] Extracted ${finalRecords.length} records.`);
    res.json({ records: finalRecords });
  } catch (err) {
    console.error('[AI-Batch] Error:', err.message);
    res.status(500).json({ error: err.message });
  }
});

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
server.setTimeout(600000); // 10 minutes timeout for large AI extraction

