require('dotenv').config();
const { GoogleGenerativeAI } = require('@google/generative-ai');

async function test() {
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
  const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });
  
  const rawText = `12 Monzur Mollaria mm0llah@ft.newyorklife.com 13745 Carnaby Street acworth GA 15060 9832975257 US FEMALE 03/06/1941 175 170 A+ Monzur Mollaria valkiria taylor Forest Park GA 63231 US 9922200309 NO NO NO NO NO 03/06/1941 $200.00 Monzur Mollaria Laura Riedel BaX 0laCo-7555 03/06/1941 FEMALE Other XANAX 37 5 MG 90 $2.86 $257.00 $20.00 $277.00 POLICY NO Not Given
13 daniel taylze d869@netzero.net 16886 SOUTH SIERRA VISTA WAY MARIETTA GA 26476 1763675695 US FEMALE 10/16/1958 170 168 B+ daniel taylze Jacqueline Maier Kennesaw GA 21286 US 6706194543 YES YES YES YES YES Zc_Bgn_2972 10/16/1958 daniel taylze Benja Bemelen BaX_01aCo_7556 10/16/1958 FEMALE American Express XANAX 37.5 MG 90 $0.61 Not Available`;

  const prompt = `You are a highly accurate OCR Data Extraction Agent. 
I will provide you with raw OCR text which may contain errors, typos, or disjointed sequences from multiple records.
Your job is to read the text and extract the data perfectly into JSON format following this exact schema:

Each record should have the following keys (use EXACTLY these keys):
recordNo, customerName, emailAddress, resAddress, city1, state1, zip1, phNo1, dBirth, height, weight, bloodGp, billerName, shipperName, city2, state2, zip2, country1, country2, phNo2, alcoholic, smoker, pastSurg, diabetic, allergiesed, policyNo, dbLifeAssure, pInst, namePHolder, stmName, stmCode, dob, sex1, sex2, cardName, medicine, dosage, tablets, pillRate, cost, shippingCost, totalAmt, remark

Guidelines:
1. Extract multiple records if present.
2. If a field is missing or unreadable, leave it as an empty string "".
3. Return the array of records inside a JSON object with the key "records".
4. The output must be pure JSON only, without any markdown formatting, backticks, or extra text.

Raw OCR Text to extract:
${rawText}`;

  const result = await model.generateContent(prompt);
  console.log(result.response.text());
}
test();
