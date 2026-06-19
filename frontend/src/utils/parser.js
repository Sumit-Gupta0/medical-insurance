export const fieldLabels = {
  imageName: 'IMAGE NAME', emailAddress: 'EMAIL ADDRESS', state1: 'STATE_1',
  country1: 'COUNTRY_1', height: 'HEIGHT', billerName: 'BILLER NAME',
  state2: 'STATE_2', phNo2: 'PH_NO2', pastSurg: 'PAST SURG', policyNo: 'POLICY NO',
  namePHolder: 'NAME_P_HOLDER', dob: 'DOB', medicine: 'MEDICINE', pillRate: 'PILL RATE',
  totalAmt: 'TOTAL AMT', recordNo: 'RECORD NO', resAddress: 'RES_ADDRESS', zip1: 'ZIP_1',
  sex1: 'SEX_1', weight: 'WEIGHT', shipperName: 'SHIPPER NAME', zip2: 'ZIP_2',
  alcoholic: 'ALCOHOLIC', diabetic: 'DIABETIC', dbLifeAssure: 'D_B_LIFE ASSURE',
  stmName: 'STM NAME', sex2: 'SEX_2', dosage: 'DOSAGE', cost: 'COST',
  customerName: 'CUSTOMER NAME', city1: 'CITY_1', phNo1: 'PH_NO1', dBirth: 'D_BIRTH',
  bloodGp: 'BLOOD GP', city2: 'CITY_2', country2: 'COUNTRY_2', smoker: 'SMOKER',
  allergiesed: 'ALLERGIESED', pInst: 'P_INST', stmCode: 'STM CODE', cardName: 'CARD NAME',
  tablets: 'TABLETS', shippingCost: 'SHIPPING COST'
};

const validationOrder = [
  'imageName', 'recordNo', 'customerName',
  'emailAddress', 'resAddress', 'city1',
  'state1', 'zip1', 'phNo1',
  'country1', 'sex1', 'dBirth',
  'height', 'weight', 'bloodGp',
  'billerName', 'shipperName', 'city2',
  'state2', 'zip2', 'country2',
  'phNo2', 'alcoholic', 'smoker',
  'pastSurg', 'diabetic', 'allergiesed',
  'policyNo', 'dbLifeAssure', 'pInst',
  'namePHolder', 'stmName', 'stmCode',
  'dob', 'sex2', 'cardName',
  'medicine', 'dosage', 'tablets',
  'pillRate', 'cost', 'shippingCost',
  'totalAmt'
];

export const validateRecord = (record) => {
  let errors = [];
  let blankCount = 0;
  let invalidCount = 0;

  const isBlank = (val) => !val || val.toString().trim() === '';

  validationOrder.forEach(key => {
    let isKeyInvalid = false;
    let isKeyBlank = isBlank(record[key]);

    if (!isKeyBlank) {
      const val = record[key].toString().trim();
      if (key === 'emailAddress') {
        if ((val.match(/@/g) || []).length !== 1 || !/^[a-zA-Z0-9.]+@[a-zA-Z0-9.]+$/.test(val)) isKeyInvalid = true;
      } else if (['customerName', 'billerName', 'shipperName', 'namePHolder', 'city1', 'city2'].includes(key)) {
        // Allow: letters, spaces, dots, apostrophes, hyphens, ampersand
        if (!/^[a-zA-Z.'\-\s&]+$/.test(val)) isKeyInvalid = true;
      } else if (key === 'stmName') {
        if (/@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val)) isKeyInvalid = true;
      } else if (['dBirth', 'dob', 'dbLifeAssure'].includes(key)) {
        if (!/^\d{2}\/\d{2}\/\d{4}$/.test(val) && !/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+[A-Za-z]+\s+\d{1,2}[,\s]+\d{4}$/i.test(val)) isKeyInvalid = true;
      } else if (['alcoholic', 'smoker', 'pastSurg', 'diabetic', 'allergiesed'].includes(key)) {
        if (val.toUpperCase() !== 'YES' && val.toUpperCase() !== 'NO') isKeyInvalid = true;
      } else if (['zip1', 'zip2'].includes(key)) {
        if (!/^\d{4,7}$/.test(val)) isKeyInvalid = true;
      } else if (['phNo1', 'phNo2'].includes(key)) {
        // Accept: 10-digit raw (5221124789) OR formatted (817) 416-8858 OR XXX-XXX-XXXX
        const digitsOnly = val.replace(/[\s()\-]/g, '');
        if (!/^\d{7,11}$/.test(digitsOnly)) isKeyInvalid = true;
      }
    }

    if (isKeyBlank) {
      errors.push(`${fieldLabels[key]} Not Given`);
      blankCount++;
    } else if (isKeyInvalid) {
      errors.push(`${fieldLabels[key]} Invalid`);
      invalidCount++;
    }
  });

  const totalErrors = blankCount + invalidCount;
  if (totalErrors >= 4) {
    return 'REJECT';
  }

  if (errors.length === 0) {
    return 'Available';
  }

  return errors.join(', ');
};

// Levenshtein Distance helper for string similarity matching
export const levenshteinDistance = (a, b) => {
  const tmp = [];
  let i, j;
  for (i = 0; i <= a.length; i++) {
    tmp[i] = [i];
  }
  for (j = 0; j <= b.length; j++) {
    tmp[0][j] = j;
  }
  for (i = 1; i <= a.length; i++) {
    for (j = 1; j <= b.length; j++) {
      tmp[i][j] = Math.min(
        tmp[i - 1][j] + 1, // deletion
        tmp[i][j - 1] + 1, // insertion
        tmp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1) // substitution
      );
    }
  }
  return tmp[a.length][b.length];
};

