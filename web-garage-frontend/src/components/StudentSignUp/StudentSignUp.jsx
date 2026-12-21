import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import api from '../../utils/api';
import { AppShell } from '../layout/AppShell';
import { Alert, Button, Card, Input } from '../ui';

const StudentSignUp = () => {
  const { t } = useTranslation('auth');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    age: '',
    address: '',
    educationType: 'school',
    school: '',
    mentor: '',
    classId: '',
  });

  // State for each dropdown's options
  const [availableSchools, setAvailableSchools] = useState([]);
  const [availableMentors, setAvailableMentors] = useState([]);
  const [availableClasses, setAvailableClasses] = useState([]);

  // Separate loading states for clarity
  const [mentorLoading, setMentorLoading] = useState(false);
  const [classLoading, setClassLoading] = useState(false);

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  const handleSchoolChange = (e) => {
    const schoolName = e.target.value;
    // Update the form data and CLEAR the dependent fields
    setFormData((prev) => ({
      ...prev,
      school: schoolName,
      mentor: '',
      classId: '',
    }));
    setAvailableMentors([]);
    setAvailableClasses([]);
  };

  const handleMentorChange = (e) => {
    const mentorId = e.target.value;
    // Update the form data and CLEAR the class field
    setFormData((prev) => ({
      ...prev,
      mentor: mentorId,
      classId: '',
    }));
    setAvailableClasses([]);
  };

  // 1. Fetch schools on initial component load
  useEffect(() => {
    api
      .get('/schools')
      .then((response) => {
        if (Array.isArray(response.data)) {
          setAvailableSchools(response.data);
          setError('');
        } else {
          console.error('Unexpected schools response:', response.data);
          setAvailableSchools([]);
          setError(t('signup.student.errors.loadSchools'));
        }
      })
      .catch((error) => {
        console.error('Failed to fetch schools:', error);
        setAvailableSchools([]);
        setError(t('signup.student.errors.loadSchools'));
      });
  }, [t]);

  // 2. Fetch teachers when a school is selected
  useEffect(() => {
    if (!formData.school) {
      setAvailableMentors([]);
      setAvailableClasses([]);
      setFormData((prev) => ({ ...prev, mentor: '', classId: '' }));
      return;
    }

    setMentorLoading(true);
    api
      .get(`/teacher?schoolName=${encodeURIComponent(formData.school)}`)
      .then((response) => {
        if (Array.isArray(response.data)) {
          setAvailableMentors(response.data);
        } else {
          console.error('Unexpected mentors response:', response.data);
          setAvailableMentors([]);
          setError(t('signup.student.errors.loadMentors'));
        }
      })
      .catch((error) => {
        console.error('Failed to fetch mentors:', error);
        setError(t('signup.student.errors.loadMentors'));
        setAvailableMentors([]);
      })
      .finally(() => {
        setMentorLoading(false);
      });
  }, [formData.school, t]);

  // 3. Fetch classes when a teacher is selected
  useEffect(() => {
    if (!formData.mentor) {
      setAvailableClasses([]);
      setFormData((prev) => ({ ...prev, classId: '' }));
      return;
    }

    setClassLoading(true);
    api
      .get(`/classes/teacher/${formData.mentor}`)
      .then((response) => {
        if (Array.isArray(response.data)) {
          setAvailableClasses(response.data);
        } else {
          console.error('Unexpected classes response:', response.data);
          setAvailableClasses([]);
          setError(t('signup.student.errors.loadClasses'));
        }
      })
      .catch((error) => {
        console.error('Failed to fetch classes:', error);
        setError(t('signup.student.errors.loadClasses'));
        setAvailableClasses([]);
      })
      .finally(() => {
        setClassLoading(false);
      });
  }, [formData.mentor, t]);

  const handleInputChange = (e) => {
    setError('');
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (!formData.school || !formData.mentor || !formData.classId) {
      setError(t('signup.student.errors.missingSelections'));
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/auth/register/student', formData);
      navigate('/login?role=student');
    } catch (err) {
      const errorMessage = err.response?.data?.message || t('signup.registrationFailed');
      setError(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AppShell pageTitle={t('signup.student.pageTitle')}>
      <div className="mx-auto max-w-lg px-4 py-10 sm:px-6 sm:py-12">
        <Card tone="elevated" className="space-y-6">
          <div className="space-y-1 text-center">
            <h1 className="m-0 text-2xl font-bold text-text sm:text-3xl">
              {t('signup.student.heading')}
            </h1>
            <p className="m-0 text-sm sm:text-base text-text-muted">
              {t('signup.student.subtitle')}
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
              required
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                type="number"
                id="age"
                name="age"
                label={t('fields.age')}
                inputMode="numeric"
                value={formData.age}
                onChange={handleInputChange}
                required
              />

              <Input
                as="select"
                id="educationType"
                name="educationType"
                label={t('fields.educationLevel')}
                value={formData.educationType}
                onChange={handleInputChange}
              >
                <option value="school">{t('educationLevels.school')}</option>
                <option value="intermediate">{t('educationLevels.intermediate')}</option>
                <option value="ug">{t('educationLevels.ug')}</option>
                <option value="pg">{t('educationLevels.pg')}</option>
              </Input>
            </div>

            <Input
              type="text"
              id="address"
              name="address"
              label={t('fields.address')}
              autoComplete="street-address"
              value={formData.address}
              onChange={handleInputChange}
              required
            />

            <Input
              as="select"
              id="school"
              name="school"
              label={t('fields.institutionSelect')}
              value={formData.school}
              onChange={handleSchoolChange}
              required
            >
              <option value="" disabled>
                {t('signup.student.selectInstitutionPlaceholder')}
              </option>
              {availableSchools.map((schoolName) => (
                <option key={schoolName} value={schoolName}>
                  {schoolName}
                </option>
              ))}
            </Input>

            <Input
              as="select"
              id="mentor"
              name="mentor"
              label={t('fields.mentor')}
              value={formData.mentor}
              onChange={handleMentorChange}
              required
              disabled={!formData.school || mentorLoading}
            >
              <option value="">
                {mentorLoading
                  ? t('signup.student.loadingMentors')
                  : t('signup.student.selectMentorPlaceholder')}
              </option>
              {availableMentors.map((mentor) => (
                <option key={mentor._id} value={mentor._id}>
                  {mentor.name}
                </option>
              ))}
            </Input>

            <Input
              as="select"
              id="classId"
              name="classId"
              label={t('fields.classSelect')}
              value={formData.classId}
              onChange={handleInputChange}
              required
              disabled={!formData.mentor || classLoading}
            >
              <option value="">
                {classLoading
                  ? t('signup.student.loadingClasses')
                  : t('signup.student.selectClassPlaceholder')}
              </option>
              {availableClasses.map((c) => (
                <option key={c._id} value={c._id}>
                  {c.name}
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
              to="/login?role=student"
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

export default StudentSignUp;
