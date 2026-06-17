const mongoose = require('mongoose');

const InsuranceRecordSchema = new mongoose.Schema({
  // Top fields
  sourceImage: { type: String, default: 'A_1.jpg' },
  source: { type: String, default: '' },

  // Column 1
  imageName: { type: String, default: '' },
  emailAddress: { type: String, default: '' },
  state1: { type: String, default: '' },
  country1: { type: String, default: '' },
  height: { type: String, default: '' },
  billerName: { type: String, default: '' },
  state2: { type: String, default: '' },
  phNo2: { type: String, default: '' },
  pastSurg: { type: String, default: '' },
  policyNo: { type: String, default: '' },
  namePHolder: { type: String, default: '' },
  dob: { type: String, default: '' },
  medicine: { type: String, default: '' },
  pillRate: { type: String, default: '' },
  totalAmt: { type: String, default: '' },

  // Column 2
  recordNo: { type: String, default: '' },
  resAddress: { type: String, default: '' },
  zip1: { type: String, default: '' },
  sex1: { type: String, default: '' },
  weight: { type: String, default: '' },
  shipperName: { type: String, default: '' },
  zip2: { type: String, default: '' },
  alcoholic: { type: String, default: '' },
  diabetic: { type: String, default: '' },
  dbLifeAssure: { type: String, default: '' },
  stmName: { type: String, default: '' },
  sex2: { type: String, default: '' },
  dosage: { type: String, default: '' },
  cost: { type: String, default: '' },
  remark: { type: String, default: '' },

  // Column 3
  customerName: { type: String, default: '' },
  city1: { type: String, default: '' },
  phNo1: { type: String, default: '' },
  dBirth: { type: String, default: '' },
  bloodGp: { type: String, default: '' },
  city2: { type: String, default: '' },
  country2: { type: String, default: '' },
  smoker: { type: String, default: '' },
  allergiesed: { type: String, default: '' },
  pInst: { type: String, default: '' },
  stmCode: { type: String, default: '' },
  cardName: { type: String, default: '' },
  tablets: { type: String, default: '' },
  shippingCost: { type: String, default: '' },

}, { timestamps: true });

module.exports = mongoose.model('InsuranceRecord', InsuranceRecordSchema);
