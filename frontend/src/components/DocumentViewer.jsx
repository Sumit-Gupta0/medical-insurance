import { useState } from 'react';

const DocumentViewer = ({ imageUrl }) => {
  const [zoom, setZoom] = useState(1);
  const ZOOM_STEP = 0.15;
  const MAX_ZOOM = 2.5;
  const MIN_ZOOM = 0.5;

  const handleZoomIn = () => setZoom(z => Math.min(MAX_ZOOM, z + ZOOM_STEP));
  const handleZoomOut = () => setZoom(z => Math.max(MIN_ZOOM, z - ZOOM_STEP));

  return (
    <div className="document-viewer">
      <div className="viewer-content" style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
        {imageUrl ? (
          <img 
            src={imageUrl} 
            alt="Selected Document" 
            style={{ 
              transform: `scale(${zoom})`, 
              transformOrigin: 'top center',
              transition: 'transform 0.2s',
              maxWidth: '100%' 
            }} 
          />
        ) : (
          <div style={{ color: '#666', fontStyle: 'italic', padding: '40px', textAlign: 'center' }}>
            No image selected. Please click "ChoosePicture" to select a file.
          </div>
        )}
      </div>
      <div className="viewer-controls">
        <button type="button" className="btn btn-small" onClick={handleZoomIn}>
          Zoom in
        </button>
        <button type="button" className="btn btn-small" onClick={handleZoomOut}>
          Zoom out
        </button>
      </div>
    </div>
  );
};

export default DocumentViewer;
