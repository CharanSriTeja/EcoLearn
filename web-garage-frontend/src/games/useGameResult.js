import { useState, useCallback } from 'react';
import api from '../utils/api';
import i18n from '../i18n';

/**
 * Hook that submits a game result to POST /api/game-results.
 * Exposes { submit, status, response, error, reset }.
 */
export function useGameResult() {
  const [status, setStatus] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'
  const [response, setResponse] = useState(null);
  const [error, setError] = useState(null);

  const submit = useCallback(async (payload) => {
    setStatus('submitting');
    setError(null);
    try {
      const res = await api.post('/game-results', payload);
      setResponse(res.data);
      setStatus('success');
      return { ok: true, data: res.data };
    } catch (err) {
      const httpStatus = err.response?.status;
      const message =
        err.response?.data?.error ||
        err.response?.data?.message ||
        err.message ||
        i18n.t('errors:games.submissionFailed');
      const normalizedError = { status: httpStatus, message };
      setError(normalizedError);
      setStatus('error');
      return { ok: false, error: normalizedError };
    }
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setResponse(null);
    setError(null);
  }, []);

  return { submit, status, response, error, reset };
}

export default useGameResult;