// Find the closest string choice using Levenshtein distance
export const findClosestMatch = (word, choices, maxDist = 2) => {
  if (!word) return null;
  const cleanWord = word.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (cleanWord.length === 0) return null;
  let bestChoice = null;
  let minDist = Infinity;
  for (const choice of choices) {
    const dist = levenshteinDistance(cleanWord, choice.toUpperCase());
    if (dist < minDist && dist <= maxDist) {
      minDist = dist;
      bestChoice = choice;
    }
  }
  return bestChoice;
};

export const cleanNameString = (nameStr) => {
  if (!nameStr) return '';
  let cleaned = nameStr.replace(/^\d+\s*/, '').trim(); // Remove record number at start
  cleaned = cleaned.replace(/\d+/g, ''); // Remove digits
  cleaned = cleaned.replace(/[^a-zA-Z.\s'\-&]/g, ''); // Allow letters, spaces, dots, hyphens, apostrophes, ampersands
  cleaned = cleaned.replace(/\s+/g, ' ').trim(); // Normalize spaces
  return cleaned;
};

const emailPatterns = [
  /\b[a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.-]+\s*[\.,]\s*[a-zA-Z]{2,}\b/gi,
  /\b[a-zA-Z0-9._%+-]+\s*@\s*[a-zA-Z0-9.-]+\b/gi,
  /\b[a-zA-Z0-9._%+-]+\s+(?:aol|aocl|gaol|yahoo|hotmail|netzero|excite|adelphia|charter|worldnet|gmail|outlook|live|icloud|mail|a0ol)\s*[\.,]\s*(?:com|net|org)\b/gi,
  /\b[a-zA-Z0-9._%+-]+R(?:aol|aocl|gaol|yahoo|hotmail|netzero|excite|adelphia|charter|worldnet|gmail|outlook|live|icloud|mail|a0ol)\b/gi,
  /\b[a-zA-Z0-9._%+-]+\s*[\.,]\s*(?:com|net|org)\b/gi
];

const findEmailMatches = (txt) => {
  for (const pat of emailPatterns) {
    const re = new RegExp(pat.source, 'gi');
    const matches = [];
    let m;
    while ((m = re.exec(txt)) !== null) {
      matches.push({ value: m[0], index: m.index, end: m.index + m[0].length });
    }
    if (matches.length > 0) {
      return matches;
    }
  }
  return [];
};

export const parseOcrText = (text, imageNameStr = '') => {
  if (!text) return [];

  const rawLines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const records = [];
  let currentRecordLines = [];

  const isNewRecord = (idx) => {
    const line = rawLines[idx];
    if (!/^(\d{1,3})\s+[A-Za-z]/.test(line)) return false;
    return true;
  };

  for (let i = 0; i < rawLines.length; i++) {
    if (isNewRecord(i)) {
      if (currentRecordLines.length > 0) records.push(currentRecordLines);
      currentRecordLines = [rawLines[i]];
    } else {
      currentRecordLines.push(rawLines[i]);
    }
  }
  if (currentRecordLines.length > 0) records.push(currentRecordLines);

  return records.map((lines, index) => {
    const parsed = {
      imageName: imageNameStr, emailAddress: '', state1: '', country1: '', height: '', billerName: '',
      state2: '', phNo2: '', pastSurg: '', policyNo: '', namePHolder: '', dob: '',
      medicine: '', pillRate: '', totalAmt: '', recordNo: '', resAddress: '', zip1: '',
      sex1: '', weight: '', shipperName: '', zip2: '', alcoholic: '', diabetic: '',
      dbLifeAssure: '', stmName: '', sex2: '', dosage: '', cost: '', remark: '',
      customerName: '', city1: '', phNo1: '', dBirth: '', bloodGp: '', city2: '',
      country2: '', smoker: '', allergiesed: '', pInst: '', stmCode: '', cardName: '',
      tablets: '', shippingCost: '', _rawText: lines.join('\n')
    };

    let originalText = lines.join(' ').replace(/\s+/g, ' ').trim();
    let workingText = originalText;

    const findMatches = (regex, txt) => {
      const matches = [];
      let m;
      const flags = regex.flags.includes('g') ? regex.flags : regex.flags + 'g';
      const re = new RegExp(regex.source, flags);
      while ((m = re.exec(txt)) !== null) {
        matches.push({ value: m[0], index: m.index, end: m.index + m[0].length });
      }
      return matches;
    };

    const replaceMatchesWithPlaceholders = (text, matches, prefix) => {
      const sorted = [...matches].sort((a, b) => b.index - a.index);
      let res = text;
      sorted.forEach(m => {
        const origIdx = matches.indexOf(m);
        res = res.substring(0, m.index) + ` [${prefix}_PLACEHOLDER_${origIdx}] ` + res.substring(m.end);
      });
      return res;
    };

    const replaceWithPlaceholder = (txt, matchVal, placeholder) => {
      const idx = txt.indexOf(matchVal);
      if (idx !== -1) {
        return txt.substring(0, idx) + ` [${placeholder}] ` + txt.substring(idx + matchVal.length);
      }
      return txt;
    };

    // 1. EMAIL DETECTION & CUSTOMER NAME
    const emailMatches = findEmailMatches(workingText);
    let firstEmail = '';
    if (emailMatches.length > 0) {
      firstEmail = emailMatches[0].value;
      
      let emailNormalized = firstEmail.replace(/\s+/g, '').replace(/,/g, '.').toLowerCase();
      emailNormalized = emailNormalized.replace(/raol\b/gi, '@aol.com')
                                       .replace(/raocl\b/gi, '@aol.com')
                                       .replace(/ryahoo\b/gi, '@yahoo.com')
                                       .replace(/rhotmail\b/gi, '@hotmail.com')
                                       .replace(/rnetzero\b/gi, '@netzero.net')
                                       .replace(/rexcite\b/gi, '@excite.com');
                                       
      if (!emailNormalized.includes('@')) {
        emailNormalized = emailNormalized.replace(/(aol|aocl|gaol|yahoo|hotmail|netzero|excite|adelphia|charter|worldnet|gmail|outlook|live|icloud|mail|a0ol|insightbb|dmrtc|newyorklife|att|acl)/i, '@$1');
      }
      emailNormalized = emailNormalized.replace(/@+/g, '@');
      emailNormalized = emailNormalized.replace(/aocl\.com/i, 'aol.com')
                                      .replace(/gaol\.com/i, 'aol.com')
                                      .replace(/a0ol\.com/i, 'aol.com')
                                      .replace(/acl\.com/i, 'aol.com')
                                      .replace(/acl\b/i, 'aol.com');
      parsed.emailAddress = emailNormalized;
      
      const emailIdx = originalText.indexOf(firstEmail);
      if (emailIdx !== -1) {
        const precedingText = originalText.substring(0, emailIdx).trim();
        parsed.customerName = cleanNameString(precedingText);
      }

      workingText = replaceMatchesWithPlaceholders(workingText, emailMatches, 'EMAIL');
    }

    const recNoMatch = originalText.match(/^\d+/);
    const nameStart = recNoMatch ? recNoMatch[0].length : 0;
    parsed.recordNo = recNoMatch ? recNoMatch[0] : (index + 1).toString();

    if (!parsed.customerName) {
      const textAfterRecNo = originalText.substring(nameStart);
      const streetNumMatch = textAfterRecNo.match(/\b\d{3,5}\b/);
      if (streetNumMatch) {
        const addressStartIdx = nameStart + streetNumMatch.index;
        let rawCustomerName = originalText.substring(nameStart, addressStartIdx).trim();
        parsed.customerName = cleanNameString(rawCustomerName);
      }
    }

    // 2. STATE_1 -> ZIP_1 RELATIONSHIP
    const stateZip1Regex = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\s+[^a-zA-Z0-9]?(\d{4,7})\b/i;
    const stateZip1Match = workingText.match(stateZip1Regex);
    if (stateZip1Match) {
      parsed.state1 = stateZip1Match[1].toUpperCase();
      parsed.zip1 = stateZip1Match[2];
      workingText = workingText.substring(0, stateZip1Match.index) + ` [STATE_ZIP_1_PLACEHOLDER] ` + workingText.substring(stateZip1Match.index + stateZip1Match[0].length);
    }

    // 3. ZIP_2 -> COUNTRY_2 RELATIONSHIP
    const zipCountry2Regex = /\b(\d{4,7})\s+(US|UK|CA|AU)\b/i;
    const zipCountry2Match = workingText.match(zipCountry2Regex);
    if (zipCountry2Match) {
      parsed.zip2 = zipCountry2Match[1];
      parsed.country2 = zipCountry2Match[2].toUpperCase();
      workingText = workingText.substring(0, zipCountry2Match.index) + ` [ZIP_COUNTRY_2_PLACEHOLDER] ` + workingText.substring(zipCountry2Match.index + zipCountry2Match[0].length);
    }

    // 4. DATE DETECTION (Fuzzy & Normalizing)
    const dateRegex = /\b(0[1-9]|1[0-2])([\/\\|l1\-\s]?)(0[1-9]|[12]\d|3[01])([\/\\|l1\-\s]?)(\d{4})\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+[A-Za-z]+\s+\d{1,2}[,\s]+\d{4}\b/gi;
    const dateMatches = findMatches(dateRegex, workingText);
    
    const parseDateToNumeric = (dateStr) => {
      if (!dateStr) return '';
      
      // Match the standard format with potential OCR misread separators
      const stdMatch = dateStr.match(/^\b(0[1-9]|1[0-2])([\/\\|l1\-\s]?)(0[1-9]|[12]\d|3[01])([\/\\|l1\-\s]?)(\d{4})\b$/i);
      if (stdMatch) {
        return `${stdMatch[1]}/${stdMatch[3]}/${stdMatch[5]}`;
      }
      
      const parts = dateStr.match(/[A-Za-z]+\s+(\d{1,2})[,\s]+(\d{4})/i);
      const monthMatch = dateStr.match(/(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*/i);
      if (parts && monthMatch) {
        const monthStr = monthMatch[0].toLowerCase();
        const months = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };
        let m = '01';
        for (const [key, val] of Object.entries(months)) {
          if (monthStr.startsWith(key)) {
            m = val;
            break;
          }
        }
        let d = parts[1].padStart(2, '0');
        let y = parts[2];
        return `${m}/${d}/${y}`;
      }
      return dateStr;
    };

    if (dateMatches.length > 0) parsed.dBirth = parseDateToNumeric(dateMatches[0].value);
    if (dateMatches.length > 1) parsed.dbLifeAssure = parseDateToNumeric(dateMatches[1].value);
    if (dateMatches.length > 2) parsed.dob = parseDateToNumeric(dateMatches[2].value);

    workingText = replaceMatchesWithPlaceholders(workingText, dateMatches, 'DATE');

    // 5. YES / NO DETECTION (Fuzzy & Normalizing, excluding POLICY NO)
    const yesNoRegex = /(?<!\bPOLICY\s+)\b(YES|NO|YE5|Y3S|Y35|N0)\b/gi;
    const yesNoMatches = findMatches(yesNoRegex, workingText);
    const yesNoFields = ['alcoholic', 'smoker', 'pastSurg', 'diabetic', 'allergiesed'];
    yesNoMatches.forEach((m, idx) => {
      if (idx < yesNoFields.length) {
        const val = m.value.toUpperCase();
        if (val.startsWith('Y') || val.includes('3') || val.includes('5')) {
          parsed[yesNoFields[idx]] = 'YES';
        } else {
          parsed[yesNoFields[idx]] = 'NO';
        }
      }
    });
    workingText = replaceMatchesWithPlaceholders(workingText, yesNoMatches, 'YES_NO');

    // 6. GENDER DETECTION (Fuzzy & Normalizing, avoiding 'NAME' matching)
    const genderCandidates = findMatches(/\b[a-zA-Z0-9.]{3,7}\b/g, workingText);
    const genderMatches = [];
    genderCandidates.forEach(m => {
      const cleanVal = m.value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
      let matchedChoice = null;
      if (levenshteinDistance(cleanVal, 'MALE') <= 1) {
        matchedChoice = 'MALE';
      } else if (levenshteinDistance(cleanVal, 'FEMALE') <= 2) {
        matchedChoice = 'FEMALE';
      }
      
      if (matchedChoice) {
        genderMatches.push({ value: m.value, normalized: matchedChoice, index: m.index });
      }
    });

    if (genderMatches.length > 0) parsed.sex1 = genderMatches[0].normalized;
    if (genderMatches.length > 1) parsed.sex2 = genderMatches[1].normalized;
    workingText = replaceMatchesWithPlaceholders(workingText, genderMatches, 'GENDER');

    // 7. PHONE NUMBER DETECTION (ENHANCED)
    const phoneRegex = /(?:\(\d{3}\)\s*|\b\d{3}[-.\s]?)\d{3}[-.\s]?\d{4}\b|\b\d{7,10}\b/g;
    const phoneMatches = findMatches(phoneRegex, workingText);
    const validPhoneMatches = [];
    phoneMatches.forEach(m => {
      const digitsOnly = m.value.replace(/\D/g, '');
      if (digitsOnly.length >= 7 && digitsOnly.length <= 10) {
        validPhoneMatches.push(m);
      }
    });

    if (validPhoneMatches.length > 0) parsed.phNo1 = validPhoneMatches[0].value;
    if (validPhoneMatches.length > 1) parsed.phNo2 = validPhoneMatches[1].value;
    workingText = replaceMatchesWithPlaceholders(workingText, validPhoneMatches, 'PHONE');

    // 8. BLOOD GROUP DETECTION (Fuzzy & Normalizing, avoiding preposition 'at' misidentification)
    const bloodGpRegex = /\b(A|B|AB|O)\s*([+\-1t*_])(?!\w)/gi;
    const bloodGpMatches = findMatches(bloodGpRegex, workingText);
    let matchedBlood = null;
    for (const m of bloodGpMatches) {
      const cleanVal = m.value.replace(/\s+/g, '').toUpperCase();
      if (cleanVal === 'AT') {
        const precedingText = workingText.substring(Math.max(0, m.index - 15), m.index).trim();
        if (!/\b\d{2,3}$/.test(precedingText)) {
          continue; // Likely the preposition 'at', skip
        }
      }
      matchedBlood = m;
      break;
    }
    if (matchedBlood) {
      let val = matchedBlood.value.replace(/\s+/g, '').toUpperCase();
      const group = val.match(/^(A|B|AB|O)/i)[0].toUpperCase();
      const signChar = val.substring(group.length);
      const normalizedSign = ['-', '_', '~'].includes(signChar) ? '-' : '+';
      parsed.bloodGp = group + normalizedSign;
      workingText = workingText.substring(0, matchedBlood.index) + ` [BLOOD_GROUP_PLACEHOLDER_0] ` + workingText.substring(matchedBlood.index + matchedBlood.value.length);
    }

    // 9. HEIGHT & WEIGHT DETECTION
    const heightWeightRegex = /\[DATE_PLACEHOLDER_0\]\s*(\d{2,3})\s+(\d{2,3})\s*\[BLOOD_GROUP_PLACEHOLDER_0\]/i;
    const hwMatch = workingText.match(heightWeightRegex);
    if (hwMatch) {
      parsed.height = hwMatch[1];
      parsed.weight = hwMatch[2];
      workingText = workingText.replace(hwMatch[1], ` [HEIGHT_PLACEHOLDER] `).replace(hwMatch[2], ` [WEIGHT_PLACEHOLDER] `);
    } else {
      const dIdx = workingText.indexOf('[DATE_PLACEHOLDER_0]');
      let bIdx = workingText.indexOf('[BLOOD_GROUP_PLACEHOLDER_0]');
      if (bIdx === -1) {
        const nextPlMatch = workingText.substring(dIdx).match(/\[(?:GENDER|YES_NO|EMAIL)_PLACEHOLDER_\d+\]/);
        if (nextPlMatch) {
          bIdx = dIdx + nextPlMatch.index;
        } else {
          bIdx = workingText.length;
        }
      }
      if (dIdx !== -1 && bIdx !== -1 && dIdx < bIdx) {
        const sub = workingText.substring(dIdx, bIdx);
        const nums = sub.match(/\b\d{2,3}\b/g);
        if (nums && nums.length >= 2) {
          parsed.height = nums[0];
          parsed.weight = nums[1];
          workingText = workingText.replace(nums[0], ` [HEIGHT_PLACEHOLDER] `).replace(nums[1], ` [WEIGHT_PLACEHOLDER] `);
        }
      }
    }

    // 10. POLICY NUMBER DETECTION
    const policyRegex = /\b(?![Bb]a[Xx_-])(?!\w*PLACEHOLDER)(?:[a-zA-Z0-9&]+_[a-zA-Z0-9&_-]+|[a-zA-Z]{2,3}[_\s\-][a-zA-Z0-9]{2,4}[_\s\-](?=[a-zA-Z0-9&_-]*\d)[a-zA-Z0-9&_-]{4,8})\b/g;
    const policyMatches = findMatches(policyRegex, workingText);
    if (policyMatches.length > 0) {
      parsed.policyNo = policyMatches[0].value;
      workingText = workingText.substring(0, policyMatches[0].index) + ` [POLICY_NO_PLACEHOLDER_0] ` + workingText.substring(policyMatches[0].index + policyMatches[0].value.length);
    } else {
      const policyNoLabelMatch = workingText.match(/\bPOLICY\s*NO[.:\s]+(Not\s+Given|Not\s+Available|[A-Za-z0-9&_-]+)\b/i);
      if (policyNoLabelMatch) {
        parsed.policyNo = policyNoLabelMatch[1].replace(/\s+/g, ' ');
        workingText = workingText.substring(0, policyNoLabelMatch.index) + ` [POLICY_NO_PLACEHOLDER_0] ` + workingText.substring(policyNoLabelMatch.index + policyNoLabelMatch[0].length);
      }
    }

    // 11. STM CODE DETECTION
    const stmRegex = /\bBa[Xx]?[_\s]?[0-9oOlL1a-zA-Z]+[_\s-]?[0-9]{4,6}\b/gi;
    const stmMatches = findMatches(stmRegex, workingText);
    if (stmMatches.length > 0) {
      parsed.stmCode = stmMatches[0].value;
      workingText = workingText.substring(0, stmMatches[0].index) + ` [STM_CODE_PLACEHOLDER_0] ` + workingText.substring(stmMatches[0].index + stmMatches[0].value.length);
    }

    // 12. BILLER NAME, SHIPPER NAME, CITY2, STATE2, COUNTRY2 (POSITIONAL)
    const bgPlaceholder = '[BLOOD_GROUP_PLACEHOLDER_0]';
    const bgIdx = workingText.indexOf(bgPlaceholder);
    if (bgIdx !== -1) {
      const afterBg = workingText.substring(bgIdx + bgPlaceholder.length);
      const nextPlaceholderMatch = afterBg.match(/\[ZIP_COUNTRY_2_PLACEHOLDER\]|\[PHONE_PLACEHOLDER_\d+\]|\[DATE_PLACEHOLDER_\d+\]/i);
      let blockText = afterBg;
      if (nextPlaceholderMatch) {
        blockText = afterBg.substring(0, nextPlaceholderMatch.index);
      }
      
      const state2Regex = /\b(AL|AK|AZ|AR|CA|CO|CT|DE|FL|GA|HI|ID|IL|IN|IA|KS|KY|LA|ME|MD|MA|MI|MN|MS|MO|MT|NE|NV|NH|NJ|NM|NY|NC|ND|OH|OK|OR|PA|RI|SC|SD|TN|TX|UT|VT|VA|WA|WV|WI|WY)\b/i;
      const state2Match = blockText.match(state2Regex);
      if (state2Match) {
        parsed.state2 = state2Match[1].toUpperCase();
        
        const state2IdxInBlock = state2Match.index;
        const textBeforeState2 = blockText.substring(0, state2IdxInBlock).trim();
        const words = textBeforeState2.split(/\s+/).filter(w => w.length > 0);
        
        const isValidWord = (w) => {
          if (!w) return false;
          if (/\d/.test(w)) return false;
          if (/@/.test(w)) return false;
          if (/[_#\$%&*()\/\\+=\[\]{}]/.test(w)) return false;
          return /^[a-zA-Z.]+$/.test(w);
        };

        const billerNameWords = [];
        const shipperNameWords = [];
        const city2Words = [];
        
        let wIdx = 0;
        // Biller Name is the first valid person-name sequence (up to 2 words)
        while (wIdx < words.length && billerNameWords.length < 2) {
          if (isValidWord(words[wIdx])) {
            billerNameWords.push(words[wIdx]);
          } else {
            break;
          }
          wIdx++;
        }
        
        // Shipper Name is the next valid person-name sequence immediately after Biller Name (up to 2 words)
        while (wIdx < words.length && !isValidWord(words[wIdx])) {
          wIdx++;
        }
        while (wIdx < words.length && shipperNameWords.length < 2) {
          if (isValidWord(words[wIdx])) {
            shipperNameWords.push(words[wIdx]);
          } else {
            break;
          }
          wIdx++;
        }
        
        // City 2 is the nearest valid city name words immediately before STATE_2
        let cIdx = words.length - 1;
        while (cIdx >= wIdx) {
          const w = words[cIdx];
          if (isValidWord(w)) {
            city2Words.unshift(w);
          } else {
            break;
          }
          cIdx--;
        }
        
        parsed.billerName = cleanNameString(billerNameWords.join(' '));
        parsed.shipperName = cleanNameString(shipperNameWords.join(' '));
        parsed.city2 = city2Words.join(' ');
      }
    }

    // COUNTRY1 & COUNTRY2 matching
    const countryRegex = /\b(US|UK|CA|AU)\b/gi;
    const countryMatches = findMatches(countryRegex, originalText);
    let countries = countryMatches.map(c => c.value.toUpperCase());
    
    // Filter out state code mismatches (e.g. state CA shouldn't match Canada as country)
    if (parsed.state1 === 'CA' || parsed.state2 === 'CA') {
      countries = countries.filter(c => c !== 'CA');
    }
    
    if (parsed.country2) {
      const idx = countries.indexOf(parsed.country2);
      if (idx !== -1) {
        countries.splice(idx, 1);
      }
    }
    if (countries.length > 0) {
      parsed.country1 = countries[0];
    }
    
    // Cross-populate countries if one of them is missing (e.g., both US)
    const countriesList = [parsed.country1, parsed.country2].filter(c => c && c.trim() !== '');
    if (countriesList.length > 0) {
      const refCountry = countriesList[0];
      if (!parsed.country1) parsed.country1 = refCountry;
      if (!parsed.country2) parsed.country2 = refCountry;
    }

    // 15. STM NAME, POLICY HOLDER NAME
    const stmPlaceholder = '[STM_CODE_PLACEHOLDER_0]';
    const stmIdx = workingText.indexOf(stmPlaceholder);
    if (stmIdx !== -1) {
      const preceding = workingText.substring(0, stmIdx).trim();
      const lastPlaceholderMatch = preceding.match(/\[\w+_\d+\](?!.*\[\w+_\d+\])/);
      let blockText = preceding;
      if (lastPlaceholderMatch) {
        blockText = preceding.substring(lastPlaceholderMatch.index + lastPlaceholderMatch[0].length);
      }
      blockText = blockText.replace(/\[\w+_\d+\]/g, '').trim();
      const words = blockText.split(/\s+/).filter(w => w.length > 0);
      if (words.length >= 4) {
        parsed.stmName = cleanNameString(`${words[words.length - 2]} ${words[words.length - 1]}`);
        parsed.namePHolder = cleanNameString(words.slice(0, words.length - 2).join(' '));
      } else if (words.length === 3) {
        parsed.stmName = cleanNameString(`${words[1]} ${words[2]}`);
        parsed.namePHolder = cleanNameString(words[0]);
      } else if (words.length === 2) {
        parsed.stmName = cleanNameString(words.join(' '));
      }
    }

    // Cross-populate if names are identical
    const names = [parsed.customerName, parsed.billerName, parsed.namePHolder].filter(n => n && n.trim() !== '');
    if (names.length > 0) {
      const refName = names[0];
      parsed.customerName = refName;
      parsed.billerName = refName;
      parsed.namePHolder = refName;
    }

    // 16. DOSAGE & TABLETS
    let dosageMatchText = '';
    const dosageRegex = /\b(\d+)(?:\s*\.?\s*(\d+))?\s*MG\b/gi;
    const dosageMatches = findMatches(dosageRegex, workingText);
    if (dosageMatches.length > 0) {
      dosageMatchText = dosageMatches[0].value;
      const parts = dosageMatchText.match(/\b(\d+)(?:\s*\.?\s*(\d+))?\s*MG\b/i);
      if (parts) {
        const g1 = parts[1];
        const g2 = parts[2];
        if (g2) {
          parsed.dosage = `${g1}.${g2} MG`;
        } else {
          parsed.dosage = `${g1} MG`;
        }
      }
      workingText = workingText.substring(0, dosageMatches[0].index) + ` [DOSAGE_PLACEHOLDER_0] ` + workingText.substring(dosageMatches[0].index + dosageMatches[0].value.length);
      
      const dosagePl = '[DOSAGE_PLACEHOLDER_0]';
      const dIdx = workingText.indexOf(dosagePl);
      if (dIdx !== -1) {
        const afterDosage = workingText.substring(dIdx + dosagePl.length).trim();
        const nextWordMatch = afterDosage.match(/^\d+/);
        if (nextWordMatch) {
          parsed.tablets = nextWordMatch[0];
          const tabletsIdx = workingText.indexOf(nextWordMatch[0], dIdx + dosagePl.length);
          if (tabletsIdx !== -1) {
            workingText = workingText.substring(0, tabletsIdx) + ` [TABLETS_PLACEHOLDER] ` + workingText.substring(tabletsIdx + nextWordMatch[0].length);
          }
        }
      }
    }

    // 17. MEDICINE & CARD NAME
    if (parsed.dosage) {
      const dosageIdx = dosageMatchText ? originalText.toLowerCase().indexOf(dosageMatchText.toLowerCase()) : -1;
      if (dosageIdx !== -1) {
        const preceding = originalText.substring(0, dosageIdx).trim();
        const words = preceding.split(/\s+/).filter(w => w.length > 0);
        if (words.length > 0) {
          parsed.medicine = words[words.length - 1].toUpperCase();
          if (parsed.sex2) {
            const sex2Idx = preceding.lastIndexOf(parsed.sex2);
            const medIdx = preceding.toUpperCase().lastIndexOf(parsed.medicine);
            if (sex2Idx !== -1 && medIdx !== -1 && sex2Idx < medIdx) {
              const cardText = preceding.substring(sex2Idx + parsed.sex2.length, medIdx).trim();
              parsed.cardName = cardText.replace(/^[^a-zA-Z]+/, '').trim();
            }
          }
        }
      }
    }

    // 18. COST
    const costRegex = /(?:\$\s*)?\b\d+\.\d{2}\b/g;
    const costMatches = findMatches(costRegex, workingText);
    let medMarker = workingText.indexOf('[DOSAGE_PLACEHOLDER_0]');
    if (medMarker === -1) medMarker = workingText.indexOf('[GENDER_PLACEHOLDER_1]');
    
    const earlyCosts = [];
    const lateCosts = [];
    
    costMatches.forEach(m => {
      if (medMarker !== -1 && m.index < medMarker) {
        earlyCosts.push(m.value);
      } else {
        lateCosts.push(m.value);
      }
    });
    workingText = replaceMatchesWithPlaceholders(workingText, costMatches, 'COST');
    
    if (earlyCosts.length > 0) parsed.pInst = earlyCosts[0];
    if (lateCosts.length > 0) parsed.pillRate = lateCosts[0];
    if (lateCosts.length > 1) parsed.cost = lateCosts[1];
    if (lateCosts.length > 2) parsed.shippingCost = lateCosts[2];
    if (lateCosts.length > 3) parsed.totalAmt = lateCosts[3];
    
    const trailingNotAvail = originalText.match(/\b(Not Available|Not Given)\s*$/i);
    if (trailingNotAvail) {
      if (!parsed.totalAmt) {
        parsed.totalAmt = trailingNotAvail[1];
      }
    }

    // 19. ADDRESS 1, STATE1, CITY1
    let addr1Start = nameStart;
    if (emailMatches.length > 0) {
      addr1Start = originalText.indexOf(firstEmail) + firstEmail.length;
    }
    
    let addr1End = originalText.length;
    if (parsed.state1) {
      const stateZipStr = parsed.state1 + ' ' + (parsed.zip1 || '');
      const idx = originalText.toUpperCase().indexOf(stateZipStr.trim().toUpperCase());
      if (idx !== -1) {
        addr1End = idx;
      } else {
        const sIdx = originalText.toUpperCase().indexOf(parsed.state1.toUpperCase());
        if (sIdx !== -1) addr1End = sIdx;
      }
    }
    
    if (addr1Start !== -1 && addr1End !== -1 && addr1Start < addr1End) {
      let block = originalText.substring(addr1Start, addr1End).trim();
      block = block.replace(/^[^a-zA-Z0-9]+/, '').trim();
      const streetSuffixRe = /\b(street|st|avenue|ave|court|ct|road|rd|drive|dr|lane|ln|way|blvd|boulevard|terrace|ter|place|pl|highway|hwy|loop)\b/i;
      const suffixMatch = block.match(streetSuffixRe);
      if (suffixMatch) {
        const suffixEnd = suffixMatch.index + suffixMatch[0].length;
        parsed.resAddress = block.substring(0, suffixEnd).trim();
        parsed.city1 = block.substring(suffixEnd).trim();
      } else {
        const words = block.split(/\s+/);
        if (words.length > 1) {
          parsed.city1 = words[words.length - 1];
          parsed.resAddress = words.slice(0, words.length - 1).join(' ');
        } else {
          parsed.resAddress = block;
        }
      }
    }
    
    if (parsed.city1) {
      parsed.city1 = parsed.city1.replace(/[^a-zA-Z\s]/g, '').trim();
    }
    if (parsed.city2) {
      parsed.city2 = parsed.city2.replace(/[^a-zA-Z\s]/g, '').trim();
    }

    // 20. Dates & Names Cross-fill Fallbacks
    const dates = [parsed.dBirth, parsed.dob, parsed.dbLifeAssure].filter(d => d && d.trim() !== '');
    if (dates.length > 0) {
      const refDate = dates[0];
      if (!parsed.dBirth || parsed.dBirth.trim() === '') parsed.dBirth = refDate;
      if (!parsed.dob || parsed.dob.trim() === '') parsed.dob = refDate;
      if (!parsed.dbLifeAssure || parsed.dbLifeAssure.trim() === '') parsed.dbLifeAssure = refDate;
    }

    parsed.remark = validateRecord(parsed);

    return parsed;
  });
};
