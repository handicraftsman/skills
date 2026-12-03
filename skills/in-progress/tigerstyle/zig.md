# TigerStyle in Zig

## Assertion forms

- **always** (the default): `std.debug.assert(ok)`, with production built as `-Doptimize=ReleaseSafe` (or Debug) so it never compiles out. Examples assume `const assert = std.debug.assert;`.
- **debug**: the same `std.debug.assert(ok)`, checked in Debug builds and compiled out by building production with `-Doptimize=ReleaseFast`, where a failing assertion becomes undefined behaviour rather than a crash.

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

Errors are values (`error` unions, result enums); `@panic` and `unreachable` mark programmer errors only.

```zig
pub fn transfer_create(ledger: *Ledger, transfer: *const Transfer) TransferResult {
    assert(transfer.id != 0);
    assert(transfer.amount > 0);
    // Bad client input is an expected outcome, so it is a returned code, never a panic or a jump.
    if (transfer.debit_account_id == transfer.credit_account_id) return .accounts_same;
    const debit_account_index = ledger.account_index_find(transfer.debit_account_id) orelse
        return .account_missing;
    const credit_account_index = ledger.account_index_find(transfer.credit_account_id) orelse
        return .account_missing;
    const debit = ledger.account_get(debit_account_index);
    const credit = ledger.account_get(credit_account_index);
    if (debit.ledger != credit.ledger) return .ledgers_differ;
    return transfer_post(debit, credit, transfer.amount);
}
```

## no-recursion

**Status:** applies

```zig
fn tree_groups_count(groups: []const Group, root_group_index: u32) u32 {
    const groups_max = 1024;
    assert(groups.len <= groups_max);
    assert(root_group_index < groups.len);
    // An explicit stack of fixed capacity bounds the walk, which recursion would not.
    var stack: [groups_max]u32 = undefined;
    stack[0] = root_group_index;
    var stack_count: u32 = 1;
    var visited_count: u32 = 0;
    while (stack_count > 0) : (visited_count += 1) {
        assert(visited_count < groups.len);
        stack_count -= 1;
        const group = &groups[stack[stack_count]];
        for (group.child_indexes[0..group.children_count]) |child_index| {
            assert(stack_count < groups_max);
            stack[stack_count] = child_index;
            stack_count += 1;
        }
    }
    return visited_count;
}
```

## bounded-loops

**Status:** applies

```zig
pub fn inbox_drain(server: *Server, transfers: []Transfer) u32 {
    assert(transfers.len > 0);
    assert(transfers.len <= batch_transfers_max);
    var transfers_count: u32 = 0;
    // The batch size, not the inbox length, bounds the loop, so one call does bounded work.
    while (transfers_count < transfers.len) : (transfers_count += 1) {
        transfers[transfers_count] = server.inbox.pop() orelse break;
    }
    assert(transfers_count <= batch_transfers_max);
    return transfers_count;
}
```

## centralize-control-flow

**Status:** applies

```zig
fn transfer_post(debit: *Account, credit: *Account, amount: u64) TransferResult {
    assert(debit.id != credit.id);
    // The helper only computes a verdict; this function alone branches on it and mutates state.
    const result = transfer_post_check(debit, amount);
    if (result == .ok) {
        debit.debits_posted += amount;
        credit.credits_posted += amount;
    }
    return result;
}

fn transfer_post_check(debit: *const Account, amount: u64) TransferResult {
    assert(amount > 0);
    if (debit.debits_posted + amount > debit.credits_posted) return .exceeds_credits;
    return .ok;
}
```

## split-compound-conditions

**Status:** applies

Instead of:

```zig
if (debit.ledger != credit.ledger or debit.debits_posted + amount > debit.credits_posted) {
    return .exceeds_credits;
}
return .ok;
```

Write:

```zig
// Each condition gets its own branch, so every combination is visibly handled.
if (debit.ledger == credit.ledger) {
    if (debit.debits_posted + amount <= debit.credits_posted) {
        return .ok;
    } else {
        return .exceeds_credits;
    }
} else {
    return .ledgers_differ;
}
```

