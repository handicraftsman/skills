# TigerStyle in TypeScript

## Assertion forms

- **always** (the default): `assert` from `node:assert` in Node, or this helper elsewhere. It throws, and TypeScript narrows on it.

  ```ts
  export function assert(condition: unknown, message?: string): asserts condition {
      if (!condition) throw new Error(message ?? "assertion failed");
  }
  ```

- **debug**: a separate `debugAssert` with the same signature, which the bundler strips from production builds (for example esbuild's `pure: ["debugAssert"]` with minification, or `--drop-labels=DEBUG` on `DEBUG: debugAssert(...)` statements).

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

Expected failures are return values, not exceptions; `throw` is reserved for assertions.

```ts
class Ledger {
    // ...
    transferCreate(transfer: Transfer): TransferResult {
        assert(transfer.amount > 0n);
        const debitAccountIndex = this.accountIndex(transfer.debitAccountId);
        const creditAccountIndex = this.accountIndex(transfer.creditAccountId);
        // A missing account is bad input, so it is a result the caller handles, not a throw.
        if (debitAccountIndex === undefined) return "accountMissing";
        if (creditAccountIndex === undefined) return "accountMissing";
        const debitAccount = this.accountGet(debitAccountIndex);
        if (debitAccount.closed) return "accountClosed";
        if (debitAccount.debitsPosted + transfer.amount > debitAccount.creditsPosted) {
            return "exceedsCredits";
        }
        applyValidated(this, transfer);
        return "ok";
    }
}
```

## no-recursion

**Status:** applies

```ts
const groupsMax = 1024;

function groupsCreditsPosted(groups: readonly Group[], groupIndexRoot: number): bigint {
    assert(groupIndexRoot < groups.length);
    // An explicit stack of fixed capacity bounds the walk where recursion would not.
    const stack: number[] = [groupIndexRoot];
    let creditsPosted = 0n;
    for (let visitedCount = 0; stack.length > 0; visitedCount += 1) {
        assert(visitedCount < groupsMax);
        const groupIndex = stack.pop();
        assert(groupIndex !== undefined);
        const group = groups[groupIndex];
        assert(group !== undefined);
        creditsPosted += group.creditsPosted;
        assert(stack.length + group.childrenCount <= groupsMax);
        stack.push(...group.childIndexes.slice(0, group.childrenCount));
    }
    return creditsPosted;
}
```

## bounded-loops

**Status:** applies

```ts
function transfersCreate(ledger: Ledger, transfers: readonly Transfer[]): TransferResult[] {
    // The bound is checked up front so the loop below cannot run away on bad input.
    assert(transfers.length <= batchTransfersMax);
    const results: TransferResult[] = [];
    for (let index = 0; index < transfers.length; index += 1) {
        const transfer = transfers[index];
        assert(transfer !== undefined);
        results.push(ledger.transferCreate(transfer));
    }
    assert(results.length === transfers.length);
    return results;
}
```

## centralize-control-flow

**Status:** applies

```ts
function transferCommit(ledger: Ledger, transfer: Transfer): TransferResult {
    const debitAccountIndex = ledger.accountIndex(transfer.debitAccountId);
    assert(debitAccountIndex !== undefined);
    const debitAccount = ledger.accountGet(debitAccountIndex);
    // The helper only computes the new total, so all branching and mutation stay here.
    const debitsPostedNext = transferCommitDebits(debitAccount.debitsPosted, transfer.amount);
    if (debitsPostedNext > debitAccount.creditsPosted) return "exceedsCredits";
    debitAccount.debitsPosted = debitsPostedNext;
    return "ok";
}

function transferCommitDebits(debitsPosted: bigint, amount: bigint): bigint {
    assert(amount > 0n);
    return debitsPosted + amount;
}
```

## split-compound-conditions

**Status:** applies

Instead of:

```ts
if (debitAccount.ledger !== transfer.ledger || creditAccount.ledger !== transfer.ledger) {
    return "ledgersDiffer";
}
```

Write:

```ts
// Each case gets its own branch so the unhandled combination cannot hide.
if (debitAccount.ledger === transfer.ledger) {
    if (creditAccount.ledger === transfer.ledger) {
        assert(debitAccount.ledger === creditAccount.ledger);
    } else {
        return "ledgersDiffer";
    }
} else {
    return "ledgersDiffer";
}
```

## positive-invariants

**Status:** applies

Instead of:

```ts
if (accountIndex >= ledger.accountsCount) return undefined;
return ledger.accounts[accountIndex];
```

Write:

```ts
// The comparison reads the same way as the loop that produced the index.
if (accountIndex < ledger.accountsCount) {
    return ledger.accounts[accountIndex];
} else {
    return undefined;
}
```

## own-pace

**Status:** applies

```ts
class Server {
    readonly inbox = new TransferRing(batchTransfersMax);
    readonly ledger = new Ledger();

    onMessage(transfer: Transfer): boolean {
        // The handler only enqueues, so a burst of messages cannot starve the tick loop.
        if (this.inbox.count < batchTransfersMax) {
            this.inbox.push(transfer);
            return true;
        } else {
            return false;
        }
    }

    tick(): TransferResult[] {
        const batch = this.inbox.drain(batchTransfersMax);
        assert(batch.length <= batchTransfersMax);
        return transfersCreate(this.ledger, batch);
    }
}
```

## static-allocation

**Status:** relaxed: preallocate typed arrays and fixed-size ring buffers at startup, and do not allocate in hot loops or per-event handlers.

```ts
class TransferRing {
    readonly transfers: (Transfer | undefined)[];
    head = 0;
    count = 0;

    constructor(capacity: number) {
        assert(Number.isSafeInteger(capacity));
        assert(capacity > 0);
        // All slots are sized once here so the push path never grows the array.
        this.transfers = new Array<Transfer | undefined>(capacity).fill(undefined);
    }

    push(transfer: Transfer): void {
        assert(this.count < this.transfers.length);
        this.transfers[(this.head + this.count) % this.transfers.length] = transfer;
        this.count += 1;
    }
}
```

## smallest-scope

**Status:** applies

```ts
function transfersDebit(ledger: Ledger, transfers: readonly Transfer[]): void {
    assert(transfers.length <= batchTransfersMax);
    for (const transfer of transfers) {
        // The account is looked up and checked right where it is used, inside the loop.
        const debitAccountIndex = ledger.accountIndex(transfer.debitAccountId);
        assert(debitAccountIndex !== undefined);
        const debitAccount = ledger.accountGet(debitAccountIndex);
        assert(debitAccount.debitsPosted + transfer.amount <= debitAccount.creditsPosted);
        debitAccount.debitsPosted += transfer.amount;
    }
}
```

## no-aliases

**Status:** applies

```ts
class Ledger {
    readonly accounts: Account[] = Array.from({ length: accountsMax }, () => ({
        id: 0n,
        ledger: 0,
        debitsPosted: 0n,
        creditsPosted: 0n,
        closed: false,
    }));
    accountsCount = 0;

    // The total is derived on demand instead of cached, so it cannot drift from the accounts.
    creditsPostedTotal(): bigint {
        assert(this.accountsCount <= accountsMax);
        let total = 0n;
        for (let index = 0; index < this.accountsCount; index += 1) {
            total += this.accountGet(index).creditsPosted;
        }
        return total;
    }
}
```

## pass-large-by-reference

**Status:** off: objects are always passed by reference, and there are no value types to copy.

## in-place-init

**Status:** off: TypeScript has no value types, so every object is already constructed in place on the heap.

## zero-buffers

**Status:** relaxed: new typed arrays are zeroed already, so zero a reused buffer with `fill(0)` before reuse, and zero the tail of a `subarray` view over a shared buffer.

```ts
function encodeTransfer(sector: Uint8Array, transfer: Transfer): Uint8Array {
    assert(sector.length === sectorSize);
    assert(transfer.reserved.every((byte) => byte === 0));
    writeTransfer(new DataView(sector.buffer, sector.byteOffset, transferSize), transfer);
    // The sector is reused, so stale bytes from the last write must not leak past the transfer.
    sector.fill(0, transferSize);
    return sector;
}
```

## group-resources

**Status:** applies

```ts
async function readFirstSector(path: string): Promise<Uint8Array | undefined> {
    assert(path.length > 0);
    const sector = new Uint8Array(sectorSize);

    await using file = await open(path, "r");
    // The `using` declaration is the release, so the blank line above marks the pair.
    const { bytesRead } = await file.read(sector, 0, sectorSize, 0);

    assert(bytesRead <= sectorSize);
    if (bytesRead < sectorSize) return undefined;
    return sector;
}
```

## assertion-density

**Status:** applies

```ts
class Ledger {
    // ...
    accountIndex(accountId: bigint): number | undefined {
        assert(accountId > 0n);
        assert(this.accountsCount <= accountsMax);
        for (let accountIndex = 0; accountIndex < this.accountsCount; accountIndex += 1) {
            if (this.accountGet(accountIndex).id === accountId) return accountIndex;
        }
        // A miss is bad input that the caller reports as "accountMissing", so it is not asserted.
        return undefined;
    }

    accountGet(accountIndex: number): Account {
        assert(Number.isSafeInteger(accountIndex));
        assert(accountIndex < this.accountsCount);
        const account = this.accounts[accountIndex];
        assert(account !== undefined);
        return account;
    }
}
```

## pair-assertions

**Status:** applies

```ts
function writeTransferAmount(view: DataView, amount: bigint): void {
    assert(view.byteLength === transferSize);
    assert(amount > 0n);
    view.setBigUint64(24, amount, true);
}

function readTransferAmount(view: DataView): bigint {
    assert(view.byteLength === transferSize);
    const amount = view.getBigUint64(24, true);
    // The writer asserted this too; checking it again on read catches a corrupt sector.
    assert(amount > 0n);
    return amount;
}
```

## assert-negative-space

**Status:** applies

```ts
function accountDebit(account: Account, amount: bigint): void {
    assert(!account.closed);
    assert(amount > 0n);
    assert(account.debitsPosted + amount <= account.creditsPosted);
    const debitsPostedBefore = account.debitsPosted;
    account.debitsPosted += amount;
    // Asserting the forbidden outcomes too catches an overdraft or a write that did nothing.
    assert(account.debitsPosted <= account.creditsPosted);
    assert(account.debitsPosted > debitsPostedBefore);
}
```

## split-compound-assert

**Status:** applies

Instead of:

```ts
assert(transfer.amount > 0n && transfer.debitAccountId !== transfer.creditAccountId);
```

Write:

```ts
// Two assertions report which condition broke.
assert(transfer.amount > 0n);
assert(transfer.debitAccountId !== transfer.creditAccountId);
```

## assert-implication

**Status:** applies

```ts
function accountBalance(account: Account): bigint {
    assert(account.debitsPosted <= account.creditsPosted);
    // An account is only closed after it was drained, so closed implies a zero balance.
    if (account.closed) assert(account.debitsPosted === account.creditsPosted);
    return account.creditsPosted - account.debitsPosted;
}
```

## assert-constants

**Status:** relaxed: check relationships at the type level with `satisfies` or conditional types where possible, otherwise with an assert at module load.

```ts
const accountsMax = 8192;
const batchTransfersMax = 8190;
const sectorSize = 4096;
const transferSize = 64;

// These run once at module load, so a bad constant fails before any request is served.
assert(sectorSize % transferSize === 0);
assert(transferSize === 8 + 8 + 8 + 8 + 4 + 4 + 2 + 22);
assert(batchTransfersMax * transferSize <= 1024 * 1024);
```

## handle-all-errors

**Status:** applies

No floating promises; `catch` narrows `unknown`; a deliberate ignore is `void` with a comment.

```ts
async function journalFlush(journal: Journal, storage: Storage): Promise<"ok" | "ioError"> {
    assert(journal.sectorsCount > 0);
    try {
        await storage.sync();
    } catch (error: unknown) {
        if (error instanceof Error) {
            if ("code" in error) return "ioError";
        }
        throw error;
    }
    // Metrics are best effort, and a failed emit must not fail the flush.
    void metrics.emit("journal.flush").catch(() => undefined);
    return "ok";
}
```

## sized-types

**Status:** relaxed: `number` values are asserted `Number.isSafeInteger` and in range at boundaries, carried as branded types like `U32`, and 64-bit values use `bigint`.

```ts
type U32 = number & { readonly __brand: "U32" };

function toU32(value: number): U32 {
    // The brand is only sound because every value entering it passes this range check.
    assert(Number.isSafeInteger(value));
    assert(value >= 0);
    assert(value <= 0xffff_ffff);
    return value as U32;
}
```

## simple-signatures

**Status:** applies

```ts
// The caller already validated the transfer, so a void return leaves it nothing to check.
function applyValidated(ledger: Ledger, transfer: Transfer): void {
    const debitAccountIndex = ledger.accountIndex(transfer.debitAccountId);
    const creditAccountIndex = ledger.accountIndex(transfer.creditAccountId);
    assert(debitAccountIndex !== undefined);
    assert(creditAccountIndex !== undefined);
    const debitAccount = ledger.accountGet(debitAccountIndex);
    const creditAccount = ledger.accountGet(creditAccountIndex);
    debitAccount.debitsPosted += transfer.amount;
    creditAccount.creditsPosted += transfer.amount;
}
```

## options-struct

**Status:** applies

```ts
interface TransferOptions {
    debitAccountId: bigint;
    creditAccountId: bigint;
    amount: bigint;
    ledger: number;
    timeoutSeconds: number | null;
}

// Two account ids of one type are easy to swap, so the call site names each one.
function transferBuild(logger: Logger, options: TransferOptions): Transfer {
    assert(options.debitAccountId !== options.creditAccountId);
    logger.debug("transfer built");
    return {
        ...options,
        id: transferIdNext(),
        timeoutSeconds: options.timeoutSeconds ?? 0,
        flags: options.timeoutSeconds === null ? 0 : transferFlagsPending,
        reserved: new Uint8Array(22),
    };
}
```

## explicit-options

**Status:** applies

```ts
async function openJournal(path: string): Promise<FileHandle> {
    assert(path.endsWith(".journal"));
    // The flags and mode are spelled out so a changed default cannot reopen the file wrongly.
    const handle = await open(path, "a+", 0o600);
    assert(handle.fd >= 0);
    return handle;
}
```

## run-to-completion

**Status:** applies

Every `await` is a suspension point: re-assert after it, or keep the checked logic in a sync helper.

```ts
async function settle(
    ledger: Ledger,
    journal: Journal,
    storage: Storage,
    transfer: Transfer,
): Promise<void> {
    assert(ledger.accountIndex(transfer.debitAccountId) !== undefined);
    await new Promise<void>((resolve) => journalWrite(journal, storage, transfer, resolve));
    // Other tasks ran during the await, so the precondition is checked again before use.
    assert(ledger.accountIndex(transfer.debitAccountId) !== undefined);
    applyValidated(ledger, transfer);
}
```

## limit-indirection

**Status:** relaxed: keep closure and callback chains and property-access chains shallow.

```ts
function accountBalanceById(ledger: Ledger, accountId: bigint): bigint {
    assert(accountId > 0n);
    const accountIndex = ledger.accountIndex(accountId);
    assert(accountIndex !== undefined);
    // One hop per line keeps each lookup visible and individually checked.
    const account = ledger.accountGet(accountIndex);
    return accountBalance(account);
}
```

## limit-metaprogramming

**Status:** applies

Decorators, `Proxy`, `eval` and complex conditional or mapped types stay minimal.

```ts
// A plain discriminated union says everything a mapped-type helper would, and reads at a glance.
type LedgerEvent =
    | { kind: "transferCreated"; transfer: Transfer }
    | { kind: "accountClosed"; accountId: bigint };

function eventAccountId(event: LedgerEvent): bigint {
    switch (event.kind) {
        case "transferCreated":
            return event.transfer.debitAccountId;
        case "accountClosed":
            return event.accountId;
    }
}
```

## strict-warnings

**Status:** applies

```jsonc
// tsconfig.json: every strictness flag on, so the compiler catches what review would miss.
{
    "compilerOptions": {
        "strict": true,
        "noUncheckedIndexedAccess": true,
        "exactOptionalPropertyTypes": true,
        "noImplicitOverride": true,
        "noFallthroughCasesInSwitch": true,
        "noImplicitReturns": true,
        "allowUnreachableCode": false,
        "noUnusedLocals": true,
        "noUnusedParameters": true
    }
}
```

And `eslint.config.js`, run with zero warnings allowed (`eslint --max-warnings 0`):

```js
import tseslint from "typescript-eslint";

export default tseslint.config(...tseslint.configs.strictTypeChecked, {
    languageOptions: { parserOptions: { projectService: true } },
    rules: { "@typescript-eslint/no-floating-promises": "error" },
});
```

## index-count-size

**Status:** applies

```ts
function transfersSizeThrough(transferIndexLast: number): number {
    assert(Number.isSafeInteger(transferIndexLast));
    assert(transferIndexLast >= 0);
    // Index to count adds one, and count to size multiplies by the unit, each in its own name.
    const transfersCount = transferIndexLast + 1;
    const transfersSize = transfersCount * transferSize;
    assert(transfersSize <= sectorSize);
    return transfersSize;
}
```

## explicit-division

**Status:** applies

```ts
function divideCeiling(numerator: number, denominator: number): number {
    assert(Number.isSafeInteger(numerator));
    assert(Number.isSafeInteger(denominator));
    assert(denominator > 0);
    // Sectors are whole units, so a partial sector rounds up rather than truncating.
    return Math.floor((numerator + denominator - 1) / denominator);
}

function divideExact(numerator: number, denominator: number): number {
    assert(Number.isSafeInteger(numerator));
    assert(Number.isSafeInteger(denominator));
    assert(denominator > 0);
    assert(numerator % denominator === 0);
    return numerator / denominator;
}
```

## batching

**Status:** applies

```ts
function batchCredit(
    accounts: readonly Account[],
    creditAccountIndexes: Uint32Array,
    amounts: BigUint64Array,
): void {
    assert(creditAccountIndexes.length === amounts.length);
    assert(creditAccountIndexes.length <= batchTransfersMax);
    // The checks above cover the whole batch, so the data loop below runs without them.
    for (const [index, creditAccountIndex] of creditAccountIndexes.entries()) {
        const creditAccount = accounts[creditAccountIndex] as Account;
        creditAccount.creditsPosted += amounts[index] as bigint;
    }
}
```

## hot-loop-extraction

**Status:** applies

```ts
function ledgerChecksum(ledger: Ledger): number {
    assert(ledger.accountsCount <= ledger.accounts.length);
    return ledgerChecksumAccounts(ledger.accounts, ledger.accountsCount);
}

// The loop takes the accounts and a count, not the ledger, so no ledger field is reloaded.
function ledgerChecksumAccounts(accounts: readonly Account[], accountsCount: number): number {
    assert(accountsCount <= accounts.length);
    let hash = 0;
    for (let index = 0; index < accountsCount; index += 1) {
        const account = accounts[index] as Account;
        hash = (hash * 31 + Number(account.creditsPosted & 0xffffn)) >>> 0;
    }
    return hash;
}
```

## descriptive-names

**Status:** applies

camelCase for values and functions, PascalCase for types, units still last (`latencyMsMax`).

```ts
// Each field spells out what it holds, so `debitsPosted` never shrinks to `dr` or `debits`.
interface Account {
    id: bigint;
    ledger: number;
    debitsPosted: bigint;
    creditsPosted: bigint;
    closed: boolean;
}
```

## units-last

**Status:** applies

Instead of:

```ts
const maxLatencyMs = 250;
const minLatencyMs = 1;
```

Write:

```ts
// Units and qualifiers go last so related names sort together and align.
const latencyMsMax = 250;
const latencyMsMin = 1;
```

## equal-length-names

**Status:** applies

```ts
function move(source: Account, target: Account, amount: bigint): void {
    assert(source !== target);
    assert(source.debitsPosted + amount <= source.creditsPosted);
    // Equal-length names line the two updates up, so an asymmetry is easy to spot.
    source.debitsPosted += amount;
    target.creditsPosted += amount;
}
```

## helper-prefix

**Status:** applies

```ts
function journalRead(journal: Journal, storage: Storage, sectorIndex: number): void {
    assert(sectorIndex < journal.sectorsCount);
    storage.read(sectorIndex, journalReadCallback);
}

// The prefix ties the callback to its caller when reading a stack trace.
function journalReadCallback(sector: Uint8Array): void {
    assert(sector.length === sectorSize);
}
```

## callbacks-last

**Status:** applies

```ts
// The callback runs last, so it sits last in the parameter list.
function journalReadRange(
    journal: Journal,
    storage: Storage,
    sectorIndex: number,
    sectorsCount: number,
    callback: (sector: Uint8Array) => void,
): void {
    assert(sectorsCount > 0);
    assert(sectorIndex + sectorsCount <= journal.sectorsCount);
    storage.readRange(sectorIndex, sectorsCount, callback);
}
```

## important-first

**Status:** applies

```ts
// The entry point comes first, so a reader meets the module's purpose before its details.
export function serverRun(): void {
    const server = new Server();
    assert(server.ledger.accountsCount === 0);
    serverLoop(server);
}

function serverLoop(server: Server): void {
    assert(server.ledger.accountsCount <= accountsMax);
    const results = server.tick();
    assert(results.length <= batchTransfersMax);
}
```

## say-why

**Status:** applies

```ts
test("transfer rejects an overdraft", () => {
    // Goal: an overdraft is refused and leaves the debit account untouched.
    // Method: fund one account, then try to spend one more than it holds.
    const ledger = ledgerWithCredits([100n, 0n]);
    const transfer = transferBuild(logger, {
        debitAccountId: 1n,
        creditAccountId: 2n,
        amount: 101n,
        ledger: 1,
        timeoutSeconds: null,
    });
    assert(ledger.transferCreate(transfer) === "exceedsCredits");
    const debitAccountIndex = ledger.accountIndex(1n);
    assert(debitAccountIndex !== undefined);
    assert(ledger.accountGet(debitAccountIndex).debitsPosted === 0n);
});
```

## formatting

**Status:** applies

Prettier, with `tabWidth: 4` and `printWidth` set to `line-columns-max`. Prettier adds no braces, so ESLint's `curly` rule set to `"multi-line"` requires them on every `if` that does not fit on one line.

```json
{
    "printWidth": 100,
    "tabWidth": 4,
    "trailingComma": "all"
}
```

## line-columns-max

**Status:** applies

Prettier's `printWidth` wraps code; long strings and comments need wrapping by hand.

```ts
// Prettier wraps a long signature one parameter per line once it passes printWidth.
export function transferBuildPending(
    logger: Logger,
    options: TransferOptions,
    timeoutSecondsMax: number,
): Transfer {
    assert(options.timeoutSeconds !== null);
    assert(options.timeoutSeconds <= timeoutSecondsMax);
    return transferBuild(logger, options);
}
```

## function-lines-max

**Status:** applies

Enforce it with ESLint's `max-lines-per-function` in `eslint.config.js`.

```js
export default tseslint.config(...tseslint.configs.strictTypeChecked, {
    rules: {
        // The limit fails the lint, so an overlong function never depends on review to catch it.
        "max-lines-per-function": ["error", { max: 70, skipBlankLines: false }],
    },
});
```
