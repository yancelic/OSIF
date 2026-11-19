import assert from 'assert';

const EXACT_ANDROID_NPE =
  "Call to function 'NativeDatabase.execAsync' has been rejected.\n→ Caused by:\njava.lang.NullPointerException:\njava.lang.NullPointerException";

interface StoredContact {
  id: string;
  name: string;
  birth_month: number;
  birth_day: number;
  birth_year: number | null;
  priority_tier: number;
  gift_status: string;
  clothing_size: string | null;
  shoe_size: string | null;
  notes: string | null;
  event_type: string | null;
  target_budget: number | null;
  spent_amount: number | null;
  custom_notification_days: string | null;
  custom_notification_time: string | null;
  buy_gift: number | null;
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function createMockSQLiteEnvironment() {
  const store = {
    contacts: new Map<string, StoredContact>(),
    gift_tags: new Map<string, any>(),
    gift_history: new Map<string, any>(),
    app_settings: new Map<string, string>(),
  };

  const openCalls: { dbName: string; options: any; db: any }[] = [];
  let inFlightSqlOps = 0;
  let maxConcurrentSqlOps = 0;
  let nextHandleShouldFailFirstExec = false;
  let failNextRunWithSyntaxError = false;

  const trackSqlOp = async <T>(fn: () => Promise<T>): Promise<T> => {
    inFlightSqlOps++;
    if (inFlightSqlOps > maxConcurrentSqlOps) {
      maxConcurrentSqlOps = inFlightSqlOps;
    }
    try {
      await delay(5);
      return await fn();
    } finally {
      inFlightSqlOps--;
    }
  };

  const createHandle = (id: number) => {
    let closed = false;
    let poisoned = false;
    let inTransaction = false;
    let closeCount = 0;
    let schemaInitCount = 0;
    let pragmaCount = 0;

    const ensureAlive = () => {
      if (poisoned) {
        throw new Error(EXACT_ANDROID_NPE);
      }
      if (closed) {
        throw new Error('Access to closed resource');
      }
    };

    const handle = {
      id,
      get closeCount() {
        return closeCount;
      },
      get schemaInitCount() {
        return schemaInitCount;
      },
      get pragmaCount() {
        return pragmaCount;
      },
      poison() {
        poisoned = true;
      },
      async closeAsync() {
        closeCount++;
        closed = true;
      },
      async execAsync(source: string) {
        return trackSqlOp(async () => {
          if (nextHandleShouldFailFirstExec) {
            nextHandleShouldFailFirstExec = false;
            throw new Error(EXACT_ANDROID_NPE);
          }
          ensureAlive();
          if (inTransaction && /PRAGMA\s+journal_mode/i.test(source)) {
            throw new Error('cannot change into wal mode from within a transaction');
          }
          if (/PRAGMA\s+busy_timeout/i.test(source)) {
            pragmaCount++;
          }
          if (/CREATE TABLE IF NOT EXISTS contacts/i.test(source)) {
            schemaInitCount++;
          }
        });
      },
      async getAllAsync<T>(source: string, params: any[] = []): Promise<T[]> {
        return trackSqlOp(async () => {
          ensureAlive();
          if (source.startsWith('PRAGMA table_info(contacts)')) {
            return [
              { name: 'id' },
              { name: 'name' },
              { name: 'birth_month' },
              { name: 'birth_day' },
              { name: 'birth_year' },
              { name: 'priority_tier' },
              { name: 'gift_status' },
              { name: 'clothing_size' },
              { name: 'shoe_size' },
              { name: 'notes' },
              { name: 'event_type' },
              { name: 'target_budget' },
              { name: 'spent_amount' },
              { name: 'custom_notification_days' },
              { name: 'custom_notification_time' },
              { name: 'buy_gift' },
            ] as unknown as T[];
          }
          if (source.includes('FROM contacts')) {
            return Array.from(store.contacts.values()) as unknown as T[];
          }
          if (source.includes('FROM gift_tags')) {
            if (params.length > 0) {
              return Array.from(store.gift_tags.values()).filter(
                (t) => t.contact_id === params[0]
              ) as unknown as T[];
            }
            return Array.from(store.gift_tags.values()) as unknown as T[];
          }
          if (source.includes('FROM gift_history')) {
            if (params.length > 0) {
              return Array.from(store.gift_history.values()).filter(
                (h) => h.contact_id === params[0]
              ) as unknown as T[];
            }
            return Array.from(store.gift_history.values()) as unknown as T[];
          }
          return [];
        });
      },
      async getFirstAsync<T>(source: string, params: any[] = []): Promise<T | null> {
        return trackSqlOp(async () => {
          ensureAlive();
          if (source.includes('FROM app_settings WHERE key = ?')) {
            const val = store.app_settings.get(params[0]);
            return val !== undefined ? ({ value: val } as unknown as T) : null;
          }
          if (source.includes('FROM contacts WHERE id = ?')) {
            return (store.contacts.get(params[0]) ?? null) as unknown as T | null;
          }
          if (source.includes('FROM gift_tags WHERE id = ?')) {
            return (store.gift_tags.get(params[0]) ?? null) as unknown as T | null;
          }
          if (source.includes('FROM gift_history WHERE id = ?')) {
            return (store.gift_history.get(params[0]) ?? null) as unknown as T | null;
          }
          return null;
        });
      },
      async runAsync(source: string, params: any[] = []): Promise<{ changes: number }> {
        return trackSqlOp(async () => {
          ensureAlive();
          if (failNextRunWithSyntaxError) {
            failNextRunWithSyntaxError = false;
            throw new Error('near "BAD": syntax error');
          }
          if (source.includes('INSERT OR REPLACE INTO app_settings')) {
            store.app_settings.set(params[0], params[1]);
            return { changes: 1 };
          }
          if (source.startsWith('INSERT INTO contacts')) {
            const [
              id,
              name,
              birth_month,
              birth_day,
              birth_year,
              priority_tier,
              gift_status,
              clothing_size,
              shoe_size,
              notes,
              event_type,
              target_budget,
              spent_amount,
              custom_notification_days,
              custom_notification_time,
              buy_gift,
            ] = params;
            store.contacts.set(id, {
              id,
              name,
              birth_month,
              birth_day,
              birth_year: birth_year ?? null,
              priority_tier: priority_tier ?? 2,
              gift_status: gift_status ?? 'not_started',
              clothing_size: clothing_size ?? null,
              shoe_size: shoe_size ?? null,
              notes: notes ?? null,
              event_type: event_type ?? 'birthday',
              target_budget: target_budget ?? null,
              spent_amount: spent_amount ?? null,
              custom_notification_days: custom_notification_days ?? null,
              custom_notification_time: custom_notification_time ?? null,
              buy_gift: buy_gift ?? 1,
            });
            return { changes: 1 };
          }
          if (source.startsWith('UPDATE contacts SET')) {
            const id = params[params.length - 1];
            const existing = store.contacts.get(id);
            if (!existing) return { changes: 0 };
            const setClause = source.slice('UPDATE contacts SET '.length, source.indexOf(' WHERE id = ?'));
            const assignments = setClause.split(', ');
            const updated: any = { ...existing };
            assignments.forEach((assign, idx) => {
              const col = assign.split(' = ')[0].trim();
              updated[col] = params[idx];
            });
            store.contacts.set(id, updated);
            return { changes: 1 };
          }
          if (source.startsWith('DELETE FROM contacts WHERE id = ?')) {
            const existed = store.contacts.delete(params[0]);
            return { changes: existed ? 1 : 0 };
          }
          if (source.startsWith('DELETE FROM contacts')) {
            const size = store.contacts.size;
            store.contacts.clear();
            return { changes: size };
          }
          if (source.startsWith('DELETE FROM gift_tags')) {
            const size = store.gift_tags.size;
            store.gift_tags.clear();
            return { changes: size };
          }
          if (source.startsWith('DELETE FROM gift_history')) {
            const size = store.gift_history.size;
            store.gift_history.clear();
            return { changes: size };
          }
          return { changes: 0 };
        });
      },
      async withTransactionAsync(task: () => Promise<void>) {
        ensureAlive();
        inTransaction = true;
        try {
          await task();
        } finally {
          inTransaction = false;
        }
      },
    };
    return handle;
  };

  const mockModule = {
    openDatabaseAsync: async (dbName: string, options?: any) => {
      await delay(5);
      const db = createHandle(openCalls.length + 1);
      openCalls.push({ dbName, options, db });
      return db;
    },
  };

  return {
    store,
    openCalls,
    get maxConcurrentSqlOps() {
      return maxConcurrentSqlOps;
    },
    setFailFirstExecOnNextOpen(val: boolean) {
      nextHandleShouldFailFirstExec = val;
    },
    setFailNextRunWithSyntaxError(val: boolean) {
      failNextRunWithSyntaxError = val;
    },
    mockModule,
  };
}

async function runTests() {
  console.log('--- Running Database Concurrency & NPE Resilience Tests ---');

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const Module = require('module');
  const originalRequire = Module.prototype.require;
  let activeEnv = createMockSQLiteEnvironment();

  Module.prototype.require = function (id: string, ...args: any[]) {
    if (id === 'expo-sqlite') {
      return activeEnv.mockModule;
    }
    return originalRequire.apply(this, [id, ...args]);
  };

  const loadFreshDatabase = () => {
    for (const key of Object.keys(require.cache)) {
      if (key.endsWith('database.ts') || key.includes('\\src\\database') || key.includes('/src/database')) {
        delete require.cache[key];
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('../src/database') as typeof import('../src/database');
  };

  try {
    // 1. Cold-start concurrency: single open with useNewConnection: true, single schema init, strictly serialized ops
    {
      activeEnv = createMockSQLiteEnvironment();
      activeEnv.store.app_settings.set('themeMode', 'dark');
      activeEnv.store.app_settings.set('language', 'tr');
      activeEnv.store.contacts.set('c1', {
        id: 'c1',
        name: 'Ahmet Yılmaz',
        birth_month: 5,
        birth_day: 20,
        birth_year: 1995,
        priority_tier: 1,
        gift_status: 'not_started',
        clothing_size: null,
        shoe_size: null,
        notes: null,
        event_type: 'birthday',
        target_budget: null,
        spent_amount: null,
        custom_notification_days: null,
        custom_notification_time: null,
        buy_gift: 1,
      });

      const dbMod = loadFreshDatabase();
      const [initDb, contacts, theme, lang] = await Promise.all([
        dbMod.initDatabase(),
        dbMod.getAllContactsSortedByUpcoming(new Date(2026, 4, 1)),
        dbMod.getAppSetting('themeMode'),
        dbMod.getAppSetting('language'),
      ]);

      assert.strictEqual(activeEnv.openCalls.length, 1, 'Expected exactly 1 openDatabaseAsync call on cold start');
      assert.deepStrictEqual(
        activeEnv.openCalls[0].options,
        { useNewConnection: true },
        'Expected openDatabaseAsync to use { useNewConnection: true }'
      );
      assert.strictEqual(activeEnv.openCalls[0].db.schemaInitCount, 1, 'Expected schema DDL to run once per handle');
      assert.strictEqual(activeEnv.openCalls[0].db.pragmaCount, 1, 'Expected PRAGMA setup to run once per handle');
      assert.strictEqual(activeEnv.maxConcurrentSqlOps, 1, 'Expected strictly serialized SQL execution');
      assert.ok(initDb);
      assert.strictEqual(contacts.length, 1);
      assert.strictEqual(contacts[0].name, 'Ahmet Yılmaz');
      assert.strictEqual(theme, 'dark');
      assert.strictEqual(lang, 'tr');
      console.log('PASS: Cold-start concurrent calls open once, init schema once, and serialize SQL ops');
    }

    // 2. Stale handle NPE recovery (mid-session)
    {
      activeEnv = createMockSQLiteEnvironment();
      activeEnv.store.contacts.set('c2', {
        id: 'c2',
        name: 'Zeynep Kaya',
        birth_month: 8,
        birth_day: 12,
        birth_year: 1998,
        priority_tier: 2,
        gift_status: 'searching',
        clothing_size: null,
        shoe_size: null,
        notes: null,
        event_type: 'birthday',
        target_budget: null,
        spent_amount: null,
        custom_notification_days: null,
        custom_notification_time: null,
        buy_gift: 1,
      });

      const dbMod = loadFreshDatabase();
      await dbMod.initDatabase();
      assert.strictEqual(activeEnv.openCalls.length, 1);

      // Simulate native HybridData getting released / throwing exact Android NullPointerException
      const firstHandle = activeEnv.openCalls[0].db;
      firstHandle.poison();

      const recoveredContacts = await dbMod.getAllContactsSortedByUpcoming(new Date(2026, 7, 1));
      assert.strictEqual(firstHandle.closeCount, 1, 'Broken handle should be closed during reset');
      assert.strictEqual(activeEnv.openCalls.length, 2, 'Should reopen a fresh database connection after NPE');
      assert.deepStrictEqual(activeEnv.openCalls[1].options, { useNewConnection: true });
      assert.strictEqual(activeEnv.openCalls[1].db.schemaInitCount, 1, 'Reopened handle should initialize schema');
      assert.strictEqual(recoveredContacts.length, 1);
      assert.strictEqual(recoveredContacts[0].name, 'Zeynep Kaya');
      console.log('PASS: Mid-session NativeDatabase NullPointerException resets handle, reopens, and recovers');
    }

    // 3. Startup configurePragmas NPE recovery
    {
      activeEnv = createMockSQLiteEnvironment();
      activeEnv.setFailFirstExecOnNextOpen(true);

      const dbMod = loadFreshDatabase();
      const db = await dbMod.initDatabase();
      assert.ok(db);
      assert.strictEqual(activeEnv.openCalls.length, 2, 'Should reopen when configurePragmas fails with NPE');
      assert.strictEqual(activeEnv.openCalls[0].db.closeCount, 1, 'Half-open handle should be closed on pragma error');
      assert.deepStrictEqual(activeEnv.openCalls[1].options, { useNewConnection: true });
      assert.strictEqual(activeEnv.openCalls[1].db.schemaInitCount, 1);
      console.log('PASS: Startup configurePragmas NPE recovers cleanly on retry');
    }

    // 4. Non-recoverable error propagation (validation & syntax error)
    {
      activeEnv = createMockSQLiteEnvironment();
      const dbMod = loadFreshDatabase();
      await dbMod.initDatabase();

      await assert.rejects(
        () =>
          dbMod.createContact({
            name: '   ',
            birth_month: 5,
            birth_day: 10,
            priority_tier: 1,
          }),
        /Kişi adı boş olamaz/
      );
      assert.strictEqual(activeEnv.openCalls.length, 1, 'Validation error must not reset connection');
      assert.strictEqual(activeEnv.openCalls[0].db.closeCount, 0);

      activeEnv.setFailNextRunWithSyntaxError(true);
      await assert.rejects(
        () =>
          dbMod.createContact({
            name: 'Mehmet Demir',
            birth_month: 6,
            birth_day: 15,
            priority_tier: 2,
          }),
        /syntax error/
      );
      assert.strictEqual(activeEnv.openCalls.length, 1, 'SQL syntax error must propagate without resetting connection');
      assert.strictEqual(activeEnv.openCalls[0].db.closeCount, 0);
      console.log('PASS: Non-recoverable validation and SQL syntax errors propagate without connection reset');
    }

    // 5. No deadlock & no PRAGMA-in-transaction during importFullDatabaseJSON
    {
      activeEnv = createMockSQLiteEnvironment();
      activeEnv.store.contacts.set('existing-1', {
        id: 'existing-1',
        name: 'Eski İsim',
        birth_month: 3,
        birth_day: 15,
        birth_year: 1990,
        priority_tier: 2,
        gift_status: 'not_started',
        clothing_size: null,
        shoe_size: null,
        notes: null,
        event_type: 'birthday',
        target_budget: null,
        spent_amount: null,
        custom_notification_days: null,
        custom_notification_time: null,
        buy_gift: 1,
      });

      const dbMod = loadFreshDatabase();
      const importPayload = JSON.stringify({
        contacts: [
          {
            id: 'existing-1',
            name: 'Güncel İsim',
            birth_month: 3,
            birth_day: 15,
            birth_year: 1990,
            priority_tier: 1,
            gift_status: 'ready',
          },
          {
            id: 'new-2',
            name: 'Yeni Kişi',
            birth_month: 9,
            birth_day: 1,
            priority_tier: 3,
          },
        ],
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Deadlock detected in importFullDatabaseJSON')), 2000)
      );
      const importResult = await Promise.race([
        dbMod.importFullDatabaseJSON(importPayload),
        timeoutPromise,
      ]);

      assert.strictEqual(importResult.contactsCount, 2);
      assert.strictEqual(activeEnv.store.contacts.get('existing-1')?.name, 'Güncel İsim');
      assert.strictEqual(activeEnv.store.contacts.get('existing-1')?.gift_status, 'ready');
      assert.strictEqual(activeEnv.store.contacts.get('new-2')?.name, 'Yeni Kişi');
      console.log('PASS: importFullDatabaseJSON updates existing contacts in transaction without deadlock or PRAGMA violation');
    }

    console.log('--- All Database Concurrency & NPE Resilience Tests Passed! ---');
  } finally {
    Module.prototype.require = originalRequire;
  }
}

runTests().catch((err) => {
  console.error('FAIL in verify-database-resilience:', err);
  process.exit(1);
});