## positive-invariants

**Status:** applies

Instead of:

```zig
fn journal_sector(journal: *const Journal, sector_index: u32) ?*const [sector_size]u8 {
    assert(journal.sectors_count <= journal.sectors.len);
    if (sector_index >= journal.sectors_count) return null;
    return &journal.sectors[sector_index];
}
```

Write:

```zig
fn journal_sector(journal: *const Journal, sector_index: u32) ?*const [sector_size]u8 {
    assert(journal.sectors_count <= journal.sectors.len);
    // The test reads like a loop bound, so the valid case leads and the failure sits in the else.
    if (sector_index < journal.sectors_count) {
        return &journal.sectors[sector_index];
    } else {
        return null;
    }
}
```

## own-pace

**Status:** applies

```zig
pub fn on_transfer(server: *Server, transfer: *const Transfer) bool {
    assert(transfer.id != 0);
    // Arrival only enqueues, so a burst of transfers cannot make the server do unbounded work.
    if (server.inbox.count < batch_transfers_max) {
        server.inbox.push_assume_capacity(transfer);
        return true;
    } else {
        return false;
    }
}

pub fn tick(server: *Server) void {
    assert(server.inbox.count <= batch_transfers_max);
    var transfers_count: u32 = 0;
    while (transfers_count < batch_transfers_max) : (transfers_count += 1) {
        const transfer = server.inbox.pop() orelse break;
        transfer_reply(&transfer, server.ledger.transfer_create(&transfer));
    }
}
```

## static-allocation

**Status:** applies

Allocate from the allocator in `init`, then never again; a `FixedBufferAllocator` or arena passed to `init` makes that easy to prove.

```zig
pub fn init(journal: *Journal, allocator: std.mem.Allocator, sectors_max: u32) !void {
    assert(sectors_max > 0);
    // Every sector is allocated here from the configured limit, so no later path ever allocates.
    journal.sectors = try allocator.alloc([sector_size]u8, sectors_max);
    journal.sectors_count = 0;
    assert(journal.sectors.len == sectors_max);
}
```

## smallest-scope

**Status:** applies

```zig
pub fn transfers_post(ledger: *Ledger, transfers: []const Transfer) void {
    assert(transfers.len <= batch_transfers_max);
    for (transfers) |*transfer| {
        // The account pointers live for one iteration, so a stale one cannot leak into the next.
        const debit_account_index = ledger.account_index_find(transfer.debit_account_id).?;
        const credit_account_index = ledger.account_index_find(transfer.credit_account_id).?;
        const debit = ledger.account_get(debit_account_index);
        const credit = ledger.account_get(credit_account_index);
        assert(debit.debits_posted + transfer.amount <= debit.credits_posted);
        debit.debits_posted += transfer.amount;
        credit.credits_posted += transfer.amount;
    }
}
```

## no-aliases

**Status:** applies

```zig
// There is no balance field: the balance is derived from the posted totals, so it cannot drift.
pub const Account = struct {
    id: u64,
    ledger: u32,
    debits_posted: u64,
    credits_posted: u64,
    closed: bool,
};
```

## pass-large-by-reference

**Status:** applies

Zig may pass a by-value struct by reference behind your back; `*const T` makes the choice explicit and a copy a type error.

```zig
// Transfer is 64 bytes, so `*const` keeps every call from copying it onto the stack.
fn transfer_accounts_distinct(transfer: *const Transfer) bool {
    comptime assert(@sizeOf(Transfer) > 16);
    assert(transfer.id != 0);
    return transfer.debit_account_id != transfer.credit_account_id;
}
```

## in-place-init

**Status:** applies

Write `init(self: *T, ...)` rather than `init(...) T`.

```zig
pub fn init(server: *Server) void {
    // Server holds a Ledger of accounts_max accounts, so it is built in place and never copied.
    server.ledger.accounts_count = 0;
    server.inbox = .{};
    assert(server.ledger.accounts_count == 0);
    assert(server.inbox.count == 0);
}
```

