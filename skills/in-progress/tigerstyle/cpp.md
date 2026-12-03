# TigerStyle in C++

## Assertion forms

- **always** (the default): a project `ASSERT` macro that calls `std::abort` (from `<cstdlib>`) and is never compiled out: `#define ASSERT(condition) ((condition) ? static_cast<void>(0) : std::abort())`. Use `static_assert` for constants and `sizeof`.
- **debug**: `assert(condition)` from `<cassert>`, which `NDEBUG` compiles out.

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

No `goto`, no `setjmp`/`longjmp`, and no exceptions for ordinary branching: an expected outcome is a return value.

```cpp
enum class [[nodiscard]] TransferResult : std::uint8_t {
    ok, account_missing, accounts_same, ledgers_differ, account_closed, exceeds_credits,
};

TransferResult transfer_check(const Transfer& transfer) {
    ASSERT(transfer.id != 0);
    ASSERT(transfer.amount > 0);
    // A self-transfer is an expected outcome, so it is a return value rather than a throw.
    if (transfer.debit_account_id != transfer.credit_account_id) {
        return TransferResult::ok;
    } else {
        return TransferResult::accounts_same;
    }
}
```

## no-recursion

**Status:** applies

```cpp
constexpr std::uint32_t groups_max = 1024;
std::uint64_t subtree_credits_posted(std::span<const Group> groups, std::uint32_t root_index) {
    ASSERT(root_index < groups.size());
    // An explicit stack sized to the group limit bounds memory, where recursion would not.
    std::array<std::uint32_t, groups_max> stack{root_index};
    std::uint32_t stack_count = 1;
    std::uint64_t credits_posted_total = 0;
    std::uint32_t visited_count = 0;
    while (stack_count > 0) {
        const Group& group = groups[stack[--stack_count]];
        visited_count += 1;
        ASSERT(visited_count <= groups.size());
        credits_posted_total += group.credits_posted;
        for (std::uint32_t child_number = 0; child_number < group.children_count; child_number++) {
            ASSERT(stack_count < groups_max);
            stack[stack_count++] = group.child_indexes[child_number];
        }
    }
    return credits_posted_total;
}
```

## bounded-loops

**Status:** applies

An event loop is `for (;;)` with `ASSERT(false)` after it, so leaving it is a crash.

```cpp
void Server::tick() {
    ASSERT(inbox.size() <= batch_transfers_max);
    // The bound keeps one tick's latency fixed however fast clients send.
    const std::uint32_t transfers_count = std::min(inbox.size(), batch_transfers_max);
    for (std::uint32_t transfer_index = 0; transfer_index < transfers_count; transfer_index++) {
        const Transfer& transfer = inbox.front();
        transfer_reply(transfer, ledger.transfer_create(transfer));
        inbox.pop_front();
    }
    ASSERT(transfers_count <= batch_transfers_max);
}
```

## centralize-control-flow

**Status:** applies

```cpp
[[nodiscard]] bool credits_cover(const Account& account, std::uint64_t amount) {
    ASSERT(amount > 0);
    ASSERT(account.debits_posted <= account.credits_posted);
    return amount <= account.credits_posted - account.debits_posted;
}

TransferResult account_debit(Account& account, std::uint64_t amount) {
    ASSERT(!account.closed);
    // The parent owns the branch and the write, so the helper above stays a pure function.
    if (credits_cover(account, amount)) {
        account.debits_posted += amount;
        return TransferResult::ok;
    } else {
        return TransferResult::exceeds_credits;
    }
}
```

## split-compound-conditions

**Status:** applies

Instead of:

```cpp
if (account.closed || transfer.amount > account.credits_posted - account.debits_posted) {
    return TransferResult::account_closed;
}
```

Write:

```cpp
// Each rejection gets its own branch, so every case is visibly handled and reported.
if (account.closed) {
    return TransferResult::account_closed;
} else {
    if (transfer.amount <= account.credits_posted - account.debits_posted) {
        account.debits_posted += transfer.amount;
        return TransferResult::ok;
    } else {
        return TransferResult::exceeds_credits;
    }
}
```

