# TigerStyle in Java

## Assertion forms

- **always** (the default): an explicit check that throws `AssertionError`, inline as `if (!condition) throw new AssertionError();` or through a tiny helper: `final class Assert { static void check(boolean condition) { if (!condition) { throw new AssertionError(); } } }`. The examples below call `Assert.check`.
- **debug**: the `assert condition;` statement, which runs only when the JVM starts with `-ea`.

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

Exceptions signal programmer errors and operating errors, never an expected business outcome.

```java
TransferResult transferCreateValidate(Account debit, Account credit) {
    Assert.check(debit.id != 0);
    Assert.check(credit.id != 0);
    // An expected outcome is a return value, so callers branch on it instead of catching.
    if (debit != credit) {
        if (debit.ledger == credit.ledger) {
            return TransferResult.OK;
        } else {
            return TransferResult.LEDGERS_DIFFER;
        }
    } else {
        return TransferResult.ACCOUNTS_SAME;
    }
}
```

## no-recursion

**Status:** applies

```java
static final int GROUPS_MAX = 1_024;
private final int[] stack = new int[GROUPS_MAX];

long creditsPostedTotal(Group[] groups, int rootGroupIndex) {
    Assert.check(rootGroupIndex < groups.length);
    // A fixed-capacity stack bounds the walk, where recursion would grow the call stack.
    int stackCount = 0;
    stack[stackCount++] = rootGroupIndex;
    long creditsPosted = 0;
    for (int visitedCount = 0; stackCount > 0; visitedCount++) {
        Assert.check(visitedCount < GROUPS_MAX);
        Group group = groups[stack[--stackCount]];
        creditsPosted = Math.addExact(creditsPosted, group.creditsPosted);
        for (int index = 0; index < group.childrenCount; index++) {
            Assert.check(stackCount < GROUPS_MAX);
            stack[stackCount++] = group.childIndexes[index];
        }
    }
    return creditsPosted;
}
```

## bounded-loops

**Status:** applies

```java
int accountIndex(long accountId) {
    Assert.check(accountId != 0);
    Assert.check(accountsCount <= ACCOUNTS_MAX);
    // The scan is capped by accountsCount, itself at most ACCOUNTS_MAX, and returns it if missing.
    for (int accountIndex = 0; accountIndex < accountsCount; accountIndex++) {
        if (accounts[accountIndex].id == accountId) return accountIndex;
    }
    return accountsCount;
}
```

## centralize-control-flow

**Status:** applies

```java
TransferResult transferCreatePost(Transfer transfer, Account debit) {
    Assert.check(debit.id == transfer.debitAccountId());
    Assert.check(!debit.closed);
    // Helpers only compute or apply; this function alone branches, so every decision lives here.
    if (transfer.amount() <= debit.creditsAvailable()) {
        post(transfer);
        return TransferResult.OK;
    } else {
        return TransferResult.EXCEEDS_CREDITS;
    }
}
```

## split-compound-conditions

**Status:** applies

Instead of:

```java
if (!debit.closed && transfer.amount() <= debit.creditsAvailable()) {
    post(transfer);
}
```

Write:

```java
if (debit.closed) {
    // A closed account is a distinct case with its own answer, not a silent no-op.
    return TransferResult.ACCOUNT_CLOSED;
} else {
    if (transfer.amount() <= debit.creditsAvailable()) {
        post(transfer);
        return TransferResult.OK;
    } else {
        return TransferResult.EXCEEDS_CREDITS;
    }
}
```

## positive-invariants

**Status:** applies

Instead of:

```java
if (debitAccountIndex >= accountsCount) {
    return TransferResult.ACCOUNT_MISSING;
}
return transferCreatePost(transfer, accountGet(debitAccountIndex));
```

Write:

```java
// The check reads like the loop bound it mirrors, so an off-by-one stands out.
if (debitAccountIndex < accountsCount) {
    return transferCreatePost(transfer, accountGet(debitAccountIndex));
} else {
    return TransferResult.ACCOUNT_MISSING;
}
```

## own-pace

**Status:** applies

