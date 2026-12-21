import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  updateProfile,
} from 'firebase/auth';
import { Eye, EyeOff, Lock, Mail, User, X } from 'lucide-react';
import { auth } from '../lib/firebase';

const CREST_IMG = '/src/assets/images/school_crest_logo_1797862054562.jpg';

type AuthMode = 'login' | 'register' | 'reset';

interface Props {
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function mapFirebaseAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code)
      : '';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Email atau kata sandi tidak sesuai. Periksa kembali lalu coba lagi.';
    case 'auth/invalid-email':
      return 'Format alamat email tidak valid.';
    case 'auth/email-already-in-use':
      return 'Email ini sudah terdaftar. Silakan masuk atau gunakan menu Lupa Kata Sandi.';
    case 'auth/weak-password':
      return 'Kata sandi terlalu pendek. Gunakan minimal 6 karakter.';
    case 'auth/too-many-requests':
      return 'Terlalu banyak percobaan gagal. Tunggu beberapa saat sebelum mencoba lagi.';
    case 'auth/operation-not-allowed':
      return 'Login Email/Password belum diaktifkan di Firebase Console (Authentication → Sign-in method → Email/Password).';
    case 'auth/network-request-failed':
      return 'Gagal terhubung ke server autentikasi. Periksa koneksi internet Anda.';
    default:
      return 'Gagal memproses autentikasi. Silakan coba kembali.';
  }
}

export const AuthModal: React.FC<Props> = ({ onClose, onSuccess }) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMsg('');
    setInfoMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');

    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setErrorMsg('Alamat email wajib diisi.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
        onSuccess('Berhasil masuk ke Sistem Absensi Digital.');
        onClose();
      } else if (mode === 'register') {
        if (displayName.trim().length < 2) {
          setErrorMsg('Nama lengkap minimal 2 karakter.');
          setBusy(false);
          return;
        }
        if (password.length < 6) {
          setErrorMsg('Kata sandi minimal 6 karakter.');
          setBusy(false);
          return;
        }
        if (password !== confirmPassword) {
          setErrorMsg('Konfirmasi kata sandi tidak cocok.');
          setBusy(false);
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        await updateProfile(cred.user, { displayName: displayName.trim() });
        try {
          await sendEmailVerification(cred.user);
        } catch {
          // Non-fatal if verification email rate-limited
        }
        onSuccess('Akun berhasil dibuat. Silakan cek email Anda untuk verifikasi.');
        onClose();
      } else {
        await sendPasswordResetEmail(auth, cleanEmail);
        setInfoMsg('Tautan atur ulang kata sandi telah dikirim ke email Anda. Periksa kotak masuk atau folder spam.');
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#243B64]/55 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl bg-white border border-[#E2E5EA] overflow-hidden animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#243B64] px-6 py-5 flex items-start justify-between gap-3 text-white">
          <div className="flex items-center gap-3">
            <img
              src={CREST_IMG}
              alt="Logo SD Islam Al Ikhlas"
              referrerPolicy="no-referrer"
              className="h-11 w-11 rounded-lg object-cover bg-[#F5F0E6] border border-[#C6A66B]/60 shrink-0"
            />
            <div>
              <h2 className="font-heading text-base font-semibold text-white">
                {mode === 'login'
                  ? 'Masuk Akun'
                  : mode === 'register'
                  ? 'Daftar Akun Baru'
                  : 'Atur Ulang Kata Sandi'}
              </h2>
              <p className="text-xs text-[#F5F0E6]/80 mt-0.5">
                SD Islam Al Ikhlas · Email & Password
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#F5F0E6]/80 hover:bg-white/10 cursor-pointer"
            aria-label="Tutup jendela login"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F2F3F5]">
              <button
                type="button"
                onClick={() => switchMode('login')}
                className={`py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'login'
                    ? 'bg-white text-[#243B64] font-semibold'
                    : 'text-[#5F6672] hover:text-[#243B64]'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => switchMode('register')}
                className={`py-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  mode === 'register'
                    ? 'bg-white text-[#243B64] font-semibold'
                    : 'text-[#5F6672] hover:text-[#243B64]'
                }`}
              >
                Daftar
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-[#9E3A3A]/40 bg-[#F8ECEC] p-3 text-xs text-[#9E3A3A] leading-relaxed">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="rounded-lg border border-[#C6A66B] bg-[#F7F1E4] p-3 text-xs text-[#937238] leading-relaxed">
              {infoMsg}
            </div>
          )}

          <div className="space-y-3 text-xs">
            {mode === 'register' && (
              <div>
                <label className="block font-medium text-[#30343B] mb-1">Nama Lengkap</label>
                <div className="relative">
                  <User className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Contoh: Bapak Ahmad Wijaya"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E2E5EA] text-sm focus:outline-none focus:border-[#243B64]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-medium text-[#30343B] mb-1">Alamat Email</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@contoh.com"
                  className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E2E5EA] text-sm focus:outline-none focus:border-[#243B64]"
                />
              </div>
            </div>

            {mode !== 'reset' && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-medium text-[#30343B]">Kata Sandi</label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => switchMode('reset')}
                      className="text-[11px] font-medium text-[#937238] hover:underline cursor-pointer"
                    >
                      Lupa kata sandi?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full pl-9 pr-10 py-2.5 rounded-lg border border-[#E2E5EA] text-sm focus:outline-none focus:border-[#243B64]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="p-1.5 text-[#5F6672] hover:text-[#243B64] absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Lihat kata sandi'}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div>
                <label className="block font-medium text-[#30343B] mb-1">Konfirmasi Kata Sandi</label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#5F6672] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi kata sandi"
                    className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E2E5EA] text-sm focus:outline-none focus:border-[#243B64]"
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 rounded-lg bg-[#243B64] text-white text-sm font-medium hover:bg-[#1B2D4D] transition-colors disabled:opacity-50 cursor-pointer min-h-[42px]"
          >
            {busy
              ? 'Memproses...'
              : mode === 'login'
              ? 'Masuk'
              : mode === 'register'
              ? 'Buat Akun'
              : 'Kirim Tautan Reset'}
          </button>

          {mode === 'reset' && (
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full py-2 text-xs font-medium text-[#243B64] hover:underline cursor-pointer"
            >
              Kembali ke halaman masuk
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
