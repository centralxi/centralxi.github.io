import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

// StrictMode 미사용: drei <Html>이 개발 모드 이중 마운트에서 root unmount 경고를 낸다.
createRoot(document.getElementById('root')!).render(<App />);