```java
boolean onTransferReceived(Transfer transfer) {
    // Arrivals only enqueue, so a burst of requests cannot dictate when the ledger does work.
    if (inbox.size() < BATCH_TRANSFERS_MAX) {
        inbox.addLast(transfer);
        return true;
    } else {
        return false;
    }
}

void tick() {
    Assert.check(inbox.size() <= BATCH_TRANSFERS_MAX);
    int transfersCount = inbox.size();
    for (int transferIndex = 0; transferIndex < transfersCount; transferIndex++) {
        Transfer transfer = inbox.removeFirst();
        reply(transfer, ledger.transferCreate(transfer));
    }
    Assert.check(inbox.isEmpty());
}
```

## static-allocation

**Status:** relaxed: preallocate arrays, pools and fixed-capacity `ArrayDeque`/`ArrayList` at startup, and allocate nothing (autoboxing included) on hot paths.

```java
final class Journal {
    private final ByteBuffer[] sectors;
    private int sectorsCount;
    // ...

    Journal(int sectorsMax) {
        Assert.check(sectorsMax > 0);
        Assert.check(sectorsCount == 0);
        // Sizing every sector here keeps the garbage collector out of the transfer path.
        sectors = new ByteBuffer[sectorsMax];
        for (int sectorIndex = 0; sectorIndex < sectorsMax; sectorIndex++) {
            sectors[sectorIndex] = sectorAllocate();
        }
    }
}
```

## smallest-scope

**Status:** applies

```java
long creditsAvailableTotal() {
    Assert.check(accountsCount <= ACCOUNTS_MAX);
    long total = 0;
    for (int accountIndex = 0; accountIndex < accountsCount; accountIndex++) {
        // Reading the account inside the loop keeps its check and its use on adjacent lines.
        Account account = accounts[accountIndex];
        Assert.check(account.debitsPosted <= account.creditsPosted);
        total = Math.addExact(total, account.creditsPosted - account.debitsPosted);
    }
    return total;
}
```

## no-aliases

**Status:** applies

```java
final class Account {
    long id;
    int ledger;
    long debitsPosted;
    long creditsPosted;
    boolean closed;

    // Only the posted totals are stored, so no separate balance field can disagree with them.
    long creditsAvailable() {
        Assert.check(id != 0);
        Assert.check(debitsPosted <= creditsPosted);
        return creditsPosted - debitsPosted;
    }
}
```

## pass-large-by-reference

**Status:** off: Java already passes every object by reference, and no primitive exceeds 8 bytes.

## in-place-init

**Status:** off: Java has no value types, so a constructor always initializes its object where the heap allocated it.

## zero-buffers

**Status:** relaxed: new arrays are zeroed already, so zero only reused or pooled buffers and `ByteBuffer`s before they are filled again.

```java
void encodeTransfer(ByteBuffer sector, Transfer transfer) {
    Assert.check(sector.hasArray());
    Assert.check(sector.capacity() == SECTOR_SIZE);
    // The pooled sector still holds the previous transfer's bytes, which must not reach disk.
    Arrays.fill(sector.array(), (byte) 0);
    sector.clear();
    sector.putLong(transfer.id());
    sector.putLong(transfer.debitAccountId());
    sector.putLong(transfer.creditAccountId());
    sector.putLong(transfer.amount());
    sector.putInt(transfer.ledger());
    sector.putInt(transfer.timeoutSeconds());
    sector.putShort(transfer.flags());
    sector.put(transfer.reserved());
    Assert.check(sector.position() == TRANSFER_SIZE);
    sector.rewind();
}
```

## group-resources

**Status:** applies

Acquire with try-with-resources; the blank lines go around the whole `try` block.

```java
void journalAppend(Path journalPath, byte[] sectorBytes) throws IOException {
    Assert.check(sectorBytes.length == SECTOR_SIZE);

    try (OutputStream output = Files.newOutputStream(journalPath, StandardOpenOption.APPEND)) {
        // Blank lines around the try block mark where the stream's lifetime begins and ends.
        output.write(sectorBytes);
    }

    sectorsCount += 1;
}
```

## assertion-density

**Status:** applies

