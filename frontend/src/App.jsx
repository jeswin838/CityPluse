import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate } from 'react-router-dom';
import MainLayout from './layouts/MainLayout';
import Dashboard from './pages/Dashboard';
import CityMap from './pages/CityMap';
import Analytics from './pages/Analytics';
import Alerts from './pages/Alerts';
import Admin from './pages/Admin';
import Login from './pages/Login';
import Signup from './pages/Signup';
import CityViz from './pages/CityViz';

function App() {
  const [user, setUser] = useState(() => {
    const saved = localStorage.getItem('user');
    return saved ? JSON.parse(saved) : null;
  });
  const [token, setToken] = useState(localStorage.getItem('token'));

  const isAuthenticated = !!token;
  const isAdmin = user?.role === 'admin';
  const navigate = useNavigate();

  const handleLogin = (newToken, newUser) => {
    setToken(newToken);
    setUser(newUser);
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', JSON.stringify(newUser));
    navigate('/');
  };

  const handleLogout = () => {
    setToken(null);
    setUser(null);
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  return (
    <Routes>
      <Route path="/login" element={
        isAuthenticated ? <Navigate to="/" /> : <Login onLogin={handleLogin} />
      } />
      <Route path="/signup" element={
        isAuthenticated ? <Navigate to="/" /> : <Signup onLogin={handleLogin} />
      } />

      {isAuthenticated ? (
        <Route path="/" element={<MainLayout onLogout={handleLogout} user={user} />}>
          <Route index element={<Dashboard />} />
          <Route path="map" element={<CityMap />} />
          <Route path="analytics" element={<Analytics />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="admin" element={
            isAdmin ? <Admin token={token} /> : <Navigate to="/" />
          } />
          <Route path="viz" element={<CityViz />} />
        </Route>
      ) : (
        <Route path="*" element={<Navigate to="/login" />} />
      )}
    </Routes>
  );
}

export default App;