## positive-invariants

**Status:** applies

Instead of:

```cpp
if (account_index >= ledger.accounts_count) {
    return nullptr;
}
return &ledger.accounts[account_index];
```

Write:

```cpp
// The condition reads like a loop bound, and the failing case sits in the else.
if (account_index < ledger.accounts_count) {
    return &ledger.accounts[account_index];
} else {
    return nullptr;
}
```

## own-pace

**Status:** applies

```cpp
[[nodiscard]] bool on_transfer(Server& server, const Transfer& transfer) {
    ASSERT(transfer.id != 0);
    ASSERT(server.inbox.size() <= batch_transfers_max);
    // Transfers only queue here; tick() drains them in batches at the server's own pace.
    if (server.inbox.size() < batch_transfers_max) {
        server.inbox.push_back(transfer);
        return true;
    } else {
        return false;
    }
}
```

## static-allocation

**Status:** applies

Reserve every container at init, assert its capacity never grows, and call no `new` or `make_unique` after init.

```cpp
constexpr std::uint32_t journal_sectors_max = 1024;

struct Journal {
    std::array<Sector, journal_sectors_max> sectors;
    std::uint32_t sectors_count;
};

void journal_init(Journal& journal) {
    // The sectors live inside the Journal itself, so nothing allocates once init returns.
    journal.sectors.fill(Sector{});
    journal.sectors_count = 0;
    ASSERT(journal.sectors.size() == journal_sectors_max);
}
```

## smallest-scope

**Status:** applies

```cpp
void debits_post(Ledger& ledger, std::span<const Transfer> transfers) {
    ASSERT(transfers.size() <= batch_transfers_max);
    for (const Transfer& transfer : transfers) {
        const std::optional<std::uint32_t> debit_account_index =
            ledger.account_index(transfer.debit_account_id);
        ASSERT(debit_account_index.has_value());
        // Looking the account up inside the loop keeps the check beside the write it guards.
        Account& debit_account = ledger.accounts[*debit_account_index];
        ASSERT(transfer.amount <= debit_account.credits_posted - debit_account.debits_posted);
        debit_account.debits_posted += transfer.amount;
    }
}
```

## no-aliases

**Status:** applies

```cpp
[[nodiscard]] std::span<const Account> accounts_live(const Ledger& ledger) {
    ASSERT(ledger.accounts_count <= accounts_max);
    // A view over the one array and its one count, so no copied list can drift from them.
    return std::span<const Account>(ledger.accounts).first(ledger.accounts_count);
}
```

## pass-large-by-reference

**Status:** applies

Pass by `const T&`; small values (up to 16 bytes) go by value.

```cpp
// Transfer is 64 bytes, so a const reference stops a silent copy, while the ledger goes by value.
[[nodiscard]] bool transfer_on_ledger(const Transfer& transfer, std::uint32_t ledger) {
    ASSERT(transfer.id != 0);
    ASSERT(ledger != 0);
    return transfer.ledger == ledger;
}
```

## in-place-init

**Status:** applies

Initialize through `void init(T& target)`, or construct into preallocated storage.

```cpp
struct Server {
    RingBuffer<Transfer, batch_transfers_max> inbox;
    Ledger ledger;

    void tick();
};

void server_init(Server& server) {
    // Initializing through a reference keeps the near-megabyte server off the stack.
    server.inbox.clear();
    ledger_init(server.ledger);
    ASSERT(server.inbox.size() == 0);
    ASSERT(server.ledger.accounts_count == 0);
}
```

## zero-buffers

**Status:** applies

```cpp
using Sector = std::array<std::byte, sector_size>;

void journal_write(Journal& journal, Storage& storage, std::span<const Transfer> transfers) {
    ASSERT(transfers.size_bytes() <= sector_size);
    ASSERT(journal.sectors_count < journal_sectors_max);
    Sector& sector = journal.sectors[journal.sectors_count];
    const std::span<const std::byte> bytes = std::as_bytes(transfers);
    std::ranges::copy(bytes, sector.begin());
    // The unused tail would otherwise carry the previous write's bytes to disk.
    std::ranges::fill(std::span(sector).subspan(bytes.size()), std::byte{0});
    storage_write(storage, journal.sectors_count, sector, &journal, journal_write_callback);
}
```

