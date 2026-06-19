import { useState } from 'react';

const DocumentViewer = ({ imageUrl, showImageNav, currentImageIndex, totalImages, onPrevImage, onNextImage }) => {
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
        {showImageNav && (
          <div style={{ display: 'inline-flex', alignItems: 'center', marginLeft: '15px', gap: '8px' }}>
            <button type="button" className="btn btn-small" onClick={onPrevImage} disabled={currentImageIndex === 0}>
              Prev Image
            </button>
            <span style={{ color: '#fff', fontSize: '13px', minWidth: '85px', textAlign: 'center' }}>
              Image {currentImageIndex + 1} of {totalImages}
            </span>
            <button type="button" className="btn btn-small" onClick={onNextImage} disabled={currentImageIndex === totalImages - 1}>
              Next Image
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default DocumentViewer;