## zero-buffers

**Status:** applies

```zig
pub fn sector_encode(transfers: []const Transfer, sector: *[sector_size]u8) u32 {
    assert(transfers.len > 0);
    assert(transfers.len * transfer_size <= sector_size);
    const body = std.mem.sliceAsBytes(transfers);
    assert(body.len == transfers.len * transfer_size);
    @memcpy(sector[0..body.len], body);
    // The tail is zeroed so stale bytes from an earlier sector never reach the disk.
    @memset(sector[body.len..], 0);
    return @intCast(body.len);
}
```

## group-resources

**Status:** applies

```zig
pub fn snapshot_write(journal: *const Journal, dir: std.fs.Dir) !void {
    assert(journal.sectors_count <= journal.sectors.len);
    const sectors = journal.sectors[0..journal.sectors_count];

    // Blank lines frame the open and its deferred close, so a missing close stands out.
    const file = try snapshot_create(dir);
    defer file.close();

    try file.writeAll(std.mem.sliceAsBytes(sectors));
}
```

## assertion-density

**Status:** applies

```zig
fn account_post(debit: *Account, credit: *Account, amount: u64) void {
    assert(amount > 0);
    assert(debit.id != credit.id);
    assert(debit.debits_posted + amount <= debit.credits_posted);
    const debits_posted_before = debit.debits_posted;
    const credits_posted_before = credit.credits_posted;

    debit.debits_posted += amount;
    credit.credits_posted += amount;

    // Postconditions check the work itself, not only the inputs it was handed.
    assert(debit.debits_posted == debits_posted_before + amount);
    assert(credit.credits_posted == credits_posted_before + amount);
    assert(debit.debits_posted <= debit.credits_posted);
}
```

## pair-assertions

**Status:** applies

```zig
pub fn account_insert(ledger: *Ledger, account: *const Account) void {
    assert(account.id != 0);
    assert(ledger.accounts_count < accounts_max);
    ledger.accounts[ledger.accounts_count] = account.*;
    ledger.accounts_count += 1;
}

pub fn account_get(ledger: *Ledger, account_index: u32) *Account {
    assert(account_index < ledger.accounts_count);
    const account = &ledger.accounts[account_index];
    // Insert asserted a non-zero id, so get asserts it again on the way out.
    assert(account.id != 0);
    return account;
}
```

## assert-negative-space

**Status:** applies

```zig
fn account_assert_valid(account: *const Account) void {
    assert(account.id != 0);
    // Id maxInt is a reserved sentinel, so finding it in the ledger means corruption.
    assert(account.id != std.math.maxInt(u64));
    assert(account.ledger != 0);
    assert(account.debits_posted <= account.credits_posted);
}
```

## split-compound-assert

**Status:** applies

Instead of:

```zig
assert(account_index < ledger.accounts_count and ledger.accounts[account_index].id != 0);
```

Write:

```zig
// Two asserts read more simply, and a failure names the one condition that broke.
assert(account_index < ledger.accounts_count);
assert(ledger.accounts[account_index].id != 0);
```

## assert-implication

**Status:** applies

```zig
fn transfer_assert_valid(transfer: *const Transfer) void {
    assert(transfer.id != 0);
    // A pending transfer reserves funds, so a pending transfer of zero is a bug upstream.
    if (transfer.flags.pending) assert(transfer.amount > 0);
}
```

## assert-constants

**Status:** applies

Use a `comptime { ... }` block at container level, or `comptime assert(...)` inside a function.

```zig
pub const batch_transfers_max: u32 = 8190;
pub const sector_size: u32 = 4096;
pub const transfer_size: u32 = 64;

pub const Transfer = extern struct {
    id: u64,
    debit_account_id: u64,
    credit_account_id: u64,
    amount: u64,
    ledger: u32,
    timeout_seconds: u32,
    flags: packed struct(u16) { pending: bool, padding: u15 = 0 },
    reserved: [22]u8,
};

comptime {
    // A sector must hold whole transfers, or one transfer would straddle two sectors on disk.
    assert(@sizeOf(Transfer) == transfer_size);
    assert(sector_size % transfer_size == 0);
}
```

