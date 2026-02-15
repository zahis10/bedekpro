/**
 * LoginPage.test.js
 * Tests to ensure auth form labels are visible, focus is retained, and mobile taps work
 */

import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { BrowserRouter } from 'react-router-dom';
import LoginPage from '../pages/LoginPage';
import { AuthProvider } from '../contexts/AuthContext';

// Mock the auth context
jest.mock('../contexts/AuthContext', () => ({
  useAuth: () => ({
    login: jest.fn().mockResolvedValue({ success: true }),
    register: jest.fn().mockResolvedValue({ success: true }),
  }),
  AuthProvider: ({ children }) => <div>{children}</div>,
}));

// Mock react-router-dom navigate
const mockNavigate = jest.fn();
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => mockNavigate,
}));

const renderLoginPage = () => {
  return render(
    <BrowserRouter>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </BrowserRouter>
  );
};

describe('LoginPage - Label Visibility Tests', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('Login Tab', () => {
    test('renders email label with visible Hebrew text', () => {
      renderLoginPage();
      
      const emailLabel = screen.getByTestId('email-label');
      expect(emailLabel).toBeInTheDocument();
      expect(emailLabel).toHaveTextContent('אימייל');
      expect(emailLabel).toBeVisible();
    });

    test('renders password label with visible Hebrew text', () => {
      renderLoginPage();
      
      const passwordLabel = screen.getByTestId('password-label');
      expect(passwordLabel).toBeInTheDocument();
      expect(passwordLabel).toHaveTextContent('סיסמה');
      expect(passwordLabel).toBeVisible();
    });

    test('labels have proper htmlFor association', () => {
      renderLoginPage();
      
      const emailLabel = screen.getByTestId('email-label');
      const passwordLabel = screen.getByTestId('password-label');
      
      expect(emailLabel).toHaveAttribute('for', 'email');
      expect(passwordLabel).toHaveAttribute('for', 'password');
    });

    test('input fields have proper placeholders', () => {
      renderLoginPage();
      
      const emailInput = screen.getByTestId('email-input');
      const passwordInput = screen.getByTestId('password-input');
      
      expect(emailInput).toHaveAttribute('placeholder');
      expect(passwordInput).toHaveAttribute('placeholder');
    });

    test('required fields have asterisk marker', () => {
      renderLoginPage();
      
      const emailLabel = screen.getByTestId('email-label');
      const passwordLabel = screen.getByTestId('password-label');
      
      // Check for asterisk (*) in label text
      expect(emailLabel.textContent).toContain('*');
      expect(passwordLabel.textContent).toContain('*');
    });
  });

  describe('Registration Tab', () => {
    beforeEach(() => {
      renderLoginPage();
      // Click on registration tab
      fireEvent.click(screen.getByTestId('register-tab'));
    });

    test('renders all registration labels with visible Hebrew text', () => {
      const nameLabel = screen.getByTestId('name-label');
      const phoneLabel = screen.getByTestId('phone-label');
      const roleLabel = screen.getByTestId('role-label');
      const emailLabel = screen.getByTestId('email-label');
      const passwordLabel = screen.getByTestId('password-label');
      const confirmPasswordLabel = screen.getByTestId('confirmPassword-label');

      expect(nameLabel).toHaveTextContent('שם מלא');
      expect(phoneLabel).toHaveTextContent('טלפון');
      expect(roleLabel).toHaveTextContent('סוג משתמש');
      expect(emailLabel).toHaveTextContent('אימייל');
      expect(passwordLabel).toHaveTextContent('סיסמה');
      expect(confirmPasswordLabel).toHaveTextContent('אימות סיסמה');

      // All should be visible
      [nameLabel, phoneLabel, roleLabel, emailLabel, passwordLabel, confirmPasswordLabel].forEach(label => {
        expect(label).toBeVisible();
      });
    });

    test('registration labels have proper htmlFor association', () => {
      expect(screen.getByTestId('name-label')).toHaveAttribute('for', 'name');
      expect(screen.getByTestId('phone-label')).toHaveAttribute('for', 'phone');
      expect(screen.getByTestId('role-label')).toHaveAttribute('for', 'role');
      expect(screen.getByTestId('confirmPassword-label')).toHaveAttribute('for', 'confirmPassword');
    });

    test('required fields in registration have asterisk marker', () => {
      const nameLabel = screen.getByTestId('name-label');
      const roleLabel = screen.getByTestId('role-label');
      const emailLabel = screen.getByTestId('email-label');
      const passwordLabel = screen.getByTestId('password-label');
      const confirmPasswordLabel = screen.getByTestId('confirmPassword-label');

      expect(nameLabel.textContent).toContain('*');
      expect(roleLabel.textContent).toContain('*');
      expect(emailLabel.textContent).toContain('*');
      expect(passwordLabel.textContent).toContain('*');
      expect(confirmPasswordLabel.textContent).toContain('*');
    });
  });

  describe('Validation Error Messages', () => {
    test('shows Hebrew email validation error', async () => {
      renderLoginPage();
      
      const emailInput = screen.getByTestId('email-input');
      fireEvent.change(emailInput, { target: { value: 'invalid-email', name: 'email' } });
      fireEvent.blur(emailInput);

      await waitFor(() => {
        const errorElement = screen.getByTestId('email-error');
        expect(errorElement).toBeInTheDocument();
        expect(errorElement).toHaveTextContent('יש להזין אימייל תקין');
      });
    });

    test('shows Hebrew password length error', async () => {
      renderLoginPage();
      
      const passwordInput = screen.getByTestId('password-input');
      fireEvent.change(passwordInput, { target: { value: '123', name: 'password' } });
      fireEvent.blur(passwordInput);

      await waitFor(() => {
        const errorElement = screen.getByTestId('password-error');
        expect(errorElement).toBeInTheDocument();
        expect(errorElement).toHaveTextContent('סיסמה חייבת להכיל לפחות 8 תווים');
      });
    });

    test('shows Hebrew password mismatch error', async () => {
      renderLoginPage();
      
      // Switch to registration
      fireEvent.click(screen.getByTestId('register-tab'));
      
      // Fill password
      const passwordInput = screen.getByTestId('password-input');
      fireEvent.change(passwordInput, { target: { value: 'password123', name: 'password' } });
      
      // Fill confirm password with different value
      const confirmPasswordInput = screen.getByTestId('confirmPassword-input');
      fireEvent.change(confirmPasswordInput, { target: { value: 'different', name: 'confirmPassword' } });
      fireEvent.blur(confirmPasswordInput);

      await waitFor(() => {
        const errorElement = screen.getByTestId('confirmPassword-error');
        expect(errorElement).toBeInTheDocument();
        expect(errorElement).toHaveTextContent('הסיסמאות אינן תואמות');
      });
    });
  });

  describe('Label CSS Accessibility', () => {
    test('labels do not have sr-only class', () => {
      renderLoginPage();
      
      const labels = document.querySelectorAll('label');
      labels.forEach(label => {
        expect(label.className).not.toContain('sr-only');
        expect(label.className).not.toContain('text-transparent');
        expect(label.className).not.toContain('opacity-0');
      });
    });

    test('labels have proper text color for visibility', () => {
      renderLoginPage();
      
      const emailLabel = screen.getByTestId('email-label');
      // Should have text-slate-700 which provides good contrast
      expect(emailLabel.className).toContain('text-slate-700');
    });
  });
});

