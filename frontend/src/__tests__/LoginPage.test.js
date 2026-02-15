/**
 * LoginPage.test.js
 * Tests to ensure auth form labels are visible and accessible
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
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
      fireEvent.change(emailInput, { target: { value: 'invalid-email' } });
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
      fireEvent.change(passwordInput, { target: { value: '123' } });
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
      fireEvent.change(passwordInput, { target: { value: 'password123' } });
      
      // Fill confirm password with different value
      const confirmPasswordInput = screen.getByTestId('confirmPassword-input');
      fireEvent.change(confirmPasswordInput, { target: { value: 'different' } });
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
