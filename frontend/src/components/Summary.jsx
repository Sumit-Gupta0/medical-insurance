import { useState, useEffect, useRef } from 'react';

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5555';

const Summary = ({ onExit }) => {
  const [records, setRecords] = useState([]);
  const [displayedRecords, setDisplayedRecords] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedRowIndex, setSelectedRowIndex] = useState(0);
  const selectedRowRef = useRef(null);

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchRecordNo, setSearchRecordNo] = useState('');
  const [searchCustomerName, setSearchCustomerName] = useState('');

  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState(new Set());

  useEffect(() => {
    fetchRecords();
  }, []);

  const fetchRecords = async () => {
    try {
      const response = await fetch(`${API_URL}/api/records`);
      if (response.ok) {
        const data = await response.json();
        setRecords(data);
        setDisplayedRecords(data);
        setSelectedRowIndex(0);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (selectedRowRef.current) {
      selectedRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedRowIndex]);

  const handleFirst = () => setSelectedRowIndex(0);
  const handleLast = () => setSelectedRowIndex(Math.max(0, displayedRecords.length - 1));
  const handleNext = () => setSelectedRowIndex(prev => Math.min(displayedRecords.length - 1, prev + 1));
  const handlePrev = () => setSelectedRowIndex(prev => Math.max(0, prev - 1));

  const handleGoTo = () => {
    const input = window.prompt(`Enter row number (1 to ${displayedRecords.length}):`);
    if (input) {
      const rowNum = parseInt(input, 10);
      if (!isNaN(rowNum) && rowNum >= 1 && rowNum <= displayedRecords.length) {
        setSelectedRowIndex(rowNum - 1);
      } else {
        alert('Invalid row number!');
      }
    }
  };

  const handleSearchClick = () => {
    setSearchRecordNo('');
    setSearchCustomerName('');
    setIsSearchOpen(true);
  };

  const executeSearch = () => {
    const filtered = records.filter(r => {
      let match = true;
      if (searchRecordNo) match = match && r.recordNo === searchRecordNo;
      if (searchCustomerName) match = match && (r.customerName || '').toLowerCase().includes(searchCustomerName.toLowerCase());
      return match;
    });
    setDisplayedRecords(filtered);
    setSelectedRowIndex(0);
    setIsSearchOpen(false);
  };

  const handleDeleteClick = () => {
    if (displayedRecords.length > 0) setIsDeleteOpen(true);
  };

  const executeDelete = async () => {
    const idsToDelete = selectedIds.size > 0 
      ? Array.from(selectedIds) 
      : (displayedRecords[selectedRowIndex]?._id ? [displayedRecords[selectedRowIndex]._id] : []);

    if (idsToDelete.length === 0) {
      setIsDeleteOpen(false);
      return;
    }

    try {
      const deletePromises = idsToDelete.map(id => 
        fetch(`${API_URL}/api/records/${id}`, { method: 'DELETE' })
      );
      await Promise.all(deletePromises);

      const idSet = new Set(idsToDelete);
      const updatedRecords = records.filter(r => !idSet.has(r._id));
      const updatedDisplayed = displayedRecords.filter(r => !idSet.has(r._id));
      
      setRecords(updatedRecords);
      setDisplayedRecords(updatedDisplayed);
      setSelectedRowIndex(0);
      setSelectedIds(new Set());
    } catch (err) {
      console.error(err);
      alert('Failed to delete some records');
    }
    setIsDeleteOpen(false);
  };

  const toggleSelection = (e, id) => {
    e.stopPropagation();
    const newSet = new Set(selectedIds);
    if (newSet.has(id)) newSet.delete(id);
    else newSet.add(id);
    setSelectedIds(newSet);
  };

  const toggleAll = (e) => {
    if (e.target.checked) {
      setSelectedIds(new Set(displayedRecords.map(r => r._id).filter(Boolean)));
    } else {
      setSelectedIds(new Set());
    }
  };

  const handleDownloadExcel = () => {
    if (displayedRecords.length === 0) {
      alert('No records to download!');
      return;
    }

    const csvRows = [];
    
    // Header row
    csvRows.push(headers.map(h => `"${h.replace(/"/g, '""')}"`).join(','));
    
    // Data rows
    displayedRecords.forEach(record => {
      const values = fieldKeys.map(key => {
        const val = record[key] !== undefined && record[key] !== null ? record[key].toString() : '';
        return `"${val.replace(/"/g, '""')}"`;
      });
      csvRows.push(values.join(','));
    });
    
    // Create Blob and download link (UTF-8 with BOM to ensure Excel opens it correctly)
    const csvContent = "\uFEFF" + csvRows.join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'medical_insurance_summary.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const headers = [
    'IMAGE NAME', 'RECORD NO', 'CUSTOMER NAME', 'EMAIL ADDRESS', 'RES_ADDRESS',
    'CITY_1', 'STATE_1', 'ZIP_1', 'PH_NO1', 'COUNTRY_1', 'SEX_1', 'D_BIRTH',
    'HEIGHT', 'WEIGHT', 'BLOOD GP', 'BILLER NAME', 'SHIPPER NAME', 'CITY_2',
    'STATE_2', 'ZIP_2', 'COUNTRY_2', 'PH_NO2', 'ALCOHOLIC', 'DIABETIC', 'SMOKER',
    'PAST SURG', 'ALLERGIESED', 'POLICY NO', 'D_B_LIFE ASSURE', 'P_INST',
    'NAME_P_HOLDER', 'STM NAME', 'STM CODE', 'DOB', 'SEX_2', 'CARD NAME',
    'MEDICINE', 'DOSAGE', 'TABLETS', 'PILL RATE', 'COST', 'SHIPPING COST',
    'TOTAL AMT', 'REMARK'
  ];

  const fieldKeys = [
    'imageName', 'recordNo', 'customerName', 'emailAddress', 'resAddress',
    'city1', 'state1', 'zip1', 'phNo1', 'country1', 'sex1', 'dBirth',
    'height', 'weight', 'bloodGp', 'billerName', 'shipperName', 'city2',
    'state2', 'zip2', 'country2', 'phNo2', 'alcoholic', 'diabetic', 'smoker',
    'pastSurg', 'allergiesed', 'policyNo', 'dbLifeAssure', 'pInst',
    'namePHolder', 'stmName', 'stmCode', 'dob', 'sex2', 'cardName',
    'medicine', 'dosage', 'tablets', 'pillRate', 'cost', 'shippingCost',
    'totalAmt', 'remark'
  ];

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', height: 'calc(100vh - 150px)', backgroundColor: '#d4d0c8', color: '#000', fontFamily: 'Arial, sans-serif' }}>
      
      {/* Title */}
      <div style={{ textAlign: 'center', padding: '10px 0', borderBottom: '1px solid #808080' }}>
        <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold' }}>Summary of Medical Record</h2>
      </div>

      {/* Table Container */}
      <div style={{ flex: 1, overflow: 'auto', backgroundColor: '#808080' }}>
        <table style={{ borderCollapse: 'collapse', minWidth: '100%', fontSize: '12px', backgroundColor: '#e0e0e0' }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 1, backgroundColor: '#e0e0e0', outline: '1px solid #808080' }}>
            <tr>
              <th style={{ width: '40px', backgroundColor: '#e0e0e0', border: '1px solid #808080', borderBottom: '2px solid #808080', textAlign: 'center' }}>
                <input 
                  type="checkbox" 
                  onChange={toggleAll} 
                  checked={displayedRecords.length > 0 && selectedIds.size === displayedRecords.filter(r => r._id).length}
                />
              </th>
              {headers.map(h => (
                <th key={h} style={{ border: '1px solid #808080', borderBottom: '2px solid #808080', padding: '4px 8px', textAlign: 'left', whiteSpace: 'nowrap', fontWeight: 'bold' }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody style={{ backgroundColor: '#fff' }}>
            {isLoading ? (
              <tr><td colSpan={headers.length + 1} style={{ padding: '10px', textAlign: 'center' }}>Loading...</td></tr>
            ) : displayedRecords.length === 0 ? (
              <tr><td colSpan={headers.length + 1} style={{ padding: '10px', textAlign: 'center' }}>No records found.</td></tr>
            ) : (
              displayedRecords.map((record, idx) => (
                <tr 
                  key={record._id || idx} 
                  ref={selectedRowIndex === idx ? selectedRowRef : null}
                  onClick={() => setSelectedRowIndex(idx)}
                  style={{ backgroundColor: selectedRowIndex === idx ? '#c0c0c0' : '#fff', cursor: 'pointer' }}
                >
                  <td style={{ border: '1px solid #808080', backgroundColor: '#e0e0e0', textAlign: 'center', padding: '0 4px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: '100%' }}>
                    <span style={{ width: '10px' }}>{selectedRowIndex === idx ? '▶' : ''}</span>
                    <input 
                      type="checkbox" 
                      checked={selectedIds.has(record._id)}
                      onChange={(e) => toggleSelection(e, record._id)}
                    />
                  </td>
                  {fieldKeys.map(key => (
                    <td key={key} style={{ border: '1px solid #808080', padding: '4px 8px', whiteSpace: 'nowrap', color: key === 'imageName' && selectedRowIndex === idx ? '#fff' : '#000', backgroundColor: key === 'imageName' && selectedRowIndex === idx ? '#0000a0' : 'transparent' }}>
                      {record[key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
            {!isLoading && displayedRecords.length > 0 && (
              <tr style={{ backgroundColor: '#fff' }}>
                <td style={{ border: '1px solid #808080', backgroundColor: '#e0e0e0', textAlign: 'center' }}>*</td>
                {headers.map((h, i) => <td key={i} style={{ border: '1px solid #808080', padding: '4px 8px' }}></td>)}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ backgroundColor: '#e0e0e0', padding: '2px', borderTop: '1px solid #808080', display: 'flex', justifyContent: 'space-between', fontSize: '10px', fontWeight: 'bold' }}>
        <span>{'<'}</span>
        <span>{'>'}</span>
      </div>

      {/* Action Buttons */}
      <div style={{ padding: '10px', display: 'flex', gap: '5px', backgroundColor: '#d4d0c8', flexWrap: 'wrap' }}>
        <button style={btnStyle} onClick={handleGoTo}>Go To</button>
        <button style={btnStyle} onClick={handleSearchClick}>Search</button>
        <button style={btnStyle} onClick={handleFirst}>First</button>
        <button style={btnStyle} onClick={handleNext}>Next</button>
        <button style={btnStyle} onClick={handlePrev}>Previous</button>
        <button style={btnStyle} onClick={handleLast}>Last</button>
        <button style={btnStyle} onClick={handleDeleteClick}>Delete</button>
        <button style={btnStyle}>Update</button>
        <button style={btnStyle} onClick={handleDownloadExcel}>Download Excel</button>
        <button style={btnStyle} onClick={onExit}>Exit</button>
      </div>

      {/* Search Modal */}
      {isSearchOpen && (
        <div style={modalOverlayStyle}>
          <div style={modalContentStyle}>
            <h3 style={{ margin: '0 0 15px 0', borderBottom: '1px solid #808080', paddingBottom: '5px' }}>Search Records</h3>
            <div style={{ marginBottom: '10px' }}>
              <label style={{ display: 'inline-block', width: '130px', fontSize: '14px' }}>RECORD NO:</label>
              <input type="text" value={searchRecordNo} onChange={e => setSearchRecordNo(e.target.value)} style={{ padding: '4px' }} />
            </div>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'inline-block', width: '130px', fontSize: '14px' }}>CUSTOMER NAME:</label>
              <input type="text" value={searchCustomerName} onChange={e => setSearchCustomerName(e.target.value)} style={{ padding: '4px' }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button onClick={() => { setDisplayedRecords(records); setIsSearchOpen(false); }} style={btnStyle}>Reset List</button>
              <button onClick={() => setIsSearchOpen(false)} style={btnStyle}>Cancel</button>
              <button onClick={executeSearch} style={btnStyle}>Find</button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Modal */}
      {isDeleteOpen && (
        <div style={modalOverlayStyle}>
          <div style={modalContentStyle}>
            <h3 style={{ margin: '0 0 15px 0', borderBottom: '1px solid #808080', paddingBottom: '5px' }}>Confirm Deletion</h3>
            <p style={{ fontSize: '14px' }}>Are you sure you want to delete {selectedIds.size > 1 ? `${selectedIds.size} records` : 'this record'}?</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
              <button onClick={() => setIsDeleteOpen(false)} style={btnStyle}>Cancel</button>
              <button onClick={executeDelete} style={{...btnStyle, color: 'red'}}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const btnStyle = {
  padding: '4px 16px',
  fontSize: '12px',
  backgroundColor: '#e0e0e0',
  border: '1px solid #fff',
  borderRightColor: '#808080',
  borderBottomColor: '#808080',
  cursor: 'pointer',
  minWidth: '60px'
};

const modalOverlayStyle = {
  position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
  backgroundColor: 'rgba(0,0,0,0.5)',
  display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999
};

const modalContentStyle = {
  backgroundColor: '#d4d0c8', padding: '20px', border: '2px solid #808080',
  borderTopColor: '#fff', borderLeftColor: '#fff', minWidth: '300px'
};

export default Summary;