## group-resources

**Status:** applies

An RAII object releases at its closing brace, so give it its own scope, framed by blank lines.

```cpp
void ledger_copy(Ledger& target, const Ledger& source, std::mutex& source_mutex) {
    ASSERT(&target != &source);

    {
        // The blank lines frame the lock's scope, so its release at the brace stands out.
        const std::lock_guard<std::mutex> lock(source_mutex);
        target.accounts = source.accounts;
        target.accounts_count = source.accounts_count;
    }

    ASSERT(target.accounts_count <= accounts_max);
}
```

## assertion-density

**Status:** applies

```cpp
TransferResult transfer_post(
    Account& debit_account,
    Account& credit_account,
    std::uint64_t amount
) {
    ASSERT(amount > 0);
    ASSERT(&debit_account != &credit_account);
    ASSERT(debit_account.ledger == credit_account.ledger);
    const std::uint64_t debits_posted_before = debit_account.debits_posted;
    const std::uint64_t credits_posted_before = credit_account.credits_posted;
    const TransferResult result = account_debit(debit_account, amount);
    if (result == TransferResult::ok) credit_account.credits_posted += amount;
    // Money is conserved, so a mismatch here means a bug in the arithmetic above.
    ASSERT(debit_account.debits_posted - debits_posted_before ==
           credit_account.credits_posted - credits_posted_before);
    return result;
}
```

## pair-assertions

**Status:** applies

```cpp
void account_insert(Ledger& ledger, const Account& account) {
    ASSERT(account.id != 0);
    ASSERT(ledger.accounts_count < accounts_max);
    ledger.accounts[ledger.accounts_count] = account;
    ledger.accounts_count += 1;
}

const Account& Ledger::account_get(std::uint32_t account_index) const {
    ASSERT(account_index < accounts_count);
    const Account& account = accounts[account_index];
    // Insert asserted the same property, so a zero here means something overwrote the table.
    ASSERT(account.id != 0);
    return account;
}
```

## assert-negative-space

**Status:** applies

```cpp
void transfer_assert_valid(const Transfer& transfer) {
    ASSERT(transfer.id != 0);
    ASSERT(transfer.amount > 0);
    ASSERT(transfer.debit_account_id != 0);
    ASSERT(transfer.credit_account_id != 0);
    // Unknown flags and dirty reserved bytes are malformed too, so they are asserted out as well.
    ASSERT((transfer.flags & ~transfer_flag_pending) == 0);
    for (const std::uint8_t byte : transfer.reserved) {
        ASSERT(byte == 0);
    }
}
```

## split-compound-assert

**Status:** applies

Instead of:

```cpp
ASSERT(account_index < ledger.accounts_count && ledger.accounts[account_index].id != 0);
```

Write:

```cpp
// Two assertions report which condition broke, where one compound assertion cannot.
ASSERT(account_index < ledger.accounts_count);
ASSERT(ledger.accounts[account_index].id != 0);
```

## assert-implication

**Status:** applies

```cpp
void transfer_assert_timeout(const Transfer& transfer) {
    ASSERT(transfer.id != 0);
    const bool pending = (transfer.flags & transfer_flag_pending) != 0;
    // A pending transfer must expire, while a posted one never does.
    if (pending) ASSERT(transfer.timeout_seconds > 0);
    if (!pending) ASSERT(transfer.timeout_seconds == 0);
}
```

## assert-constants

**Status:** applies

```cpp
constexpr std::uint32_t sector_size = 4096;
constexpr std::uint32_t transfer_size = 64;

static_assert(sector_size % transfer_size == 0);
static_assert(sizeof(Transfer) == transfer_size);
static_assert(alignof(Transfer) == 8);
// Transfers are hashed and written to disk byte for byte, so they must have no padding.
static_assert(std::has_unique_object_representations_v<Transfer>);
```

