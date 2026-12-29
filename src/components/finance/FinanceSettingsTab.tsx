import { useState } from 'react';
import {
  Database,
  Download,
  History,
  Save,
  Shield,
  Upload,
  UserPlus,
} from 'lucide-react';
import { generateMysqlSchemaSql, PHP_MYSQL_API_CONTRACT } from '../../finance/apiAdapter.ts';
import { generateId, hashPassword } from '../../finance/crypto.ts';
import type { FinanceActor } from '../../finance/db.ts';
import {
  createBackupSnapshot,
  restoreBackupSnapshot,
  saveSettings,
  saveUser,
} from '../../finance/db.ts';
import {
  downloadJsonBackup,
  downloadSqlSchema,
} from '../../finance/exporters.ts';
import type {
  FinanceDataset,
  FinanceRole,
  FinanceSettings,
  RolePermissions,
} from '../../finance/types.ts';
import {
  FINANCE_ROLE_DESCRIPTIONS,
  FINANCE_ROLE_LABELS,
} from '../../finance/types.ts';

interface Props {
  data: FinanceDataset;
  actor: FinanceActor;
  perms: RolePermissions;
  onChanged: () => Promise<void>;
  onNotify: (msg: string) => void;
}

const inputCls =
  'w-full rounded-lg border border-slate-200 dark:border-white/15 bg-slate-50 dark:bg-[#07111e] px-3 py-2 text-sm text-[#062b55] dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#ff7a00]/40 focus:border-[#ff7a00]';
const labelCls = 'block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1';