```java
void post(Transfer transfer) {
    Assert.check(transfer.amount() > 0);
    Account debit = accountGet(accountIndex(transfer.debitAccountId()));
    Account credit = accountGet(accountIndex(transfer.creditAccountId()));
    Assert.check(debit != credit);
    // The postconditions pin the money model: debits never exceed credits on either account.
    debit.debitsPosted = Math.addExact(debit.debitsPosted, transfer.amount());
    credit.creditsPosted = Math.addExact(credit.creditsPosted, transfer.amount());
    Assert.check(debit.debitsPosted <= debit.creditsPosted);
    Assert.check(credit.debitsPosted <= credit.creditsPosted);
}
```

## pair-assertions

**Status:** applies

```java
Account accountGet(int accountIndex) {
    Assert.check(accountIndex < accountsCount);
    Account account = accounts[accountIndex];
    // Writes assert this in post, so checking it again on read catches corruption in between.
    Assert.check(account.debitsPosted <= account.creditsPosted);
    return account;
}
```

## assert-negative-space

**Status:** applies

```java
void transferCreateCheck(Transfer transfer, TransferResult result) {
    Assert.check(transfer.amount() > 0);
    // A rejected transfer must leave no trace, asserted as firmly as the posted case.
    switch (result) {
        case OK -> Assert.check(journalContains(transfer.id()));
        case ACCOUNT_MISSING, ACCOUNTS_SAME, LEDGERS_DIFFER, ACCOUNT_CLOSED, EXCEEDS_CREDITS ->
                Assert.check(!journalContains(transfer.id()));
    }
}
```

## split-compound-assert

**Status:** applies

Instead of:

```java
Assert.check(transfer.amount() > 0 && transfer.amount() <= debit.creditsAvailable());
```

Write:

```java
// Separate checks make the failing line say which condition broke.
Assert.check(transfer.amount() > 0);
Assert.check(transfer.amount() <= debit.creditsAvailable());
```

## assert-implication

**Status:** applies

```java
void accountCheck(Account account) {
    Assert.check(account.debitsPosted <= account.creditsPosted);
    // Only an empty account may be closed, which the implication states directly.
    if (account.closed) Assert.check(account.debitsPosted == account.creditsPosted);
}
```

## assert-constants

**Status:** relaxed: Java has no compile-time assertions, so check constant relationships in a static initializer, which fails at class load.

```java
final class Journal {
    static final int SECTOR_SIZE = 4096;
    static final int TRANSFER_SIZE = 64;
    static final int TRANSFERS_PER_SECTOR = SECTOR_SIZE / TRANSFER_SIZE;
    // ...

    // Checking at class load stops a bad layout before any transfer is written.
    static {
        Assert.check(Integer.bitCount(SECTOR_SIZE) == 1);
        Assert.check(SECTOR_SIZE % TRANSFER_SIZE == 0);
        Assert.check(TRANSFER_SIZE == 4 * Long.BYTES + 2 * Integer.BYTES + Short.BYTES + 22);
    }
}
```

## handle-all-errors

**Status:** applies

Handle every checked exception and never leave a `catch` empty. Discard a return value deliberately by assigning it to a variable named `unused`, which Error Prone accepts.

```java
boolean loadJournal(Path journalPath) {
    try {
        replay(ByteBuffer.wrap(Files.readAllBytes(journalPath)));
        return true;
    } catch (NoSuchFileException exception) {
        // A missing journal means a fresh ledger, which is an expected first-start state.
        return false;
    } catch (IOException exception) {
        throw new UncheckedIOException("cannot read journal " + journalPath, exception);
    }
}
```

## sized-types

**Status:** applies

`int` is 32 bits and `long` is 64 bits on every JVM; pick each deliberately and narrow with `Math.toIntExact`.

```java
int sectorIndex(long sectorOffset) {
    Assert.check(sectorOffset >= 0);
    Assert.check(sectorOffset % SECTOR_SIZE == 0);
    // Offsets need 64 bits but array indexes are int, so narrowing must fail, never wrap.
    int sectorIndex = Math.toIntExact(sectorOffset / SECTOR_SIZE);
    Assert.check(sectorIndex < sectorsCount);
    return sectorIndex;
}
```