## handle-all-errors

**Status:** applies

Mark error types `[[nodiscard]]` so ignoring one is a warning. Return an error code, or `std::expected` where the project builds as C++23.

```cpp
enum class [[nodiscard]] WriteResult : std::uint8_t { ok, disk_full, io_error };

void journal_write_callback(void* context, WriteResult result) {
    Journal& journal = *static_cast<Journal*>(context);
    ASSERT(journal.sectors_count < journal_sectors_max);
    if (result == WriteResult::ok) {
        journal.sectors_count += 1;
    } else {
        // A lost log line must not stop the ledger, so the log's result is deliberately dropped.
        static_cast<void>(log_write_error(result));
    }
}
```

## sized-types

**Status:** applies

Use `<cstdint>` types; `std::size_t` appears only where a standard API demands it.

```cpp
// Fixed widths keep the 64-byte wire layout identical on every platform the server runs on.
struct Transfer {
    std::uint64_t id;
    std::uint64_t debit_account_id;
    std::uint64_t credit_account_id;
    std::uint64_t amount;
    std::uint32_t ledger;
    std::uint32_t timeout_seconds;
    std::uint16_t flags;
    std::array<std::uint8_t, 22> reserved;
};

constexpr std::uint16_t transfer_flag_pending = 1 << 0;
```

## simple-signatures

**Status:** applies

```cpp
// Callers only need to know whether the account exists, so a bool beats std::optional<Account>.
[[nodiscard]] bool account_exists(const Ledger& ledger, std::uint64_t account_id) {
    ASSERT(account_id != 0);
    ASSERT(ledger.accounts_count <= accounts_max);
    return ledger.account_index(account_id).has_value();
}
```

## options-struct

**Status:** applies

Use an aggregate with C++20 designated initializers. A nullable pointer parameter carries an `_or_null` suffix.

```cpp
// Named fields make it impossible to swap the debit and credit accounts at the call site.
const TransferResult result = ledger.transfer_create({
    .id = 1,
    .debit_account_id = 3,
    .credit_account_id = 7,
    .amount = 100,
    .ledger = 1,
});
ASSERT(result == TransferResult::ok);
```

## explicit-options

**Status:** applies

```cpp
[[nodiscard]] bool amount_parse(std::string_view text, std::uint64_t& amount) {
    ASSERT(!text.empty());
    // The base is spelled out even though 10 is the default, so the call says what it parses.
    const std::from_chars_result result =
        std::from_chars(text.data(), text.data() + text.size(), amount, 10);
    return result.ec == std::errc{};
}
```

## run-to-completion

**Status:** applies

A coroutine suspends at every `co_await`: re-assert after each one, or move the checked logic into a synchronous helper.

```cpp
Task<TransferResult> transfer_commit(Server& server, Storage& storage, const Transfer& transfer) {
    ASSERT(transfer.id != 0);
    ASSERT(server.inbox.size() <= batch_transfers_max);
    co_await storage_flush(storage);
    // Other coroutines ran during the await, so the server checked above may have changed.
    ASSERT(server.inbox.size() <= batch_transfers_max);
    co_return server.ledger.transfer_create(transfer);
}
```

## limit-indirection

**Status:** applies

Smart pointers still count as dereferences. Use virtual dispatch only over a small known set; prefer a `switch` over an `enum class`.

```cpp
void account_close(Ledger& ledger, std::uint64_t account_id) {
    ASSERT(account_id != 0);
    const std::optional<std::uint32_t> account_index = ledger.account_index(account_id);
    ASSERT(account_index.has_value());
    // The optional is unwrapped into a named reference, so no expression stacks two dereferences.
    Account& account = ledger.accounts[*account_index];
    ASSERT(!account.closed);
    account.closed = true;
}
```

## limit-metaprogramming

**Status:** applies

