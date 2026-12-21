import { useState, type FormEvent } from 'react';
import { Lock, Loader2, Shield } from 'lucide-react';
import {
  claimOwnerApi,
  loginApi,
  type AuthAccount,
  type AuthStatusResponse,
} from '../lib/productionApi';

interface AuthLoginScreenProps {
  authStatus: AuthStatusResponse;
  onAuthenticated: (user: AuthAccount) => Promise<void> | void;
  onCancel?: () => void;
}

export function AuthLoginScreen({ authStatus, onAuthenticated, onCancel }: AuthLoginScreenProps) {
  const isClaimMode = !authStatus.claimed;
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = isClaimMode
        ? await claimOwnerApi({ name: name.trim(), email: email.trim(), password })
        : await loginApi({ email: email.trim(), password });
      setPassword('');
      await onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível entrar. Verifique seus dados.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-[#000000] text-[#F4F4F5] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#0A0A0C] border border-white/12 rounded-2xl p-6 sm:p-8 shadow-2xl space-y-6">
        <div className="flex flex-col items-center text-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-[#F4F4F5] text-[#000000] flex items-center justify-center shadow-sm">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M4 5h16l-5.5 7.2v5.3l-5 2v-7.3L4 5z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <h1 className="font-display text-xl font-bold tracking-tight text-white">VektorFunnel</h1>
            <p className="text-xs text-[#A1A1AA] mt-1">
              {isClaimMode
                ? 'Configure a conta principal (Dono) para proteger o workspace.'
                : 'Entre com seu e-mail e senha para acessar suas empresas e funis.'}
            </p>
          </div>
        </div>

        {authStatus.needsClaimInProd && (
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200 flex items-start gap-2">
            <Shield className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <span>Ambiente de produção protegido: crie a conta de administrador para liberar o acesso.</span>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
            {error}
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3.5">
          {isClaimMode && (
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-[#D4D4D8]">Seu nome</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex: Ana Paula"
                className="w-full px-3 py-2.5 text-sm bg-[#111114] border border-white/15 rounded-lg text-white placeholder-[#71717A] focus:outline-none focus:border-white/40"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#D4D4D8]">E-mail</label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="voce@empresa.com"
              className="w-full px-3 py-2.5 text-sm bg-[#111114] border border-white/15 rounded-lg text-white placeholder-[#71717A] focus:outline-none focus:border-white/40"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#D4D4D8]">Senha</label>
            <input
              type="password"
              required
              minLength={isClaimMode ? 6 : 1}
              autoComplete={isClaimMode ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isClaimMode ? 'Mínimo 6 caracteres' : 'Sua senha'}
              className="w-full px-3 py-2.5 text-sm bg-[#111114] border border-white/15 rounded-lg text-white placeholder-[#71717A] focus:outline-none focus:border-white/40"
            />
          </div>

          <button
            type="submit"
            disabled={busy}
            className="w-full py-2.5 px-4 bg-[#F4F4F5] hover:bg-white disabled:opacity-60 text-[#000000] text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer mt-2"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
            {isClaimMode ? 'Criar conta principal e entrar' : 'Entrar no VektorFunnel'}
          </button>
        </form>

        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="w-full py-2 px-3 text-xs font-medium text-[#A1A1AA] hover:text-white bg-transparent border border-white/12 hover:border-white/25 rounded-lg transition-colors cursor-pointer"
          >
            Voltar para o workspace sem entrar
          </button>
        )}

        <p className="text-[11px] text-center text-[#71717A]">
          Sessão mantida apenas em memória e validada pelo servidor.
        </p>
      </div>
    </div>
  );
}
