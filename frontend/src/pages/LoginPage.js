import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { toast } from 'sonner';
import { Eye, EyeOff, FileCheck, AlertCircle } from 'lucide-react';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';

// Hebrew labels with fallbacks
const LABELS = {
  fullName: 'שם מלא',
  email: 'אימייל',
  phone: 'טלפון',
  password: 'סיסמה',
  confirmPassword: 'אימות סיסמה',
  role: 'סוג משתמש',
  login: 'התחברות',
  register: 'הרשמה',
  submit: 'התחבר',
  submitRegister: 'הירשם',
  loading: 'אנא המתן...',
};

// Hebrew error messages
const ERRORS = {
  emailRequired: 'יש להזין אימייל',
  emailInvalid: 'יש להזין אימייל תקין',
  passwordRequired: 'יש להזין סיסמה',
  passwordLength: 'סיסמה חייבת להכיל לפחות 8 תווים',
  passwordMismatch: 'הסיסמאות אינן תואמות',
  phoneInvalid: 'יש להזין מספר טלפון תקין',
  nameRequired: 'יש להזין שם מלא',
};

// Role options in Hebrew
const ROLES = [
  { value: 'tenant', label: 'שוכר' },
  { value: 'reviewer', label: 'בודק מומחה' },
  { value: 'admin', label: 'מנהל מערכת' },
];

