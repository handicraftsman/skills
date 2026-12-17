# TigerStyle in Rust

## Assertion forms

- **always** (the default): `assert!(condition)`, `assert_eq!(left, right)` and `assert_ne!(left, right)`, which stay in release builds. `unreachable!()` asserts a branch is never taken.
- **debug**: `debug_assert!`, `debug_assert_eq!` and `debug_assert_ne!`, compiled out when `debug-assertions` is off.

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

Errors travel as `Result` through `?`. A panic is an assertion failure, never a branch: no `catch_unwind` to steer ordinary flow.

```rust
fn journal_recover(journal: &mut Journal, storage: &mut Storage) -> io::Result<()> {
    assert_eq!(journal.sectors_count, 0);
    let sectors_max = u32::try_from(journal.sectors.len()).expect("journal sectors fit u32");

    // A failed read is an operating error, so it returns through `?` instead of panicking.
    for sector_index in 0..sectors_max {
        storage.read_sector(sector_index, &mut journal.sectors[sector_index as usize])?;
        journal.sectors_count += 1;
    }
    assert_eq!(journal.sectors_count, sectors_max);
    Ok(())
}
```

## no-recursion

**Status:** applies

```rust
const GROUPS_MAX: u32 = 64;

pub struct Group {
    pub child_indexes: [u32; GROUPS_MAX as usize],
    pub children_count: u32,
    pub credits_posted: u64,
}

fn group_credits_total(groups: &[Group; GROUPS_MAX as usize], root_index: u32) -> u64 {
    assert!(root_index < GROUPS_MAX);
    // A fixed stack sized to the pool replaces recursion, so a cycle trips an assertion.
    let mut stack = [root_index; GROUPS_MAX as usize];
    let mut stack_count: u32 = 1;
    let mut pushed_count: u32 = 1;
    let mut credits_total: u64 = 0;
    while stack_count > 0 {
        stack_count -= 1;
        let group = &groups[stack[stack_count as usize] as usize];
        credits_total += group.credits_posted;
        for &child_index in &group.child_indexes[..group.children_count as usize] {
            assert!(pushed_count < GROUPS_MAX);
            pushed_count += 1;
            stack[stack_count as usize] = child_index;
            stack_count += 1;
        }
    }
    credits_total
}
```

## bounded-loops

**Status:** applies

A loop that must never end returns `!`, which makes the compiler hold that assertion.

```rust
// The `!` return type makes the compiler prove this event loop never exits.
fn server_run(server: &mut Server) -> ! {
    let mut results = [TransferResult::Ok; BATCH_TRANSFERS_MAX as usize];
    loop {
        let transfers_count = server.tick(&mut results);
        assert!(transfers_count <= BATCH_TRANSFERS_MAX);
        server.io_poll(&results[..transfers_count as usize]);
    }
}
```

## centralize-control-flow

**Status:** applies

```rust
fn transfer_debit(account: &mut Account, amount: u64) -> TransferResult {
    // The helper only computes the new total; the branch and the write stay with the state.
    match debits_posted_after(account.debits_posted, account.credits_posted, amount) {
        Some(debits_posted) => {
            account.debits_posted = debits_posted;
            TransferResult::Ok
        }
        None => TransferResult::ExceedsCredits,
    }
}

fn debits_posted_after(debits_posted: u64, credits_posted: u64, amount: u64) -> Option<u64> {
    assert!(amount > 0);
    debits_posted.checked_add(amount).filter(|debits| *debits <= credits_posted)
}
```

## split-compound-conditions

**Status:** applies

Clippy's `collapsible_else_if` fights this rule; allow it at the crate (see `strict-warnings`).

Instead of:

```rust
if account.closed || transfer.amount > account.debits_headroom() {
    return TransferResult::AccountClosed;
}
```

Write:

```rust
if account.closed {
    TransferResult::AccountClosed
} else {
    // Each rejection has its own branch, so the result names exactly which condition failed.
    if transfer.amount <= account.debits_headroom() {
        account.debits_posted += transfer.amount;
        TransferResult::Ok
    } else {
        TransferResult::ExceedsCredits
    }
}
```

## positive-invariants

**Status:** applies

Instead of:

```rust
if self.sectors_count as usize >= self.sectors.len() {
    return Err(JournalFull);
}
```

Write:

