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
        if (!/^[a-zA-Z.\s]+$/.test(val)) isKeyInvalid = true;
      } else if (key === 'stmName') {
        if (/@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/.test(val)) isKeyInvalid = true;
      } else if (['dBirth', 'dob', 'dbLifeAssure'].includes(key)) {
        if (!/^\d{2}\/\d{2}\/\d{4}$/.test(val) && !/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+[A-Za-z]+\s+\d{1,2}[,\s]+\d{4}$/i.test(val)) isKeyInvalid = true;
      } else if (['alcoholic', 'smoker', 'pastSurg', 'diabetic', 'allergiesed'].includes(key)) {
        if (val.toUpperCase() !== 'YES' && val.toUpperCase() !== 'NO') isKeyInvalid = true;
      } else if (['zip1', 'zip2'].includes(key)) {
        if (!/^\d{4,7}$/.test(val)) isKeyInvalid = true;
      } else if (['phNo1', 'phNo2'].includes(key)) {
        if (!/^\d{7,10}$/.test(val)) isKeyInvalid = true;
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
    errors.push('REJECT');
  }

  if (errors.length === 0) {
    return 'Available';
  }

  return errors.join(', ');
};

export const parseOcrText = (text, imageNameStr = '') => {
  if (!text) return [];

  const rawLines = text.split('\n').map(l => l.trim()).filter(l => l.length > 0);
  const records = [];
  let currentRecordLines = [];

  const isNewRecord = (idx) => {
    const line = rawLines[idx];
    if (!/^(\d{1,3})\s+[A-Za-z]/.test(line)) return false;
    
    // Check if the previous line exists and we haven't extracted enough data
    // But since we formatted it as one record per line (separated by 'Not Available')
    // We can just safely return true if it starts with a number and letter.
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

    let fullText = lines.join(' ').replace(/\s+/g, ' ').trim();

    const getMatches = (regex, text) => {
      const matches = [];
      let m;
      const re = new RegExp(regex.source, regex.flags.includes('g') ? regex.flags : regex.flags + 'g');
      while ((m = re.exec(text)) !== null) {
        matches.push({ value: m[0], index: m.index, end: m.index + m[0].length });
      }
      return matches;
    };

    // 1. Email — 3-strategy detection
    //
    // Strategy A: Proper email with @ sign (e.g. user@domain.com)
    // Strategy B: email.com without @ (OCR lost the @ sign)
    // Strategy C: User's positional heuristic —
    //   "After customer name, the FIRST occurrence of standalone 'com' (or 'net'/'org')
    //    marks the end of the email. Everything between the record-number and that 'com'
    //    (with OCR noise cleaned up) IS the email."
    //
    // After the email is found, the content right after 'com' (starting with a digit = street no.)
    // is the RES_ADDRESS. This avoids relying on @ being present at all.

    let emailMatch = null;

    // Strategy A: standard email with @
    const emailMatchesA = getMatches(/([a-zA-Z0-9._%-]+)\s*@\s*([a-zA-Z0-9.-]+)\s*\.\s*([a-zA-Z]{2,6})/i, fullText);
    if (emailMatchesA.length > 0) {
      emailMatch = emailMatchesA[0];
    }

    // Strategy B: word.com / word.net / word.org (no @ — OCR dropped it)
    if (!emailMatch) {
      const emailMatchesB = getMatches(/[a-zA-Z0-9._%-]+\s*\.\s*(com|net|org|edu|gov)\b/i, fullText);
      if (emailMatchesB.length > 0) emailMatch = emailMatchesB[0];
    }

    // Strategy C: Positional "com-anchor" heuristic
    // Find the first standalone 'com' (or 'net'/'org') word in the text.
    // Everything from after the customer name to that 'com' token = email.
    // OCR often produces: "user@domain.com" → "username, com" or "username com"
    if (!emailMatch) {
      // Find first isolated 'com' / 'net' / 'org' word
      const comAnchorRe = /\b(com|net|org|edu)\b/i;
      const comAnchorMatch = fullText.match(comAnchorRe);
      if (comAnchorMatch) {
        const comEnd = comAnchorMatch.index + comAnchorMatch[0].length;
        const recNoMatch2 = fullText.match(/^\d+/);
        const nameStart = recNoMatch2 ? recNoMatch2[0].length : 0;

        // Everything from nameStart → comEnd is "name + email local part"
        const rawBlock = fullText.substring(nameStart, comEnd).trim();
        const words = rawBlock.split(/\s+/);

        // Find where the email local-part starts:
        // it's the first word containing a digit or special char like @._%-
        let emailStartIdx = words.length - 1; // fallback: last word before com
        for (let wi = 0; wi < words.length; wi++) {
          if (/[0-9@._%-]/.test(words[wi])) {
            emailStartIdx = wi;
            break;
          }
        }

        const emailWords = words.slice(emailStartIdx);
        // Collapse OCR artefacts:
        //   "pJg00Gmsn , com" → join words, remove spaces/commas, insert dot before TLD
        let collapsed = emailWords.join('').replace(/[\s,]+/g, '');
        // If the last part is the TLD without a dot, add one
        const tldRe = /(com|net|org|edu|gov)$/i;
        if (tldRe.test(collapsed) && !collapsed.includes('.')) {
          collapsed = collapsed.replace(tldRe, '.$1');
        }
        collapsed = collapsed.toLowerCase();

        // Accept if it looks like an email local-part (at least 3 chars before TLD)
        if (/^.{3,}\.(com|net|org|edu|gov)$/.test(collapsed)) {
          const rawStart = fullText.indexOf(emailWords[0], nameStart);
          emailMatch = {
            value: emailWords.join(' '),
            index: rawStart >= 0 ? rawStart : nameStart,
            end: comEnd,
            _cleaned: collapsed,
          };
        }
      }
    }

    if (emailMatch) {
      const cleaned = emailMatch._cleaned || emailMatch.value.replace(/[\s,]+/g, '').toLowerCase();
      parsed.emailAddress = cleaned;
      // Replace the raw OCR email token in fullText with the clean version so
      // downstream substring calculations stay correct.
      fullText = fullText.substring(0, emailMatch.index) + cleaned + fullText.substring(emailMatch.end);
      emailMatch.end = emailMatch.index + cleaned.length;
      emailMatch.value = cleaned;
    }

    // 2. Dates
    const dateMatches = getMatches(/\b\d{2}\/\d{2}\/\d{4}\b|\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)[,\s]+[A-Za-z]+\s+\d{1,2}[,\s]+\d{4}\b/i, fullText);
    
    const parseDateToNumeric = (dateStr) => {
      if (!dateStr) return '';
      if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) return dateStr;
      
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

    parsed.dBirth = dateMatches[0] ? parseDateToNumeric(dateMatches[0].value) : '';
    parsed.dbLifeAssure = dateMatches[1] ? parseDateToNumeric(dateMatches[1].value) : '';
    parsed.dob = dateMatches[2] ? parseDateToNumeric(dateMatches[2].value) : '';

    // 3. Money Amounts
    // Make the dollar sign optional to catch OCR errors like '520.00' instead of '$520.00'
    const moneyMatches = getMatches(/(?:\$\s*)?\b\d+\.\d{2}\b/, fullText);

    if (moneyMatches.length >= 5) {
      parsed.pInst = moneyMatches[0].value.replace(/\s/g, '');
      parsed.pillRate = moneyMatches[1].value.replace(/\s/g, '');
      parsed.cost = moneyMatches[2].value.replace(/\s/g, '');
      parsed.shippingCost = moneyMatches[3].value.replace(/\s/g, '');
      parsed.totalAmt = moneyMatches[4].value.replace(/\s/g, '');
    }

    // 4. Phones & Zips
    const phMatches = getMatches(/\b\d{10}\b/, fullText);
    parsed.phNo1 = phMatches[0] ? phMatches[0].value : '';
    parsed.phNo2 = phMatches[1] ? phMatches[1].value : '';

    const zipMatches = [];
    const all5Digits = getMatches(/\b\d{5}\b/, fullText);
    all5Digits.forEach(match => {
      let isStreetNumber = false;
      if (emailMatch && match.index > emailMatch.index && (match.index - emailMatch.end) <= 5) {
        isStreetNumber = true;
      }
      const bgMatchForZip = getMatches(/\b(A|B|AB|O)[+-]/i, fullText)[0];
      if (bgMatchForZip && match.index > bgMatchForZip.index && (match.index - bgMatchForZip.end) <= 5) {
        isStreetNumber = true;
      }
      if (!isStreetNumber) {
        zipMatches.push(match);
      }
    });

    parsed.zip1 = zipMatches[0] ? zipMatches[0].value : '';
    parsed.zip2 = zipMatches[1] ? zipMatches[1].value : '';

    // 5. Country & Sex & Blood
    const countryMatches = getMatches(/\b(US|UK|CA|AU|Us)\b/i, fullText);
    // Find country near zip1/sex1 and country near zip2/phNo2
    countryMatches.forEach(cm => {
      // If it's early in the string (before dob)
      if (dateMatches[1] && cm.index < dateMatches[1].index) {
        if (!parsed.country1 && zipMatches[0] && cm.index > zipMatches[0].index) parsed.country1 = cm.value.toUpperCase();
        else if (!parsed.country2 && zipMatches[1] && cm.index > zipMatches[1].index) parsed.country2 = cm.value.toUpperCase();
      }
    });

    const sexMatches = getMatches(/\b(FEMALE|MALE)\b/i, fullText);
    parsed.sex1 = sexMatches[0] ? sexMatches[0].value.toUpperCase() : '';
    parsed.sex2 = sexMatches[1] ? sexMatches[1].value.toUpperCase() : '';

    const bgMatches = getMatches(/\b(A|B|AB|O)[+-]/i, fullText);
    const bgMatch = bgMatches[0];
    if (bgMatch) parsed.bloodGp = bgMatch.value.toUpperCase();

    // 6. Bools
    const boolMatches = getMatches(/\b(YES|NO)\b/i, fullText);
    if (boolMatches.length >= 5) {
      const bools = boolMatches.slice(-5);
      parsed.alcoholic = bools[0].value.toUpperCase();
      parsed.diabetic = bools[1].value.toUpperCase();
      parsed.smoker = bools[2].value.toUpperCase();
      parsed.pastSurg = bools[3].value.toUpperCase();
      parsed.allergiesed = bools[4].value.toUpperCase();
    }

    // 7. Dosage and Tablets
    const dosageMatches = getMatches(/\b\d+\s*\.?\s*\d*\s*MG\b/i, fullText);
    const dosageMatch = dosageMatches[0];
    if (dosageMatch) {
      parsed.dosage = dosageMatch.value.replace(/\s+/g, ' ').replace(/ MG/i, ' MG');
      if (moneyMatches[1]) {
        const betweenDosageAndPill = fullText.substring(dosageMatch.end, moneyMatches[1].index);
        const tabMatch = betweenDosageAndPill.match(/\b\d+\b/);
        if (tabMatch) parsed.tablets = tabMatch[0];
      }
    }

    // 8. Record No & Customer Name
    const recNoMatch = fullText.match(/^\d+/);
    parsed.recordNo = recNoMatch ? recNoMatch[0] : (index + 1).toString();

    if (emailMatch) {
      // Raw block between record-number and the email token
      const nameStart = recNoMatch ? recNoMatch[0].length : 0;
      let rawCustomerName = fullText.substring(nameStart, emailMatch.index).trim();
      // Strip leading non-letter chars (punctuation, stray digits)
      rawCustomerName = rawCustomerName.replace(/^[^a-zA-Z]+/, '').trim();
      // Strip trailing digits/special chars that leaked in from OCR
      rawCustomerName = rawCustomerName.replace(/[0-9@._%-]+\S*\s*$/, '').trim();
      parsed.customerName = rawCustomerName;
    }

    // 9. Address 1 block
    if (emailMatch && zipMatches[0]) {
      const textBetween = fullText.substring(emailMatch.end, zipMatches[0].index).trim();
      const stateMatch = textBetween.match(/\s+([A-Za-z]{2})$/i);
      if (stateMatch) {
        parsed.state1 = stateMatch[1].toUpperCase();
        let beforeState = textBetween.substring(0, stateMatch.index).trim();
        
        const upperMatch = beforeState.match(/\s+([A-Z\s]{3,})$/);
        if (upperMatch) {
          parsed.city1 = upperMatch[1].trim();
          parsed.resAddress = beforeState.substring(0, upperMatch.index).trim();
        } else {
          const words = beforeState.split(/\s+/);
          const streetRegex = /street|st|avenue|ave|court|ct|road|rd|drive|dr|lane|ln|way|blvd/i;
          if (words.length > 2 && streetRegex.test(words[words.length - 2])) {
            parsed.city1 = words[words.length - 1];
            parsed.resAddress = words.slice(0, words.length - 1).join(' ');
          } else if (words.length > 3 && streetRegex.test(words[words.length - 3])) {
            parsed.city1 = words.slice(-2).join(' ');
            parsed.resAddress = words.slice(0, words.length - 2).join(' ');
          } else if (words.length > 1) {
            parsed.city1 = words[words.length - 1];
            parsed.resAddress = words.slice(0, words.length - 1).join(' ');
          } else {
            parsed.resAddress = beforeState;
          }
        }
      } else {
        parsed.resAddress = textBetween;
      }
    }

    // 10. Height and Weight
    if (dateMatches[0] && bgMatch) {
      const textBetween = fullText.substring(dateMatches[0].end, bgMatch.index).trim();
      const nums = textBetween.match(/\b\d+\b/g);
      if (nums && nums.length >= 2) {
        parsed.height = nums[0];
        parsed.weight = nums[1];
      }
    }

    // 11. Biller / Shipper / City2 / State2 (using substring between bloodGp and zip2)
    if (bgMatch) {
      let endIdx = fullText.length;
      if (zipMatches[1] && zipMatches[1].index > bgMatch.end) endIdx = zipMatches[1].index;
      else if (parsed.country2 && fullText.indexOf(parsed.country2, bgMatch.end) !== -1) endIdx = fullText.indexOf(parsed.country2, bgMatch.end);
      else if (parsed.phNo2 && fullText.indexOf(parsed.phNo2, bgMatch.end) !== -1) endIdx = fullText.indexOf(parsed.phNo2, bgMatch.end);

      const textBetween = fullText.substring(bgMatch.end, endIdx).trim();
      const words = textBetween.split(/\s+/).filter(w => w.length > 0);
      
      if (words.length > 0) {
        const lastWord = words[words.length - 1];
        if (/^[A-Za-z]{2}$/.test(lastWord)) {
          parsed.state2 = words.pop().toUpperCase();
        }
        
        if (words.length >= 5) {
          parsed.billerName = `${words[0]} ${words[1]}`;
          parsed.shipperName = `${words[2]} ${words[3]}`;
          parsed.city2 = words.slice(4).join(' ');
        } else if (words.length === 4) {
          parsed.billerName = `${words[0]} ${words[1]}`;
          parsed.shipperName = `${words[2]}`;
          parsed.city2 = `${words[3]}`;
        } else if (words.length > 0) {
          const half = Math.ceil(words.length / 2);
          parsed.billerName = words.slice(0, half).join(' ');
          parsed.shipperName = words.slice(half).join(' ');
        }
      }
    }

    // 12. Policy No
    const policyRegexMatch = fullText.match(/\b(?:Yt_i7-Un-|Yt_|Yt)[-\s]*([A-Za-z0-9-]+)\b/i);
    if (policyRegexMatch) {
      parsed.policyNo = policyRegexMatch[0].replace(/\s+/g, '');
    } else if (boolMatches.length >= 5 && dateMatches[1]) {
      const lastBoolMatch = boolMatches[boolMatches.length - 1];
      const textBetween = fullText.substring(lastBoolMatch.end, dateMatches[1].index).trim();
      const possiblePolicy = textBetween.replace(/\s+/g, '');
      if (possiblePolicy.length > 0 && possiblePolicy.length <= 20) {
        parsed.policyNo = possiblePolicy;
      }
    }

    // 13. NamePHolder, stmName, stmCode
    if (dateMatches[1] && dateMatches[2]) {
      // Look between dbLifeAssure and dob
      const startIdx = dateMatches[1].end;
      const endIdx = dateMatches[2].index;
      if (startIdx < endIdx) {
        let textBetween = fullText.substring(startIdx, endIdx).trim();
        // Remove P_INST if it happens to be here
        if (parsed.pInst && textBetween.startsWith(parsed.pInst)) {
          textBetween = textBetween.substring(parsed.pInst.length).trim();
        } else if (parsed.pInst && textBetween.includes(parsed.pInst)) {
          textBetween = textBetween.replace(parsed.pInst, '').trim();
        }

        const t = textBetween.split(/\s+/).filter(w => w.length > 0);
        if (t.length >= 4) {
          parsed.stmCode = t.pop();
          parsed.namePHolder = `${t[0]} ${t[1]}`;
          parsed.stmName = t.slice(2).join(' ');
        } else if (t.length >= 3) {
          parsed.stmCode = t.pop();
          parsed.stmName = t.pop();
          parsed.namePHolder = t.join(' ');
        }
      }
    }

    // 14. CardName, Medicine
    if (sexMatches[1] && dosageMatch) {
      const textBetween = fullText.substring(sexMatches[1].end, dosageMatch.index).trim();
      const t = textBetween.split(' ');
      if (t.length >= 2) {
        parsed.medicine = t.pop();
        parsed.cardName = t.join(' ');
      } else if (t.length === 1) {
        parsed.medicine = t[0];
      }
    }

    // 15. Cross-fill Names
    const names = [parsed.customerName, parsed.billerName, parsed.namePHolder].filter(n => n && n.trim() !== '');
    if (names.length > 0) {
      const refName = names[0];
      if (!parsed.customerName || parsed.customerName.trim() === '') parsed.customerName = refName;
      if (!parsed.billerName || parsed.billerName.trim() === '') parsed.billerName = refName;
      if (!parsed.namePHolder || parsed.namePHolder.trim() === '') parsed.namePHolder = refName;
    }

    // 16. Cross-fill Dates
    const dates = [parsed.dBirth, parsed.dob, parsed.dbLifeAssure].filter(d => d && d.trim() !== '');
    if (dates.length > 0) {
      const refDate = dates[0];
      if (!parsed.dBirth || parsed.dBirth.trim() === '') parsed.dBirth = refDate;
      if (!parsed.dob || parsed.dob.trim() === '') parsed.dob = refDate;
      if (!parsed.dbLifeAssure || parsed.dbLifeAssure.trim() === '') parsed.dbLifeAssure = refDate;
    }

    // 17. Remark calculation replaces whatever remark was extracted!
    parsed.remark = validateRecord(parsed);

    return parsed;
  });
};