const LoginPage = () => {
  const [isLogin, setIsLogin] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    confirmPassword: '',
    name: '',
    phone: '',
    role: 'tenant'
  });
  const [errors, setErrors] = useState({});
  const [touched, setTouched] = useState({});
  const [loading, setLoading] = useState(false);

  const { login, register } = useAuth();
  const navigate = useNavigate();

  // Validation functions
  const validateEmail = (email) => {
    if (!email) return ERRORS.emailRequired;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) return ERRORS.emailInvalid;
    return null;
  };

  const validatePassword = (password) => {
    if (!password) return ERRORS.passwordRequired;
    if (password.length < 8) return ERRORS.passwordLength;
    return null;
  };

  const validateConfirmPassword = (confirmPassword, password) => {
    if (!isLogin && confirmPassword !== password) return ERRORS.passwordMismatch;
    return null;
  };

  const validatePhone = (phone) => {
    if (phone && !/^0[0-9]{8,9}$/.test(phone.replace(/[-\s]/g, ''))) {
      return ERRORS.phoneInvalid;
    }
    return null;
  };

  const validateName = (name) => {
    if (!isLogin && !name) return ERRORS.nameRequired;
    return null;
  };

  const validateForm = () => {
    const newErrors = {};
    
    newErrors.email = validateEmail(formData.email);
    newErrors.password = validatePassword(formData.password);
    
    if (!isLogin) {
      newErrors.name = validateName(formData.name);
      newErrors.phone = validatePhone(formData.phone);
      newErrors.confirmPassword = validateConfirmPassword(formData.confirmPassword, formData.password);
    }

    // Filter out null errors
    const filteredErrors = {};
    Object.keys(newErrors).forEach(key => {
      if (newErrors[key]) filteredErrors[key] = newErrors[key];
    });

    setErrors(filteredErrors);
    return Object.keys(filteredErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    // Mark all fields as touched
    const allTouched = {};
    Object.keys(formData).forEach(key => allTouched[key] = true);
    setTouched(allTouched);

    if (!validateForm()) {
      return;
    }

    setLoading(true);

    try {
      let result;
      if (isLogin) {
        result = await login(formData.email, formData.password);
      } else {
        result = await register({
          email: formData.email,
          password: formData.password,
          name: formData.name,
          phone: formData.phone,
          role: formData.role
        });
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
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    
    // Clear error when user starts typing
    if (errors[name]) {
      setErrors(prev => ({ ...prev, [name]: null }));
    }
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));
    
    // Validate on blur
    let error = null;
    switch (name) {
      case 'email':
        error = validateEmail(formData.email);
        break;
      case 'password':
        error = validatePassword(formData.password);
        break;
      case 'confirmPassword':
        error = validateConfirmPassword(formData.confirmPassword, formData.password);
        break;
      case 'phone':
        error = validatePhone(formData.phone);
        break;
      case 'name':
        error = validateName(formData.name);
        break;
      default:
        break;
    }
    
    if (error) {
      setErrors(prev => ({ ...prev, [name]: error }));
    }
  };

  // Check if form is valid for submit button
  const isFormValid = () => {
    if (isLogin) {
      return formData.email && formData.password && formData.password.length >= 8;
    }
    return formData.email && formData.password && formData.password.length >= 8 && 
           formData.name && formData.confirmPassword === formData.password;
  };

  // Input field component with label
  const FormField = ({ 
    id, 
    name, 
    label, 
    type = 'text', 
    required = false, 
    placeholder,
    value,
    showToggle = false,
    showState,
    onToggle
  }) => {
    const hasError = touched[name] && errors[name];
    
    return (
      <div className="space-y-2" dir="rtl">
        <label 
          htmlFor={id} 
          className="block text-sm font-medium text-slate-700"
          data-testid={`${name}-label`}
        >
          {label}
          {required && <span className="text-red-500 mr-1">*</span>}
        </label>
        <div className="relative">
          <input
            id={id}
            name={name}
            type={showToggle ? (showState ? 'text' : 'password') : type}
            value={value}
            onChange={handleChange}
            onBlur={handleBlur}
            placeholder={placeholder}
            required={required}
            data-testid={`${name}-input`}
            className={`
              w-full h-11 px-3 py-2 text-right text-slate-900 bg-white
              border rounded-lg transition-colors
              placeholder:text-slate-400
              focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary
              ${hasError 
                ? 'border-red-500 focus:ring-red-500/50 focus:border-red-500' 
                : 'border-slate-300 hover:border-slate-400'
              }
              ${showToggle ? 'pl-10' : ''}
            `}
            aria-invalid={hasError ? 'true' : 'false'}
            aria-describedby={hasError ? `${name}-error` : undefined}
          />
          {showToggle && (
            <button
              type="button"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700"
              onClick={onToggle}
              tabIndex={-1}
              aria-label={showState ? 'הסתר סיסמה' : 'הצג סיסמה'}
            >
              {showState ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
            </button>
          )}
        </div>
        {hasError && (
          <div 
            id={`${name}-error`}
            className="flex items-center gap-1 text-sm text-red-500"
            role="alert"
            data-testid={`${name}-error`}
          >
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span>{errors[name]}</span>
          </div>
        )}
      </div>
    );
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
        {/* Header */}
        <div className="flex flex-col items-center mb-8">
          <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mb-4">
            <FileCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
            BedekPro
          </h1>
          <p className="text-slate-600 text-sm mt-2">צ.ע בניה ויזמות</p>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 mb-6 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            data-testid="login-tab"
            className={`flex-1 py-2.5 rounded-md text-sm font-medium transition-all ${
              isLogin
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => {
              setIsLogin(true);
              setErrors({});
              setTouched({});
            }}
          >
            {LABELS.login}
          </button>
          <button
            type="button"
            data-testid="register-tab"
            className={`flex-1 py-2.5 rounded-md text-sm font-medium transition-all ${
              !isLogin
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            onClick={() => {
              setIsLogin(false);
              setErrors({});
              setTouched({});
            }}
          >
            {LABELS.register}
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Registration-only fields */}
          {!isLogin && (
            <>
              <FormField
                id="name"
                name="name"
                label={LABELS.fullName}
                placeholder="הזן את שמך המלא"
                value={formData.name}
                required
              />

              <FormField
                id="phone"
                name="phone"
                label={LABELS.phone}
                type="tel"
                placeholder="050-1234567"
                value={formData.phone}
              />

              {/* Role select */}
              <div className="space-y-2" dir="rtl">
                <label 
                  htmlFor="role" 
                  className="block text-sm font-medium text-slate-700"
                  data-testid="role-label"
                >
                  {LABELS.role}
                  <span className="text-red-500 mr-1">*</span>
                </label>
                <select
                  id="role"
                  name="role"
                  value={formData.role}
                  onChange={handleChange}
                  data-testid="role-select"
                  className="w-full h-11 px-3 py-2 text-right text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary"
                >
                  {ROLES.map(role => (
                    <option key={role.value} value={role.value}>
                      {role.label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          {/* Common fields */}
          <FormField
            id="email"
            name="email"
            label={LABELS.email}
            type="email"
            placeholder="your@email.com"
            value={formData.email}
            required
          />

          <FormField
            id="password"
            name="password"
            label={LABELS.password}
            placeholder="לפחות 8 תווים"
            value={formData.password}
            required
            showToggle
            showState={showPassword}
            onToggle={() => setShowPassword(!showPassword)}
          />

          {/* Confirm password - registration only */}
          {!isLogin && (
            <FormField
              id="confirmPassword"
              name="confirmPassword"
              label={LABELS.confirmPassword}
              placeholder="הזן סיסמה שוב"
              value={formData.confirmPassword}
              required
              showToggle
              showState={showConfirmPassword}
              onToggle={() => setShowConfirmPassword(!showConfirmPassword)}
            />
          )}

          {/* Submit button */}
          <Button
            type="submit"
            data-testid="submit-button"
            className="w-full h-12 text-base font-medium mt-6"
            disabled={loading}
          >
            {loading ? LABELS.loading : (isLogin ? LABELS.submit : LABELS.submitRegister)}
          </Button>
        </form>

        {/* Footer */}
        <div className="mt-6 pt-6 border-t border-slate-200">
          <p className="text-xs text-slate-500 text-center">
            כלי זה מספק תיעוד וניתוח ראשוני בסיוע AI. אימות מקצועי סופי מבוצע על-ידי מומחה אנושי.
          </p>
        </div>

        {/* Demo accounts box */}
        <div className="mt-4 p-3 bg-blue-50 rounded-lg">
          <p className="text-xs text-blue-800 font-medium text-center mb-2">חשבונות לדמו</p>
          <div className="text-xs text-blue-700 space-y-1">
            <p>שוכר: tenant@bedekpro.com / tenant123</p>
            <p>בודק: reviewer@bedekpro.com / reviewer123</p>
          </div>
        </div>
      </Card>
    </div>
  );
};

export default LoginPage;
