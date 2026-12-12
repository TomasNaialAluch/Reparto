import { useNavigate } from 'react-router-dom';
import { useAvisos } from '../../contexts/avisosContext';

/** Va a Pedidos › Entrantes y marca como vistos los avisos que se tocaron. */
export const useIrAPedidos = () => {
  const navigate = useNavigate();
  const { marcarVisto } = useAvisos();
  return (ids) => {
    if (ids.length) marcarVisto(ids);
    navigate('/pedidos', { state: { pestana: 'entrantes' } });
  };
};
