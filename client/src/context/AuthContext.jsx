import React, { createContext, useContext, useState, useEffect } from 'react';
import api from '../services/api';

const AuthContext = createContext();

const localDemo = import.meta.env.DEV && import.meta.env.VITE_LOCAL_DEMO === 'true';
const DEMO_PERSONAS = [
  { name: 'Aarav Sharma (Admin)', email: 'admin@civicfix.org', role: 'admin', desc: 'Chief Municipal Commissioner' },
  { name: 'Priya Nair (Roads Officer)', email: 'roads.officer@civicfix.org', role: 'officer', desc: 'Roads & Infrastructure' },
  { name: 'Rajesh Kumar (Sanitation Officer)', email: 'sanitation.officer@civicfix.org', role: 'officer', desc: 'Solid Waste & Sanitation' },
  { name: 'Kavita Reddy (Lighting Officer)', email: 'electricity.officer@civicfix.org', role: 'officer', desc: 'Power & Streetlighting' },
  { name: 'Vikram Mehta (Citizen)', email: 'citizen1@civicfix.org', role: 'citizen', desc: 'Active Reporter' },
  { name: 'Ananya Iyer (Citizen)', email: 'citizen2@civicfix.org', role: 'citizen', desc: 'Active Reporter' },
];

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    const initializeAuth = async () => {
      const token = localStorage.getItem('civicfix_token');
      try {
        if (token) setUser((await api.get('/auth/me')).data);
      } catch (error) {
        if (error.response?.status === 401) localStorage.removeItem('civicfix_token');
      } finally {
        setLoading(false);
      }
    };

    initializeAuth();
  }, []);

  const fetchNotifications = async () => {
    const token = localStorage.getItem('civicfix_token');
    if (!user || !token) return;
    try {
      const res = await api.get('/notifications');
      if (localStorage.getItem('civicfix_token') !== token) return;
      setNotifications(res.data || []);
      const unread = (res.data || []).filter((n) => !n.read).length;
      setUnreadCount(unread);
    } catch {}
  };

  useEffect(() => {
    if (user) {
      fetchNotifications();
      const interval = setInterval(fetchNotifications, 20000);
      return () => clearInterval(interval);
    }
  }, [user]);

  const login = async (email, password) => {
    try {
      const res = await api.post('/auth/login', { email, password });
      const userData = res.data;
      setUser(userData);
      localStorage.setItem('civicfix_token', userData.token);

      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Invalid email or password',
      };
    }
  };

  const register = async (name, email, password, phone) => {
    try {
      const res = await api.post('/auth/register', { name, email, password, phone });
      const userData = res.data;
      setUser(userData);
      localStorage.setItem('civicfix_token', userData.token);

      return { success: true };
    } catch (err) {
      return {
        success: false,
        error: err.response?.data?.error || 'Registration failed',
      };
    }
  };

  const logout = () => {
    setUser(null);
    setNotifications([]);
    setUnreadCount(0);
    localStorage.removeItem('civicfix_token');
  };

  const switchDemoUser = async (email) => {
    if (!localDemo) return null;
    setNotifications([]);
    setUnreadCount(0);
    try {
      const res = await api.post('/auth/demo-login', { email });
      if (res.data?.token) {
        setUser(res.data);

        localStorage.setItem('civicfix_token', res.data.token);
        return res.data;
      }
    } catch (err) {
      console.error('Demo login failed:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        register,
        logout,
        switchDemoUser,
        demoPersonas: localDemo ? DEMO_PERSONAS : [],
        notifications,
        unreadCount,
        refreshNotifications: fetchNotifications,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
