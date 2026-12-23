import { useCallback, useEffect, useState } from 'react';
import { getAuthenticatedUser } from '../api/auth.api';
import { getVisitsByResidentId } from '../api/visit.api';
import { loadToken, setAuthToken } from '../services/auth.service';
import { VisitResponse } from '../types/visit.types';

const VISITS_CHANGED = 'visits-changed';

/** Avisa a las pantallas abiertas de que se creó, editó o borró una visita. */
export const notifyVisitsChanged = () => window.dispatchEvent(new Event(VISITS_CHANGED));

/** Visitas del residente: se piden al entrar, cuando algo cambia y cada 30 segundos. */
export const useMyVisits = () => {
  const [visits, setVisits] = useState<VisitResponse[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      setAuthToken(loadToken());
      const user = await getAuthenticatedUser();
      setVisits(await getVisitsByResidentId(user._id));
      setIsLoading(false);
    } catch (error) {
      console.error('No se pudieron obtener las visitas', error);
    }
  }, []);

  useEffect(() => {
    reload();
    const interval = setInterval(reload, 30000);
    window.addEventListener(VISITS_CHANGED, reload);
    return () => {
      clearInterval(interval);
      window.removeEventListener(VISITS_CHANGED, reload);
    };
  }, [reload]);

  return { visits, isLoading };
};