```rust
pub fn sector_append(&mut self, sector: &Sector) -> Result<(), JournalFull> {
    // Comparing count < capacity reads the same way as the loops that walk the sectors.
    if (self.sectors_count as usize) < self.sectors.len() {
        self.sectors[self.sectors_count as usize].bytes = sector.bytes;
        self.sectors_count += 1;
        Ok(())
    } else {
        Err(JournalFull)
    }
}
```

## own-pace

**Status:** applies

```rust
impl Server {
    pub fn on_message(&mut self, transfer: Transfer) -> Result<(), Busy> {
        // The handler only queues, so the ledger works on its own clock and not the network's.
        if self.inbox.len() < BATCH_TRANSFERS_MAX as usize {
            self.inbox.push_back(transfer);
            Ok(())
        } else {
            Err(Busy)
        }
    }

    pub fn tick(&mut self, results: &mut [TransferResult; BATCH_TRANSFERS_MAX as usize]) -> u32 {
        assert!(self.inbox.len() <= results.len());
        let transfers_count = self.inbox.len();
        for (transfer, result) in self.inbox.drain(..).zip(results.iter_mut()) {
            *result = self.ledger.transfer_create(&transfer);
        }
        u32::try_from(transfers_count).expect("a batch count fits u32")
    }
}
```

## static-allocation

**Status:** applies

Reserve with `Vec::with_capacity` (or fixed arrays) at init, and never `push` past `capacity()`, so no push reallocates.

```rust
impl Ledger {
    pub fn new() -> Self {
        // All memory is reserved here from the configured limit, so steady state never allocates.
        let accounts = vec![Account::default(); ACCOUNTS_MAX as usize].into_boxed_slice();
        assert_eq!(accounts.len(), ACCOUNTS_MAX as usize);
        Self { accounts, accounts_count: 0 }
    }

    pub fn account_create(&mut self, account: Account) -> Result<(), LedgerFull> {
        assert!(account.id != 0);
        if self.accounts_count < ACCOUNTS_MAX {
            self.accounts[self.accounts_count as usize] = account;
            self.accounts_count += 1;
            Ok(())
        } else {
            Err(LedgerFull)
        }
    }
}
```

## smallest-scope

**Status:** applies

```rust
fn transfers_debit(ledger: &mut Ledger, transfers: &[Transfer]) {
    assert!(transfers.len() <= BATCH_TRANSFERS_MAX as usize);
    for transfer in transfers {
        let Some(debit_account_index) = ledger.account_index(transfer.debit_account_id) else {
            unreachable!("transfer {} was validated before the debit", transfer.id);
        };
        // The account is borrowed where it is checked and changed, so check and use stay together.
        let account = &mut ledger.accounts[debit_account_index as usize];
        assert!(transfer.amount <= account.debits_headroom());
        account.debits_posted += transfer.amount;
    }
}
```

## no-aliases

**Status:** applies

```rust
#[derive(Clone, Debug, Default)]
pub struct Account {
    pub id: u64,
    pub ledger: u32,
    pub debits_posted: u64,
    pub credits_posted: u64,
    pub closed: bool,
}

impl Account {
    // Headroom is derived on demand rather than stored, so there is no second copy to drift.
    #[must_use]
    pub fn debits_headroom(&self) -> u64 {
        assert!(self.debits_posted <= self.credits_posted);
        self.credits_posted - self.debits_posted
    }
}
```

## pass-large-by-reference

**Status:** applies

Take `&T`. Do not derive `Copy` on types over 16 bytes, so a by-value pass is a visible move; clippy's `large_types_passed_by_value` flags the rest.

```rust
#[derive(Clone, Debug, Default)]
#[repr(C)]
pub struct Transfer {
    pub id: u64,
    pub debit_account_id: u64,
    pub credit_account_id: u64,
    pub amount: u64,
    // ...
}

// Transfer is 64 bytes, so it travels by shared reference and the caller keeps it without a copy.
fn transfer_validate(transfer: &Transfer) -> TransferResult {
    assert!(transfer.id != 0);
    if transfer.debit_account_id != transfer.credit_account_id {
        TransferResult::Ok
    } else {
        TransferResult::AccountsSame
    }
}
```

## in-place-init

**Status:** relaxed: safe Rust has no out pointers, so build large values straight on the heap (or in a pool made at startup) and reset an existing value through `&mut self` instead of rebuilding it.

