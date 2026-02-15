import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { inspectionService } from '../services/api';
import { toast } from 'sonner';
import { FileText, LogOut, Filter, Search } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Input } from '../components/ui/input';

const ReviewerDashboard = () => {
  const [inspections, setInspections] = useState([]);
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    loadInspections();
  }, [filter]);

  const loadInspections = async () => {
    try {
      const statusFilter = filter === 'all' ? null : filter;
      const data = await inspectionService.list(statusFilter);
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

  const filteredInspections = inspections.filter((inspection) =>
    searchTerm
      ? inspection.property?.address.toLowerCase().includes(searchTerm.toLowerCase())
      : true
  );

  const getStatusCounts = () => {
    return {
      all: inspections.length,
      submitted: inspections.filter((i) => i.status === 'submitted').length,
      in_review: inspections.filter((i) => i.status === 'in_review').length,
      needs_more_media: inspections.filter((i) => i.status === 'needs_more_media').length,
      approved: inspections.filter((i) => i.status === 'approved').length
    };
  };

  const statusCounts = getStatusCounts();

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Right Sidebar */}
      <aside className="hidden md:flex w-64 bg-white border-l border-slate-200 flex-col">
        <div className="p-6 border-b border-slate-200">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 bg-primary rounded-lg flex items-center justify-center">
              <FileText className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
                BedekPro
              </h1>
              <p className="text-xs text-slate-500">פאנל בודק</p>
            </div>
          </div>

          <div className="space-y-1">
            <button
              data-testid="filter-all"
              onClick={() => setFilter('all')}
              className={`w-full text-right px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === 'all'
                  ? 'bg-slate-100 text-slate-900'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center justify-between">
                <span>הכל</span>
                <span className="text-xs bg-slate-200 px-2 py-1 rounded-full">{statusCounts.all}</span>
              </span>
            </button>

            <button
              data-testid="filter-submitted"
              onClick={() => setFilter('submitted')}
              className={`w-full text-right px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === 'submitted'
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center justify-between">
                <span>הוגש</span>
                {statusCounts.submitted > 0 && (
                  <span className="text-xs bg-blue-100 text-blue-700 px-2 py-1 rounded-full">
                    {statusCounts.submitted}
                  </span>
                )}
              </span>
            </button>

            <button
              data-testid="filter-in-review"
              onClick={() => setFilter('in_review')}
              className={`w-full text-right px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === 'in_review'
                  ? 'bg-orange-50 text-orange-700'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center justify-between">
                <span>בבדיקה</span>
                {statusCounts.in_review > 0 && (
                  <span className="text-xs bg-orange-100 text-orange-700 px-2 py-1 rounded-full">
                    {statusCounts.in_review}
                  </span>
                )}
              </span>
            </button>

            <button
              data-testid="filter-approved"
              onClick={() => setFilter('approved')}
              className={`w-full text-right px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                filter === 'approved'
                  ? 'bg-green-50 text-green-700'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center justify-between">
                <span>אושר</span>
                {statusCounts.approved > 0 && (
                  <span className="text-xs bg-green-100 text-green-700 px-2 py-1 rounded-full">
                    {statusCounts.approved}
                  </span>
                )}
              </span>
            </button>
          </div>
        </div>

        <div className="flex-1" />

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 bg-slate-100 rounded-full flex items-center justify-center">
              <span className="text-sm font-medium text-slate-700">{user?.name?.charAt(0)}</span>
            </div>
            <div className="flex-1">
              <p className="text-sm font-medium text-slate-900">{user?.name}</p>
              <p className="text-xs text-slate-500">{user?.role === 'admin' ? 'מנהל' : 'בודק'}</p>
            </div>
          </div>
          <Button variant="ghost" onClick={logout} className="w-full" data-testid="logout-button">
            <LogOut className="w-4 h-4 ml-2" />
            התנתק
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1">
        <div className="sticky top-0 bg-white border-b border-slate-200 z-10">
          <div className="px-8 py-6">
            <h2 className="text-3xl font-bold text-slate-900 mb-4" style={{ fontFamily: 'Rubik, sans-serif' }}>
              תור בדיקות
            </h2>
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400" />
              <Input
                type="text"
                data-testid="search-input"
                placeholder="חיפוש לפי כתובת..."
                className="pr-10 text-right"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div className="px-8 py-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
            </div>
          ) : filteredInspections.length === 0 ? (
            <Card className="p-12 text-center">
              <FileText className="w-16 h-16 mx-auto text-slate-300 mb-4" />
              <h3 className="text-xl font-semibold text-slate-900 mb-2">אין בדיקות להצגה</h3>
              <p className="text-slate-600">נסה לשנות את הפילטרים או החיפוש</p>
            </Card>
          ) : (
            <div className="space-y-4">
              {filteredInspections.map((inspection) => (
                <Card
                  key={inspection.id}
                  data-testid={`inspection-item-${inspection.id}`}
                  className="p-6 hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => navigate(`/inspection/${inspection.id}`)}
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <h3 className="text-lg font-semibold text-slate-900">
                          {inspection.property?.address}
                        </h3>
                        <span className={`status-badge status-${inspection.status}`}>
                          {getStatusText(inspection.status)}
                        </span>
                      </div>

                      <div className="flex items-center gap-4 text-sm text-slate-600">
                        <span>דירה {inspection.property?.apt_number}</span>
                        <span>•</span>
                        <span>תאריך מסירה: {new Date(inspection.handover_date).toLocaleDateString('he-IL')}</span>
                        <span>•</span>
                        <span>נוצר ב-{new Date(inspection.created_at).toLocaleDateString('he-IL')}</span>
                      </div>
                    </div>

                    <Button variant="outline" size="sm" data-testid="review-button">
                      בדוק
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default ReviewerDashboard;