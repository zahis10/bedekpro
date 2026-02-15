import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { propertyService, inspectionService, roomService, mediaService } from '../services/api';
import { toast } from 'sonner';
import { ArrowRight, ArrowLeft, Check, Upload, X } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card } from '../components/ui/card';

const ROOM_TYPES = [
  { value: 'living_room', label: 'סלון', min_media: 4 },
  { value: 'kitchen', label: 'מטבח', min_media: 4 },
  { value: 'bedroom', label: 'חדר שינה', min_media: 3 },
  { value: 'bathroom', label: 'חדר אמבטיה', min_media: 3 },
  { value: 'balcony', label: 'מרפסת', min_media: 2 },
  { value: 'entrance', label: 'כניסה', min_media: 2 },
  { value: 'storage', label: 'מחסן', min_media: 2 }
];

const InspectionWizard = () => {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // Step 1: Property details
  const [propertyData, setPropertyData] = useState({
    address: '',
    apt_number: '',
    handover_date: ''
  });

  // Step 2: Room selection
  const [selectedRooms, setSelectedRooms] = useState([]);

  // Step 3: Media upload
  const [roomMedia, setRoomMedia] = useState({});
  const [uploadingRoom, setUploadingRoom] = useState(null);

  // Created IDs
  const [propertyId, setPropertyId] = useState(null);
  const [inspectionId, setInspectionId] = useState(null);
  const [createdRooms, setCreatedRooms] = useState([]);

  const handleNext = async () => {
    if (step === 1) {
      // Create property and inspection
      if (!propertyData.address || !propertyData.apt_number || !propertyData.handover_date) {
        toast.error('נא למלא את כל השדות');
        return;
      }

      setLoading(true);
      try {
        const property = await propertyService.create({
          address: propertyData.address,
          apt_number: propertyData.apt_number
        });
        setPropertyId(property.id);

        const inspection = await inspectionService.create({
          property_id: property.id,
          handover_date: propertyData.handover_date
        });
        setInspectionId(inspection.id);

        toast.success('נתוני הנכס נשמרו');
        setStep(2);
      } catch (error) {
        toast.error('שגיאה ביצירת הבדיקה');
      } finally {
        setLoading(false);
      }
    } else if (step === 2) {
      // Create rooms
      if (selectedRooms.length === 0) {
        toast.error('יש לבחור לפחות חדר אחד');
        return;
      }

      setLoading(true);
      try {
        const rooms = [];
        for (const roomType of selectedRooms) {
          const roomData = ROOM_TYPES.find((r) => r.value === roomType);
          const room = await roomService.create({
            inspection_id: inspectionId,
            room_type: roomType,
            name: roomData.label,
            min_media_count: roomData.min_media
          });
          rooms.push({ ...room, ...roomData });
        }
        setCreatedRooms(rooms);
        
        // Initialize media state
        const mediaState = {};
        rooms.forEach(room => {
          mediaState[room.id] = { files: [], uploaded: [] };
        });
        setRoomMedia(mediaState);

        toast.success('חדרים נוצרו בהצלחה');
        setStep(3);
      } catch (error) {
        toast.error('שגיאה ביצירת החדרים');
      } finally {
        setLoading(false);
      }
    } else if (step === 3) {
      // Submit inspection
      await handleSubmit();
    }
  };

  const handleBack = () => {
    if (step > 1) setStep(step - 1);
  };

  const toggleRoom = (roomType) => {
    if (selectedRooms.includes(roomType)) {
      setSelectedRooms(selectedRooms.filter((r) => r !== roomType));
    } else {
      setSelectedRooms([...selectedRooms, roomType]);
    }
  };

  const handleFileSelect = (roomId, files) => {
    const fileArray = Array.from(files);
    setRoomMedia({
      ...roomMedia,
      [roomId]: {
        ...roomMedia[roomId],
        files: [...roomMedia[roomId].files, ...fileArray]
      }
    });
  };

  const removeFile = (roomId, index) => {
    const newFiles = roomMedia[roomId].files.filter((_, i) => i !== index);
    setRoomMedia({
      ...roomMedia,
      [roomId]: { ...roomMedia[roomId], files: newFiles }
    });
  };

  const uploadMediaForRoom = async (roomId) => {
    const files = roomMedia[roomId].files;
    if (files.length === 0) return;

    setUploadingRoom(roomId);
    try {
      const uploaded = [];
      for (const file of files) {
        const result = await mediaService.upload(roomId, file);
        uploaded.push(result);
      }

      setRoomMedia({
        ...roomMedia,
        [roomId]: {
          files: [],
          uploaded: [...roomMedia[roomId].uploaded, ...uploaded]
        }
      });

      toast.success('הקבצים הועלו בהצלחה');
    } catch (error) {
      toast.error('שגיאה בהעלאת הקבצים');
    } finally {
      setUploadingRoom(null);
    }
  };

  const handleSubmit = async () => {
    // Check minimum media for each room
    const room = createdRooms.find(r => {
      const uploadedCount = roomMedia[r.id]?.uploaded.length || 0;
      return uploadedCount < r.min_media;
    });

    if (room) {
      toast.error(`נדרש לפחות ${room.min_media} תמונות עבור ${room.name}`);
      return;
    }

    setLoading(true);
    try {
      // Update inspection status to submitted
      await inspectionService.update(inspectionId, { status: 'submitted' });
      
      // Trigger AI analysis
      await inspectionService.analyze(inspectionId);

      toast.success('הבדיקה נשלחה בהצלחה! הניתוח החכם מתבצע כעת');
      navigate(`/inspection/${inspectionId}`);
    } catch (error) {
      toast.error('שגיאה בשליחת הבדיקה');
    } finally {
      setLoading(false);
    }
  };

  const canProceed = () => {
    if (step === 1) {
      return propertyData.address && propertyData.apt_number && propertyData.handover_date;
    } else if (step === 2) {
      return selectedRooms.length > 0;
    } else if (step === 3) {
      return createdRooms.every(room => {
        const uploadedCount = roomMedia[room.id]?.uploaded.length || 0;
        return uploadedCount >= room.min_media;
      });
    }
    return false;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-4xl mx-auto px-4 py-4">
          <div className="flex items-center gap-4">
            <Button variant="ghost" onClick={() => navigate('/tenant')} data-testid="back-to-dashboard">
              <ArrowRight className="w-5 h-5" />
            </Button>
            <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
              בדיקה חדשה
            </h1>
          </div>
        </div>
      </header>

      {/* Progress */}
      <div className="max-w-4xl mx-auto px-4 py-6">
        <div className="flex items-center justify-between mb-8">
          {[1, 2, 3].map((s) => (
            <div key={s} className="flex items-center flex-1">
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center font-medium ${
                  step >= s
                    ? 'bg-primary text-white'
                    : 'bg-slate-200 text-slate-500'
                }`}
              >
                {step > s ? <Check className="w-5 h-5" /> : s}
              </div>
              {s < 3 && (
                <div className={`flex-1 h-1 mx-2 ${step > s ? 'bg-primary' : 'bg-slate-200'}`} />
              )}
            </div>
          ))}
        </div>

        {/* Step 1: Property Details */}
        {step === 1 && (
          <Card className="p-8" data-testid="step-property">
            <h2 className="text-2xl font-bold text-slate-900 mb-6" style={{ fontFamily: 'Rubik, sans-serif' }}>
              פרטי הנכס
            </h2>

            <div className="space-y-6">
              <div>
                <Label htmlFor="address" className="text-right block mb-2">כתובת מלאה</Label>
                <Input
                  id="address"
                  data-testid="address-input"
                  className="text-right"
                  placeholder="רחוב, מספר, עיר"
                  value={propertyData.address}
                  onChange={(e) => setPropertyData({ ...propertyData, address: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="apt_number" className="text-right block mb-2">מספר דירה</Label>
                <Input
                  id="apt_number"
                  data-testid="apt-number-input"
                  className="text-right"
                  placeholder="12"
                  value={propertyData.apt_number}
                  onChange={(e) => setPropertyData({ ...propertyData, apt_number: e.target.value })}
                />
              </div>

              <div>
                <Label htmlFor="handover_date" className="text-right block mb-2">תאריך מסירה</Label>
                <Input
                  id="handover_date"
                  type="date"
                  data-testid="handover-date-input"
                  className="text-right"
                  value={propertyData.handover_date}
                  onChange={(e) => setPropertyData({ ...propertyData, handover_date: e.target.value })}
                />
              </div>
            </div>
          </Card>
        )}

        {/* Step 2: Room Selection */}
        {step === 2 && (
          <Card className="p-8" data-testid="step-rooms">
            <h2 className="text-2xl font-bold text-slate-900 mb-2" style={{ fontFamily: 'Rubik, sans-serif' }}>
              בחירת חדרים
            </h2>
            <p className="text-slate-600 mb-6">בחר את החדרים שברצונך לתעד</p>

            <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
              {ROOM_TYPES.map((room) => (
                <button
                  key={room.value}
                  data-testid={`room-type-${room.value}`}
                  className={`p-4 rounded-xl border-2 text-center transition-all ${
                    selectedRooms.includes(room.value)
                      ? 'border-primary bg-blue-50'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                  onClick={() => toggleRoom(room.value)}
                >
                  <div className="font-medium text-slate-900">{room.label}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    לפחות {room.min_media} תמונות
                  </div>
                </button>
              ))}
            </div>
          </Card>
        )}

        {/* Step 3: Media Upload */}
        {step === 3 && (
          <div className="space-y-6" data-testid="step-media">
            <Card className="p-6">
              <h2 className="text-2xl font-bold text-slate-900 mb-2" style={{ fontFamily: 'Rubik, sans-serif' }}>
                העלאת תמונות
              </h2>
              <p className="text-slate-600">העלה תמונות ברורות עבור כל חדר</p>
            </Card>

            {createdRooms.map((room) => (
              <Card key={room.id} className="p-6" data-testid={`room-upload-${room.id}`}>
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">{room.name}</h3>
                    <p className="text-sm text-slate-600">
                      נדרש: {room.min_media} תמונות | הועלו: {roomMedia[room.id]?.uploaded.length || 0}
                    </p>
                  </div>
                </div>

                {/* File input */}
                <div className="mb-4">
                  <label
                    htmlFor={`file-${room.id}`}
                    className="flex items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 rounded-xl cursor-pointer hover:border-primary hover:bg-blue-50 transition-colors"
                  >
                    <div className="text-center">
                      <Upload className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                      <p className="text-sm text-slate-600">לחץ להעלאת תמונות</p>
                    </div>
                    <input
                      id={`file-${room.id}`}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => handleFileSelect(room.id, e.target.files)}
                    />
                  </label>
                </div>

                {/* Selected files */}
                {roomMedia[room.id]?.files.length > 0 && (
                  <div className="mb-4">
                    <div className="flex flex-wrap gap-2 mb-3">
                      {roomMedia[room.id].files.map((file, index) => (
                        <div key={index} className="relative">
                          <div className="w-20 h-20 bg-slate-100 rounded-lg flex items-center justify-center">
                            <span className="text-xs text-slate-600">{file.name.slice(0, 10)}</span>
                          </div>
                          <button
                            onClick={() => removeFile(room.id, index)}
                            className="absolute -top-2 -left-2 w-6 h-6 bg-red-500 rounded-full flex items-center justify-center text-white"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <Button
                      onClick={() => uploadMediaForRoom(room.id)}
                      disabled={uploadingRoom === room.id}
                      data-testid={`upload-btn-${room.id}`}
                    >
                      {uploadingRoom === room.id ? 'מעלה...' : 'העלה תמונות'}
                    </Button>
                  </div>
                )}

                {/* Uploaded files */}
                {roomMedia[room.id]?.uploaded.length > 0 && (
                  <div className="pt-4 border-t border-slate-200">
                    <p className="text-sm font-medium text-green-700 mb-2">
                      ✓ {roomMedia[room.id].uploaded.length} תמונות הועלו בהצלחה
                    </p>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}

        {/* Navigation */}
        <div className="flex items-center justify-between mt-8">
          <Button
            variant="outline"
            onClick={handleBack}
            disabled={step === 1 || loading}
            data-testid="back-button"
          >
            <ArrowRight className="w-4 h-4 ml-2" />
            חזור
          </Button>

          <Button
            onClick={handleNext}
            disabled={!canProceed() || loading}
            data-testid="next-button"
          >
            {loading ? 'מעבד...' : step === 3 ? 'שלח לבדיקה' : 'המשך'}
            <ArrowLeft className="w-4 h-4 mr-2" />
          </Button>
        </div>
      </div>
    </div>
  );
};

export default InspectionWizard;