```rust
impl Journal {
    pub fn new(sectors_max: u32) -> Self {
        assert!(sectors_max > 0);
        // The sectors go straight to the heap, so the large array never passes through the stack.
        let sectors = vec![Sector::ZERO; sectors_max as usize].into_boxed_slice();
        assert_eq!(sectors.len(), sectors_max as usize);
        Self { sectors, sectors_count: 0 }
    }

    pub fn reset(&mut self) {
        self.sectors.fill(Sector::ZERO);
        self.sectors_count = 0;
    }
}
```

## zero-buffers

**Status:** applies

For `#[repr(C)]` structs that leave the process, make padding an explicit `reserved: [u8; N]` field and zero it.

```rust
fn sector_fill(sector: &mut Sector, payload: &[u8]) {
    assert!(payload.len() <= sector.bytes.len());

    let (used, unused) = sector.bytes.split_at_mut(payload.len());
    used.copy_from_slice(payload);
    // Zeroing the tail keeps stale bytes from an earlier transfer off the disk.
    unused.fill(0);
    assert_eq!(used.len() + unused.len(), SECTOR_SIZE as usize);
}
```

## group-resources

**Status:** applies

Release happens on `Drop`; an explicit `drop(...)` marks the end so the blank lines can bracket it.

```rust
fn checkpoint_write(path: &Path, path_temporary: &Path, header: &[u8]) -> io::Result<()> {
    assert!(!header.is_empty());

    let mut file = File::create(path_temporary)?;
    file.write_all(header)?;
    file.sync_all()?;
    // The explicit drop closes the file before the rename, and the blank lines frame its lifetime.
    drop(file);

    fs::rename(path_temporary, path)
}
```

## assertion-density

**Status:** applies

```rust
pub fn account_debit(account: &mut Account, amount: u64) {
    assert!(amount > 0);
    assert!(account.debits_posted <= account.credits_posted);
    assert!(amount <= account.credits_posted - account.debits_posted);

    // Arguments and the invariant are checked before the write, and the postcondition after it.
    account.debits_posted += amount;
    assert!(account.debits_posted <= account.credits_posted);
}
```

## pair-assertions

**Status:** applies

```rust
impl Ledger {
    pub fn account_create(&mut self, account: Account) -> Result<(), LedgerFull> {
        assert!(account.id != 0);
        if self.accounts_count < ACCOUNTS_MAX {
            self.accounts[self.accounts_count as usize] = account;
            self.accounts_count += 1;
            Ok(())
        } else {
            Err(LedgerFull)
        }
    }

    pub fn account_get(&self, account_index: u32) -> &Account {
        assert!(account_index < self.accounts_count);
        let account = &self.accounts[account_index as usize];
        // The id invariant set on create is checked again on get, catching a corrupted table.
        assert!(account.id != 0);
        account
    }
}
```

## assert-negative-space

**Status:** applies

An exhaustive `match` with `unreachable!` on the states that must not occur is the natural form.

```rust
fn transfer_post(ledger: &mut Ledger, transfer: &Transfer) -> bool {
    assert!(transfer.amount > 0);

    // Validation ran first, so naming the results that cannot occur here catches a skipped check.
    match ledger.transfer_create(transfer) {
        TransferResult::Ok => true,
        TransferResult::ExceedsCredits => false,
        TransferResult::AccountMissing
        | TransferResult::AccountsSame
        | TransferResult::LedgersDiffer
        | TransferResult::AccountClosed => {
            unreachable!("transfer {} reached the ledger unvalidated", transfer.id)
        }
    }
}
```

## split-compound-assert

**Status:** applies

Instead of:

```rust
assert!(transfer.amount > 0 && transfer.debit_account_id != transfer.credit_account_id);
```

Write:

```rust
// Separate assertions report which condition broke instead of a single combined failure.
assert!(transfer.amount > 0);
assert_ne!(transfer.debit_account_id, transfer.credit_account_id);
```

## assert-implication

**Status:** applies

`rustfmt` spreads the `if` over three lines; keep its body to the one assertion.

```rust
fn account_assert_valid(account: &Account) {
    assert!(account.id != 0);
    // A closed account must have settled, so closing implies equal debits and credits.
    if account.closed {
        assert_eq!(account.debits_posted, account.credits_posted);
    }
}
```

## assert-constants

**Status:** applies

`const _: () = assert!(...);` fails the build when false; layouts that matter carry `#[repr(C)]`.

