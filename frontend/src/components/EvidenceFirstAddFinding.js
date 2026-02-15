import React, { useState, useRef, useCallback } from 'react';
import { Camera, Upload, X, Plus, Loader2, AlertCircle, CheckCircle2, Mic, Image as ImageIcon } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { toast } from 'sonner';
import { mediaService } from '../services/api';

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
 * EvidenceFirstAddFinding - Two-step tenant flow
 * Step 1: Capture evidence (photos/videos)
 * Step 2: Simple metadata (room, category, impact)
 */
const EvidenceFirstAddFinding = ({ 
  inspectionId, 
  existingRooms = [],
  onSuccess,
  onCancel 
}) => {
  // Step management
  const [step, setStep] = useState(1); // 1 = capture, 2 = metadata
  
  // Evidence state
  const [capturedImages, setCapturedImages] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  
  // Metadata state
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [selectedImpact, setSelectedImpact] = useState('medium');
  const [isSafetyConcern, setIsSafetyConcern] = useState(false);
  const [tenantNote, setTenantNote] = useState('');
  
  // Submission state
  const [submitting, setSubmitting] = useState(false);
  
  // Refs
  const fileInputRef = useRef(null);
  const cameraInputRef = useRef(null);

  // Handle file selection from gallery
  const handleFileSelect = useCallback(async (event) => {
    const files = Array.from(event.target.files || []);
    if (files.length === 0) return;
    
    setUploading(true);
    setUploadProgress(0);
    
    const newImages = [];
    
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      
      // Create local preview
      const previewUrl = URL.createObjectURL(file);
      
      try {
        // Upload to server
        // For now, we'll store locally and upload on submit
        newImages.push({
          id: `local-${Date.now()}-${i}`,
          file: file,
          previewUrl: previewUrl,
          uploaded: false
        });
        
        setUploadProgress(Math.round(((i + 1) / files.length) * 100));
      } catch (error) {
        console.error('Upload error:', error);
        toast.error(`שגיאה בהעלאת ${file.name}`);
      }
    }
    
    setCapturedImages(prev => [...prev, ...newImages]);
    setUploading(false);
    
    // Reset input
    event.target.value = '';
  }, []);

  // Handle camera capture
  const handleCameraCapture = useCallback(async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    
    const previewUrl = URL.createObjectURL(file);
    
    setCapturedImages(prev => [...prev, {
      id: `camera-${Date.now()}`,
      file: file,
      previewUrl: previewUrl,
      uploaded: false
    }]);
    
    toast.success('תמונה צולמה בהצלחה');
    
    // Reset input
    event.target.value = '';
  }, []);

  // Remove image
  const handleRemoveImage = useCallback((imageId) => {
    setCapturedImages(prev => {
      const image = prev.find(img => img.id === imageId);
      if (image?.previewUrl) {
        URL.revokeObjectURL(image.previewUrl);
      }
      return prev.filter(img => img.id !== imageId);
    });
  }, []);

  // Go to step 2
  const handleContinueToMetadata = useCallback(() => {
    if (capturedImages.length === 0) {
      toast.error('יש להוסיף לפחות תמונה אחת');
      return;
    }
    setStep(2);
  }, [capturedImages]);

  // Submit finding
  const handleSubmit = useCallback(async () => {
    if (capturedImages.length === 0) {
      toast.error('יש להוסיף לפחות תמונה אחת');
      return;
    }
    
    setSubmitting(true);
    
    try {
      // First, upload all images and get their IDs
      const uploadedIds = [];
      
      for (const img of capturedImages) {
        if (!img.uploaded && img.file) {
          try {
            // Upload to a temporary room or directly to finding
            const result = await mediaService.uploadToFinding(inspectionId, img.file);
            uploadedIds.push(result.id);
          } catch (err) {
            console.error('Upload error:', err);
            // Continue with other uploads
          }
        } else if (img.serverId) {
          uploadedIds.push(img.serverId);
        }
      }
      
      // Find room_id if a specific room was selected
      let roomId = null;
      if (selectedRoom && selectedRoom !== 'not_sure') {
        const matchingRoom = existingRooms.find(r => 
          r.room_type === selectedRoom || r.name === ROOM_OPTIONS.find(ro => ro.value === selectedRoom)?.label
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
          evidence_ids: uploadedIds
        })
      });
      
      if (!response.ok) {
        throw new Error('Failed to create finding');
      }
      
      toast.success('הממצא נוסף בהצלחה! מעבד...');
      
      if (onSuccess) {
        onSuccess();
      }
    } catch (error) {
      console.error('Submit error:', error);
      toast.error('שגיאה בשמירת הממצא. נסה שוב.');
    } finally {
      setSubmitting(false);
    }
  }, [capturedImages, inspectionId, selectedRoom, selectedCategory, selectedImpact, isSafetyConcern, tenantNote, existingRooms, onSuccess]);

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
          {/* Capture buttons */}
          <div className="grid grid-cols-2 gap-3">
            {/* Camera button */}
            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 p-6 bg-primary/10 border-2 border-primary/30 rounded-xl hover:bg-primary/20 transition-colors"
              style={{ minHeight: '120px', touchAction: 'manipulation' }}
              data-testid="capture-camera-btn"
            >
              <Camera className="w-10 h-10 text-primary" />
              <span className="text-sm font-medium text-primary">צלם עכשיו</span>
            </button>
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={handleCameraCapture}
              className="hidden"
            />

            {/* Gallery button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-col items-center justify-center gap-2 p-6 bg-slate-100 border-2 border-slate-200 rounded-xl hover:bg-slate-200 transition-colors"
              style={{ minHeight: '120px', touchAction: 'manipulation' }}
              data-testid="upload-gallery-btn"
            >
              <Upload className="w-10 h-10 text-slate-600" />
              <span className="text-sm font-medium text-slate-600">העלה מהגלריה</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={handleFileSelect}
              className="hidden"
            />
          </div>

          {/* Upload progress */}
          {uploading && (
            <div className="flex items-center gap-3 p-3 bg-blue-50 rounded-lg">
              <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
              <span className="text-sm text-blue-700">מעלה... {uploadProgress}%</span>
            </div>
          )}

          {/* Captured images thumbnails */}
          {capturedImages.length > 0 && (
            <div>
              <p className="text-sm font-medium text-slate-700 mb-2">
                {capturedImages.length} תמונות נבחרו
              </p>
              <div className="grid grid-cols-4 gap-2">
                {capturedImages.map((img) => (
                  <div key={img.id} className="relative aspect-square">
                    <img
                      src={img.previewUrl}
                      alt="Evidence"
                      className="w-full h-full object-cover rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => handleRemoveImage(img.id)}
                      className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center shadow-md"
                      style={{ touchAction: 'manipulation' }}
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                
                {/* Add more button */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="aspect-square border-2 border-dashed border-slate-300 rounded-lg flex items-center justify-center text-slate-400 hover:border-slate-400 hover:text-slate-500"
                  style={{ touchAction: 'manipulation' }}
                >
                  <Plus className="w-6 h-6" />
                </button>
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
            disabled={capturedImages.length === 0}
            className="w-full h-14 text-base font-medium"
            data-testid="continue-to-step2-btn"
          >
            {capturedImages.length === 0 ? 'הוסף תמונות קודם' : 'המשך לשלב הבא'}
          </Button>
        </div>
      )}

      {/* Step 2: Simple Metadata */}
      {step === 2 && (
        <div className="space-y-6">
          {/* Evidence summary */}
          <div className="flex items-center gap-3 p-3 bg-green-50 border border-green-200 rounded-lg">
            <CheckCircle2 className="w-5 h-5 text-green-600 flex-shrink-0" />
            <span className="text-sm text-green-800">
              {capturedImages.length} תמונות צורפו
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
