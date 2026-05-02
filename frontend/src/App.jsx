import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import Login from './components/Login';
import AnnotatorView from './components/AnnotatorView';
import AdminDashboard from './components/AdminDashboard';

function ProtectedRoute({ children, requireRole }) {
  const { auth } = useAuth();
  if (!auth) return <Navigate to="/login" replace />;
  if (requireRole && auth.role !== requireRole) return <Navigate to="/login" replace />;
  return children;
}

function RootRedirect() {
  const { auth } = useAuth();
  if (!auth) return <Navigate to="/login" replace />;
  if (auth.role === 'admin') return <Navigate to="/admin" replace />;
  return <Navigate to="/annotate" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route
            path="/annotate"
            element={
              <ProtectedRoute requireRole="annotator">
                <AnnotatorView />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin"
            element={
              <ProtectedRoute requireRole="admin">
                <AdminDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<RootRedirect />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
