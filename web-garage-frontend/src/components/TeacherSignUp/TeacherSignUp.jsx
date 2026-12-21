import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { AppShell } from '../layout/AppShell';
import { Alert, Button, Card, Input } from '../ui';

const TeacherSignUp = () => {
  const { t } = useTranslation('auth');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    school: '',
  });

  const [schools, setSchools] = useState([]);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const navigate = useNavigate();

  useEffect(() => {
    const fetchSchools = async () => {
      try {
        const response = await api.get('/schools');
        setSchools(Array.isArray(response.data) ? response.data : []);
      } catch (err) {
        console.error('Failed to fetch schools:', err);
        setError(t('signup.teacher.errors.loadSchools'));
      }
    };

    fetchSchools();
  }, [t]);

  const handleInputChange = (e) => {
    setError('');
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.school) {
      setError(t('signup.teacher.errors.missingSchool'));
      return;
    }

    setSubmitting(true);
    try {
      await api.post('/auth/register/teacher', formData);
      navigate('/login?role=teacher');
    } catch (err) {
      const errorMessage = err.response?.data?.message || t('signup.registrationFailed');
      setError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell pageTitle={t('signup.teacher.pageTitle')}>
      <div className="mx-auto max-w-md px-4 py-10 sm:px-6 sm:py-14">
        <Card tone="elevated" className="space-y-6">
          <div className="space-y-1 text-center">
            <h1 className="m-0 text-2xl font-bold text-text sm:text-3xl">
              {t('signup.teacher.heading')}
            </h1>
            <p className="m-0 text-sm sm:text-base text-text-muted">
              {t('signup.teacher.subtitle')}
            </p>
          </div>

          {error && <Alert tone="danger">{error}</Alert>}

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              type="text"
              id="name"
              name="name"
              label={t('fields.fullName')}
              autoComplete="name"
              value={formData.name}
              onChange={handleInputChange}
              required
            />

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
              type="password"
              id="password"
              name="password"
              label={t('fields.password')}
              autoComplete="new-password"
              value={formData.password}
              onChange={handleInputChange}
              minLength={6}
              required
            />

            <Input
              as="select"
              id="school"
              name="school"
              label={t('fields.school')}
              value={formData.school}
              onChange={handleInputChange}
              required
            >
              <option value="" disabled>
                {t('signup.teacher.selectSchoolPlaceholder')}
              </option>
              {schools.map((schoolName) => (
                <option key={schoolName} value={schoolName}>
                  {schoolName}
                </option>
              ))}
            </Input>

            <Button type="submit" variant="primary" size="lg" loading={submitting} className="w-full">
              {t('signup.createAccount')}
            </Button>
          </form>

          <p className="m-0 text-center text-sm sm:text-base text-text-muted">
            {t('signup.alreadyHaveAccount')}{' '}
            <Link
              to="/login?role=teacher"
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

export default TeacherSignUp;
