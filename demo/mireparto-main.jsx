import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import MiReparto from '../src/pages/MiReparto.jsx';

createRoot(document.getElementById('root')).render(<MemoryRouter><MiReparto /></MemoryRouter>);