## simple-signatures

**Status:** applies

```java
// Capacity was reserved at startup, so the create cannot fail and returns nothing.
void accountCreate(long accountId, int ledger) {
    Assert.check(accountId != 0);
    Assert.check(accountsCount < ACCOUNTS_MAX);
    Account account = accounts[accountsCount];
    account.id = accountId;
    account.ledger = ledger;
    accountsCount += 1;
}
```

## options-struct

**Status:** applies

The options struct is a record. Java has no named arguments, so build it from locals named after its components.

```java
record Transfer(long id, long debitAccountId, long creditAccountId, long amount,
        int ledger, int timeoutSeconds, short flags, byte[] reserved) {
    Transfer {
        Assert.check(amount > 0);
        Assert.check(reserved.length == 22);
    }
}

// Locals named after the components make a swapped pair of account ids visible at the call site.
var transfer = new Transfer(
        id, debitAccountId, creditAccountId, amount, ledger, timeoutSeconds, flags, reserved);
TransferResult result = transferCreate(transfer);
```

## explicit-options

**Status:** applies

```java
ByteBuffer sectorAllocate() {
    // The byte order is named rather than left to a default, so the disk format never rests on one.
    ByteBuffer sector = ByteBuffer.allocate(SECTOR_SIZE).order(ByteOrder.LITTLE_ENDIAN);
    Assert.check(sector.capacity() == SECTOR_SIZE);
    Assert.check(sector.order() == ByteOrder.LITTLE_ENDIAN);
    return sector;
}
```

## run-to-completion

**Status:** applies

Java suspends between `CompletableFuture` stages and, on a virtual thread, at every blocking call; re-assert after each.

```java
CompletableFuture<Void> journalWrite(int sectorIndex) {
    Assert.check(sectorIndex == sectorsCount);
    Assert.check(sectorIndex < sectors.length);
    long sectorOffset = (long) sectorIndex * SECTOR_SIZE;
    return storage.write(sectorOffset, sectors[sectorIndex])
            .thenRun(() -> journalWriteCallback(sectorIndex));
}

private void journalWriteCallback(int sectorIndex) {
    // Other writes could run while this one was in flight, so the precondition is checked again.
    Assert.check(sectorIndex == sectorsCount);
    sectorsCount += 1;
}
```

## limit-indirection

**Status:** relaxed: there are no raw pointers, so keep reference chains to one dereference per expression and dispatch only over a small, known set of implementations.

```java
boolean debitClosed(Transfer transfer) {
    Assert.check(transfer.amount() > 0);
    int debitAccountIndex = ledger.accountIndex(transfer.debitAccountId());
    // Each step loads one reference into a named local, where a chain would hide three.
    Account debit = ledger.accountGet(debitAccountIndex);
    Assert.check(debit.id == transfer.debitAccountId());
    return debit.closed;
}
```

## limit-metaprogramming

**Status:** applies

Reflection, annotation processing and bytecode generation stay out unless the code cannot work without them.

```java
Transfer decodeTransfer(ByteBuffer sector, int transferIndex) {
    Assert.check(transferIndex < TRANSFERS_PER_SECTOR);
    sector.position(transferIndex * TRANSFER_SIZE);
    // Plain reads name each field in wire order, where reflection hides them from the compiler.
    long id = sector.getLong();
    long debitAccountId = sector.getLong();
    long creditAccountId = sector.getLong();
    long amount = sector.getLong();
    int ledger = sector.getInt();
    int timeoutSeconds = sector.getInt();
    short flags = sector.getShort();
    byte[] reserved = new byte[22];
    sector.get(reserved);
    Assert.check(sector.position() == (transferIndex + 1) * TRANSFER_SIZE);
    return new Transfer(
            id, debitAccountId, creditAccountId, amount, ledger, timeoutSeconds, flags, reserved);
}
```

## strict-warnings

**Status:** applies

Compile with every lint as an error and run Error Prone (or SpotBugs) in the same build. On JDK 16 and later, Error Prone also needs the `-J--add-exports` flags from its install guide.