export function FinanceSettingsTab({
  data,
  actor,
  perms,
  onChanged,
  onNotify,
}: Props) {
  const [settingsForm, setSettingsForm] = useState<FinanceSettings>({
    ...data.settings,
    profitAllocation: { ...data.settings.profitAllocation },
  });
  const [savingSettings, setSavingSettings] = useState(false);

  const [newUser, setNewUser] = useState({
    fullName: '',
    email: '',
    role: 'cashier' as FinanceRole,
    password: '',
  });
  const [creatingUser, setCreatingUser] = useState(false);

  const allocTotal =
    Number(settingsForm.profitAllocation.reinvestment || 0) +
    Number(settingsForm.profitAllocation.reserve || 0) +
    Number(settingsForm.profitAllocation.partners || 0) +
    Number(settingsForm.profitAllocation.innovation || 0) +
    Number(settingsForm.profitAllocation.marketing || 0);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveSettings(
        {
          ...settingsForm,
          initialCapital: Math.max(0, Math.round(Number(settingsForm.initialCapital || 0))),
          lowBalanceThreshold: Math.max(0, Math.round(Number(settingsForm.lowBalanceThreshold || 0))),
          excessiveExpenseThreshold: Math.max(
            0,
            Math.round(Number(settingsForm.excessiveExpenseThreshold || 0)),
          ),
          monthlyExpenseLimit: Math.max(0, Math.round(Number(settingsForm.monthlyExpenseLimit || 0))),
        },
        actor,
      );
      await onChanged();
      onNotify('Paramètres financiers et répartition des bénéfices sauvegardés.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur de sauvegarde.');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newUser.password.length < 8) {
      onNotify('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    setCreatingUser(true);
    try {
      const { salt, hash } = await hashPassword(newUser.password);
      await saveUser(
        {
          id: generateId('USR'),
          fullName: newUser.fullName.trim(),
          email: newUser.email.trim().toLowerCase(),
          role: newUser.role,
          active: true,
          passwordSalt: salt,
          passwordHash: hash,
          createdAt: new Date().toISOString(),
          lastLoginAt: null,
        },
        actor,
        true,
      );
      await onChanged();
      setNewUser({ fullName: '', email: '', role: 'cashier', password: '' });
      onNotify('Utilisateur créé avec mot de passe chiffré localement.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Erreur création utilisateur.');
    } finally {
      setCreatingUser(false);
    }
  };

  const handleBackup = async () => {
    try {
      const snapshot = await createBackupSnapshot(actor);
      downloadJsonBackup(snapshot);
      await onChanged();
      onNotify('Sauvegarde JSON complète téléchargée.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sauvegarde refusée.');
    }
  };

  const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      await restoreBackupSnapshot(parsed, actor);
      await onChanged();
      onNotify('Données restaurées avec succès depuis la sauvegarde.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Fichier de sauvegarde invalide.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      {/* Capital Initial, Alertes & Répartition */}
      {perms.canManageSettings && (
        <form
          onSubmit={handleSaveSettings}
          className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
                Capital initial, alertes &amp; répartition des bénéfices
              </h2>
              <p className="text-xs text-slate-500">
                Réglages réservés au Directeur général.
              </p>
            </div>
            <button
              type="submit"
              disabled={savingSettings || Math.round(allocTotal) !== 100}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] disabled:opacity-50 px-4 py-2 text-xs font-bold text-white"
            >
              <Save className="h-3.5 w-3.5" />
              <span>Enregistrer</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            <div>
              <label className={labelCls}>Capital initial (FBu)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={settingsForm.initialCapital}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    initialCapital: Number(e.target.value),
                  })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Date du capital initial</label>
              <input
                type="date"
                value={settingsForm.initialCapitalDate}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, initialCapitalDate: e.target.value })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Note / origine du capital</label>
              <input
                value={settingsForm.initialCapitalNote}
                onChange={(e) =>
                  setSettingsForm({ ...settingsForm, initialCapitalNote: e.target.value })
                }
                placeholder="Ex. Apport fondateur"
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Alerte solde faible (FBu)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={settingsForm.lowBalanceThreshold}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    lowBalanceThreshold: Number(e.target.value),
                  })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Alerte dépense unitaire excessive (FBu)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={settingsForm.excessiveExpenseThreshold}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    excessiveExpenseThreshold: Number(e.target.value),
                  })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className={labelCls}>Plafond mensuel de dépenses (FBu)</label>
              <input
                type="number"
                min={0}
                step={1}
                value={settingsForm.monthlyExpenseLimit}
                onChange={(e) =>
                  setSettingsForm({
                    ...settingsForm,
                    monthlyExpenseLimit: Number(e.target.value),
                  })
                }
                className={inputCls}
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-white/10 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#062b55] dark:text-white">
                Répartition configurable des bénéfices positifs
              </span>
              <span
                className={`font-mono-tabular font-bold ${
                  Math.round(allocTotal) === 100 ? 'text-emerald-600' : 'text-red-600'
                }`}
              >
                Total : {allocTotal} % (doit égaler 100 %)
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
              {(
                [
                  ['reinvestment', 'Réinvestissement %'],
                  ['reserve', 'Réserve %'],
                  ['partners', 'Associés %'],
                  ['innovation', 'Innovation %'],
                  ['marketing', 'Marketing %'],
                ] as const
              ).map(([key, label]) => (
                <div key={key}>
                  <label className={labelCls}>{label}</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={settingsForm.profitAllocation[key]}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        profitAllocation: {
                          ...settingsForm.profitAllocation,
                          [key]: Number(e.target.value),
                        },
                      })
                    }
                    className={inputCls}
                  />
                </div>
              ))}
            </div>
          </div>
        </form>
      )}

      {/* Gestion des utilisateurs */}
      {perms.canManageUsers && (
        <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#ff7a00]" />
            <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
              Gestion des utilisateurs et rôles ({data.users.length})
            </h2>
          </div>

          <form
            onSubmit={handleAddUser}
            className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 dark:bg-white/5 p-4 rounded-xl"
          >
            <input
              required
              placeholder="Nom complet"
              value={newUser.fullName}
              onChange={(e) => setNewUser({ ...newUser, fullName: e.target.value })}
              className={inputCls}
            />
            <input
              required
              type="email"
              placeholder="E-mail / identifiant"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              className={inputCls}
            />
            <select
              value={newUser.role}
              onChange={(e) =>
                setNewUser({ ...newUser, role: e.target.value as FinanceRole })
              }
              className={inputCls}
            >
              {(Object.keys(FINANCE_ROLE_LABELS) as FinanceRole[]).map((r) => (
                <option key={r} value={r}>
                  {FINANCE_ROLE_LABELS[r]}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                required
                type="password"
                minLength={8}
                placeholder="Mot de passe (8+)"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className={inputCls}
              />
              <button
                type="submit"
                disabled={creatingUser}
                className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-[#ff7a00] hover:bg-[#ff9d2e] px-3 py-2 text-xs font-bold text-white"
              >
                <UserPlus className="h-3.5 w-3.5" />
              </button>
            </div>
          </form>

          <div className="divide-y divide-slate-100 dark:divide-white/8 text-xs">
            {data.users.map((u) => (
              <div
                key={u.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <div className="font-bold text-[#062b55] dark:text-white">
                    {u.fullName}{' '}
                    <span className="font-normal text-slate-400">({u.email})</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {FINANCE_ROLE_LABELS[u.role]} — {FINANCE_ROLE_DESCRIPTIONS[u.role]}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`font-semibold ${
                      u.active ? 'text-emerald-600' : 'text-red-500'
                    }`}
                  >
                    {u.active ? 'Actif' : 'Désactivé'}
                  </span>
                  {u.id !== actor.id && (
                    <button
                      type="button"
                      onClick={async () => {
                        await saveUser({ ...u, active: !u.active }, actor, false);
                        await onChanged();
                        onNotify(`Compte ${u.fullName} ${u.active ? 'désactivé' : 'réactivé'}.`);
                      }}
                      className="rounded-lg border border-slate-200 dark:border-white/15 px-2.5 py-1 text-[11px] font-semibold"
                    >
                      {u.active ? 'Désactiver' : 'Réactiver'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sauvegarde, Restauration & Architecture PHP/MySQL */}
      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-[#062b55] dark:text-[#ff7a00]" />
          <h2 className="font-display text-base font-bold text-[#062b55] dark:text-white">
            Sauvegarde hors ligne &amp; migration PHP / MySQL
          </h2>
        </div>
        <p className="text-xs text-slate-600 dark:text-slate-300">
          Les données fonctionnent actuellement en local via <strong>IndexedDB</strong>. L’architecture est prête pour une migration vers <strong>PHP / MySQL</strong> ({PHP_MYSQL_API_CONTRACT.baseUrl}) avec requêtes préparées PDO et synchronisation REST.
        </p>
        <div className="flex flex-wrap gap-2.5">
          {perms.canBackupRestore && (
            <>
              <button
                type="button"
                onClick={handleBackup}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#062b55] hover:bg-[#0b3c73] px-3.5 py-2 text-xs font-semibold text-white"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Exporter sauvegarde JSON</span>
              </button>
              <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-white/15 px-3.5 py-2 text-xs font-semibold cursor-pointer hover:bg-slate-50 dark:hover:bg-white/10">
                <Upload className="h-3.5 w-3.5 text-[#ff7a00]" />
                <span>Restaurer depuis JSON</span>
                <input
                  type="file"
                  accept="application/json,.json"
                  onChange={handleRestore}
                  className="hidden"
                />
              </label>
            </>
          )}
          <button
            type="button"
            onClick={() => {
              downloadSqlSchema(generateMysqlSchemaSql());
              onNotify('Schéma SQL MySQL téléchargé.');
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#ff7a00]/40 text-[#ff7a00] hover:bg-[#ff7a00]/10 px-3.5 py-2 text-xs font-semibold"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Schéma SQL PHP/MySQL</span>
          </button>
        </div>
      </section>

      {/* Historique des modifications */}
      <section className="rounded-2xl bg-white dark:bg-[#0d1b2b] border border-slate-200 dark:border-white/10 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-white/10 flex items-center gap-2">
          <History className="h-4 w-4 text-[#ff7a00]" />
          <h2 className="font-display text-sm font-bold text-[#062b55] dark:text-white">
            Historique des modifications ({data.auditLogs.length})
          </h2>
        </div>
        {data.auditLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            Aucune opération journalisée pour l’instant.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-white/5 text-[10px] uppercase text-slate-500 sticky top-0">
                <tr>
                  <th className="py-2.5 pl-5 pr-3">Date &amp; heure</th>
                  <th className="py-2.5 px-3">Acteur</th>
                  <th className="py-2.5 px-3">Action</th>
                  <th className="py-2.5 pl-3 pr-5">Détails</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {data.auditLogs.slice(0, 100).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 pl-5 pr-3 font-mono-tabular whitespace-nowrap text-slate-500">
                      {new Date(log.timestamp).toLocaleString('fr-FR')}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-semibold text-[#062b55] dark:text-white">
                        {log.actorName}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {log.actorRole === 'system'
                          ? 'Système'
                          : FINANCE_ROLE_LABELS[log.actorRole]}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-[#ff7a00] whitespace-nowrap">
                      {log.action}
                    </td>
                    <td className="py-2.5 pl-3 pr-5 text-slate-600 dark:text-slate-300">
                      {log.details}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
