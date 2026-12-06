import React, { useState } from 'react';
import {
  AlertTriangle,
  Download,
  FileText,
  Lock,
  Moon,
  Printer,
  Shield,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '../db/database';
import { useFaline } from '../context/FalineContext';
import { createPasswordVerifier } from '../services/cryptoService';
import {
  createEncryptedBackupFile,
  restoreEncryptedBackup,
  wipeAllLocalData,
} from '../services/backupService';
import { triggerFileDownload } from '../services/exportService';
import { calculatePeriodSummary } from '../services/financeEngine';
import { formatCurrencyBRL, formatDateBR, parseMoneyToCents, toMonthKey } from '../utils/formatters';
import { Button, Card } from '../components/ui/Primitives';

export function ProfilePage() {
  const { profile, settings, transactions, debts, setTheme, lockApp } = useFaline();

  const [name, setName] = useState(profile?.name ?? '');
  const [income, setIncome] = useState(
    profile?.monthlyNetIncomeCents ? (profile.monthlyNetIncomeCents / 100).toFixed(2) : '',
  );
  const [newPassword, setNewPassword] = useState('');
  const [backupPassword, setBackupPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  const currentMonth = toMonthKey(new Date());
  const monthSummary = calculatePeriodSummary(
    transactions.filter((t) => toMonthKey(t.date) === currentMonth),
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    await db.profile.update('default', {
      name: name.trim(),
      monthlyNetIncomeCents: parseMoneyToCents(income),
      updatedAt: new Date().toISOString(),
    });
    setStatusMessage('Perfil atualizado com sucesso.');
    setErrorMessage('');
  };

  const handleSetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.trim().length < 4) {
      setErrorMessage('A senha deve ter pelo menos 4 caracteres.');
      return;
    }
    const { saltBase64, verifierBase64 } = await createPasswordVerifier(newPassword.trim());
    await db.settings.update('default', {
      encryptionEnabled: true,
      passwordSalt: saltBase64,
      passwordVerifier: verifierBase64,
      updatedAt: new Date().toISOString(),
    });
    setNewPassword('');
    setStatusMessage('Senha de proteção configurada com criptografia AES-GCM.');
    setErrorMessage('');
  };

  const handleExportBackup = async () => {
    setErrorMessage('');
    try {
      const content = await createEncryptedBackupFile(backupPassword);
      triggerFileDownload(
        content,
        `faline-backup-${toMonthKey()}.faline-backup`,
        'application/json',
      );
      setBackupPassword('');
      setStatusMessage('Backup criptografado exportado! Guarde-o no app Arquivos do seu iPhone.');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao gerar backup.');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage('');
    try {
      const text = await file.text();
      const res = await restoreEncryptedBackup(text, restorePassword, 'replace');
      setRestorePassword('');
      setStatusMessage(
        `Backup restaurado com segurança (${res.importedTransactions} movimentações).`,
      );
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Erro ao restaurar backup.');
    }
  };

  const handleWipeAll = async () => {
    const confirmed = window.confirm(
      'ATENÇÃO: Esta ação apagará todos os dados locais da Faline de forma irreversível. Recomendamos fazer um backup antes. Deseja realmente continuar?',
    );
    if (!confirmed) return;
    await wipeAllLocalData();
    setStatusMessage('Todos os dados locais foram removidos.');
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Perfil e Segurança</h1>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => setTheme(settings?.theme === 'dark' ? 'light' : 'dark')}
        >
          {settings?.theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          {settings?.theme === 'dark' ? 'Modo claro' : 'Modo escuro'}
        </Button>
      </div>

      {statusMessage && (
        <div className="rounded-xl bg-status-success/15 p-3 text-xs font-medium text-status-success">
          {statusMessage}
        </div>
      )}
      {errorMessage && (
        <div className="rounded-xl bg-status-danger/15 p-3 text-xs font-medium text-status-danger">
          {errorMessage}
        </div>
      )}

      {/* Dados da usuária */}
      <Card>
        <h2 className="mb-3 text-sm font-semibold">Seus dados</h2>
        <form onSubmit={handleSaveProfile} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs text-faline-taupe">Nome</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Seu nome"
                className="w-full rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-faline-taupe">Renda líquida mensal (R$)</label>
              <input
                type="text"
                inputMode="decimal"
                value={income}
                onChange={(e) => setIncome(e.target.value)}
                placeholder="0,00"
                className="w-full rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
              />
            </div>
          </div>
          <Button type="submit" size="sm">
            Salvar alterações
          </Button>
        </form>
      </Card>

      {/* Segurança */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
            <h2 className="text-sm font-semibold">Proteção de acesso</h2>
          </div>
          {settings?.encryptionEnabled && (
            <Button size="sm" variant="secondary" onClick={lockApp}>
              <Lock className="h-3.5 w-3.5" />
              Bloquear agora
            </Button>
          )}
        </div>
        <form onSubmit={handleSetPassword} className="flex gap-2">
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder={
              settings?.encryptionEnabled ? 'Nova senha (mín. 4 caracteres)' : 'Definir senha local'
            }
            className="flex-1 rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          <Button type="submit" size="sm">
            Salvar senha
          </Button>
        </form>
      </Card>

      {/* Backup criptografado */}
      <Card className="space-y-3">
        <div className="flex items-center gap-2">
          <Download className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
          <h2 className="text-sm font-semibold">Backup criptografado e recuperação</h2>
        </div>
        <div className="flex items-start gap-2 rounded-xl bg-status-warning/10 p-2.5 text-[11px] text-faline-coffee dark:text-zinc-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-status-warning" />
          <span>
            Dados locais de uma PWA podem ser removidos pelo sistema operacional ou navegador se o
            armazenamento ficar cheio. Faça backups periódicos e salve no app Arquivos do iPhone.
            {settings?.lastBackupAt &&
              ` Último backup: ${formatDateBR(settings.lastBackupAt.slice(0, 10))}.`}
          </span>
        </div>

        <div className="flex gap-2">
          <input
            type="password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            placeholder="Senha para cifrar o backup"
            className="flex-1 rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          <Button size="sm" onClick={handleExportBackup}>
            <Download className="h-4 w-4" />
            Exportar
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-t border-border-soft pt-3 dark:border-zinc-800">
          <input
            type="password"
            value={restorePassword}
            onChange={(e) => setRestorePassword(e.target.value)}
            placeholder="Senha do arquivo de backup"
            className="flex-1 rounded-xl border border-border-soft bg-faline-cream/40 px-3 py-2 text-sm dark:border-zinc-700 dark:bg-zinc-800"
          />
          <label className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-xl bg-faline-beige/40 px-3 py-1.5 text-sm font-medium text-faline-coffee hover:bg-faline-beige/60 dark:bg-zinc-800 dark:text-faline-cream">
            <Upload className="h-4 w-4" />
            Restaurar
            <input
              type="file"
              accept=".faline-backup,.json"
              onChange={handleImportBackup}
              className="sr-only"
            />
          </label>
        </div>
      </Card>

      {/* Fechamento mensal / Impressão */}
      <Card className="space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
            <h2 className="text-sm font-semibold">Fechamento do mês ({currentMonth})</h2>
          </div>
          <Button size="sm" variant="secondary" onClick={() => window.print()} className="no-print">
            <Printer className="h-3.5 w-3.5" />
            Imprimir / PDF
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-xl bg-faline-cream/60 p-2.5 dark:bg-zinc-800">
            <span className="text-[10px] text-faline-taupe">Receitas</span>
            <p className="font-semibold text-status-success">
              {formatCurrencyBRL(monthSummary.incomeCents)}
            </p>
          </div>
          <div className="rounded-xl bg-faline-cream/60 p-2.5 dark:bg-zinc-800">
            <span className="text-[10px] text-faline-taupe">Consumo</span>
            <p className="font-semibold">{formatCurrencyBRL(monthSummary.consumptionCents)}</p>
          </div>
          <div className="rounded-xl bg-faline-cream/60 p-2.5 dark:bg-zinc-800">
            <span className="text-[10px] text-faline-taupe">Taxa economia</span>
            <p className="font-semibold">{monthSummary.savingsRatePct}%</p>
          </div>
          <div className="rounded-xl bg-faline-cream/60 p-2.5 dark:bg-zinc-800">
            <span className="text-[10px] text-faline-taupe">Dívidas quitadas</span>
            <p className="font-semibold">
              {debts.filter((d) => d.status === 'paid').length}
            </p>
          </div>
        </div>
      </Card>

      {/* Ajuda iPhone PWA */}
      <Card className="space-y-2 no-print">
        <div className="flex items-center gap-2">
          <Smartphone className="h-4 w-4 text-faline-deep dark:text-faline-blue" />
          <h2 className="text-sm font-semibold">Como instalar no iPhone (PWA)</h2>
        </div>
        <ol className="list-inside list-decimal space-y-1 text-xs text-faline-taupe dark:text-zinc-400">
          <li>Acesse a Faline pelo navegador <strong>Safari</strong> no iPhone.</li>
          <li>Toque no ícone de <strong>Compartilhar</strong> (quadrado com seta para cima).</li>
          <li>Role as opções e selecione <strong>Adicionar à Tela de Início</strong>.</li>
          <li>Confirme tocando em <strong>Adicionar</strong> no canto superior direito.</li>
        </ol>
      </Card>

      {/* Exclusão integral */}
      <Card className="border-status-danger/30 no-print">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-status-danger">Apagar todos os dados</p>
            <p className="text-xs text-faline-taupe">
              Remove definitivamente todas as contas, movimentações e configurações deste aparelho.
            </p>
          </div>
          <Button variant="danger" size="sm" onClick={handleWipeAll}>
            <Trash2 className="h-4 w-4" />
            Excluir tudo
          </Button>
        </div>
      </Card>
    </div>
  );
}
