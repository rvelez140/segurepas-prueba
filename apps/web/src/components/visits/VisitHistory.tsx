import React from 'react';
import { useMyVisits } from '../../hooks/useMyVisits';
import styles from '../../styles/visits.module.css';

const VisitHistory: React.FC = () => {
  const { visits, isLoading } = useMyVisits();
  const pastVisits = visits.filter((visit) =>
    ['finalizada', 'rechazada'].includes(visit.authorization.state)
  );

  return (
    <div className={styles.section}>
      <h3>Historial de Visitas</h3>
      {isLoading ? (
        <div className={styles.spinnerContainer}>
          <span className={styles.spinner}></span>
          <p>Cargando historial...</p>
        </div>
      ) : (
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Visitante</th>
              <th>Finalizacion</th>
              <th>Conclusión</th>
            </tr>
          </thead>
          <tbody>
            {pastVisits?.map((v, i) => (
              <tr key={i}>
                <td>{v.visit.name}</td>
                <td>
                  {v.registry?.exit?.date?.toLocaleDateString('en-US', {
                    year: 'numeric',
                    month: 'long',
                    day: 'numeric',
                  })}
                </td>
                <td>
                  <span
                    className={`${styles.badge} ${styles[v.authorization.state.toLowerCase()]}`}
                  >
                    {v.authorization.state.toUpperCase()}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default VisitHistory;
