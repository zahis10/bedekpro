import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, FileCheck } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Card } from '../components/ui/card';

const LoginPage = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    name: '',
    phone: '',
    role: 'tenant'
  });
  const [loading, setLoading] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);

    try {
      let result;
      if (isLogin) {
        result = await login(formData.email, formData.password);
      } else {
        result = await register(formData);
      }

      if (result.success) {
        toast.success(isLogin ? 'התחברת בהצלחה!' : 'נרשמת בהצלחה!');
        navigate('/');
      } else {
        toast.error(result.error);
      }
    } catch (error) {
      toast.error('אירעה שגיאה. נסה שוב.');
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <div
        className="absolute inset-0 bg-cover bg-center opacity-10"
        style={{
          backgroundImage: 'url(https://images.unsplash.com/photo-1753911371680-f004f101a74a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NzR8MHwxfHNlYXJjaHw0fHxtb2Rlcm4lMjBhcGFydG1lbnQlMjBpbnRlcmlvciUyMGJyaWdodCUyMGVtcHR5fGVufDB8fHx8MTc3MTEzNjA0Nnww&ixlib=rb-4.1.0&q=85)'
        }}
      />

      <Card className="w-full max-w-md p-8 bg-white shadow-xl rounded-2xl relative z-10" data-testid="auth-card">
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mb-4">
            <FileCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
            BedekPro
          </h1>
          <p className="text-slate-600 text-sm mt-2">צ.ע בניה ויזמות</p>
        </div>

        <div className="flex gap-2 mb-6 p-1 bg-slate-100 rounded-lg">
          <button
            data-testid="login-tab"
            className={`flex-1 py-2 rounded-md text-sm font-medium transition-all ${
              isLogin
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setIsLogin(true)}
          >
            התחברות
          </button>
          <button
            data-testid="register-tab"
            className={`flex-1 py-2 rounded-md text-sm font-medium transition-all ${
              !isLogin
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => setIsLogin(false)}
          >
            הרשמה
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {!isLogin && (
            <>
              <div>
                <Label htmlFor="name" className="text-right block mb-2">שם מלא</Label>
                <Input
                  id="name"
                  name="name"
                  data-testid="name-input"
                  className="text-right"
                  value={formData.name}
                  onChange={handleChange}
                  required
                />
              </div>

              <div>
                <Label htmlFor="phone" className="text-right block mb-2">טלפון</Label>
                <Input
                  id="phone"
                  name="phone"
                  data-testid="phone-input"
                  className="text-right"
                  value={formData.phone}
                  onChange={handleChange}
                />
              </div>

              <div>
                <Label htmlFor="role" className="text-right block mb-2">תפקיד</Label>
                <select
                  id="role"
                  name="role"
                  data-testid="role-select"
                  className="flex h-11 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-right"
                  value={formData.role}
                  onChange={handleChange}
                >
                  <option value="tenant">שוכר</option>
                  <option value="reviewer">בודק מומחה</option>
                  <option value="admin">מנהל מערכת</option>
                </select>
              </div>
            </>
          )}

          <div>
            <Label htmlFor="email" className="text-right block mb-2">אימייל</Label>
            <Input
              id="email"
              name="email"
              type="email"
              data-testid="email-input"
              className="text-right"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>

          <div>
            <Label htmlFor="password" className="text-right block mb-2">סיסמה</Label>
            <div className="relative">
              <Input
                id="password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                data-testid="password-input"
                className="text-right pl-10"
                value={formData.password}
                onChange={handleChange}
                required
              />
              <button
                type="button"
                className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            data-testid="submit-button"
            className="w-full h-12 text-base font-medium"
            disabled={loading}
          >
            {loading ? 'אנא המתן...' : isLogin ? 'התחבר' : 'הירשם'}
          </Button>
        </form>

        <div className="mt-6 pt-6 border-t border-slate-200">
          <p className="text-xs text-slate-500 text-center">
            כלי זה מספק תיעוד וניתוח ראשוני בסיוע AI. אימות מקצועי סופי מבוצע על-ידי מומחה אנושי.
          </p>
        </div>

        <div className="mt-4 p-3 bg-blue-50 rounded-lg">
          <p className="text-xs text-blue-800 font-medium text-center">חשבונות לדמו</p>
          <p className="text-xs text-blue-700 mt-1">שוכר: tenant@bedekpro.com / tenant123</p>
          <p className="text-xs text-blue-700">בודק: reviewer@bedekpro.com / reviewer123</p>
        </div>
      </Card>
    </div>
  );
};

export default LoginPage;