```sh
# Warnings fail the build from day one, so the count can never drift above zero.
javac -Xlint:all -Werror \
    -XDcompilePolicy=simple --should-stop=ifError=FLOW \
    -processorpath error_prone_core-with-dependencies.jar \
    '-Xplugin:ErrorProne' \
    -d build/classes $(git ls-files '*.java')
```

## index-count-size

**Status:** applies

```java
ByteBuffer lastTransfer(ByteBuffer sector, int transfersCount) {
    Assert.check(transfersCount > 0);
    Assert.check(transfersCount <= TRANSFERS_PER_SECTOR);
    // The names carry which quantity each is, so the minus one and the times size read as correct.
    int transferIndex = transfersCount - 1;
    int transferOffset = transferIndex * TRANSFER_SIZE;
    int transfersSize = transfersCount * TRANSFER_SIZE;
    Assert.check(transferOffset + TRANSFER_SIZE == transfersSize);
    return sector.slice(transferOffset, TRANSFER_SIZE);
}
```

## explicit-division

**Status:** applies

Integer `/` truncates toward zero; use `Math.floorDiv`, `Math.ceilDiv` or an exact helper so the rounding is named.

```java
static int divideExact(int dividend, int divisor) {
    Assert.check(divisor > 0);
    // Callers rely on there being no remainder, so one is a bug rather than something to truncate.
    Assert.check(dividend % divisor == 0);
    return dividend / divisor;
}

int sectorsCount = Math.ceilDiv(transfersSize, SECTOR_SIZE);
int transfersPerSector = divideExact(SECTOR_SIZE, TRANSFER_SIZE);
```

## batching

**Status:** applies

```java
void postBatch(int[] debitAccountIndexes, long[] amounts, int transfersCount) {
    Assert.check(transfersCount > 0);
    Assert.check(transfersCount <= BATCH_TRANSFERS_MAX);
    Assert.check(transfersCount <= debitAccountIndexes.length);
    Assert.check(transfersCount <= amounts.length);
    // Validation runs once per batch, so the loop it hands off to is pure data movement.
    debitsAccumulate(batchDebits, debitAccountIndexes, amounts, transfersCount);
}
```

## hot-loop-extraction

**Status:** applies

```java
static void debitsAccumulate(
        long[] debits, int[] debitAccountIndexes, long[] amounts, int transfersCount) {
    Assert.check(transfersCount <= debitAccountIndexes.length);
    Assert.check(transfersCount <= amounts.length);
    // Primitive arrays and a count let the JIT keep the loop in registers without reloading fields.
    for (int transferIndex = 0; transferIndex < transfersCount; transferIndex++) {
        debits[debitAccountIndexes[transferIndex]] += amounts[transferIndex];
    }
}
```

## descriptive-names

**Status:** applies

Java casing: `UpperCamelCase` types, `lowerCamelCase` members, `UPPER_SNAKE_CASE` constants, acronyms cased as words (`JsonExporter`, `transferId`).

```java
final class JsonExporter {
    private final Ledger ledger;
    private final StringBuilder output;

    // Whole words and one rule for acronyms keep every name greppable across the codebase.
    void exportAccount(long accountId) {
        Account account = ledger.accountGet(ledger.accountIndex(accountId));
        Assert.check(account.id == accountId);
        output.append("{\"accountId\":").append(account.id);
        output.append(",\"debitsPosted\":").append(account.debitsPosted);
        output.append(",\"creditsPosted\":").append(account.creditsPosted).append('}');
    }
}
```

## units-last

**Status:** applies

Instead of:

```java
static final long MAX_COMMIT_LATENCY_MS = 50;
static final int MAX_BATCH_TRANSFERS = 8_190;
```

Write:

```java
// Qualifiers go last, so related constants sort and align together.
static final long COMMIT_LATENCY_MS_MAX = 50;
static final int BATCH_TRANSFERS_MAX = 8_190;
```

## equal-length-names

**Status:** applies

