import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { inspectionService, findingService, reviewService, reportService } from '../services/api';
import { toast } from 'sonner';
import {
  ArrowRight,
  FileText,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Download,
  Edit
} from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { Textarea } from '../components/ui/textarea';

const InspectionDetail = () => {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [inspection, setInspection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingFinding, setEditingFinding] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    loadInspection();
  }, [id]);

  const loadInspection = async () => {
    try {
      const data = await inspectionService.get(id);
      setInspection(data);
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

  if (loading) {
    return (
      <div className=\"min-h-screen flex items-center justify-center bg-slate-50\">
        <div className=\"animate-spin rounded-full h-12 w-12 border-b-2 border-primary\"></div>
      </div>
    );
  }

  if (!inspection) {
    return (
      <div className=\"min-h-screen flex items-center justify-center bg-slate-50\">
        <p className=\"text-slate-600\">בדיקה לא נמצאה</p>
      </div>
    );
  }

  const isReviewer = user?.role === 'reviewer' || user?.role === 'admin';
  const canReview = isReviewer && ['submitted', 'in_review'].includes(inspection.status);

  return (
    <div className=\"min-h-screen bg-slate-50\">
      {/* Header */}
      <header className=\"bg-white border-b border-slate-200 sticky top-0 z-10\">
        <div className=\"max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4\">
          <div className=\"flex items-center justify-between\">
            <div className=\"flex items-center gap-4\">
              <Button
                variant=\"ghost\"
                onClick={() => navigate(user?.role === 'tenant' ? '/tenant' : '/reviewer')}
                data-testid=\"back-button\"
              >
                <ArrowRight className=\"w-5 h-5\" />
              </Button>
              <div>
                <h1 className=\"text-xl font-bold text-slate-900\" style={{ fontFamily: 'Rubik, sans-serif' }}>
                  {inspection.property?.address}
                </h1>
                <p className=\"text-sm text-slate-500\">דירה {inspection.property?.apt_number}</p>
              </div>
            </div>

            <div className=\"flex items-center gap-3\">
              <span className={`status-badge status-${inspection.status}`}>
                {getStatusText(inspection.status)}
              </span>

              {inspection.status === 'submitted' && isReviewer && (
                <Button onClick={handleStartReview} data-testid=\"start-review-button\">
                  התחל ביקורת
                </Button>
              )}

              {inspection.status === 'approved' && isReviewer && (
                <Button onClick={handleGenerateReport} disabled={generating} data-testid=\"generate-report-button\">
                  <Download className=\"w-4 h-4 ml-2\" />
                  {generating ? 'יוצר דוח...' : 'צור דוח'}
                </Button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className=\"max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8\">
        {/* Property Info */}
        <Card className=\"p-6 mb-6\">
          <h2 className=\"text-lg font-semibold text-slate-900 mb-4\">פרטי הנכס</h2>
          <div className=\"grid grid-cols-2 md:grid-cols-4 gap-4 text-sm\">
            <div>
              <p className=\"text-slate-500\">כתובת</p>
              <p className=\"font-medium text-slate-900\">{inspection.property?.address}</p>
            </div>
            <div>
              <p className=\"text-slate-500\">דירה</p>
              <p className=\"font-medium text-slate-900\">{inspection.property?.apt_number}</p>
            </div>
            <div>
              <p className=\"text-slate-500\">תאריך מסירה</p>
              <p className=\"font-medium text-slate-900\">
                {new Date(inspection.handover_date).toLocaleDateString('he-IL')}
              </p>
            </div>
            <div>
              <p className=\"text-slate-500\">תאריך יצירה</p>
              <p className=\"font-medium text-slate-900\">
                {new Date(inspection.created_at).toLocaleDateString('he-IL')}
              </p>
            </div>
          </div>
        </Card>

        {/* Rooms and Findings */}
        <div className=\"space-y-6\">
          {inspection.rooms?.map((room) => (
            <Card key={room.id} className=\"p-6\" data-testid={`room-${room.id}`}>
              <h3 className=\"text-xl font-semibold text-slate-900 mb-4\">{room.name}</h3>

              {/* Media */}
              {room.media?.length > 0 && (
                <div className=\"mb-6\">
                  <p className=\"text-sm font-medium text-slate-700 mb-3\">תמונות ({room.media.length})</p>
                  <div className=\"grid grid-cols-3 md:grid-cols-5 gap-3\">
                    {room.media.map((media) => (
                      <div key={media.id} className=\"aspect-square bg-slate-100 rounded-lg overflow-hidden\">
                        <img
                          src={media.thumbnail_url}
                          alt=\"Room media\"
                          className=\"w-full h-full object-cover\"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Findings */}
              {room.findings?.length > 0 && (
                <div className=\"space-y-4\">
                  <p className=\"text-sm font-medium text-slate-700\">ממצאים ({room.findings.length})</p>

                  {room.findings.map((finding) => (
                    <div
                      key={finding.id}
                      data-testid={`finding-${finding.id}`}
                      className=\"p-4 bg-slate-50 rounded-lg border border-slate-200\"
                    >
                      <div className=\"flex items-start justify-between mb-3\">
                        <div className=\"flex-1\">
                          <div className=\"flex items-center gap-2 mb-2\">
                            <span className=\"text-sm font-medium text-slate-900\">{finding.category}</span>
                            <span className={`px-2 py-1 rounded text-xs font-medium ${
                              finding.severity === 'high'
                                ? 'bg-red-100 text-red-700'
                                : finding.severity === 'medium'
                                ? 'bg-orange-100 text-orange-700'
                                : 'bg-yellow-100 text-yellow-700'
                            }`}>
                              {getSeverityText(finding.severity)}
                            </span>
                            <span className=\"text-xs text-slate-500\">
                              ביטחון: {getConfidenceText(finding.confidence)}
                            </span>
                          </div>
                          <p className=\"text-sm text-slate-700\">{finding.description}</p>
                        </div>

                        {finding.ai_generated && (
                          <span className=\"text-xs bg-purple-100 text-purple-700 px-2 py-1 rounded\">
                            AI
                          </span>
                        )}
                      </div>

                      {/* Reviewer Actions */}
                      {canReview && finding.status === 'pending_review' && (
                        <div className=\"mt-4 pt-4 border-t border-slate-200\">
                          <Textarea
                            placeholder=\"הערות (אופציונלי)\"
                            className=\"mb-3 text-right\"
                            value={reviewComment}
                            onChange={(e) => setReviewComment(e.target.value)}
                          />
                          <div className=\"flex gap-2\">
                            <Button
                              size=\"sm\"
                              variant=\"outline\"
                              onClick={() => handleApproveFinding(finding.id)}
                              data-testid={`approve-finding-${finding.id}`}
                            >
                              <CheckCircle2 className=\"w-4 h-4 ml-1\" />
                              אשר
                            </Button>
                            <Button
                              size=\"sm\"
                              variant=\"outline\"
                              onClick={() => handleRejectFinding(finding.id)}
                              data-testid={`reject-finding-${finding.id}`}
                            >
                              <XCircle className=\"w-4 h-4 ml-1\" />
                              דחה
                            </Button>
                          </div>
                        </div>
                      )}

                      {finding.status === 'approved' && (
                        <div className=\"mt-3 flex items-center gap-2 text-sm text-green-700\">
                          <CheckCircle2 className=\"w-4 h-4\" />
                          <span>אושר</span>
                        </div>
                      )}

                      {finding.status === 'rejected' && (
                        <div className=\"mt-3 flex items-center gap-2 text-sm text-red-700\">
                          <XCircle className=\"w-4 h-4\" />
                          <span>נדחה</span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {(!room.findings || room.findings.length === 0) && (
                <p className=\"text-sm text-slate-500\">לא נמצאו ממצאים</p>
              )}
            </Card>
          ))}
        </div>

        {/* Reviewer Bulk Actions */}
        {canReview && inspection.status === 'in_review' && (
          <Card className=\"p-6 mt-6\">
            <h3 className=\"text-lg font-semibold text-slate-900 mb-4\">פעולות בודק</h3>
            <div className=\"flex gap-3\">
              <Button onClick={handleApproveAll} data-testid=\"approve-all-button\">
                אשר את כל הממצאים
              </Button>
            </div>
          </Card>
        )}
      </main>
    </div>
  );
};

export default InspectionDetail;