```rust
const SECTOR_SIZE: u32 = 4096;
const TRANSFER_SIZE: u32 = 64;
const TRANSFERS_PER_SECTOR: u32 = SECTOR_SIZE / TRANSFER_SIZE;

// The on-disk layout is checked at compile time, so a field change that breaks it fails the build.
const _: () = assert!(size_of::<Transfer>() == TRANSFER_SIZE as usize);
const _: () = assert!(SECTOR_SIZE % TRANSFER_SIZE == 0);
const _: () = assert!(TRANSFERS_PER_SECTOR > 0);
```

## handle-all-errors

**Status:** applies

Return `Result` for every fallible operation and mark other meaningful returns `#[must_use]`. A deliberate discard is `let _ =` with a reason.

```rust
impl Account {
    #[must_use]
    pub fn debits_headroom(&self) -> u64 {
        assert!(self.debits_posted <= self.credits_posted);
        self.credits_posted - self.debits_posted
    }
}

fn reply_send(connection: &mut Connection, reply: &Reply) {
    assert!(reply.transfer_id != 0);
    // The client retries by transfer id, so a reply lost to a closed connection is safe to drop.
    let _ = connection.send(reply);
}
```

## sized-types

**Status:** applies

Store `u32`, `u64` and `u128`; `usize` appears only where indexing demands it, converted with `try_from` when the conversion can narrow.

```rust
fn transfer_at(transfers: &[Transfer], transfer_number: u64) -> &Transfer {
    // The conversion is checked because u64 does not fit usize on a 32-bit target.
    let transfer_index = usize::try_from(transfer_number).expect("transfer number fits usize");
    assert!(transfer_index < transfers.len());
    &transfers[transfer_index]
}
```

## simple-signatures

**Status:** applies

```rust
impl Ledger {
    // The index was validated on create, so the get cannot fail and returns a plain reference.
    pub fn account_get(&self, account_index: u32) -> &Account {
        assert!(account_index < self.accounts_count);
        let account = &self.accounts[account_index as usize];
        assert!(account.id != 0);
        account
    }
}
```

## options-struct

**Status:** applies

```rust
pub struct TransferOptions {
    pub debit_account_id: u64,
    pub credit_account_id: u64,
    pub amount: u64,
    pub ledger: u32,
}

// Both account ids are u64, so named fields keep debit and credit from being swapped.
pub fn transfer_new(transfer_id: u64, options: &TransferOptions) -> Transfer {
    assert!(transfer_id != 0);
    assert_ne!(options.debit_account_id, options.credit_account_id);
    Transfer {
        id: transfer_id,
        debit_account_id: options.debit_account_id,
        credit_account_id: options.credit_account_id,
        amount: options.amount,
        ledger: options.ledger,
        ..Transfer::default()
    }
}
```

## explicit-options

**Status:** applies

```rust
fn journal_open(path: &Path) -> io::Result<File> {
    // Every flag is spelled out, so a changed default cannot truncate or create the journal.
    OpenOptions::new()
        .read(true)
        .write(true)
        .create(false)
        .truncate(false)
        .append(false)
        .open(path)
}
```

## run-to-completion

**Status:** applies

Applies to every `async fn`: re-assert after each `.await`, or call a synchronous helper after it.

```rust
async fn transfer_receive(server: &RefCell<Server>, socket: &mut Socket) -> io::Result<()> {
    assert!(server.borrow().inbox.len() < BATCH_TRANSFERS_MAX as usize);
    let transfer = socket.transfer_receive().await?;
    // Other tasks ran during the await, so the precondition is checked again before the push.
    assert!(server.borrow().inbox.len() < BATCH_TRANSFERS_MAX as usize);
    server.borrow_mut().inbox.push_back(transfer);
    Ok(())
}
```

## limit-indirection

**Status:** applies

Use `dyn Trait` only over a small, known set of targets; an `enum` is preferred.

```rust
pub enum Storage {
    File(FileStorage),
    Memory(MemoryStorage),
}

impl Storage {
    pub fn read_sector(&mut self, sector_index: u32, sector: &mut Sector) -> io::Result<()> {
        // An enum keeps the set of backends closed and visible, where `dyn` would admit any type.
        match self {
            Storage::File(file) => file.read_sector(sector_index, sector),
            Storage::Memory(memory) => memory.read_sector(sector_index, sector),
        }
    }
}
```