```java
void move(Account source, Account target, long amount) {
    Assert.check(source != target);
    Assert.check(amount <= source.creditsAvailable());
    // Equal-length names line the two updates up, so a swapped account stands out.
    source.debitsPosted += amount;
    target.creditsPosted += amount;
}
```

## helper-prefix

**Status:** applies

```java
CompletableFuture<Void> journalRead(int sectorIndex) {
    Assert.check(sectorIndex < sectorsCount);
    long sectorOffset = (long) sectorIndex * SECTOR_SIZE;
    // Naming the continuation after its caller keeps the two halves of one read together.
    return storage.read(sectorOffset, sectors[sectorIndex])
            .thenAccept(bytesRead -> journalReadCallback(sectorIndex, bytesRead));
}

private void journalReadCallback(int sectorIndex, int bytesRead) {
    Assert.check(bytesRead == SECTOR_SIZE);
    replay(sectors[sectorIndex]);
}
```

## callbacks-last

**Status:** applies

```java
void scanTransfers(ByteBuffer sector, int transfersCount, Consumer<Transfer> callback) {
    Assert.check(transfersCount <= TRANSFERS_PER_SECTOR);
    // The callback is the last parameter because it is the last thing invoked.
    for (int transferIndex = 0; transferIndex < transfersCount; transferIndex++) {
        callback.accept(decodeTransfer(sector, transferIndex));
    }
}
```

## important-first

**Status:** applies

```java
public final class Ledger {
    private final Account[] accounts;
    private int accountsCount;

    enum TransferResult {
        OK, ACCOUNT_MISSING, ACCOUNTS_SAME, LEDGERS_DIFFER, ACCOUNT_CLOSED, EXCEEDS_CREDITS
    }

    // The public entry point leads, and the helpers follow in the order it calls them.
    public TransferResult transferCreate(Transfer transfer) {
        Assert.check(transfer.amount() > 0);
        return transferCreateApply(transfer);
    }

    private TransferResult transferCreateApply(Transfer transfer) {
        Assert.check(accountsCount <= accounts.length);
        return TransferResult.OK;
    }
}
```

## say-why

**Status:** applies

```java
@Test
void transfersConserveMoney() {
    // Goal: no sequence of transfers creates or destroys money. Method: create transfers from a
    // fixed seed and compare the total credits available before and after.
    Ledger ledger = Ledger.withAccounts(16, 1_000);
    long creditsAvailableBefore = ledger.creditsAvailableTotal();
    transfersCreateRandom(ledger, new Random(42), 10_000);
    assertEquals(creditsAvailableBefore, ledger.creditsAvailableTotal());
}
```

## formatting

**Status:** applies

Use the project's formatter. With none chosen, use google-java-format in AOSP mode, which indents 4 spaces; a project already on plain google-java-format keeps its 2 spaces. The formatter adds no braces, so Checkstyle's `NeedBraces` with `allowSingleLineStatement` set to true requires them on every `if` that does not fit on one line.

```sh
# AOSP mode is the formatter's 4-space style, so the code matches the rule without hand edits.
java -jar google-java-format-all-deps.jar --aosp --replace $(git ls-files '*.java')
```

## line-columns-max

**Status:** applies

google-java-format wraps at 100 columns; Checkstyle's `LineLength` with `max` 100 catches what it cannot wrap.

```java
// Wrapped parameters take the formatter's 8-space continuation indent, so they stay off the body.
CompletableFuture<Integer> sectorRead(
        long sectorOffset, ByteBuffer sector, int timeoutSeconds, Consumer<Throwable> callback) {
    Assert.check(sectorOffset % SECTOR_SIZE == 0);
    Assert.check(timeoutSeconds > 0);
    return storage.read(sectorOffset, sector)
            .orTimeout(timeoutSeconds, TimeUnit.SECONDS)
            .whenComplete((unused, failure) -> callback.accept(failure));
}
```

## function-lines-max

**Status:** applies

```xml
<module name="TreeWalker">
    <!-- Checkstyle counts each method's lines, so a function over the limit fails the build. -->
    <module name="MethodLength">
        <property name="max" value="70"/>
        <property name="countEmpty" value="true"/>
    </module>
</module>
```
