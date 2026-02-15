import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { inspectionService, findingService, reviewService, reportService, roomService, mediaService } from '../services/api';
import { toast } from 'sonner';
import {
  ArrowRight,
  FileText,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Download,
  Edit,
  Plus,
  Camera,
  Save,
  Send,
  Upload,
  X,
  Loader2
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';

// Finding categories in Hebrew
const FINDING_CATEGORIES = [
  { value: 'wall_damage', label: 'נזק לקירות' },
  { value: 'floor_issue', label: 'בעיית ריצוף' },
  { value: 'ceiling_issue', label: 'בעיית תקרה' },
  { value: 'plumbing', label: 'אינסטלציה' },
  { value: 'electrical', label: 'חשמל' },
  { value: 'window_door', label: 'חלונות/דלתות' },
  { value: 'fixture_damage', label: 'נזק לאביזרים' },
  { value: 'cleanliness', label: 'ניקיון' },
  { value: 'other', label: 'אחר' }
];

const SEVERITY_OPTIONS = [
  { value: 'low', label: 'נמוכה' },
  { value: 'medium', label: 'בינונית' },
  { value: 'high', label: 'גבוהה' }
];

// Room types for adding rooms
const ROOM_TYPES = [
  { value: 'living_room', label: 'סלון', min_media: 4 },
  { value: 'kitchen', label: 'מטבח', min_media: 4 },
  { value: 'bedroom', label: 'חדר שינה', min_media: 3 },
  { value: 'bathroom', label: 'חדר אמבטיה', min_media: 3 },
  { value: 'balcony', label: 'מרפסת', min_media: 2 },
  { value: 'entrance', label: 'כניסה', min_media: 2 },
  { value: 'storage', label: 'מחסן', min_media: 2 }
];

const InspectionDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [inspection, setInspection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingFinding, setEditingFinding] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [generating, setGenerating] = useState(false);
  
  // Draft editing state
  const [isAddingFinding, setIsAddingFinding] = useState(false);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [newFinding, setNewFinding] = useState({
    category: '',
    description: '',
    severity: 'medium'
  });
  const [savingDraft, setSavingDraft] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  
  // Media upload state
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [mediaFiles, setMediaFiles] = useState([]);
  const fileInputRef = useRef(null);
  
  // Add room state
  const [isAddingRoom, setIsAddingRoom] = useState(false);
  const [selectedRoomType, setSelectedRoomType] = useState('');
  const [addingRoom, setAddingRoom] = useState(false);

  useEffect(() => {
    loadInspection();
  }, [id]);

  const loadInspection = async () => {
    try {
      const data = await inspectionService.get(id);
      setInspection(data);
      
      // Debug logging for permission analysis
      console.log('[InspectionDetail] Loaded inspection:', {
        id: data.id,
        status: data.status,
        tenant_id: data.tenant_id,
        current_user_id: user?.id,
        current_user_role: user?.role,
        canEdit: data.status === 'draft' && user?.role === 'tenant' && data.tenant_id === user?.id,
        isReadOnly: data.status !== 'draft' || user?.role !== 'tenant'
      });
    } catch (error) {
      toast.error('שגיאה בטעינת הבדיקה');
    } finally {
      setLoading(false);
    }
  };

  const getStatusText = (status) => {
    const statusMap = {
      draft: 'טיוטה',
      submitted: 'הוגש',
      in_review: 'בבדיקה',
      needs_more_media: 'דרוש תיעוד נוסף',
      approved: 'אושר',
      reported: 'דוח מוכן'
    };
    return statusMap[status] || status;
  };

  const getSeverityText = (severity) => {
    const map = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה' };
    return map[severity] || severity;
  };

  const getConfidenceText = (confidence) => {
    const map = { low: 'נמוכה', medium: 'בינונית', high: 'גבוהה' };
    return map[confidence] || confidence;
  };

  // === REVIEWER ACTIONS ===
  const handleStartReview = async () => {
    try {
      await inspectionService.update(id, { status: 'in_review' });
      await loadInspection();
      toast.success('הבדיקה הועברה לביקורת');
    } catch (error) {
      toast.error('שגיאה בעדכון הסטטוס');
    }
  };

  const handleApproveFinding = async (findingId) => {
    try {
      await reviewService.create({
        finding_id: findingId,
        status: 'approved',
        comments: reviewComment || 'אושר'
      });
      setReviewComment('');
      await loadInspection();
      toast.success('הממצא אושר');
    } catch (error) {
      toast.error('שגיאה באישור הממצא');
    }
  };

  const handleRejectFinding = async (findingId) => {
    try {
      await reviewService.create({
        finding_id: findingId,
        status: 'rejected',
        comments: reviewComment || 'נדחה'
      });
      setReviewComment('');
      await loadInspection();
      toast.success('הממצא נדחה');
    } catch (error) {
      toast.error('שגיאה בדחיית הממצא');
    }
  };

  const handleApproveAll = async () => {
    if (!window.confirm('האם לאשר את כל הממצאים?')) return;

    try {
      const findings = inspection.rooms?.flatMap(r => r.findings || []) || [];
      const pendingFindings = findings.filter(f => f.status === 'pending_review');

      for (const finding of pendingFindings) {
        await reviewService.create({
          finding_id: finding.id,
          status: 'approved',
          comments: 'אושר על ידי בודק'
        });
      }

      await inspectionService.update(id, { status: 'approved' });
      await loadInspection();
      toast.success('כל הממצאים אושרו');
    } catch (error) {
      toast.error('שגיאה באישור הממצאים');
    }
  };

  const handleGenerateReport = async () => {
    setGenerating(true);
    try {
      const report = await reportService.generate(id);
      toast.success('הדוח נוצר בהצלחה');
      await loadInspection();
    } catch (error) {
      toast.error('שגיאה ביצירת הדוח');
    } finally {
      setGenerating(false);
    }
  };

  // === TENANT DRAFT ACTIONS ===
  const canEditDraft = useCallback(() => {
    if (!inspection || !user) return false;
    return inspection.status === 'draft' && 
           user.role === 'tenant' && 
           inspection.tenant_id === user.id;
  }, [inspection, user]);

  const handleAddFinding = useCallback(async () => {
    if (!selectedRoom || !newFinding.category || !newFinding.description) {
      toast.error('יש למלא את כל השדות');
      return;
    }

    setSavingDraft(true);
    try {
      await findingService.create({
        room_id: selectedRoom,
        category: newFinding.category,
        description: newFinding.description,
        severity: newFinding.severity,
        confidence: 'high',
        ai_generated: false
      });
      
      // Reset form
      setNewFinding({ category: '', description: '', severity: 'medium' });
      setSelectedRoom(null);
      setIsAddingFinding(false);
      
      await loadInspection();
      toast.success('הממצא נוסף בהצלחה');
    } catch (error) {
      toast.error('שגיאה בהוספת הממצא');
    } finally {
      setSavingDraft(false);
    }
  }, [selectedRoom, newFinding, id]);

  const handleSaveDraft = useCallback(async () => {
    setSavingDraft(true);
    try {
      // Just save current state - inspection stays as draft
      await inspectionService.update(id, { status: 'draft' });
      toast.success('הטיוטה נשמרה');
    } catch (error) {
      toast.error('שגיאה בשמירת הטיוטה');
    } finally {
      setSavingDraft(false);
    }
  }, [id]);

  const handleSubmitForReview = useCallback(async () => {
    if (!window.confirm('האם לשלוח את הבדיקה לביקורת? לאחר השליחה לא ניתן יהיה לערוך.')) return;

    setSubmitting(true);
    try {
      await inspectionService.update(id, { status: 'submitted' });
      
      // Trigger AI analysis
      try {
        await inspectionService.analyze(id);
      } catch (e) {
        console.log('AI analysis skipped or failed:', e);
      }
      
      await loadInspection();
      toast.success('הבדיקה נשלחה לביקורת בהצלחה');
    } catch (error) {
      toast.error('שגיאה בשליחת הבדיקה');
    } finally {
      setSubmitting(false);
    }
  }, [id]);

  const handleMediaUpload = useCallback(async (roomId, files) => {
    if (!files || files.length === 0) return;

    setUploadingMedia(true);
    try {
      for (const file of Array.from(files)) {
        await mediaService.upload(roomId, file);
      }
      await loadInspection();
      toast.success('התמונות הועלו בהצלחה');
    } catch (error) {
      toast.error('שגיאה בהעלאת התמונות');
    } finally {
      setUploadingMedia(false);
      setMediaFiles([]);
    }
  }, []);

  const handleDeleteFinding = useCallback(async (findingId) => {
    if (!window.confirm('האם למחוק את הממצא?')) return;
    
    try {
      await findingService.delete(findingId);
      await loadInspection();
      toast.success('הממצא נמחק');
    } catch (error) {
      toast.error('שגיאה במחיקת הממצא');
    }
  }, []);

  // Add room handler
  const handleAddRoom = useCallback(async () => {
    if (!selectedRoomType) {
      toast.error('יש לבחור סוג חדר');
      return;
    }

    const roomData = ROOM_TYPES.find(r => r.value === selectedRoomType);
    if (!roomData) return;

    setAddingRoom(true);
    try {
      await roomService.create({
        inspection_id: id,
        room_type: selectedRoomType,
        name: roomData.label,
        min_media_count: roomData.min_media
      });
      
      setSelectedRoomType('');
      setIsAddingRoom(false);
      await loadInspection();
      toast.success(`החדר "${roomData.label}" נוסף בהצלחה`);
    } catch (error) {
      toast.error('שגיאה בהוספת החדר');
    } finally {
      setAddingRoom(false);
    }
  }, [selectedRoomType, id]);

  // Get rooms that haven't been added yet
  const getAvailableRoomTypes = useCallback(() => {
    const existingRoomTypes = inspection?.rooms?.map(r => r.room_type) || [];
    return ROOM_TYPES.filter(rt => !existingRoomTypes.includes(rt.value));
  }, [inspection?.rooms]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!inspection) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <p className="text-slate-600">בדיקה לא נמצאה</p>
      </div>
    );
  }

  const isReviewer = user?.role === 'reviewer' || user?.role === 'admin';
  const canReview = isReviewer && ['submitted', 'in_review'].includes(inspection.status);
  const isDraftEditable = canEditDraft();

  return (
    <div className="min-h-screen bg-slate-50 pb-24">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                onClick={() => navigate(user?.role === 'tenant' ? '/tenant' : '/reviewer')}
                data-testid="back-button"
                className="touch-manipulation"
                style={{ pointerEvents: 'auto' }}
              >
                <ArrowRight className="w-5 h-5" />
              </Button>
              <div>
                <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
                  {inspection.property?.address}
                </h1>
                <p className="text-sm text-slate-500">דירה {inspection.property?.apt_number}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className={`status-badge status-${inspection.status}`}>
                {getStatusText(inspection.status)}
              </span>

              {inspection.status === 'submitted' && isReviewer && (
                <Button onClick={handleStartReview} data-testid="start-review-button" className="touch-manipulation">
                  התחל ביקורת
                </Button>
              )}

              {inspection.status === 'approved' && isReviewer && (
                <Button onClick={handleGenerateReport} disabled={generating} data-testid="generate-report-button" className="touch-manipulation">
                  <Download className="w-4 h-4 ml-2" />
                  {generating ? 'יוצר דוח...' : 'צור דוח'}
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Draft Actions Bar - Only for tenant with draft inspection */}
        {isDraftEditable && (
          <Card className="p-4 mb-6 bg-blue-50 border-blue-200" data-testid="draft-actions-bar">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Edit className="w-5 h-5 text-blue-600" />
                <span className="font-medium text-blue-800">מצב עריכה - טיוטה</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  onClick={() => setIsAddingRoom(true)}
                  data-testid="add-room-button"
                  className="touch-manipulation bg-white text-green-700 border-green-300 hover:bg-green-50"
                  style={{ pointerEvents: 'auto' }}
                >
                  <Plus className="w-4 h-4 ml-2" />
                  הוסף חדר
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsAddingFinding(true)}
                  data-testid="add-finding-button"
                  className="touch-manipulation bg-white"
                  style={{ pointerEvents: 'auto' }}
                >
                  <Plus className="w-4 h-4 ml-2" />
                  הוסף ליקוי
                </Button>
                <Button
                  variant="outline"
                  onClick={handleSaveDraft}
                  disabled={savingDraft}
                  data-testid="save-draft-button"
                  className="touch-manipulation bg-white"
                  style={{ pointerEvents: 'auto' }}
                >
                  <Save className="w-4 h-4 ml-2" />
                  {savingDraft ? 'שומר...' : 'שמור טיוטה'}
                </Button>
                <Button
                  onClick={handleSubmitForReview}
                  disabled={submitting}
                  data-testid="submit-for-review-button"
                  className="touch-manipulation"
                  style={{ pointerEvents: 'auto' }}
                >
                  <Send className="w-4 h-4 ml-2" />
                  {submitting ? 'שולח...' : 'שלח לבדיקה'}
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Add Finding Modal/Form */}
        {isAddingFinding && isDraftEditable && (
          <Card className="p-6 mb-6 border-2 border-primary bg-white" data-testid="add-finding-form">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900">הוספת ליקוי חדש</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsAddingFinding(false)}
                className="touch-manipulation text-slate-600 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            <div className="space-y-4">
              {/* Room Selection */}
              <div>
                <label 
                  htmlFor="room-select" 
                  className="block mb-2 text-sm font-medium text-slate-800"
                >
                  בחר חדר <span className="text-red-500">*</span>
                </label>
                {(!inspection.rooms || inspection.rooms.length === 0) ? (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                    <p className="text-sm text-amber-800 mb-2">
                      <AlertCircle className="w-4 h-4 inline ml-1" />
                      אין חדרים בבדיקה זו.
                    </p>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setIsAddingFinding(false);
                        setIsAddingRoom(true);
                      }}
                      className="touch-manipulation text-amber-800 border-amber-300 hover:bg-amber-100"
                      style={{ pointerEvents: 'auto' }}
                    >
                      <Plus className="w-4 h-4 ml-1" />
                      הוסף חדר קודם
                    </Button>
                  </div>
                ) : (
                  <select
                    id="room-select"
                    value={selectedRoom || ''}
                    onChange={(e) => setSelectedRoom(e.target.value)}
                    className="w-full h-14 px-4 py-3 text-right text-base bg-white text-slate-900 border-2 border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary"
                    data-testid="room-select"
                    style={{ 
                      WebkitAppearance: 'menulist',
                      appearance: 'menulist',
                      fontSize: '16px',
                      minHeight: '56px',
                      touchAction: 'manipulation',
                      position: 'relative',
                      zIndex: 10
                    }}
                  >
                    <option value="">בחר חדר...</option>
                    {inspection.rooms.map((room) => (
                      <option key={room.id} value={room.id}>
                        {room.name}
                      </option>
                    ))}
                  </select>
                )}
                {inspection.rooms && inspection.rooms.length > 0 && (
                  <p className="mt-1 text-xs text-slate-500">
                    {inspection.rooms.length} חדרים זמינים
                  </p>
                )}
              </div>

              {/* Category Selection */}
              <div>
                <label 
                  htmlFor="category-select" 
                  className="block mb-2 text-sm font-medium text-slate-800"
                >
                  קטגוריה <span className="text-red-500">*</span>
                </label>
                <select
                  id="category-select"
                  value={newFinding.category}
                  onChange={(e) => setNewFinding({ ...newFinding, category: e.target.value })}
                  className="w-full h-14 px-4 py-3 text-right text-base bg-white text-slate-900 border-2 border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary"
                  data-testid="category-select"
                  style={{ 
                    WebkitAppearance: 'menulist',
                    appearance: 'menulist',
                    fontSize: '16px',
                    minHeight: '56px',
                    touchAction: 'manipulation',
                    position: 'relative',
                    zIndex: 10
                  }}
                >
                  <option value="">בחר קטגוריה...</option>
                  {FINDING_CATEGORIES.map((cat) => (
                    <option key={cat.value} value={cat.value}>
                      {cat.label}
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-slate-500">
                  {FINDING_CATEGORIES.length} קטגוריות זמינות
                </p>
              </div>

              {/* Severity Selection */}
              <div>
                <label 
                  htmlFor="severity-select" 
                  className="block mb-2 text-sm font-medium text-slate-800"
                >
                  חומרה
                </label>
                <select
                  id="severity-select"
                  value={newFinding.severity}
                  onChange={(e) => setNewFinding({ ...newFinding, severity: e.target.value })}
                  className="w-full h-14 px-4 py-3 text-right text-base bg-white text-slate-900 border-2 border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary"
                  data-testid="severity-select"
                  style={{ 
                    WebkitAppearance: 'menulist',
                    appearance: 'menulist',
                    fontSize: '16px',
                    minHeight: '56px',
                    touchAction: 'manipulation',
                    position: 'relative',
                    zIndex: 10
                  }}
                >
                  {SEVERITY_OPTIONS.map((sev) => (
                    <option key={sev.value} value={sev.value}>
                      {sev.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Description */}
              <div>
                <label 
                  htmlFor="finding-description" 
                  className="block mb-2 text-sm font-medium text-slate-800"
                >
                  תיאור הליקוי <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="finding-description"
                  value={newFinding.description}
                  onChange={(e) => setNewFinding({ ...newFinding, description: e.target.value })}
                  placeholder="תאר את הליקוי שמצאת..."
                  className="w-full min-h-[100px] px-3 py-2 text-right bg-white text-slate-900 placeholder:text-slate-400 border border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary touch-manipulation resize-y"
                  data-testid="finding-description"
                  style={{ 
                    pointerEvents: 'auto',
                    color: '#1e293b',
                    backgroundColor: '#ffffff'
                  }}
                />
              </div>

              {/* Validation summary */}
              {(!selectedRoom || !newFinding.category || !newFinding.description) && (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <p className="text-sm text-slate-600">
                    <AlertCircle className="w-4 h-4 inline ml-1 text-slate-400" />
                    יש למלא את כל השדות המסומנים ב-<span className="text-red-500">*</span>
                  </p>
                </div>
              )}

              {/* Actions */}
              <div className="flex gap-2 pt-4 border-t border-slate-200">
                <Button
                  onClick={handleAddFinding}
                  disabled={savingDraft || !selectedRoom || !newFinding.category || !newFinding.description}
                  data-testid="confirm-add-finding"
                  className="touch-manipulation"
                  style={{ pointerEvents: 'auto' }}
                >
                  {savingDraft ? <Loader2 className="w-4 h-4 ml-2 animate-spin" /> : <Plus className="w-4 h-4 ml-2" />}
                  {savingDraft ? 'מוסיף...' : 'הוסף ליקוי'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsAddingFinding(false)}
                  className="touch-manipulation text-slate-700"
                  style={{ pointerEvents: 'auto' }}
                >
                  ביטול
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Add Room Form */}
        {isAddingRoom && isDraftEditable && (
          <Card className="p-6 mb-6 border-2 border-green-500 bg-white" data-testid="add-room-form">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-slate-900">הוספת חדר חדש</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setIsAddingRoom(false)}
                className="touch-manipulation text-slate-600 hover:text-slate-900"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            <div className="space-y-4">
              <div>
                <label 
                  htmlFor="room-type-select" 
                  className="block mb-2 text-sm font-medium text-slate-800"
                >
                  סוג החדר <span className="text-red-500">*</span>
                </label>
                {getAvailableRoomTypes().length === 0 ? (
                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                    <p className="text-sm text-green-800">
                      <CheckCircle2 className="w-4 h-4 inline ml-1" />
                      כל סוגי החדרים כבר נוספו לבדיקה זו
                    </p>
                  </div>
                ) : (
                  <select
                    id="room-type-select"
                    value={selectedRoomType}
                    onChange={(e) => setSelectedRoomType(e.target.value)}
                    className="w-full h-14 px-4 py-3 text-right text-base bg-white text-slate-900 border-2 border-slate-300 rounded-lg focus:ring-2 focus:ring-primary/50 focus:border-primary"
                    data-testid="room-type-select"
                    style={{ 
                      WebkitAppearance: 'menulist',
                      appearance: 'menulist',
                      fontSize: '16px',
                      minHeight: '56px',
                      touchAction: 'manipulation',
                      position: 'relative',
                      zIndex: 10
                    }}
                  >
                    <option value="">בחר סוג חדר...</option>
                    {getAvailableRoomTypes().map((room) => (
                      <option key={room.value} value={room.value}>
                        {room.label} (לפחות {room.min_media} תמונות)
                      </option>
                    ))}
                  </select>
                )}
                <p className="mt-1 text-xs text-slate-500">
                  {getAvailableRoomTypes().length} סוגי חדרים זמינים להוספה
                </p>
              </div>

              {/* Actions */}
              <div className="flex gap-2 pt-4 border-t border-slate-200">
                <Button
                  onClick={handleAddRoom}
                  disabled={addingRoom || !selectedRoomType}
                  data-testid="confirm-add-room"
                  className="touch-manipulation bg-green-600 hover:bg-green-700"
                  style={{ pointerEvents: 'auto' }}
                >
                  {addingRoom ? <Loader2 className="w-4 h-4 ml-2 animate-spin" /> : <Plus className="w-4 h-4 ml-2" />}
                  {addingRoom ? 'מוסיף...' : 'הוסף חדר'}
                </Button>
                <Button
                  variant="outline"
                  onClick={() => setIsAddingRoom(false)}
                  className="touch-manipulation text-slate-700"
                  style={{ pointerEvents: 'auto' }}
                >
                  ביטול
                </Button>
              </div>
            </div>
          </Card>
        )}

        {/* Property Info */}
        <Card className="p-6 mb-6">
          <h2 className="text-lg font-semibold text-slate-900 mb-4">פרטי הנכס</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
            <div>
              <p className="text-slate-500">כתובת</p>
              <p className="font-medium text-slate-900">{inspection.property?.address}</p>
            </div>
            <div>
              <p className="text-slate-500">דירה</p>
              <p className="font-medium text-slate-900">{inspection.property?.apt_number}</p>
            </div>
            <div>
              <p className="text-slate-500">תאריך מסירה</p>
              <p className="font-medium text-slate-900">
                {new Date(inspection.handover_date).toLocaleDateString('he-IL')}
              </p>
            </div>
            <div>
              <p className="text-slate-500">תאריך יצירה</p>
              <p className="font-medium text-slate-900">
                {new Date(inspection.created_at).toLocaleDateString('he-IL')}
              </p>
            </div>
          </div>
        </Card>

        {/* Rooms and Findings */}
        <div className="space-y-6">
          {inspection.rooms?.map((room) => (
            <Card key={room.id} className="p-6" data-testid={`room-${room.id}`}>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold text-slate-900">{room.name}</h3>
                
                {/* Add media button for draft */}
                {isDraftEditable && (
                  <div>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      id={`media-upload-${room.id}`}
                      onChange={(e) => handleMediaUpload(room.id, e.target.files)}
                    />
                    <label htmlFor={`media-upload-${room.id}`}>
                      <Button
                        variant="outline"
                        size="sm"
                        asChild
                        className="touch-manipulation cursor-pointer"
                        data-testid={`add-media-${room.id}`}
                      >
                        <span style={{ pointerEvents: 'auto' }}>
                          <Camera className="w-4 h-4 ml-2" />
                          הוסף תמונות
                        </span>
                      </Button>
                    </label>
                  </div>
                )}
              </div>

              {/* Media */}
              {room.media?.length > 0 && (
                <div className="mb-6">
                  <p className="text-sm font-medium text-slate-700 mb-3">תמונות ({room.media.length})</p>
                  <div className="grid grid-cols-3 md:grid-cols-5 gap-3">
                    {room.media.map((media) => (
                      <div key={media.id} className="aspect-square bg-slate-100 rounded-lg overflow-hidden">
                        <img
                          src={media.thumbnail_url || media.url}
                          alt="Room media"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Uploading indicator */}
              {uploadingMedia && (
                <div className="flex items-center gap-2 text-primary mb-4">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span className="text-sm">מעלה תמונות...</span>
                </div>
              )}

              {/* Findings */}
              {room.findings?.length > 0 && (
                <div className="space-y-4">
                  <p className="text-sm font-medium text-slate-700">ממצאים ({room.findings.length})</p>

                  {room.findings.map((finding) => (
                    <div
                      key={finding.id}
                      data-testid={`finding-${finding.id}`}
                      className="p-4 bg-slate-50 rounded-lg border border-slate-200"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2 flex-wrap">
                            <span className="text-sm font-medium text-slate-900">
                              {FINDING_CATEGORIES.find(c => c.value === finding.category)?.label || finding.category}
                            </span>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              finding.severity === 'high'
                                ? 'bg-red-100 text-red-700'
                                : finding.severity === 'medium'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-yellow-100 text-yellow-700'
                            }`}>
                              {getSeverityText(finding.severity)}
                            </span>
                            {finding.confidence && (
                              <span className="text-xs text-slate-500">
                                ביטחון: {getConfidenceText(finding.confidence)}
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-slate-700">{finding.description}</p>
                        </div>

                        <div className="flex items-center gap-2">
                          {finding.ai_generated && (
                            <span className="text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded">
                              AI
                            </span>
                          )}
                          
                          {/* Delete button for draft */}
                          {isDraftEditable && !finding.ai_generated && (
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteFinding(finding.id)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-50 touch-manipulation"
                              data-testid={`delete-finding-${finding.id}`}
                              style={{ pointerEvents: 'auto' }}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Reviewer Actions */}
                      {canReview && finding.status === 'pending_review' && (
                        <div className="mt-4 pt-4 border-t border-slate-200">
                          <Textarea
                            placeholder="הערות (אופציונלי)"
                            className="mb-3 text-right touch-manipulation"
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                            style={{ pointerEvents: 'auto' }}
                          />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleApproveFinding(finding.id)}
                              data-testid={`approve-finding-${finding.id}`}
                              className="touch-manipulation"
                              style={{ pointerEvents: 'auto' }}
                            >
                              <CheckCircle2 className="w-4 h-4 ml-1" />
                              אשר
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleRejectFinding(finding.id)}
                              data-testid={`reject-finding-${finding.id}`}
                              className="touch-manipulation"
                              style={{ pointerEvents: 'auto' }}
                            >
                              <XCircle className="w-4 h-4 ml-1" />
                              דחה
                            </Button>
                          </div>
                        </div>
                      )}

                      {finding.status === 'approved' && (
                        <div className="mt-3 flex items-center gap-2 text-sm text-green-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>אושר</span>
                        </div>
                      )}

                      {finding.status === 'rejected' && (
                        <div className="mt-3 flex items-center gap-2 text-sm text-red-700">
                          <XCircle className="w-4 h-4" />
                          <span>נדחה</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {(!room.findings || room.findings.length === 0) && (
                <div className="text-center py-6 text-slate-500">
                  <p>לא נמצאו ממצאים</p>
                  {isDraftEditable && (
                    <Button
                      variant="link"
                      onClick={() => {
                        setSelectedRoom(room.id);
                        setIsAddingFinding(true);
                      }}
                      className="mt-2 touch-manipulation"
                      data-testid={`add-finding-to-${room.id}`}
                      style={{ pointerEvents: 'auto' }}
                    >
                      <Plus className="w-4 h-4 ml-1" />
                      הוסף ליקוי לחדר זה
                    </Button>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>

        {/* Reviewer Bulk Actions */}
        {canReview && inspection.status === 'in_review' && (
          <Card className="p-6 mt-6">
            <h3 className="text-lg font-semibold text-slate-900 mb-4">פעולות בודק</h3>
            <div className="flex gap-3">
              <Button 
                onClick={handleApproveAll} 
                data-testid="approve-all-button"
                className="touch-manipulation"
                style={{ pointerEvents: 'auto' }}
              >
                אשר את כל הממצאים
              </Button>
            </div>
          </Card>
        )}

        {/* Empty rooms message */}
        {(!inspection.rooms || inspection.rooms.length === 0) && (
          <Card className="p-12 text-center">
            <p className="text-slate-500 mb-4">לא נמצאו חדרים בבדיקה זו</p>
            {isDraftEditable && (
              <Button
                onClick={() => navigate('/inspection/new')}
                className="touch-manipulation"
                style={{ pointerEvents: 'auto' }}
              >
                התחל בדיקה חדשה
              </Button>
            )}
          </Card>
        )}
      </main>

      {/* Mobile Fixed Bottom Actions for Draft */}
      {isDraftEditable && (
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-4 z-20" style={{ pointerEvents: 'auto' }}>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="flex-1 touch-manipulation"
              onClick={() => setIsAddingFinding(true)}
              data-testid="mobile-add-finding"
              style={{ pointerEvents: 'auto' }}
            >
              <Plus className="w-4 h-4 ml-1" />
              ליקוי
            </Button>
            <Button
              variant="outline"
              className="flex-1 touch-manipulation"
              onClick={handleSaveDraft}
              disabled={savingDraft}
              data-testid="mobile-save-draft"
              style={{ pointerEvents: 'auto' }}
            >
              <Save className="w-4 h-4 ml-1" />
              שמור
            </Button>
            <Button
              className="flex-1 touch-manipulation"
              onClick={handleSubmitForReview}
              disabled={submitting}
              data-testid="mobile-submit"
              style={{ pointerEvents: 'auto' }}
            >
              <Send className="w-4 h-4 ml-1" />
              שלח
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default InspectionDetail;
