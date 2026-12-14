import { useEffect, useState } from 'react';
import { obtenerDiasLibres, type DiasLibres } from '../services/config';
import { FECHAS_BLOQUEADAS } from '../data/negocio';

/** Días libres del barbero. Empieza con los del código y se completa con los del panel. */
export const useDiasLibres = (version = 0) => {
  const [dias, setDias] = useState<DiasLibres>({ fechas: FECHAS_BLOQUEADAS, motivos: {}, especiales: [] });
  useEffect(() => {
    let cancelado = false;
    obtenerDiasLibres(version > 0).then(d => { if (!cancelado) setDias(d); });
    return () => { cancelado = true; };
  }, [version]);
  return dias;
};