## handle-all-errors

**Status:** applies

`try`, `catch` with an exhaustive `switch`, and `_ =` for a deliberate discard. Avoid `catch {}`.

```zig
pub fn account_close(ledger: *Ledger, journal: *Journal, account_id: u64) !void {
    assert(account_id != 0);
    const account_index = ledger.account_index_find(account_id) orelse return error.AccountMissing;
    // Closing never reads the entry back, so the appended sector's index is ignored on purpose.
    _ = journal_append(journal, account_id) catch |exception| switch (exception) {
        error.JournalFull => return error.LedgerBusy,
    };
    ledger.account_get(account_index).closed = true;
}
```

## sized-types

**Status:** applies

`usize` only where a slice length or index demands it.

```zig
pub const accounts_max: u32 = 8192;

// Counts are `u32`, so their range is the same on every target, where `usize` would vary.
pub const Ledger = struct {
    accounts: [accounts_max]Account,
    accounts_count: u32,
    // ... methods account_index_find, account_get and transfer_create.
};
```

## simple-signatures

**Status:** applies

```zig
// The caller checks capacity, so RingBuffer's push returns `void`, not an error to handle.
pub fn push_assume_capacity(ring: *Self, item: *const T) void {
    assert(ring.count < capacity);
    assert(ring.head < capacity);
    ring.buffer[(ring.head + ring.count) % capacity] = item.*;
    ring.count += 1;
}
```

## options-struct

**Status:** applies

The allocator stays positional, before the options.

```zig
// The two account ids share a type, so named fields keep a swapped pair from compiling silently.
const result = ledger.transfer_create(&.{
    .id = 1,
    .debit_account_id = alice.id,
    .credit_account_id = bob.id,
    .amount = 100,
    .ledger = 1,
    .timeout_seconds = 60,
    .flags = .{ .pending = true },
    .reserved = [_]u8{0} ** 22,
});
assert(result == .ok);
```

## explicit-options

**Status:** applies

```zig
pub fn snapshot_create(dir: std.fs.Dir) !std.fs.File {
    // Every flag is spelled out, so a changed default in std cannot change how snapshots open.
    return dir.createFile("snapshot.bin", .{
        .read = false,
        .truncate = false,
        .exclusive = true,
        .lock = .exclusive,
        .lock_nonblocking = false,
        .mode = std.fs.File.default_mode,
    });
}
```

## run-to-completion

**Status:** off: Zig currently has no async, so every function already runs to completion.

## limit-indirection

**Status:** applies

Prefer a `switch` over an enum to `*const fn` pointers; keep function pointers for small, known sets such as I/O callbacks.

```zig
pub const TransferResult = enum(u32) {
    ok,
    account_missing,
    accounts_same,
    ledgers_differ,
    account_closed,
    exceeds_credits,
};

fn transfer_retryable(transfer: *const Transfer, result: TransferResult) bool {
    assert(transfer.id != 0);
    // A switch over the closed set of results names every case, where a pointer table would not.
    return switch (result) {
        .ok, .accounts_same, .ledgers_differ, .account_closed => false,
        .account_missing, .exceeds_credits => true,
    };
}
```

## limit-metaprogramming

**Status:** applies

Use `comptime` for sizes and generic containers only; avoid `@Type`, `inline for` over fields, and `anytype` where a concrete type works.

```zig
// comptime only sizes the array here, which the type system needs; nothing else is generated.
pub fn RingBuffer(comptime T: type, comptime capacity: u32) type {
    comptime assert(capacity > 0);
    return struct {
        buffer: [capacity]T = undefined,
        head: u32 = 0,
        count: u32 = 0,
        const Self = @This();
        // ... push_assume_capacity, shown under simple-signatures.
        pub fn pop(ring: *Self) ?T {
            assert(ring.count <= capacity);
            if (ring.count == 0) return null;
            const item = ring.buffer[ring.head];
            ring.head = (ring.head + 1) % capacity;
            ring.count -= 1;
            return item;
        }
    };
}
```

