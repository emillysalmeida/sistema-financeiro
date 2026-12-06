import React, { useState } from 'react';
import { Lock } from 'lucide-react';
import { useFaline } from '../../context/FalineContext';
import { FalineLogo } from '../brand/FalineLogo';
import { Button, Card } from '../ui/Primitives';

export function LockScreen() {
  const { unlockApp } = useFaline();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setChecking(true);
    try {
      const ok = await unlockApp(password);
      if (!ok) {
        setError('Senha incorreta. Tente novamente.');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-faline-cream px-4 dark:bg-zinc-950">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex flex-col items-center">
          <FalineLogo variant="main" size="lg" />
        </div>
        <Card className="p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="flex items-center gap-2 text-faline-deep dark:text-faline-blue">
              <Lock className="h-5 w-5" />
              <h1 className="text-base font-semibold text-faline-coffee dark:text-faline-cream">
                Aplicativo bloqueado
              </h1>
            </div>
            <p className="text-sm text-faline-taupe dark:text-zinc-400">
              Digite sua senha local para acessar seus dados financeiros.
            </p>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Sua senha"
              autoFocus
              required
              className="w-full rounded-xl border border-border-soft bg-faline-cream/50 px-3.5 py-2.5 outline-none focus:border-faline-deep dark:border-zinc-700 dark:bg-zinc-800"
            />
            {error && <p className="text-sm text-status-danger">{error}</p>}
            <Button type="submit" className="w-full" disabled={checking}>
              {checking ? 'Verificando...' : 'Desbloquear'}
            </Button>
          </form>
        </Card>
      </div>
    </div>
  );
}
