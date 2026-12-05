import { HashRouter } from 'react-router';
import { AppRoutes } from './routes';

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  );
}
