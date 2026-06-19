import { useState, useEffect } from 'react';
import { validateRecord } from '../utils/parser';

const InsuranceForm = ({ onSubmit, isLoading, initialData, recordIndex, totalRecords, onNext, onPrev, extractedRecords = [], onSelectRecord }) => {
  const [formData, setFormData] = useState({
    imageName: '', emailAddress: '', state1: '', country1: '', height: '', billerName: '',
    state2: '', phNo2: '', pastSurg: '', policyNo: '', namePHolder: '', dob: '',
    medicine: '', pillRate: '', totalAmt: '', recordNo: '', resAddress: '', zip1: '',
    sex1: '', weight: '', shipperName: '', zip2: '', alcoholic: '', diabetic: '',
    dbLifeAssure: '', stmName: '', sex2: '', dosage: '', cost: '', remark: '',
    customerName: '', city1: '', phNo1: '', dBirth: '', bloodGp: '', city2: '',
    country2: '', smoker: '', allergiesed: '', pInst: '', stmCode: '', cardName: '',
    tablets: '', shippingCost: ''
  });

  useEffect(() => {
    if (initialData) {
      setFormData(prev => ({ ...prev, ...initialData }));
    }
  }, [initialData]);

  const handleChange = (e) => {
    const updatedForm = { ...formData, [e.target.name]: e.target.value };
    // Re-run validation logic on every keystroke to keep the REMARK field perfectly synced
    updatedForm.remark = validateRecord(updatedForm);
    setFormData(updatedForm);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>

      {totalRecords > 1 && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#e0e0e0', padding: '5px 10px', color: '#000', border: '1px solid #999' }}>
          <span>Extracted Records ({recordIndex + 1} of {totalRecords})</span>
          <div>
            <button className="btn" type="button" onClick={onPrev} disabled={recordIndex === 0} style={{ marginRight: '5px' }}>&lt; Prev</button>
            <button className="btn" type="button" onClick={onNext} disabled={recordIndex === totalRecords - 1}>Next &gt;</button>
          </div>
        </div>
      )}

      <form className="insurance-form" onSubmit={handleSubmit}>
        <div className="form-columns">
          {/* Column 1 */}
          <div className="form-column">
            <div className="form-group"><label>IMAGE NAME</label><input type="text" name="imageName" value={formData.imageName} onChange={handleChange} /></div>
            <div className="form-group"><label>EMAIL ADDRESS</label><input type="email" name="emailAddress" value={formData.emailAddress} onChange={handleChange} /></div>
            <div className="form-group"><label>STATE_1</label><input type="text" name="state1" value={formData.state1} onChange={handleChange} /></div>
            <div className="form-group"><label>COUNTRY_1</label><input type="text" name="country1" value={formData.country1} onChange={handleChange} /></div>
            <div className="form-group"><label>HEIGHT</label><input type="text" name="height" value={formData.height} onChange={handleChange} /></div>
            <div className="form-group"><label>BILLER NAME</label><input type="text" name="billerName" value={formData.billerName} onChange={handleChange} /></div>
            <div className="form-group"><label>STATE_2</label><input type="text" name="state2" value={formData.state2} onChange={handleChange} /></div>
            <div className="form-group"><label>PH_NO2</label><input type="text" name="phNo2" value={formData.phNo2} onChange={handleChange} /></div>
            <div className="form-group"><label>PAST SURG</label><input type="text" name="pastSurg" value={formData.pastSurg} onChange={handleChange} /></div>
            <div className="form-group"><label>POLICY NO</label><input type="text" name="policyNo" value={formData.policyNo} onChange={handleChange} /></div>
            <div className="form-group"><label>NAME_P_HOLDER</label><input type="text" name="namePHolder" value={formData.namePHolder} onChange={handleChange} /></div>
            <div className="form-group"><label>DOB</label><input type="text" name="dob" value={formData.dob} onChange={handleChange} /></div>
            <div className="form-group"><label>MEDICINE</label><input type="text" name="medicine" value={formData.medicine} onChange={handleChange} /></div>
            <div className="form-group"><label>PILL RATE</label><input type="text" name="pillRate" value={formData.pillRate} onChange={handleChange} /></div>
            <div className="form-group"><label>TOTAL AMT</label><input type="text" name="totalAmt" value={formData.totalAmt} onChange={handleChange} /></div>
          </div>

          {/* Column 2 */}
          <div className="form-column">
            <div className="form-group"><label>RECORD NO</label><input type="text" name="recordNo" value={formData.recordNo} onChange={handleChange} /></div>
            <div className="form-group"><label>RES_ADDRESS</label><input type="text" name="resAddress" value={formData.resAddress} onChange={handleChange} /></div>
            <div className="form-group"><label>ZIP_1</label><input type="text" name="zip1" value={formData.zip1} onChange={handleChange} /></div>
            <div className="form-group"><label>SEX_1</label><input type="text" name="sex1" value={formData.sex1} onChange={handleChange} /></div>
            <div className="form-group"><label>WEIGHT</label><input type="text" name="weight" value={formData.weight} onChange={handleChange} /></div>
            <div className="form-group"><label>SHIPPER NAME</label><input type="text" name="shipperName" value={formData.shipperName} onChange={handleChange} /></div>
            <div className="form-group"><label>ZIP_2</label><input type="text" name="zip2" value={formData.zip2} onChange={handleChange} /></div>
            <div className="form-group"><label>ALCOHOLIC</label><input type="text" name="alcoholic" value={formData.alcoholic} onChange={handleChange} /></div>
            <div className="form-group"><label>DIABETIC</label><input type="text" name="diabetic" value={formData.diabetic} onChange={handleChange} /></div>
            <div className="form-group"><label>D_B_LIFE ASSURE</label><input type="text" name="dbLifeAssure" value={formData.dbLifeAssure} onChange={handleChange} /></div>
            <div className="form-group"><label>STM NAME</label><input type="text" name="stmName" value={formData.stmName} onChange={handleChange} /></div>
            <div className="form-group"><label>SEX_2</label><input type="text" name="sex2" value={formData.sex2} onChange={handleChange} /></div>
            <div className="form-group"><label>DOSAGE</label><input type="text" name="dosage" value={formData.dosage} onChange={handleChange} /></div>
            <div className="form-group"><label>COST</label><input type="text" name="cost" value={formData.cost} onChange={handleChange} /></div>
            <div className="form-group"><label>REMARK</label><input type="text" name="remark" value={formData.remark} onChange={handleChange} readOnly style={{backgroundColor: '#e6e6e6'}} /></div>
          </div>

          {/* Column 3 */}
          <div className="form-column">
            <div className="form-group"><label>CUSTOMER NAME</label><input type="text" name="customerName" value={formData.customerName} onChange={handleChange} /></div>
            <div className="form-group"><label>CITY_1</label><input type="text" name="city1" value={formData.city1} onChange={handleChange} /></div>
            <div className="form-group"><label>PH_NO1</label><input type="text" name="phNo1" value={formData.phNo1} onChange={handleChange} /></div>
            <div className="form-group"><label>D_BIRTH</label><input type="text" name="dBirth" value={formData.dBirth} onChange={handleChange} /></div>
            <div className="form-group"><label>BLOOD GP</label><input type="text" name="bloodGp" value={formData.bloodGp} onChange={handleChange} /></div>
            <div className="form-group"><label>CITY_2</label><input type="text" name="city2" value={formData.city2} onChange={handleChange} /></div>
            <div className="form-group"><label>COUNTRY_2</label><input type="text" name="country2" value={formData.country2} onChange={handleChange} /></div>
            <div className="form-group"><label>SMOKER</label><input type="text" name="smoker" value={formData.smoker} onChange={handleChange} /></div>
            <div className="form-group"><label>ALLERGIESED</label><input type="text" name="allergiesed" value={formData.allergiesed} onChange={handleChange} /></div>
            <div className="form-group"><label>P_INST</label><input type="text" name="pInst" value={formData.pInst} onChange={handleChange} /></div>
            <div className="form-group"><label>STM CODE</label><input type="text" name="stmCode" value={formData.stmCode} onChange={handleChange} /></div>
            <div className="form-group"><label>CARD NAME</label><input type="text" name="cardName" value={formData.cardName} onChange={handleChange} /></div>
            <div className="form-group"><label>TABLETS</label><input type="text" name="tablets" value={formData.tablets} onChange={handleChange} /></div>
            <div className="form-group"><label>SHIPPING COST</label><input type="text" name="shippingCost" value={formData.shippingCost} onChange={handleChange} /></div>
            
            <div className="form-actions">
              <button type="submit" className="btn-save" disabled={isLoading}>
                {isLoading ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};

export default InsuranceForm;
