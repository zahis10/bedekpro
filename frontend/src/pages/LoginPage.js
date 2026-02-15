import React, { useState, useCallback } from 'react';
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

// IMPORTANT: FormField is defined OUTSIDE the main component to prevent remounting on each render
const FormField = React.memo(({ 
  id, 
  name, 
  label, 
  type = 'text', 
  required = false, 
  placeholder,
  value,
  onChange,
  onBlur,
  error,
  showToggle = false,
  showState,
  onToggle
}) => {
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
          onChange={onChange}
          onBlur={onBlur}
          placeholder={placeholder}
          required={required}
          data-testid={`${name}-input`}
          autoComplete={type === 'email' ? 'email' : type === 'password' ? 'current-password' : 'off'}
          className={`
            w-full h-11 px-3 py-2 text-right text-slate-900 bg-white
            border rounded-lg transition-colors
            placeholder:text-slate-400
            focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary
            ${error 
              ? 'border-red-500 focus:ring-red-500/50 focus:border-red-500' 
              : 'border-slate-300 hover:border-slate-400'
            }
            ${showToggle ? 'pl-10' : ''}
          `}
          aria-invalid={error ? 'true' : 'false'}
          aria-describedby={error ? `${name}-error` : undefined}
        />
        {showToggle && (
          <button
            type="button"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-700 touch-manipulation"
            onClick={onToggle}
            tabIndex={-1}
            aria-label={showState ? 'הסתר סיסמה' : 'הצג סיסמה'}
            style={{ pointerEvents: 'auto' }}
          >
            {showState ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
          </button>
        )}
      </div>
      {error && (
        <div 
          id={`${name}-error`}
          className="flex items-center gap-1 text-sm text-red-500"
          role="alert"
          data-testid={`${name}-error`}
        >
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
});

FormField.displayName = 'FormField';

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

  // Validation functions - memoized to prevent recreation
  const validateEmail = useCallback((email) => {
    if (!email) return ERRORS.emailRequired;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) return ERRORS.emailInvalid;
    return null;
  }, []);

  const validatePassword = useCallback((password) => {
    if (!password) return ERRORS.passwordRequired;
    if (password.length < 8) return ERRORS.passwordLength;
    return null;
  }, []);

  const validateConfirmPassword = useCallback((confirmPassword, password) => {
    if (confirmPassword !== password) return ERRORS.passwordMismatch;
    return null;
  }, []);

  const validatePhone = useCallback((phone) => {
    if (phone && !/^0[0-9]{8,9}$/.test(phone.replace(/[-\s]/g, ''))) {
      return ERRORS.phoneInvalid;
    }
    return null;
  }, []);

  const validateName = useCallback((name) => {
    if (!name) return ERRORS.nameRequired;
    return null;
  }, []);

  const validateForm = useCallback(() => {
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
  }, [formData, isLogin, validateEmail, validatePassword, validateName, validatePhone, validateConfirmPassword]);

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

  // Stable change handler - doesn't cause re-render cascade
  const handleChange = useCallback((e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
    // Clear error when user starts typing
    setErrors(prev => {
      if (prev[name]) {
        const newErrors = { ...prev };
        delete newErrors[name];
        return newErrors;
      }
      return prev;
    });
  }, []);

  // Stable blur handler
  const handleBlur = useCallback((e) => {
    const { name, value } = e.target;
    setTouched(prev => ({ ...prev, [name]: true }));
    
    // Validate on blur
    let error = null;
    switch (name) {
      case 'email':
        error = validateEmail(value);
        break;
      case 'password':
        error = validatePassword(value);
        break;
      case 'confirmPassword':
        error = validateConfirmPassword(value, formData.password);
        break;
      case 'phone':
        error = validatePhone(value);
        break;
      case 'name':
        error = validateName(value);
        break;
      default:
        break;
    }
    
    if (error) {
      setErrors(prev => ({ ...prev, [name]: error }));
    }
  }, [formData.password, validateEmail, validatePassword, validateConfirmPassword, validatePhone, validateName]);

  // Tab switch handlers - stable references
  const handleLoginTab = useCallback(() => {
    setIsLogin(true);
    setErrors({});
    setTouched({});
  }, []);

  const handleRegisterTab = useCallback(() => {
    setIsLogin(false);
    setErrors({});
    setTouched({});
  }, []);

  const togglePassword = useCallback(() => {
    setShowPassword(prev => !prev);
  }, []);

  const toggleConfirmPassword = useCallback(() => {
    setShowConfirmPassword(prev => !prev);
  }, []);

  // Get error for a field (only if touched)
  const getFieldError = useCallback((fieldName) => {
    return touched[fieldName] ? errors[fieldName] : null;
  }, [touched, errors]);

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      {/* Background - pointer-events: none to not block touches */}
      <div
        className="absolute inset-0 bg-cover bg-center opacity-10 pointer-events-none"
        style={{
          backgroundImage: 'url(https://images.unsplash.com/photo-1753911371680-f004f101a74a?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NzR8MHwxfHNlYXJjaHw0fHxtb2Rlcm4lMjBhcGFydG1lbnQlMjBpbnRlcmlvciUyMGJyaWdodCUyMGVtcHR5fGVufDB8fHx8MTc3MTEzNjA0Nnww&ixlib=rb-4.1.0&q=85)'
        }}
        aria-hidden="true"
      />

      <Card 
        className="w-full max-w-md p-8 bg-white shadow-xl rounded-2xl relative z-10" 
        data-testid="auth-card"
        style={{ pointerEvents: 'auto' }}
      >
        {/* Header */}
        <div className="flex flex-col items-center mb-8 pointer-events-none">
          <div className="w-16 h-16 bg-primary rounded-xl flex items-center justify-center mb-4">
            <FileCheck className="w-8 h-8 text-white" />
          </div>
          <h1 className="text-3xl font-bold text-slate-900" style={{ fontFamily: 'Rubik, sans-serif' }}>
            BedekPro
          </h1>
          <p className="text-slate-600 text-sm mt-2">צ.ע בניה ויזמות</p>
        </div>

        {/* Tab Switcher */}
        <div className="flex gap-2 mb-6 p-1 bg-slate-100 rounded-lg" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={isLogin}
            data-testid="login-tab"
            className={`flex-1 py-2.5 rounded-md text-sm font-medium transition-all touch-manipulation ${
              isLogin
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            onClick={handleLoginTab}
            style={{ pointerEvents: 'auto' }}
          >
            {LABELS.login}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!isLogin}
            data-testid="register-tab"
            className={`flex-1 py-2.5 rounded-md text-sm font-medium transition-all touch-manipulation ${
              !isLogin
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
            onClick={handleRegisterTab}
            style={{ pointerEvents: 'auto' }}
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
                onChange={handleChange}
                onBlur={handleBlur}
                error={getFieldError('name')}
                required
              />

              <FormField
                id="phone"
                name="phone"
                label={LABELS.phone}
                type="tel"
                placeholder="050-1234567"
                value={formData.phone}
                onChange={handleChange}
                onBlur={handleBlur}
                error={getFieldError('phone')}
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
                  className="w-full h-11 px-3 py-2 text-right text-slate-900 bg-white border border-slate-300 rounded-lg hover:border-slate-400 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary touch-manipulation"
                  style={{ pointerEvents: 'auto' }}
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
            onChange={handleChange}
            onBlur={handleBlur}
            error={getFieldError('email')}
            required
          />

          <FormField
            id="password"
            name="password"
            label={LABELS.password}
            placeholder="לפחות 8 תווים"
            value={formData.password}
            onChange={handleChange}
            onBlur={handleBlur}
            error={getFieldError('password')}
            required
            showToggle
            showState={showPassword}
            onToggle={togglePassword}
          />

          {/* Confirm password - registration only */}
          {!isLogin && (
            <FormField
              id="confirmPassword"
              name="confirmPassword"
              label={LABELS.confirmPassword}
              placeholder="הזן סיסמה שוב"
              value={formData.confirmPassword}
              onChange={handleChange}
              onBlur={handleBlur}
              error={getFieldError('confirmPassword')}
              required
              showToggle
              showState={showConfirmPassword}
              onToggle={toggleConfirmPassword}
            />
          )}

          {/* Submit button */}
          <Button
            type="submit"
            data-testid="submit-button"
            className="w-full h-12 text-base font-medium mt-6 touch-manipulation"
            disabled={loading}
            style={{ pointerEvents: loading ? 'none' : 'auto' }}
          >
            {loading ? LABELS.loading : (isLogin ? LABELS.submit : LABELS.submitRegister)}
          </Button>
        </form>

        {/* Footer - pointer-events none for non-interactive text */}
        <div className="mt-6 pt-6 border-t border-slate-200 pointer-events-none">
          <p className="text-xs text-slate-500 text-center">
            כלי זה מספק תיעוד וניתוח ראשוני בסיוע AI. אימות מקצועי סופי מבוצע על-ידי מומחה אנושי.
          </p>
        </div>

        {/* Demo accounts box */}
        <div className="mt-4 p-3 bg-blue-50 rounded-lg pointer-events-none">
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