// NEW: Focus retention tests - Critical for P0 bug fix
describe('LoginPage - Focus Retention Tests (P0 Bug Fix)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('typing 20+ characters in email does not lose focus', async () => {
    renderLoginPage();
    
    const emailInput = screen.getByTestId('email-input');
    emailInput.focus();
    
    const longEmail = 'verylongemail@example.com';
    
    // Type character by character
    for (let i = 0; i < longEmail.length; i++) {
      fireEvent.change(emailInput, { 
        target: { value: longEmail.substring(0, i + 1), name: 'email' } 
      });
      // Verify focus is retained after each keystroke
      expect(document.activeElement).toBe(emailInput);
    }
    
    // Final check - input should have the full value and still be focused
    expect(emailInput.value).toBe(longEmail);
    expect(document.activeElement).toBe(emailInput);
  });

  test('typing 20+ characters in password does not lose focus', async () => {
    renderLoginPage();
    
    const passwordInput = screen.getByTestId('password-input');
    passwordInput.focus();
    
    const longPassword = 'MyVerySecurePassword123!';
    
    // Type character by character
    for (let i = 0; i < longPassword.length; i++) {
      fireEvent.change(passwordInput, { 
        target: { value: longPassword.substring(0, i + 1), name: 'password' } 
      });
      // Verify focus is retained after each keystroke
      expect(document.activeElement).toBe(passwordInput);
    }
    
    expect(passwordInput.value).toBe(longPassword);
    expect(document.activeElement).toBe(passwordInput);
  });

  test('input component does not remount on state change', () => {
    const { rerender } = renderLoginPage();
    
    const emailInput = screen.getByTestId('email-input');
    const initialInputRef = emailInput;
    
    // Simulate typing
    fireEvent.change(emailInput, { target: { value: 'test', name: 'email' } });
    
    // The input element should be the same DOM node (not remounted)
    const afterChangeInput = screen.getByTestId('email-input');
    expect(afterChangeInput).toBe(initialInputRef);
  });

  test('can continuously type in name field (registration)', async () => {
    renderLoginPage();
    
    // Switch to registration
    fireEvent.click(screen.getByTestId('register-tab'));
    
    const nameInput = screen.getByTestId('name-input');
    nameInput.focus();
    
    const fullName = 'ישראל ישראלי הגדול';
    
    for (let i = 0; i < fullName.length; i++) {
      fireEvent.change(nameInput, { 
        target: { value: fullName.substring(0, i + 1), name: 'name' } 
      });
      expect(document.activeElement).toBe(nameInput);
    }
    
    expect(nameInput.value).toBe(fullName);
  });
});

