import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { AppShell } from '../layout/AppShell';
import { Alert, Button, Card, Input } from '../ui';

const SchoolSignUp = () => {
  const { t } = useTranslation('auth');
  const [formData, setFormData] = useState({
    schoolName: '',
    address: '',
    adminEmail: '',
    password: '',
    confirmPassword: '',
  });

  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const errorSummaryRef = useRef(null);
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setSubmitError('');
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: null }));
    }
  };

  const validateForm = () => {
    const newErrors = {};
    if (!formData.schoolName) newErrors.schoolName = t('signup.school.errors.schoolNameRequired');
    if (!formData.address) newErrors.address = t('signup.school.errors.addressRequired');
    if (!formData.adminEmail) newErrors.adminEmail = t('signup.school.errors.adminEmailRequired');
    if (formData.password.length < 6) newErrors.password = t('signup.school.errors.passwordMin');
    if (formData.password !== formData.confirmPassword) {
      newErrors.confirmPassword = t('signup.school.errors.passwordMismatch');
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitError('');
    if (validateForm()) {
      setSubmitting(true);
      try {
        const payload = {
          schoolName: formData.schoolName,
          address: formData.address,
          adminEmail: formData.adminEmail,
          password: formData.password,
        };

        await api.post('/auth/register/school', payload);
        navigate('/login?role=school_admin');
      } catch (error) {
        const errorMessage =
          error.response?.data?.message || t('signup.school.errors.unknown');
        console.error('Registration failed:', error);
        setSubmitError(errorMessage);
      } finally {
        setSubmitting(false);
      }
    } else {
      requestAnimationFrame(() => {
        errorSummaryRef.current?.focus();
      });
    }
  };

  const errorList = Object.values(errors).filter(Boolean);

  return (
    <AppShell pageTitle={t('signup.school.pageTitle')}>
      <div className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-14">
        <Card tone="elevated" className="space-y-6">
          <div className="space-y-1 text-center">
            <h1 className="m-0 text-2xl font-bold text-text sm:text-3xl">
              {t('signup.school.heading')}
            </h1>
            <p className="m-0 text-sm sm:text-base text-text-muted">
              {t('signup.school.subtitle')}
            </p>
          </div>

          {submitError && <Alert tone="danger">{submitError}</Alert>}

          {errorList.length > 0 && (
            <div ref={errorSummaryRef} tabIndex={-1} className="focus:outline-none">
              <Alert tone="danger" title={t('signup.school.errorSummaryTitle')}>
                <ul className="m-0 mt-1 list-disc space-y-1 pl-5">
                  {errorList.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              </Alert>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <Input
              type="text"
              id="schoolName"
              name="schoolName"
              label={t('fields.schoolName')}
              autoComplete="organization"
              value={formData.schoolName}
              onChange={handleChange}
              error={errors.schoolName}
              required
            />

            <Input
              type="text"
              id="address"
              name="address"
              label={t('fields.schoolAddress')}
              autoComplete="street-address"
              value={formData.address}
              onChange={handleChange}
              error={errors.address}
              required
            />

            <Input
              type="email"
              id="adminEmail"
              name="adminEmail"
              label={t('fields.adminEmail')}
              autoComplete="email"
              inputMode="email"
              value={formData.adminEmail}
              onChange={handleChange}
              error={errors.adminEmail}
              required
            />

            <Input
              type="password"
              id="password"
              name="password"
              label={t('fields.password')}
              autoComplete="new-password"
              value={formData.password}
              onChange={handleChange}
              minLength={6}
              error={errors.password}
              required
            />

            <Input
              type="password"
              id="confirmPassword"
              name="confirmPassword"
              label={t('fields.confirmPassword')}
              autoComplete="new-password"
              value={formData.confirmPassword}
              onChange={handleChange}
              minLength={6}
              error={errors.confirmPassword}
              required
            />

            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
              {t('signup.createAccount')}
            </Button>
          </form>

          <p className="m-0 text-center text-sm sm:text-base text-text-muted">
            {t('signup.alreadyRegistered')}{' '}
            <Link
              to="/login?role=school_admin"
              className="font-semibold text-primary hover:text-primary-hover"
            >
              {t('signup.logIn')}
            </Link>
          </p>
        </Card>
      </div>
    </AppShell>
  );
};

export default SchoolSignUp;