## limit-metaprogramming

**Status:** applies

Prefer std derives and generics. Write `macro_rules!` only when a function cannot do the job, never recursive, and add proc macros only with strong reason; keep `#[cfg]` to module boundaries.

```rust
// Std derives cover what the type needs, so no custom macro hides the variants from readers.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(u8)]
#[must_use]
pub enum TransferResult {
    Ok = 0,
    AccountMissing = 1,
    AccountsSame = 2,
    LedgersDiffer = 3,
    AccountClosed = 4,
    ExceedsCredits = 5,
}
```

## strict-warnings

**Status:** applies

Deny all warnings in CI with `RUSTFLAGS="-D warnings"` and `cargo clippy --all-targets -- -D warnings`. Run `cargo miri test` over any `unsafe` code.

```toml
# Cargo.toml: pedantic clippy from day one, with overflow checks kept in release builds.
[lints.rust]
unsafe_code = "deny"

[lints.clippy]
pedantic = { level = "deny", priority = -1 }
collapsible_else_if = "allow"
collapsible_if = "allow"

[profile.release]
overflow-checks = true
```

## index-count-size

**Status:** applies

```rust
fn journal_size(sector_index_last: u32) -> u64 {
    // Index to count adds one and count to size multiplies by the unit, each step named.
    let sectors_count = u64::from(sector_index_last) + 1;
    let sectors_size = sectors_count * u64::from(SECTOR_SIZE);
    assert!(sectors_size >= u64::from(SECTOR_SIZE));
    sectors_size
}
```

## explicit-division

**Status:** applies

```rust
fn sectors_needed(transfers_count: u64) -> u64 {
    // Ceiling division, because a partly filled last sector still occupies a whole sector.
    transfers_count.div_ceil(u64::from(TRANSFERS_PER_SECTOR))
}

fn sectors_in(journal_size: u64) -> u64 {
    assert_eq!(journal_size % u64::from(SECTOR_SIZE), 0);
    journal_size / u64::from(SECTOR_SIZE)
}
```

## batching

**Status:** applies

```rust
impl Ledger {
    pub fn transfers_apply(&mut self, transfers: &[Transfer], account_indexes: &[(u32, u32)]) {
        assert!(transfers.len() <= BATCH_TRANSFERS_MAX as usize);
        assert_eq!(transfers.len(), account_indexes.len());
        assert!(transfers.iter().all(|transfer| transfer.amount > 0));

        // Checks run once per batch above, so the loop below is pure data plane.
        for (transfer, &(debit_account_index, credit_account_index)) in
            transfers.iter().zip(account_indexes)
        {
            self.accounts[debit_account_index as usize].debits_posted += transfer.amount;
            self.accounts[credit_account_index as usize].credits_posted += transfer.amount;
        }
    }
}
```

## hot-loop-extraction

**Status:** applies

```rust
impl Ledger {
    pub fn net_balance(&self) -> i128 {
        assert!(self.accounts_count <= ACCOUNTS_MAX);
        net_balance_compute(&self.accounts[..self.accounts_count as usize])
    }
}

// A plain slice instead of `&self` lets the compiler keep the loop state in registers.
fn net_balance_compute(accounts: &[Account]) -> i128 {
    assert!(accounts.len() <= ACCOUNTS_MAX as usize);
    let mut net_balance: i128 = 0;
    for account in accounts {
        net_balance += i128::from(account.credits_posted) - i128::from(account.debits_posted);
    }
    net_balance
}
```

## descriptive-names

**Status:** applies

Follow Rust casing: `snake_case` items, `UpperCamelCase` types with acronyms as words (`IoUring`, `TcpReplica`), `SCREAMING_SNAKE_CASE` constants.

```rust
// Full words, one meaning per noun: an id names an account, an index names its slot.
pub struct Ledger {
    accounts: Box<[Account]>,
    accounts_count: u32,
}

impl Ledger {
    pub fn account_index(&self, account_id: u64) -> Option<u32> {
        assert!(account_id != 0);
        (0..self.accounts_count)
            .find(|account_index| self.accounts[*account_index as usize].id == account_id)
    }
}
```

## units-last

**Status:** applies

Instead of:

```rust
const MAX_TRANSFERS_PER_BATCH: u32 = 8_190;
const MAX_BATCH_BYTES: u32 = 1_048_576;
const MAX_REQUEST_LATENCY_MS: u64 = 500;
```

