import React, { createContext, useState, useEffect, useCallback, useRef } from 'react';
import api from '../utils/api';
import i18n from '../i18n';

const UserContext = createContext(null);

const SUPPORTED_LANGS = ['en', 'te', 'hi'];

export const UserProvider = ({ children }) => {
  const [studentData, setStudentData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const hasStudentDataRef = useRef(false);
  hasStudentDataRef.current = Boolean(studentData);
  const [lang, setLangState] = useState(() => {
    const stored = typeof window !== 'undefined' ? window.localStorage.getItem('ecolearn_lang') : null;
    return stored && SUPPORTED_LANGS.includes(stored) ? stored : 'en';
  });

  const setLang = useCallback((nextLang) => {
    const normalized = SUPPORTED_LANGS.includes(nextLang) ? nextLang : 'en';
    setLangState(normalized);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('ecolearn_lang', normalized);
    }
    if (i18n.language !== normalized) {
      i18n.changeLanguage(normalized);
    }
  }, []);

  useEffect(() => {
    if (i18n.language !== lang) {
      i18n.changeLanguage(lang);
    }
  }, [lang]);

  const fetchStudentData = useCallback(async ({ silent } = {}) => {
    const isSilent = typeof silent === 'boolean' ? silent : hasStudentDataRef.current;
    if (!isSilent) {
      setIsLoading(true);
    }
    const token = localStorage.getItem('token');

    if (!token) {
      setStudentData(null);
      setIsLoading(false);
      return;
    }

    try {
      const res = await api.get('/profile');
      setStudentData(res.data);
    } catch (err) {
      if (!isSilent) {
        setStudentData(null);
      }
      console.error('Failed to fetch user data:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStudentData({ silent: false });
  }, [fetchStudentData]);

  const value = {
    studentData,
    isLoading,
    refreshStudentData: fetchStudentData,
    lang,
    setLang,
  };

  return (
    <UserContext.Provider value={value}>
      {children}
    </UserContext.Provider>
  );
};

export default UserContext;