// NEW: Mobile tap tests - Critical for P0 bug fix
describe('LoginPage - Mobile Tap Tests (P0 Bug Fix)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('login tab responds to click', () => {
    renderLoginPage();
    
    // Start on login tab (default)
    const loginTab = screen.getByTestId('login-tab');
    const registerTab = screen.getByTestId('register-tab');
    
    // Click register tab
    fireEvent.click(registerTab);
    expect(registerTab).toHaveAttribute('aria-selected', 'true');
    
    // Click login tab
    fireEvent.click(loginTab);
    expect(loginTab).toHaveAttribute('aria-selected', 'true');
  });

  test('register tab responds to click', () => {
    renderLoginPage();
    
    const registerTab = screen.getByTestId('register-tab');
    fireEvent.click(registerTab);
    
    // Should show registration fields
    expect(screen.getByTestId('name-input')).toBeInTheDocument();
    expect(screen.getByTestId('confirmPassword-input')).toBeInTheDocument();
  });

  test('email input responds to click/focus', () => {
    renderLoginPage();
    
    const emailInput = screen.getByTestId('email-input');
    fireEvent.click(emailInput);
    
    expect(document.activeElement).toBe(emailInput);
  });

  test('password input responds to click/focus', () => {
    renderLoginPage();
    
    const passwordInput = screen.getByTestId('password-input');
    fireEvent.click(passwordInput);
    
    expect(document.activeElement).toBe(passwordInput);
  });

  test('role dropdown responds to click', () => {
    renderLoginPage();
    
    // Switch to registration
    fireEvent.click(screen.getByTestId('register-tab'));
    
    const roleSelect = screen.getByTestId('role-select');
    fireEvent.click(roleSelect);
    fireEvent.change(roleSelect, { target: { value: 'reviewer' } });
    
    expect(roleSelect.value).toBe('reviewer');
  });

  test('submit button responds to click', async () => {
    renderLoginPage();
    
    const submitButton = screen.getByTestId('submit-button');
    
    // Button should be clickable (not disabled by default)
    expect(submitButton).not.toBeDisabled();
    
    // Fill form with valid data
    fireEvent.change(screen.getByTestId('email-input'), { 
      target: { value: 'test@example.com', name: 'email' } 
    });
    fireEvent.change(screen.getByTestId('password-input'), { 
      target: { value: 'password123', name: 'password' } 
    });
    
    // Click submit
    fireEvent.click(submitButton);
    
    // Button should still be in DOM and interactive
    expect(submitButton).toBeInTheDocument();
  });

  test('password toggle button responds to click', () => {
    renderLoginPage();
    
    const passwordInput = screen.getByTestId('password-input');
    
    // Initially password type
    expect(passwordInput).toHaveAttribute('type', 'password');
    
    // Find and click toggle button
    const toggleButton = passwordInput.parentElement.querySelector('button');
    expect(toggleButton).toBeInTheDocument();
    
    fireEvent.click(toggleButton);
    
    // Should now be text type
    expect(passwordInput).toHaveAttribute('type', 'text');
  });

  test('no element has pointer-events: none that blocks interactive elements', () => {
    renderLoginPage();
    
    // Check that interactive elements don't have pointer-events: none
    const submitButton = screen.getByTestId('submit-button');
    const emailInput = screen.getByTestId('email-input');
    const loginTab = screen.getByTestId('login-tab');
    
    const computedSubmit = window.getComputedStyle(submitButton);
    const computedEmail = window.getComputedStyle(emailInput);
    const computedTab = window.getComputedStyle(loginTab);
    
    // These should NOT have pointer-events: none
    expect(computedSubmit.pointerEvents).not.toBe('none');
    expect(computedEmail.pointerEvents).not.toBe('none');
    expect(computedTab.pointerEvents).not.toBe('none');
  });

  test('background overlay has pointer-events: none', () => {
    renderLoginPage();
    
    // The background div should have pointer-events-none class
    const backgroundDiv = document.querySelector('.pointer-events-none.absolute.inset-0');
    expect(backgroundDiv).toBeInTheDocument();
  });
});