## strict-warnings

**Status:** applies

Zig has no warnings to enable: unused locals and parameters, discarded return values and unreachable code are already compile errors. Strictness lives in the build modes: test in both safe modes so overflow checks and assertions fire, and run `zig ast-check` for a quick check without a build.

```sh
# Safe modes keep assertions and overflow checks, so the tests run where those can fire.
zig build test -Doptimize=Debug
zig build test -Doptimize=ReleaseSafe
zig ast-check src/ledger.zig
zig fmt --check src build.zig
```

## index-count-size

**Status:** applies

```zig
pub fn journal_bytes(journal: *const Journal, sector_index_last: u32) []const u8 {
    assert(sector_index_last < journal.sectors_count);
    // Index to count adds one, and count to size multiplies by the unit, each in a named step.
    const sectors_count = sector_index_last + 1;
    const sectors_size = sectors_count * sector_size;
    const bytes = std.mem.sliceAsBytes(journal.sectors[0..sectors_count]);
    assert(bytes.len == sectors_size);
    return bytes;
}
```

## explicit-division

**Status:** applies

Use `@divExact`, `@divFloor` or `std.math.divCeil`, also on unsigned integers where plain `/` compiles.

```zig
fn transfers_sectors_count(transfers_count: u32) u32 {
    assert(transfers_count > 0);
    assert(transfers_count <= batch_transfers_max);
    const transfers_size = transfers_count * transfer_size;
    // A partial last sector still occupies a whole sector on disk, so the division rounds up.
    const sectors_count = std.math.divCeil(u32, transfers_size, sector_size) catch unreachable;
    assert(sectors_count * sector_size >= transfers_size);
    return sectors_count;
}
```

## batching

**Status:** applies

```zig
pub fn credits_post(credits_posted: []u64, amounts: []const u64) void {
    // Validation runs once per batch here, so the data-plane loop below stays free of checks.
    assert(credits_posted.len == amounts.len);
    assert(credits_posted.len <= batch_transfers_max);
    for (credits_posted, amounts) |*credit_posted, amount| credit_posted.* += amount;
}
```

## hot-loop-extraction

**Status:** applies

```zig
pub fn credits_total(ledger: *const Ledger) u64 {
    assert(ledger.accounts_count <= accounts_max);
    return credits_total_sum(ledger.accounts[0..ledger.accounts_count]);
}

// The loop gets a plain slice, not the ledger, so the compiler can keep the total in a register.
fn credits_total_sum(accounts: []const Account) u64 {
    var total: u64 = 0;
    for (accounts) |account| total += account.credits_posted;
    return total;
}
```

## descriptive-names

**Status:** applies

TigerStyle wins over the Zig style guide: `snake_case` for functions and variables, `TitleCase` for types, acronyms kept whole (`IO`).

```zig
// Full words with one meaning each: `sectors_count` is always a count, never a length or index.
pub const Journal = struct {
    sectors: [][sector_size]u8,
    sectors_count: u32,
};

pub fn journal_full(journal: *const Journal) bool {
    assert(journal.sectors_count <= journal.sectors.len);
    return journal.sectors_count == journal.sectors.len;
}
```

## units-last

**Status:** applies

Instead of:

```zig
const max_latency_ms: u64 = 500;
const max_timeout_seconds: u32 = 60;
const max_batch_transfers: u32 = 8190;
```

Write:

```zig
// Qualifiers go last, so related names sort together and line up.
const latency_ms_max: u64 = 500;
const timeout_seconds_max: u32 = 60;
const batch_transfers_max: u32 = 8190;
```

## equal-length-names

**Status:** applies

```zig
fn account_move(source: *Account, target: *Account, amount: u64) void {
    assert(source.id != target.id);
    assert(source.debits_posted + amount <= source.credits_posted);
    // `source` and `target` share a length, so the paired lines below align column for column.
    source.debits_posted += amount;
    target.credits_posted += amount;
}
```

