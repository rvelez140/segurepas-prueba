import { useMyVisits } from '../../hooks/useMyVisits';
import styles from '../../styles/visits.module.css';

const StatCards = () => {
  const { visits, isLoading } = useMyVisits();
  const byState = (...states: string[]) => visits.filter((visit) => states.includes(visit.authorization.state));
  const actives = byState('aprobada');
  const authorizations = byState('pendiente', 'aprobada');
  const pastVisits = byState('finalizada', 'rechazada', 'expirada');

  const stats = [
    { label: 'Autorizaciones', value: authorizations?.length },
    { label: 'Visitas Registradas', value: pastVisits?.length },
    { label: 'Visitas En Curso', value: actives?.length },
  ];

  return (
    <div className={styles.statGrid}>
      {stats.map((stat, i) => (
        <div key={i} className={styles.statCard}>
          {isLoading ? (
            <div className={styles.spinnerContainer}>
              <span className={styles.spinner}></span>
              <p>Cargando estadísticas...</p>
            </div>
          ) : (
            <div>
              <div className={styles.statValue}>{stat.value}</div>
              <div className={styles.statLabel}>{stat.label}</div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};

export default StatCards;
