import { createRoot } from 'react-dom/client';
import './src/index.css';
import H from './src/components/MoveRowHint';
createRoot(document.getElementById('r')!).render(<div style={{ padding: 20, width: 260 }}><H /></div>);