## helper-prefix

**Status:** applies

```zig
pub fn journal_write(journal: *Journal, storage: *Storage) void {
    assert(journal.sectors_count < journal.sectors.len);
    const sector_index = journal.sectors_count;
    storage.write_sector(
        journal,
        &journal.sectors[sector_index],
        sector_index,
        journal_write_callback,
    );
}

// Named after its caller, so a search for `journal_write` finds the whole operation.
fn journal_write_callback(journal: *Journal) void {
    assert(journal.sectors_count < journal.sectors.len);
    journal.sectors_count += 1;
}
```

## callbacks-last

**Status:** applies

```zig
// The callback runs last, so it is the last parameter and the call reads in order of events.
pub fn journal_read(
    journal: *Journal,
    storage: *Storage,
    sector_index: u32,
    callback: *const fn (journal: *Journal) void,
) void {
    assert(journal.sectors_count <= journal.sectors.len);
    assert(sector_index < journal.sectors_count);
    storage.read_sector(journal, &journal.sectors[sector_index], sector_index, callback);
}
```

## important-first

**Status:** applies

Public entry points at the top of the file, private helpers below them.

```zig
// Fields lead the type, then nested types, then methods, so state is read before the code.
pub const Server = struct {
    inbox: Inbox,
    ledger: Ledger,

    pub const Inbox = RingBuffer(Transfer, batch_transfers_max);

    pub fn tick(server: *Server) void {
        assert(server.inbox.count <= batch_transfers_max);
        // ... drains at most batch_transfers_max transfers, shown under own-pace.
    }
};
```

## say-why

**Status:** applies

```zig
test "transfer_post_check: a debit past the credits is rejected" {
    // Goal: overdrafts are refused. Method: credit an account with 100, then debit 101.
    const debit = std.mem.zeroInit(Account, .{ .id = 1, .ledger = 1, .credits_posted = 100 });
    const result = transfer_post_check(&debit, 101);
    try std.testing.expectEqual(TransferResult.exceeds_credits, result);
}
```

## formatting

**Status:** applies

`zig fmt` is the formatter and takes no config; it fixes indentation at 4 spaces. It does not add braces, so add them to any `if` that does not fit on one line.

```sh
# zig fmt has no settings, so the check is identical on every machine and in CI.
zig fmt --check src build.zig
```

## line-columns-max

**Status:** applies

`zig fmt` never wraps a long line, so enforce the limit with a test that scans the sources (TigerBeetle's `tidy.zig` does this). Wrap with a trailing comma.

```zig
// A trailing comma makes zig fmt keep one parameter per line, which holds the column limit.
pub fn transfer_post_check_ledgers(
    debit: *const Account,
    credit: *const Account,
    amount: u64,
) TransferResult {
    assert(amount > 0);
    assert(debit.id != credit.id);
    if (debit.ledger != credit.ledger) return .ledgers_differ;
    return transfer_post_check(debit, amount);
}
```

## function-lines-max

**Status:** applies

No Zig tool counts function lines; the same source-scanning test can. Split by keeping the `switch` or `if` in the parent and moving straight-line work into helpers.

```zig
pub fn transfer_commit(ledger: *Ledger, transfer: *const Transfer) TransferResult {
    assert(transfer.debit_account_id != transfer.credit_account_id);
    const debit_account_index = ledger.account_index_find(transfer.debit_account_id) orelse
        return .account_missing;
    const credit_account_index = ledger.account_index_find(transfer.credit_account_id) orelse
        return .account_missing;
    const debit = ledger.account_get(debit_account_index);
    const credit = ledger.account_get(credit_account_index);
    // Branches stay here and the posting moves to a helper, which keeps both under the limit.
    switch (transfer_post_check(debit, transfer.amount)) {
        .ok => account_post(debit, credit, transfer.amount),
        else => |result| return result,
    }
    return .ok;
}
```
