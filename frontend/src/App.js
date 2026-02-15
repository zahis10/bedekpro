import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Toaster } from './components/ui/sonner';
import './App.css';
import './index.css';

// Pages
import LoginPage from './pages/LoginPage';
import TenantDashboard from './pages/TenantDashboard';
import ReviewerDashboard from './pages/ReviewerDashboard';
import AdminDashboard from './pages/AdminDashboard';
import InspectionWizard from './pages/InspectionWizard';
import InspectionDetail from './pages/InspectionDetail';

const ProtectedRoute = ({ children, allowedRoles }) => {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }

  return children;
};

const AppRoutes = () => {
  const { user } = useAuth();

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      
      <Route
        path="/"
        element={
          <ProtectedRoute>
            {user?.role === 'tenant' && <Navigate to="/tenant" replace />}
            {user?.role === 'reviewer' && <Navigate to="/reviewer" replace />}
            {user?.role === 'admin' && <Navigate to="/admin" replace />}
          </ProtectedRoute>
        }
      />

      <Route
        path="/tenant"
        element={
          <ProtectedRoute allowedRoles={['tenant']}>
            <TenantDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/inspection/new"
        element={
          <ProtectedRoute allowedRoles={['tenant']}>
            <InspectionWizard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/inspection/:id"
        element={
          <ProtectedRoute>
            <InspectionDetail />
          </ProtectedRoute>
        }
      />

      <Route
        path="/reviewer"
        element={
          <ProtectedRoute allowedRoles={['reviewer', 'admin']}>
            <ReviewerDashboard />
          </ProtectedRoute>
        }
      />

      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={['admin']}>
            <AdminDashboard />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="App">
          <AppRoutes />
          <Toaster position="top-center" dir="rtl" />
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;