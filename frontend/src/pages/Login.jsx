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
    <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-gradient-to-br from-[#4E342E] to-bar-wood text-bar-cream">
      <div className="text-center mb-8">
        <h1 className="font-serif text-6xl md:text-8xl text-bar-gold drop-shadow-lg mb-2">Bar Lodi</h1>
        <p className="text-xl opacity-90">Classic • Cozy • Timeless</p>
      </div>

      <div className="bg-bar-panel/80 p-8 rounded-2xl shadow-2xl w-full max-w-md border border-white/10">
        <form onSubmit={handleLogin} className="space-y-4">
          <input
            type="text"
            placeholder="Username"
            value={username}
            onFocus={() => setActiveField('username')}
            onChange={(e) => setUsername(e.target.value)}
            className={`w-full p-4 rounded-xl bg-black/30 border-2 outline-none text-center text-xl font-bold transition-colors ${activeField === 'username' ? 'border-bar-gold text-bar-gold' : 'border-white/10 text-white'}`}
          />
          <input
            type="password"
            placeholder="Password"
            value={password}
            onFocus={() => setActiveField('password')}
            onChange={(e) => setPassword(e.target.value)}
            className={`w-full p-4 rounded-xl bg-black/30 border-2 outline-none text-center text-xl font-bold transition-colors tracking-widest ${activeField === 'password' ? 'border-bar-gold text-bar-gold' : 'border-white/10 text-white'}`}
          />

          <div className="grid grid-cols-3 gap-2 mt-6">
            {keys.map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => handleKeyClick(key)}
                className={`p-4 rounded-xl font-bold text-xl transition-transform active:scale-95 flex items-center justify-center ${key === 'clear' ? 'bg-bar-danger text-white' :
                    key === 'backspace' ? 'bg-bar-muted text-black' :
                      'bg-bar-wood hover:bg-bar-leather text-white'
                  }`}
              >
                {key === 'clear' ? 'C' : key === 'backspace' ? <Delete /> : key}
              </button>
            ))}
          </div>

          <button
            type="submit"
            className="w-full mt-4 bg-gradient-to-r from-bar-wood to-bar-leather py-4 rounded-xl font-bold text-xl hover:opacity-90 flex items-center justify-center gap-2"
          >
            <LogIn /> Sign In
          </button>
        </form>
      </div>
    </div>
  );
}