`ASSERT` is the only macro. Templates stay shallow, constrained by a standard concept or one `requires` clause, with no SFINAE or recursive templates.

```cpp
template <typename T>
    requires std::is_trivially_copyable_v<T>
[[nodiscard]] std::span<const std::byte> bytes_of(const T& value) {
    // Padding would leak stale bytes into the checksum, so layouts with gaps are rejected.
    static_assert(std::has_unique_object_representations_v<T>);
    return std::as_bytes(std::span<const T, 1>(&value, 1));
}
```

## strict-warnings

**Status:** applies

```cmake
# Warnings are errors from day one, so the count can only ever be zero.
if(MSVC)
    target_compile_options(ledger PRIVATE /std:c++20 /W4 /WX /permissive- /analyze)
else()
    target_compile_options(ledger PRIVATE
        -std=c++20 -Wall -Wextra -Wpedantic -Werror -Wconversion -Wsign-conversion
        -Wshadow -Wold-style-cast -Wnull-dereference -Wimplicit-fallthrough -Wswitch-enum)
endif()
set_target_properties(ledger PROPERTIES
    CXX_CLANG_TIDY "clang-tidy;--warnings-as-errors=*;--checks=bugprone-*,cert-*,performance-*")
```

## index-count-size

**Status:** applies

```cpp
[[nodiscard]] std::uint32_t transfers_size_through(std::uint32_t transfer_index) {
    ASSERT(transfer_index < batch_transfers_max);
    // Index, count and size share an integer type here, so only the names keep them apart.
    const std::uint32_t transfers_count = transfer_index + 1;
    const std::uint32_t transfers_size = transfers_count * transfer_size;
    ASSERT(transfers_size <= batch_transfers_max * transfer_size);
    return transfers_size;
}
```

## explicit-division

**Status:** applies

```cpp
// Named helpers make every division state whether it expects a remainder.
[[nodiscard]] std::uint64_t divide_exact(std::uint64_t numerator, std::uint64_t divisor) {
    ASSERT(divisor > 0);
    ASSERT(numerator % divisor == 0);
    return numerator / divisor;
}

[[nodiscard]] std::uint64_t divide_ceiling(std::uint64_t numerator, std::uint64_t divisor) {
    ASSERT(divisor > 0);
    return numerator / divisor + static_cast<std::uint64_t>(numerator % divisor != 0);
}
```

## batching

**Status:** applies

```cpp
void transfers_post(Ledger& ledger, std::span<const Transfer> transfers) {
    ASSERT(transfers.size() <= batch_transfers_max);
    // Accounts and credits are proven once per batch here, so the loop below asserts nothing.
    ASSERT(transfers_valid(ledger, transfers));
    for (const Transfer& transfer : transfers) {
        const std::uint32_t debit_account_index =
            *ledger.account_index(transfer.debit_account_id);
        const std::uint32_t credit_account_index =
            *ledger.account_index(transfer.credit_account_id);
        ledger.accounts[debit_account_index].debits_posted += transfer.amount;
        ledger.accounts[credit_account_index].credits_posted += transfer.amount;
    }
}
```

## hot-loop-extraction

**Status:** applies

```cpp
// A span of bytes instead of the Journal lets the compiler keep the hash in a register.
[[nodiscard]] std::uint64_t checksum(std::span<const std::byte> bytes) {
    ASSERT(bytes.size() <= sector_size);
    std::uint64_t hash = 0xcbf29ce484222325;
    for (const std::byte byte : bytes) {
        hash = (hash ^ std::to_integer<std::uint64_t>(byte)) * 0x100000001b3;
    }
    ASSERT(hash != 0);
    return hash;
}
```

## descriptive-names

**Status:** applies

Types are `PascalCase`; functions, variables and constants are `snake_case`. Acronyms are capitalized as words (`TcpConnection`).

```cpp
// Nouns that read well in prose name the parts, and verbs come last in function names.
struct Journal;
struct TcpConnection;

void journal_write(Journal& journal, Storage& storage, std::span<const Transfer> transfers);
void connection_send(TcpConnection& connection, std::span<const std::byte> bytes);

constexpr std::uint32_t batch_transfers_max = 8190;
```

