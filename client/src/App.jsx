import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AppHeader } from './components/AppHeader';
import { GameApp } from './components/GameApp';
import { DashboardPage } from './components/DashboardPage';

export default function App() {
  return (
    <BrowserRouter>
      <AppHeader />
      <Routes>
        <Route path="/" element={<GameApp />} />
        <Route path="/dashboard" element={<DashboardPage />} />
      </Routes>
    </BrowserRouter>
  );
}
