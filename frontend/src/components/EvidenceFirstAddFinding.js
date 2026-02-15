import React, { useState, useRef, useCallback, useEffect } from 'react';
import { Camera, Upload, X, Plus, Loader2, AlertCircle, CheckCircle2, RefreshCw } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { toast } from 'sonner';

// Room options for tenant (simple, with "not sure")
const ROOM_OPTIONS = [
  { value: 'living_room', label: 'סלון' },
  { value: 'bedroom', label: 'חדר שינה' },
  { value: 'kitchen', label: 'מטבח' },
  { value: 'bathroom', label: 'חדר אמבטיה' },
  { value: 'balcony', label: 'מרפסת' },
  { value: 'entrance', label: 'כניסה' },
  { value: 'storage', label: 'מחסן' },
  { value: 'not_sure', label: 'לא בטוח/ה' }
];

// Category options for tenant (simple, non-professional)
const CATEGORY_OPTIONS = [
  { value: 'crack', label: 'סדק / שבר' },
  { value: 'stain', label: 'כתם / לכלוך' },
  { value: 'leak', label: 'נזילה / רטיבות' },
  { value: 'malfunction', label: 'תקלה / לא עובד' },
  { value: 'damage', label: 'נזק / פגם' },
  { value: 'missing', label: 'חסר / לא הותקן' },
  { value: 'not_sure', label: 'לא בטוח/ה' }
];

// Impact options (simple tenant perspective)
const IMPACT_OPTIONS = [
  { value: 'low', label: 'קטן', description: 'לא ממש מפריע' },
  { value: 'medium', label: 'בינוני', description: 'מפריע אבל אפשר לחיות עם זה' },
  { value: 'high', label: 'גדול', description: 'מאוד מפריע לשימוש' }
];

/**
 * EvidenceFirstAddFinding - iOS-First Evidence Capture
 * 
 * Key fixes for iOS:
 * 1. Uses native file input with capture="environment" for camera (most reliable on iOS)
 * 2. Uploads immediately to backend and waits for confirmation
 * 3. Shows thumbnails from server URLs (not local blob URLs)
 * 4. No fake success toasts - only after backend confirms
 */
