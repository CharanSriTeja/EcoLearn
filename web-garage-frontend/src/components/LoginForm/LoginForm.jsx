import React, { useState, useContext } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff } from 'lucide-react';
import api from '../../utils/api'; // Use the centralized api instance
import UserContext from '../../context/UserContext'; // Import the context
import { AppShell } from '../layout/AppShell';
import { Alert, Button, Card, Input } from '../ui';

const LoginForm = () => {
  const { t } = useTranslation('auth');
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  // Get the refresh function from the context
  const { refreshStudentData } = useContext(UserContext);

  const handleInputChange = (e) => {
    setErrorMsg('');
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg('');
    const loginUrl = '/auth/login'; // Unified login endpoint

    try {
      const response = await api.post(loginUrl, formData); // Use 'api' instance

      // 1. Save the token to local storage
      localStorage.setItem('token', response.data.token);

      // 2. CRUCIAL: Await the user data refresh
      await refreshStudentData();

      // 3. Now navigate to the appropriate dashboard based on returned role
      const role = response.data.role;
      if (role === 'school_admin') {
        navigate('/school-dashboard');
      } else if (role === 'teacher') {
        navigate('/teacher-dashboard');
      } else {
        navigate('/student-dashboard');
      }
    } catch (error) {
      const errorMessage = error.response?.data?.message || t('login.errorFallback');
      console.error('Login failed:', errorMessage);
      setErrorMsg(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell pageTitle={t('login.pageTitle')}>
      <div className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-16">
        <Card tone="elevated" className="space-y-6">
          <div className="space-y-1 text-center">
            <h1 className="m-0 text-2xl font-bold text-text sm:text-3xl">{t('login.heading')}</h1>
            <p className="m-0 text-sm sm:text-base text-text-muted">
              {t('login.subtitle')}
            </p>
          </div>

          {errorMsg && <Alert tone="danger">{errorMsg}</Alert>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              type="email"
              id="email"
              name="email"
              label={t('fields.email')}
              autoComplete="email"
              inputMode="email"
              value={formData.email}
              onChange={handleInputChange}
              required
            />

            <Input
              type={showPassword ? 'text' : 'password'}
              id="password"
              name="password"
              label={t('fields.password')}
              autoComplete="current-password"
              value={formData.password}
              onChange={handleInputChange}
              required
              endAdornment={
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t('login.hidePassword') : t('login.showPassword')}
                  aria-pressed={showPassword}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control text-text-muted transition-colors hover:bg-surface-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                >
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              }
            />

            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
              {t('login.submit')}
            </Button>
          </form>

          <p className="m-0 text-center text-sm sm:text-base text-text-muted">
            {t('login.newPrompt')}{' '}
            <Link to="/signup" className="font-semibold text-primary hover:text-primary-hover">
              {t('login.createAccount')}
            </Link>
          </p>
        </Card>
      </div>
    </AppShell>
  );
};

export default LoginForm;
