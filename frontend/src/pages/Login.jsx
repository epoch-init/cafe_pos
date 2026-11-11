import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Delete, X } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';

export default function Login() {
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [pin, setPin] = useState('');
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();

  useEffect(() => {
    api.get('auth/public-users/').then(res => setUsers(res.data)).catch(() => { });
  }, []);

  // Keyboard Event Listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      // Only listen to physical keyboard if the PIN pad overlay is open
      if (!selectedUser) return;

      if (e.key >= '0' && e.key <= '9') {
        handleKeyClick(e.key);
      } else if (e.key === 'Backspace') {
        handleKeyClick('backspace');
      } else if (e.key.toLowerCase() === 'c' || e.key === 'Escape') {
        handleKeyClick('clear');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedUser]); // Dependency strictly on selectedUser

  // Auto-submit when 4 digits are entered
  useEffect(() => {
    if (pin.length === 4 && selectedUser) {
      handlePinLogin();
    }
  }, [pin]);

  const handleKeyClick = (key) => {
    if (key === 'clear') {
      setPin('');
    } else if (key === 'backspace') {
      setPin(prev => prev.slice(0, -1));
    } else {
      setPin(prev => {
        // Prevents bypassing the 4 digit limit if typing on physical keyboard rapidly
        if (prev.length < 4) return prev + key;
        return prev;
      });
    }
  };

  const handlePinLogin = async () => {
    try {
      const response = await api.post('auth/pin-login/', { user_id: selectedUser.id, pin });
      login(response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
      toast.success(`Welcome, ${selectedUser.username}!`);
      navigate('/');
    } catch (err) {
      toast.error('Invalid PIN');
      setPin('');
    }
  };

  const getInitials = (name) => name.substring(0, 2).toUpperCase();

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace'];

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-6 bg-bg-main">

      <div className="text-center mb-10">
        <div className="w-16 h-16 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center text-2xl font-bold border border-brand-orange/20 shadow-sm mx-auto mb-4">
          BL
        </div>
        <h1 className="text-3xl font-bold text-text-main">Bar Lodi POS</h1>
        <p className="text-text-muted mt-1">Select your account to continue</p>
      </div>

      {!selectedUser ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 w-full max-w-3xl">
          {users.map(u => (
            <button
              key={u.id}
              onClick={() => setSelectedUser(u)}
              className="bg-surface p-6 rounded-2xl shadow-sm border border-border-light flex flex-col items-center justify-center gap-3 hover:-translate-y-1 hover:shadow-md hover:border-brand-orange transition-all active:scale-95 group"
            >
              <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center text-xl font-bold text-text-muted group-hover:bg-brand-orange-light group-hover:text-brand-orange transition-colors">
                {getInitials(u.username)}
              </div>
              <div>
                <div className="font-bold text-text-main">{u.username}</div>
                <div className="text-xs text-text-muted capitalize">{u.role}</div>
              </div>
            </button>
          ))}
          {users.length === 0 && (
            <div className="col-span-full text-center text-text-muted">Loading staff accounts...</div>
          )}
        </div>
      ) : (
        <div className="bg-surface p-8 rounded-[2rem] shadow-xl w-full max-w-sm border border-border-light flex flex-col scale-in-center relative">

          <button
            onClick={() => { setSelectedUser(null); setPin(''); }}
            className="absolute top-4 right-4 p-2 text-text-muted hover:text-text-main bg-gray-100 rounded-full transition-colors"
          >
            <X size={20} />
          </button>

          <div className="text-center mb-8 mt-2">
            <div className="w-16 h-16 bg-brand-orange-light rounded-full flex items-center justify-center text-2xl font-bold text-brand-orange mx-auto mb-3">
              {getInitials(selectedUser.username)}
            </div>
            <h2 className="text-xl font-bold text-text-main">Enter PIN</h2>
            <p className="text-text-muted text-sm">{selectedUser.username}</p>
          </div>

          <div className="flex justify-center gap-3 mb-8">
            {[...Array(4)].map((_, i) => (
              <div key={i} className={`w-4 h-4 rounded-full transition-colors ${i < pin.length ? 'bg-brand-orange' : 'bg-gray-200'}`} />
            ))}
          </div>

          <div className="grid grid-cols-3 gap-3">
            {keys.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKeyClick(key)}
                className={`p-5 rounded-2xl font-bold text-2xl transition-all duration-200 active:scale-95 flex items-center justify-center shadow-sm border ${key === 'clear'
                    ? 'bg-red-50 border-red-100 text-red-500 hover:bg-red-100'
                    : key === 'backspace'
                      ? 'bg-gray-50 border-gray-200 text-text-muted hover:bg-gray-100'
                      : 'bg-surface border-border-light text-text-main hover:border-brand-orange hover:text-brand-orange hover:bg-brand-orange-light'
                  }`}
              >
                {key === 'clear' ? 'C' : key === 'backspace' ? <Delete size={24} /> : key}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}