## units-last

**Status:** applies

Instead of:

```cpp
constexpr std::uint32_t max_latency_ms = 500;
constexpr std::uint32_t max_batch_transfers = 8190;
```

Write:

```cpp
// Qualifiers go last, so related names group and align when sorted.
constexpr std::uint32_t latency_ms_max = 500;
constexpr std::uint32_t batch_transfers_max = 8190;
```

## equal-length-names

**Status:** applies

```cpp
void account_copy(Account& target, const Account& source) {
    ASSERT(source.id != 0);
    ASSERT(target.id == 0);
    // "source" and "target" share a length, so the paired lines below align.
    target.id = source.id;
    target.ledger = source.ledger;
    target.debits_posted = source.debits_posted;
    target.credits_posted = source.credits_posted;
    target.closed = source.closed;
}
```

## helper-prefix

**Status:** applies

```cpp
void journal_read_callback(void* context);

void journal_read(Journal& journal, Storage& storage, std::uint32_t sector_index) {
    ASSERT(sector_index < journal.sectors_count);
    // The callback carries the caller's name, so a reader can find where it is scheduled.
    Sector& sector = journal.sectors[sector_index];
    storage_read(storage, sector_index, sector, &journal, journal_read_callback);
}

void journal_read_callback(void* context) {
    const Journal& journal = *static_cast<const Journal*>(context);
    ASSERT(journal.sectors_count <= journal_sectors_max);
}
```

## callbacks-last

**Status:** applies

```cpp
// The callback runs after everything else, so it comes after every other parameter.
void storage_read(
    Storage& storage,
    std::uint64_t sector_index,
    Sector& sector,
    void* context,
    void (*callback)(void* context)
);
```

## important-first

**Status:** applies

C++ needs a type declared before a field uses it, so promote nested types to the top level above their user. Forward-declare helpers so the entry point is defined first.

```cpp
// Fields come first because they are what a reader needs to understand the methods.
struct Ledger {
    std::array<Account, accounts_max> accounts;
    std::uint32_t accounts_count;

    [[nodiscard]] std::optional<std::uint32_t> account_index(std::uint64_t account_id) const;
    [[nodiscard]] const Account& account_get(std::uint32_t account_index) const;
    TransferResult transfer_create(const Transfer& transfer);
};
```

## say-why

**Status:** applies

```cpp
void transfer_reply(const Transfer& transfer, TransferResult result) {
    ASSERT(transfer.id != 0);
    ASSERT(result <= TransferResult::exceeds_credits);
    // Rejections get a reply too, because a client that hears nothing retries forever.
    client_reply(transfer.id, result);
}
```

## formatting

**Status:** applies

Run `clang-format` with this `.clang-format`, and `clang-tidy`'s `readability-braces-around-statements` with `ShortStatementLines: 1` so single-line `if`s stay legal.

```yaml
# One-line ifs stay unbraced so assert-implication fits on a single line.
BasedOnStyle: LLVM
IndentWidth: 4
ColumnLimit: 100
AllowShortIfStatementsOnASingleLine: WithoutElse
AlignAfterOpenBracket: BlockIndent
BinPackParameters: false
```

## line-columns-max

**Status:** applies

`ColumnLimit: 100` in `.clang-format` enforces it. A signature that does not fit puts one parameter per line.

```cpp
// Past the column limit each parameter gets its own line, which also keeps diffs small.
void storage_write(
    Storage& storage,
    std::uint64_t sector_index,
    const Sector& sector,
    void* context,
    void (*callback)(void* context, WriteResult result)
);
```

## function-lines-max

**Status:** applies

`clang-tidy`'s `readability-function-size` enforces it. Keep the branches in the parent and move straight-line chunks into helpers.

```yaml
# The threshold matches the default function-lines-max setting.
CheckOptions:
  readability-function-size.LineThreshold: 70
```
