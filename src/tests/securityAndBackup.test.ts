import { describe, expect, it } from 'vitest';
import { FalineDatabase } from '../db/database';
import { ensureDatabaseSeeded } from '../db/seed';
import {
  createPasswordVerifier,
  decryptBackupWithPassword,
  encryptBackupWithPassword,
  verifyPasswordAndDeriveKey,
} from '../services/cryptoService';
import { validateBackupSnapshot } from '../services/backupService';

describe('Segurança, Criptografia e Backup', () => {
  it('valida senha correta e rejeita senha incorreta usando PBKDF2 + AES-GCM', async () => {
    const { saltBase64, verifierBase64 } = await createPasswordVerifier('Faline@2026');

    const validKey = await verifyPasswordAndDeriveKey('Faline@2026', saltBase64, verifierBase64);
    const invalidKey = await verifyPasswordAndDeriveKey('SenhaErrada', saltBase64, verifierBase64);

    expect(validKey).not.toBeNull();
    expect(invalidKey).toBeNull();
  });

  it('cifra e decifra backup com senha correta, e bloqueia senha incorreta ou payload corrompido', async () => {
    const payload = JSON.stringify({
      schemaVersion: 1,
      exportedAt: '2026-03-15T10:00:00.000Z',
      data: {
        accounts: [],
        transactions: [],
        categories: [],
      },
    });

    const envelope = await encryptBackupWithPassword(payload, 'MinhaSenhaForte');
    const decrypted = await decryptBackupWithPassword(envelope, 'MinhaSenhaForte');
    const validated = validateBackupSnapshot(JSON.parse(decrypted));

    expect(validated.schemaVersion).toBe(1);

    await expect(decryptBackupWithPassword(envelope, 'SenhaErrada')).rejects.toThrow();

    const corrupted = { ...envelope, payload: 'corrompido-base64' };
    await expect(decryptBackupWithPassword(corrupted, 'MinhaSenhaForte')).rejects.toThrow();
  });

  it('nova instalação em outro dispositivo inicia zerada e sem dados de outra instalação', async () => {
    const freshDb = new FalineDatabase('faline_fresh_device_test');
    await ensureDatabaseSeeded(freshDb);

    const txCount = await freshDb.transactions.count();
    const accounts = await freshDb.accounts.toArray();

    expect(txCount).toBe(0);
    expect(accounts.every((a) => a.initialBalanceCents === 0)).toBe(true);
    await freshDb.delete();
  });
});