Write:

```rust
// Qualifiers last keep the batch limits grouped and aligned when sorted.
const BATCH_TRANSFERS_MAX: u32 = 8_190;
const BATCH_SIZE_MAX: u32 = 1_048_576;
const REQUEST_LATENCY_MS_MAX: u64 = 500;
```

## equal-length-names

**Status:** applies

```rust
fn transfer_move(source: &mut Account, target: &mut Account, amount: u64) {
    assert!(amount > 0);
    assert!(amount <= source.debits_headroom());
    // `source` and `target` have the same length, so the paired lines align and a slip stands out.
    source.debits_posted += amount;
    target.credits_posted += amount;
}
```

## helper-prefix

**Status:** applies

```rust
impl Replica {
    fn checkpoint_load(&mut self) -> io::Result<()> {
        let mut sector = Sector::ZERO;
        self.storage.read_sector(CHECKPOINT_SECTOR_INDEX, &mut sector)?;
        self.checkpoint_load_apply(&sector);
        Ok(())
    }

    // The helper carries its caller's name, so it sorts next to `checkpoint_load`.
    fn checkpoint_load_apply(&mut self, sector: &Sector) {
        assert!(sector.bytes[0] != 0);
        self.checkpoint_sequence = u64::from(sector.bytes[0]);
    }
}
```

## callbacks-last

**Status:** applies

```rust
// The callback comes last because it runs last, after the read it follows.
pub fn journal_read<F>(
    journal: &mut Journal,
    storage: &mut Storage,
    sector_index: u32,
    journal_read_callback: F,
) -> io::Result<()>
where
    F: FnOnce(&Sector),
{
    assert!(sector_index < journal.sectors_count);
    let sector = &mut journal.sectors[sector_index as usize];
    storage.read_sector(sector_index, sector)?;
    journal_read_callback(sector);
    Ok(())
}
```

## important-first

**Status:** applies

Rust has no nested types: put the main struct, then its `impl`, then the types it uses, entry point first.

```rust
// The public ledger opens the file, so a reader meets the entry point before its parts.
pub struct Ledger {
    accounts: Box<[Account]>,
    accounts_count: u32,
}

impl Ledger {
    pub fn accounts_count(&self) -> u32 {
        assert!(self.accounts_count <= ACCOUNTS_MAX);
        self.accounts_count
    }
}

pub struct Account {
    pub id: u64,
    // ...
}
```

## say-why

**Status:** applies

```rust
#[test]
fn transfer_debit_overdraft() {
    // Checks that an overdraft is rejected without side effects, by debiting one unit past
    // the credits and comparing the account before and after.
    let mut account = Account {
        id: 1,
        ledger: 1,
        debits_posted: 0,
        credits_posted: 10,
        closed: false,
    };
    let debits_posted_before = account.debits_posted;
    let result = transfer_debit(&mut account, 11);
    assert_eq!(result, TransferResult::ExceedsCredits);
    assert_eq!(account.debits_posted, debits_posted_before);
}
```

## formatting

**Status:** applies

Run `rustfmt` (`cargo fmt --check` in CI). Its default indent is four spaces, and Rust already requires braces on every `if`.

```toml
# rustfmt.toml: the width is pinned to the house limit so every machine formats alike.
max_width = 100
```

## line-columns-max

**Status:** applies

`max_width` makes rustfmt wrap code at the limit, but it leaves long string literals and comments alone, so wrap those by hand.

```rust
const TRANSFER_FLAGS_PENDING: u16 = 1 << 0;

// rustfmt breaks a signature past the limit into one parameter per line.
pub fn transfer_create_pending(
    ledger: &mut Ledger,
    transfer_id: u64,
    options: &TransferOptions,
    timeout_seconds: u32,
) -> TransferResult {
    assert!(timeout_seconds > 0);
    let mut transfer = transfer_new(transfer_id, options);
    transfer.timeout_seconds = timeout_seconds;
    transfer.flags |= TRANSFER_FLAGS_PENDING;
    ledger.transfer_create(&transfer)
}
```

## function-lines-max

**Status:** applies

Clippy's pedantic `too_many_lines` lint enforces the limit; set its threshold in `clippy.toml`.

```toml
# clippy.toml: the house limit replaces clippy's default of 100 lines.
too-many-lines-threshold = 70
```