const EvidenceFirstAddFinding = ({ 
  inspectionId, 
  existingRooms = [],
  onSuccess,
  onCancel 
}) => {
  // Step management
  const [step, setStep] = useState(1);
  
  // Evidence state - now stores server-confirmed uploads
  const [uploadedImages, setUploadedImages] = useState([]);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  
  // Metadata state
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedImpact, setSelectedImpact] = useState('medium');
  const [isSafetyConcern, setIsSafetyConcern] = useState(false);
  const [tenantNote, setTenantNote] = useState('');
  
  // Submission state
  const [submitting, setSubmitting] = useState(false);
  
  // Refs for file inputs
  const cameraInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  // Check if running in iframe (affects getUserMedia)
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  /**
   * Build full URL from server path
   * Handles both old (/uploads/) and new (/api/uploads/) URL formats
   */
  const buildFullUrl = useCallback((path) => {
    if (!path) return '';
    if (path.startsWith('http')) return path;
    const backendUrl = process.env.REACT_APP_BACKEND_URL || '';
    // Normalize old /uploads/ paths to /api/uploads/ for proper routing
    if (path.startsWith('/uploads/') && !path.startsWith('/api/uploads/')) {
      path = '/api' + path;
    }
    return `${backendUrl}${path}`;
  }, []);

  /**
   * Fetch pending evidence on mount (for page refresh persistence)
   */
  useEffect(() => {
    const fetchPendingEvidence = async () => {
      try {
        const token = localStorage.getItem('token');
        if (!token || !inspectionId) return;

        const response = await fetch(
          `${process.env.REACT_APP_BACKEND_URL}/api/inspections/${inspectionId}/pending-evidence`,
          {
            headers: { 'Authorization': `Bearer ${token}` }
          }
        );

        if (response.ok) {
          const pendingMedia = await response.json();
          if (pendingMedia && pendingMedia.length > 0) {
            // Transform to component format
            const restoredImages = pendingMedia.map(media => ({
              id: media.id,
              serverUrl: buildFullUrl(media.file_url),
              thumbnailUrl: buildFullUrl(media.thumbnail_url || media.file_url),
              checksum: media.checksum,
              filename: media.metadata?.filename || 'restored',
              uploadedAt: media.created_at || media.uploaded_at
            }));
            setUploadedImages(restoredImages);
            console.log('[Evidence] Restored', restoredImages.length, 'pending images');
          }
        }
      } catch (error) {
        console.error('[Evidence] Failed to fetch pending:', error);
      }
    };

    fetchPendingEvidence();
  }, [inspectionId, buildFullUrl]);

  /**
   * Upload a single file to backend and return server response
   * Only returns success after backend confirms storage + media record creation
   */
  const uploadFileToServer = async (file) => {
    const formData = new FormData();
    formData.append('inspection_id', inspectionId);
    formData.append('file', file);

    console.log('[Upload] Starting upload:', {
      filename: file.name,
      size: file.size,
      type: file.type,
      inspection_id: inspectionId
    });

    const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/media/upload-evidence`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${localStorage.getItem('token')}`
      },
      body: formData
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error('[Upload] Server error:', response.status, errorText);
      throw new Error(`Upload failed: ${response.status}`);
    }

    const result = await response.json();
    console.log('[Upload] Server response:', result);

    // Validate server response has required fields
    if (!result.id || !result.file_url) {
      throw new Error('Server response missing required fields');
    }

    return result;
  };

  /**
   * Handle file selection (camera or gallery)
   * Immediately uploads to server and waits for confirmation
   */
  const handleFileCapture = useCallback(async (event, source) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;

    setIsUploading(true);
    setUploadError(null);

    console.log(`[${source}] Processing ${files.length} file(s)`);

    const successfulUploads = [];
    const failedUploads = [];

    for (const file of files) {
      try {
        // Validate file before upload
        if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) {
          console.warn('[Upload] Skipping non-media file:', file.type);
          continue;
        }

        if (file.size === 0) {
          console.error('[Upload] Empty file detected');
          failedUploads.push({ file, error: 'Empty file' });
          continue;
        }

        if (file.size > 50 * 1024 * 1024) { // 50MB limit
          console.error('[Upload] File too large:', file.size);
          failedUploads.push({ file, error: 'File too large (max 50MB)' });
          continue;
        }

        // Upload to server
        const serverResult = await uploadFileToServer(file);

        // Build full URLs from server-returned paths
        const backendUrl = process.env.REACT_APP_BACKEND_URL || '';
        const fullFileUrl = serverResult.file_url.startsWith('http') 
          ? serverResult.file_url 
          : `${backendUrl}${serverResult.file_url}`;
        const fullThumbnailUrl = (serverResult.thumbnail_url || serverResult.file_url).startsWith('http')
          ? (serverResult.thumbnail_url || serverResult.file_url)
          : `${backendUrl}${serverResult.thumbnail_url || serverResult.file_url}`;

        successfulUploads.push({
          id: serverResult.id,
          serverUrl: fullFileUrl,
          thumbnailUrl: fullThumbnailUrl,
          checksum: serverResult.checksum,
          filename: file.name,
          uploadedAt: serverResult.created_at || new Date().toISOString()
        });

        console.log('[Upload] Success:', serverResult.id, 'checksum:', serverResult.checksum);
      } catch (error) {
        console.error('[Upload] Failed:', error);
        failedUploads.push({ file, error: error.message });
      }
    }

    // Update state with successful uploads
    if (successfulUploads.length > 0) {
      setUploadedImages(prev => [...prev, ...successfulUploads]);
      toast.success(`${successfulUploads.length} תמונה/ות הועלו בהצלחה`);
    }

    // Show errors for failed uploads
    if (failedUploads.length > 0) {
      setUploadError(`${failedUploads.length} קבצים לא הועלו`);
      toast.error(`שגיאה בהעלאת ${failedUploads.length} קבצים`);
    }

    setIsUploading(false);
    
    // Reset input to allow re-selection of same file
    event.target.value = '';
  }, [inspectionId]);

  // Remove an uploaded image
  const handleRemoveImage = useCallback((imageId) => {
    setUploadedImages(prev => prev.filter(img => img.id !== imageId));
    // Note: We could add a backend delete call here if needed
  }, []);

  // Go to step 2
  const handleContinueToMetadata = useCallback(() => {
    if (uploadedImages.length === 0) {
      toast.error('יש להוסיף לפחות תמונה אחת');
      return;
    }
    setStep(2);
  }, [uploadedImages]);

  // Submit finding with all data
  const handleSubmit = useCallback(async () => {
    if (uploadedImages.length === 0) {
      toast.error('יש להוסיף לפחות תמונה אחת');
      return;
    }

    setSubmitting(true);

    try {
      // Find room_id if a specific room was selected
      let roomId = null;
      if (selectedRoom && selectedRoom !== 'not_sure') {
        const matchingRoom = existingRooms.find(r => 
          r.room_type === selectedRoom || 
          r.name === ROOM_OPTIONS.find(ro => ro.value === selectedRoom)?.label
        );
        roomId = matchingRoom?.id || null;
      }

      // Create the evidence finding
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/evidence-findings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        },
        body: JSON.stringify({
          inspection_id: inspectionId,
          room_id: roomId,
          room_guess: selectedRoom,
          category_guess: selectedCategory,
          tenant_note: tenantNote || null,
          tenant_impact: selectedImpact,
          is_safety_concern: isSafetyConcern,
          evidence_ids: uploadedImages.map(img => img.id)
        })
      });

      if (!response.ok) {
        throw new Error('Failed to create finding');
      }

      const result = await response.json();
      console.log('[Submit] Finding created:', result.id);

      toast.success('הממצא נשמר בהצלחה!');
      
      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error('[Submit] Error:', error);
      toast.error('שגיאה בשמירת הממצא. נסה שוב.');
    } finally {
      setSubmitting(false);
    }
  }, [uploadedImages, inspectionId, selectedRoom, selectedCategory, selectedImpact, isSafetyConcern, tenantNote, existingRooms, onSuccess]);

  // Retry failed upload
  const handleRetryUpload = useCallback(() => {
    setUploadError(null);
    galleryInputRef.current?.click();
  }, []);

  // Chip component for selections
  const SelectionChip = ({ selected, onClick, children, testId }) => (
    <button
      type="button"
      onClick={onClick}
      data-testid={testId}
      className={`px-4 py-3 rounded-full text-sm font-medium transition-all border-2 ${
        selected
          ? 'bg-primary text-white border-primary'
          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
      }`}
      style={{ minHeight: '48px', touchAction: 'manipulation' }}
    >
      {children}
    </button>
  );

  return (
    <Card className="p-4 sm:p-6 bg-white border-2 border-primary" data-testid="evidence-add-finding">
      {/* Header with step indicator */}
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-slate-900">
          {step === 1 ? 'שלב 1: צלם את הליקוי' : 'שלב 2: פרטים בסיסיים'}
        </h3>
        <Button
          variant="ghost"
          size="sm"
          onClick={onCancel}
          className="text-slate-500"
        >
          <X className="w-5 h-5" />
        </Button>
      </div>

      {/* Progress indicator */}
      <div className="flex gap-2 mb-6">
        <div className={`flex-1 h-2 rounded-full ${step >= 1 ? 'bg-primary' : 'bg-slate-200'}`} />
        <div className={`flex-1 h-2 rounded-full ${step >= 2 ? 'bg-primary' : 'bg-slate-200'}`} />
      </div>

      {/* Step 1: Capture Evidence */}
      {step === 1 && (
        <div className="space-y-6">
          {/* iOS-friendly capture buttons */}
          <div className="grid grid-cols-2 gap-3">
            {/* Camera button - uses native file input with capture */}
            <div className="relative">
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(e) => handleFileCapture(e, 'camera')}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                disabled={isUploading}
                data-testid="camera-input"
              />
              <div 
                className={`flex flex-col items-center justify-center gap-2 p-6 rounded-xl transition-colors ${
                  isUploading 
                    ? 'bg-slate-100 border-2 border-slate-200' 
                    : 'bg-primary/10 border-2 border-primary/30 hover:bg-primary/20'
                }`}
                style={{ minHeight: '120px' }}
              >
                {isUploading ? (
                  <Loader2 className="w-10 h-10 text-slate-400 animate-spin" />
                ) : (
                  <Camera className="w-10 h-10 text-primary" />
                )}
                <span className={`text-sm font-medium ${isUploading ? 'text-slate-400' : 'text-primary'}`}>
                  צלם עכשיו
                </span>
              </div>
            </div>

            {/* Gallery button - allows multiple selection */}
            <div className="relative">
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={(e) => handleFileCapture(e, 'gallery')}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                disabled={isUploading}
                data-testid="gallery-input"
              />
              <div 
                className={`flex flex-col items-center justify-center gap-2 p-6 rounded-xl transition-colors ${
                  isUploading 
                    ? 'bg-slate-100 border-2 border-slate-200' 
                    : 'bg-slate-100 border-2 border-slate-200 hover:bg-slate-200'
                }`}
                style={{ minHeight: '120px' }}
              >
                {isUploading ? (
                  <Loader2 className="w-10 h-10 text-slate-400 animate-spin" />
                ) : (
                  <Upload className="w-10 h-10 text-slate-600" />
                )}
                <span className={`text-sm font-medium ${isUploading ? 'text-slate-400' : 'text-slate-600'}`}>
                  העלה מהגלריה
                </span>
              </div>
            </div>
          </div>

          {/* Upload status */}
          {isUploading && (
            <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg">
              <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
              <span className="text-sm text-blue-700">מעלה תמונות לשרת...</span>
            </div>
          )}

          {/* Upload error with retry */}
          {uploadError && (
            <div className="flex items-center justify-between p-3 bg-red-50 border border-red-200 rounded-lg">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-5 h-5 text-red-600" />
                <span className="text-sm text-red-700">{uploadError}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleRetryUpload}
                className="text-red-600 hover:text-red-700"
              >
                <RefreshCw className="w-4 h-4 ml-1" />
                נסה שוב
              </Button>
            </div>
          )}

          {/* Uploaded images thumbnails - from server URLs */}
          {uploadedImages.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-2">
                <p className="text-sm font-medium text-slate-700">
                  {uploadedImages.length} תמונות הועלו בהצלחה
                </p>
                <CheckCircle2 className="w-5 h-5 text-green-600" />
              </div>
              <div className="grid grid-cols-4 gap-2">
                {uploadedImages.map((img) => (
                  <div key={img.id} className="relative aspect-square group">
                    <img
                      src={img.thumbnailUrl || img.serverUrl}
                      alt="Evidence"
                      className="w-full h-full object-cover rounded-lg border border-slate-200"
                      onError={(e) => {
                        console.error('[Thumbnail] Load error:', img.thumbnailUrl);
                        e.target.src = '/placeholder-image.png';
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(img.id)}
                      className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center shadow-md opacity-0 group-hover:opacity-100 transition-opacity"
                      style={{ touchAction: 'manipulation' }}
                      data-testid={`remove-image-${img.id}`}
                    >
                      <X className="w-4 h-4" />
                    </button>
                    {/* Server ID indicator */}
                    <div className="absolute bottom-1 right-1 bg-green-500 text-white text-xs px-1 rounded">
                      ✓
                    </div>
                  </div>
                ))}
                
                {/* Add more button */}
                <div className="relative">
                  <input
                    type="file"
                    accept="image/*,video/*"
                    multiple
                    onChange={(e) => handleFileCapture(e, 'gallery')}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    disabled={isUploading}
                  />
                  <div className="aspect-square border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center text-slate-400 hover:border-slate-400 hover:text-slate-500">
                    <Plus className="w-6 h-6" />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Optional note */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-2">
              הערה קצרה (אופציונלי)
            </label>
            <textarea
              value={tenantNote}
              onChange={(e) => setTenantNote(e.target.value)}
              placeholder="מה הבעיה? תאר בקצרה..."
              className="w-full h-20 px-3 py-2 text-base text-slate-900 bg-white border-2 border-slate-300 rounded-lg resize-none"
              style={{ fontSize: '16px' }}
              data-testid="tenant-note-input"
            />
          </div>

          {/* Continue button */}
          <Button
            onClick={handleContinueToMetadata}
            disabled={uploadedImages.length === 0 || isUploading}
            className="w-full h-14 text-base font-medium"
            data-testid="continue-to-step2-btn"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-5 h-5 ml-2 animate-spin" />
                מעלה...
              </>
            ) : uploadedImages.length === 0 ? (
              'הוסף תמונות קודם'
            ) : (
              'המשך לשלב הבא'
            )}
          </Button>

          {/* Iframe warning */}
          {isInIframe && (
            <p className="text-xs text-amber-600 text-center">
              <AlertCircle className="w-3 h-3 inline ml-1" />
              לחץ על "צלם עכשיו" לפתיחת המצלמה
            </p>
          )}
        </div>
      )}

      {/* Step 2: Simple Metadata */}
      {step === 2 && (
        <div className="space-y-6">
          {/* Evidence summary */}
          <div className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-lg">
            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
            <span className="text-sm text-green-800">
              {uploadedImages.length} תמונות מוכנות
            </span>
            <Button
              variant="link"
              size="sm"
              onClick={() => setStep(1)}
              className="mr-auto text-green-700"
            >
              ערוך
            </Button>
          </div>

          {/* Thumbnails preview */}
          <div className="flex gap-2 overflow-x-auto pb-2">
            {uploadedImages.map((img) => (
              <img
                key={img.id}
                src={img.thumbnailUrl || img.serverUrl}
                alt="Evidence"
                className="w-16 h-16 object-cover rounded-lg flex-shrink-0 border border-slate-200"
              />
            ))}
          </div>

          {/* Room selection */}
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-3">
              באיזה חדר? <span className="text-slate-400 font-normal">(אופציונלי)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {ROOM_OPTIONS.map((room) => (
                <SelectionChip
                  key={room.value}
                  selected={selectedRoom === room.value}
                  onClick={() => setSelectedRoom(selectedRoom === room.value ? null : room.value)}
                  testId={`room-chip-${room.value}`}
                >
                  {room.label}
                </SelectionChip>
              ))}
            </div>
          </div>

          {/* Category selection */}
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-3">
              מה סוג הבעיה? <span className="text-slate-400 font-normal">(אופציונלי)</span>
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_OPTIONS.map((cat) => (
                <SelectionChip
                  key={cat.value}
                  selected={selectedCategory === cat.value}
                  onClick={() => setSelectedCategory(selectedCategory === cat.value ? null : cat.value)}
                  testId={`category-chip-${cat.value}`}
                >
                  {cat.label}
                </SelectionChip>
              ))}
            </div>
          </div>

          {/* Impact selection */}
          <div>
            <label className="block text-sm font-medium text-slate-800 mb-3">
              כמה זה מפריע לשימוש?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {IMPACT_OPTIONS.map((impact) => (
                <button
                  key={impact.value}
                  type="button"
                  onClick={() => setSelectedImpact(impact.value)}
                  data-testid={`impact-${impact.value}`}
                  className={`p-4 rounded-xl border-2 text-center transition-all ${
                    selectedImpact === impact.value
                      ? impact.value === 'high' 
                        ? 'bg-red-50 border-red-500 text-red-700'
                        : impact.value === 'medium'
                        ? 'bg-orange-50 border-orange-500 text-orange-700'
                        : 'bg-green-50 border-green-500 text-green-700'
                      : 'bg-white border-slate-200 text-slate-700'
                  }`}
                  style={{ minHeight: '80px', touchAction: 'manipulation' }}
                >
                  <span className="block font-medium text-base">{impact.label}</span>
                  <span className="block text-xs mt-1 opacity-75">{impact.description}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Safety concern toggle */}
          <div className="flex items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-xl">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-600" />
              <span className="text-sm font-medium text-amber-800">סכנה בטיחותית?</span>
            </div>
            <button
              type="button"
              onClick={() => setIsSafetyConcern(!isSafetyConcern)}
              data-testid="safety-toggle"
              className={`w-14 h-8 rounded-full transition-colors ${
                isSafetyConcern ? 'bg-amber-500' : 'bg-slate-300'
              }`}
              style={{ touchAction: 'manipulation' }}
            >
              <div
                className={`w-6 h-6 bg-white rounded-full shadow-md transition-transform ${
                  isSafetyConcern ? 'translate-x-7' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Action buttons */}
          <div className="flex gap-3 pt-4 border-t border-slate-200">
            <Button
              variant="outline"
              onClick={() => setStep(1)}
              className="flex-1 h-12"
            >
              חזור
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={submitting}
              className="flex-1 h-12 text-base font-medium"
              data-testid="submit-finding-btn"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-5 h-5 ml-2 animate-spin" />
                  שומר...
                </>
              ) : (
                'שמור ממצא'
              )}
            </Button>
          </div>

          {/* Info note */}
          <p className="text-xs text-slate-500 text-center">
            המערכת תנתח את התמונות ותציע סיווג מקצועי. בודק מומחה יאשר את הממצא.
          </p>
        </div>
      )}
    </Card>
  );
};

export default EvidenceFirstAddFinding;
