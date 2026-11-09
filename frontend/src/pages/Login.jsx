import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, Delete } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/axios';
import useAuthStore from '../store/authStore';

export default function Login() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [activeField, setActiveField] = useState('username');
  const login = useAuthStore((state) => state.login);
  const navigate = useNavigate();

  const handleKeyClick = (key) => {
    if (key === 'clear') {
      activeField === 'username' ? setUsername('') : setPassword('');
    } else if (key === 'backspace') {
      activeField === 'username'
        ? setUsername(prev => prev.slice(0, -1))
        : setPassword(prev => prev.slice(0, -1));
    } else {
      activeField === 'username'
        ? setUsername(prev => prev + key)
        : setPassword(prev => prev + key);
    }
  };

  const handleLogin = async (e) => {
    e?.preventDefault();
    try {
      const response = await api.post('auth/login/', { username, password });
      login(response.data.access);
      localStorage.setItem('refresh_token', response.data.refresh);
      toast.success('Login successful!');
      navigate('/');
    } catch (err) {
      toast.error('Invalid credentials');
    }
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'backspace'];

  return (
    <div className="min-h-[100dvh] flex items-center justify-center p-4 bg-bg-main selection:bg-brand-orange-light">

      <div className="bg-surface p-6 sm:p-10 rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.04)] w-full max-w-md border border-border-light flex flex-col">

        {/* Logo / Branding */}
        <div className="flex justify-center mb-6">
          <div className="w-16 h-16 bg-brand-orange-light text-brand-orange rounded-2xl flex items-center justify-center text-2xl font-bold border border-brand-orange/20 shadow-sm">
            BL
          </div>
        </div>

        <div className="text-center mb-8">
          <h2 className="text-xl sm:text-2xl font-bold text-text-main mb-1">Welcome Back</h2>
          <p className="text-text-muted text-sm">Sign in to Bar Lodi POS</p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">

          <div className="space-y-3">
            <input
              type="text"
              placeholder="Username"
              value={username}
              onFocus={() => setActiveField('username')}
              onChange={(e) => setUsername(e.target.value)}
              className={`w-full p-4 rounded-2xl bg-bg-main border-2 outline-none text-center text-base sm:text-lg font-bold transition-all placeholder:font-normal placeholder:text-text-muted/50 ${activeField === 'username' ? 'border-brand-orange text-text-main shadow-[0_0_0_4px_rgba(249,115,22,0.1)]' : 'border-border-light text-text-main hover:border-gray-300'
                }`}
            />
            <input
              type="password"
              placeholder="Password"
              value={password}
              onFocus={() => setActiveField('password')}
              onChange={(e) => setPassword(e.target.value)}
              className={`w-full p-4 rounded-2xl bg-bg-main border-2 outline-none text-center text-base sm:text-lg font-bold transition-all tracking-[0.2em] placeholder:font-normal placeholder:text-text-muted/50 placeholder:tracking-normal ${activeField === 'password' ? 'border-brand-orange text-text-main shadow-[0_0_0_4px_rgba(249,115,22,0.1)]' : 'border-border-light text-text-main hover:border-gray-300'
                }`}
            />
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-6 sm:mt-8">
            {keys.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKeyClick(key)}
                className={`p-3 sm:p-4 rounded-2xl font-bold text-lg sm:text-xl transition-all duration-200 active:scale-95 flex items-center justify-center shadow-sm border ${key === 'clear'
                    ? 'bg-red-50 border-red-100 text-red-500 hover:bg-red-100'
                    : key === 'backspace'
                      ? 'bg-gray-50 border-gray-200 text-text-muted hover:bg-gray-100'
                      : 'bg-surface border-border-light text-text-main hover:border-brand-orange hover:text-brand-orange hover:bg-brand-orange-light shadow-[0_2px_8px_rgba(0,0,0,0.02)]'
                  }`}
              >
                {key === 'clear' ? 'C' : key === 'backspace' ? <Delete size={20} /> : key}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="w-full mt-6 bg-brand-orange hover:bg-brand-orange-hover text-white py-4 rounded-2xl font-bold text-base sm:text-lg transition-all active:scale-95 flex items-center justify-center gap-2 shadow-lg shadow-brand-orange/30"
          >
            <LogIn size={20} /> Sign In
          </button>
        </form>

      </div>
    </div>
  );
}