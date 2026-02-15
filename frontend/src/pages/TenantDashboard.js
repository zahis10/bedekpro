import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { inspectionService } from '../services/api';
import { toast } from 'sonner';
import { Plus, FileText, LogOut, Home, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

const TenantDashboard = () => {
  const [inspections, setInspections] = useState([]);
  const [loading, setLoading] = useState(true);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    loadInspections();
  }, []);

  const loadInspections = async () => {
    try {
      const data = await inspectionService.list();
      setInspections(data);
    } catch (error) {
      toast.error('שגיאה בטעינת הבדיקות');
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

  const getStatusIcon = (status) => {
    const iconMap = {
      draft: <Clock className="w-4 h-4" />,
      submitted: <FileText className="w-4 h-4" />,
      in_review: <AlertCircle className="w-4 h-4" />,
      needs_more_media: <AlertCircle className="w-4 h-4" />,
      approved: <CheckCircle2 className="w-4 h-4" />,
      reported: <CheckCircle2 className="w-4 h-4" />
    };
    return iconMap[status] || null;
  };

  return (
    <div className="min-h-screen bg-slate-50">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
                <Home className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
                  BedekPro
                </h1>
                <p className="text-sm text-slate-500">שלום, {user?.name}</p>
              </div>
            </div>
            <Button
              variant="ghost"
              onClick={logout}
              data-testid="logout-button"
            >
              <LogOut className="w-4 h-4 ml-2" />
              התנתק
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-3xl font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
              הבדיקות שלי
            </h2>
            <Button
              onClick={() => navigate('/inspection/new')}
              data-testid="new-inspection-button"
              className="h-11 px-6"
            >
              <Plus className="w-5 h-5 ml-2" />
              בדיקה חדשה
            </Button>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
            </div>
          ) : inspections.length === 0 ? (
            <Card className="p-12 text-center">
              <div
                className="w-24 h-24 mx-auto mb-4 bg-slate-100 rounded-full flex items-center justify-center"
              >
                <FileText className="w-12 h-12 text-slate-400" />
              </div>
              <h3 className="text-xl font-semibold text-slate-900 mb-2">אין בדיקות עדיין</h3>
              <p className="text-slate-600 mb-6">התחל בבדיקת הדירה הראשונה שלך</p>
              <Button onClick={() => navigate('/inspection/new')} data-testid="start-first-inspection">
                <Plus className="w-5 h-5 ml-2" />
                התחל בדיקה
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {inspections.map((inspection) => (
                <Card
                  key={inspection.id}
                  data-testid={`inspection-card-${inspection.id}`}
                  className="p-6 hover:shadow-lg transition-shadow cursor-pointer"
                  onClick={() => navigate(`/inspection/${inspection.id}`)}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className={`status-badge status-${inspection.status} flex items-center gap-1`}>
                      {getStatusIcon(inspection.status)}
                      <span>{getStatusText(inspection.status)}</span>
                    </div>
                  </div>

                  <h3 className="text-lg font-semibold text-slate-900 mb-2">
                    {inspection.property?.address}
                  </h3>
                  <p className="text-sm text-slate-600 mb-1">
                    דירה {inspection.property?.apt_number}
                  </p>
                  <p className="text-sm text-slate-500">
                    תאריך מסירה: {new Date(inspection.handover_date).toLocaleDateString('he-IL')}
                  </p>

                  <div className="mt-4 pt-4 border-t border-slate-200">
                    <p className="text-xs text-slate-500">
                      נוצר ב-{new Date(inspection.created_at).toLocaleDateString('he-IL')}
                    </p>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-4 py-3 z-10">
        <div className="flex items-center justify-around">
          <button className="flex flex-col items-center gap-1 text-primary">
            <Home className="w-5 h-5" />
            <span className="text-xs font-medium">בית</span>
          </button>
          <button
            onClick={() => navigate('/inspection/new')}
            className="flex flex-col items-center gap-1 text-slate-600"
          >
            <Plus className="w-5 h-5" />
            <span className="text-xs font-medium">חדש</span>
          </button>
        </div>
      </nav>
    </div>
  );
};

export default TenantDashboard;
