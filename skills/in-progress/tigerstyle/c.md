# TigerStyle in C

## Assertion forms

- **always** (the default): a project `ASSERT` macro that calls `abort()` and ignores `NDEBUG`, so it never compiles out. Define it once in a shared header: `#include <stdlib.h>` then `#define ASSERT(condition) ((condition) ? (void)0 : abort())`. Compile-time checks use `_Static_assert` (C11) or `static_assert` (C23, or C11 with `<assert.h>`).
- **debug**: `assert(condition)` from `<assert.h>`, removed when `NDEBUG` is defined.

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

No `goto`, no `setjmp`/`longjmp`. Failures return a status code that the caller branches on.

```c
enum transfer_result {
    TRANSFER_RESULT_OK, TRANSFER_RESULT_ACCOUNT_MISSING,
    TRANSFER_RESULT_ACCOUNTS_SAME, TRANSFER_RESULT_LEDGERS_DIFFER,
    TRANSFER_RESULT_ACCOUNT_CLOSED, TRANSFER_RESULT_EXCEEDS_CREDITS,
};

enum transfer_result transfer_validate(const struct transfer *transfer,
                                       const struct account *debit_account) {
    ASSERT(transfer->id != 0);
    ASSERT(transfer->debit_account_id == debit_account->id);

    // Each failure returns its own result, so the caller branches on data instead of jumping.
    if (transfer->debit_account_id == transfer->credit_account_id) {
        return TRANSFER_RESULT_ACCOUNTS_SAME;
    }
    if (transfer->ledger != debit_account->ledger) {
        return TRANSFER_RESULT_LEDGERS_DIFFER;
    }
    return TRANSFER_RESULT_OK;
}
```

## no-recursion

**Status:** applies

```c
#define GROUPS_MAX 1024u

uint64_t group_credits_total(const struct group *groups, uint32_t root_group_index) {
    ASSERT(root_group_index < GROUPS_MAX);
    // An explicit stack replaces recursion, so its fixed capacity bounds the walk.
    uint32_t stack[GROUPS_MAX];
    uint32_t stack_count = 0;
    uint64_t credits_total = 0;
    stack[stack_count++] = root_group_index;
    for (uint32_t visited_count = 0; stack_count > 0; visited_count++) {
        ASSERT(visited_count < GROUPS_MAX);
        const struct group *group = &groups[stack[--stack_count]];
        credits_total += group->credits_posted;
        ASSERT(stack_count + group->children_count <= GROUPS_MAX);
        for (uint32_t child_number = 0; child_number < group->children_count; child_number++) {
            stack[stack_count++] = group->child_indexes[child_number];
        }
    }
    return credits_total;
}
```

## bounded-loops

**Status:** applies

```c
uint32_t ledger_account_index(const struct ledger *ledger, uint64_t account_id) {
    ASSERT(account_id != 0);
    // A corrupt count would otherwise run the scan off the array, so the bound is asserted first.
    ASSERT(ledger->accounts_count <= ACCOUNTS_MAX);

    for (uint32_t account_index = 0; account_index < ledger->accounts_count; account_index++) {
        const struct account *account = &ledger->accounts[account_index];
        if (account->id == account_id) return account_index;
    }
    return ACCOUNT_INDEX_MISSING;
}
```

## centralize-control-flow

**Status:** applies

```c
// The leaf only computes, so every decision about the account stays visible in the parent.
static uint64_t account_debits_after(uint64_t debits_posted, uint64_t amount) {
    ASSERT(debits_posted <= UINT64_MAX - amount);
    return debits_posted + amount;
}

enum transfer_result account_post_debit(struct account *account, uint64_t amount) {
    ASSERT(amount > 0);

    uint64_t debits_after = account_debits_after(account->debits_posted, amount);
    if (debits_after <= account->credits_posted) {
        account->debits_posted = debits_after;
        return TRANSFER_RESULT_OK;
    } else {
        return TRANSFER_RESULT_EXCEEDS_CREDITS;
    }
}
```

## split-compound-conditions

**Status:** applies

Instead of:

```c
if (debit_account->closed || debits_after > debit_account->credits_posted) {
    return TRANSFER_RESULT_ACCOUNT_CLOSED;
}
return TRANSFER_RESULT_OK;
```

Write:

```c
// Nesting gives each case its own branch and its own result, so none is silently merged.
if (debit_account->closed) {
    return TRANSFER_RESULT_ACCOUNT_CLOSED;
} else {
    if (debits_after <= debit_account->credits_posted) {
        return TRANSFER_RESULT_OK;
    } else {
        return TRANSFER_RESULT_EXCEEDS_CREDITS;
    }
}
```

## positive-invariants

**Status:** applies

Instead of:

```c
if (account_index >= ledger->accounts_count) {
    return NULL;
}
return &ledger->accounts[account_index];
```

Write:

```c
// The condition reads like the loop bound it mirrors, so the valid case comes first.
if (account_index < ledger->accounts_count) {
    return &ledger->accounts[account_index];
} else {
    return NULL;
}
```

## own-pace

**Status:** applies

```c
bool server_on_transfer(struct server *server, const struct transfer *transfer) {
    ASSERT(transfer->id != 0);
    ASSERT(server->inbox_count <= BATCH_TRANSFERS_MAX);
    // Arrival only enqueues, so a burst of transfers cannot stall the tick in progress.
    if (server->inbox_count < BATCH_TRANSFERS_MAX) {
        server->inbox[(server->inbox_head + server->inbox_count) % BATCH_TRANSFERS_MAX] = *transfer;
        server->inbox_count++;
        return true;
    }
    return false;
}

void server_tick(struct server *server) {
    for (uint32_t transfers_count = 0; transfers_count < BATCH_TRANSFERS_MAX; transfers_count++) {
        if (server->inbox_count == 0) break;
        server_tick_transfer(server, &server->inbox[server->inbox_head]);
        server->inbox_head = (server->inbox_head + 1) % BATCH_TRANSFERS_MAX;
        server->inbox_count--;
    }
}
```

## static-allocation

**Status:** applies

`malloc`/`calloc` appear only during startup; nothing allocates or frees after it.

```c
int main(void) {
    // The server holds every account slot and the whole inbox, so this is the only allocation.
    struct server *server = calloc(1, sizeof(struct server));
    if (server == NULL) {
        return EXIT_FAILURE;
    }
    server_init(server);
    while (true) {
        server_tick(server);
    }
}
```

## smallest-scope

**Status:** applies

Declare at first use (C99 and later), including loop counters in the `for` header.

```c
uint64_t ledger_credits_total(const struct ledger *ledger) {
    ASSERT(ledger->accounts_count <= ACCOUNTS_MAX);

    uint64_t credits_total = 0;
    for (uint32_t account_index = 0; account_index < ledger->accounts_count; account_index++) {
        // The pointer lives only inside the loop, so it cannot outlast the index it was made from.
        const struct account *account = &ledger->accounts[account_index];
        ASSERT(credits_total <= UINT64_MAX - account->credits_posted);
        credits_total += account->credits_posted;
    }
    return credits_total;
}
```

## no-aliases

**Status:** applies

```c
struct transfer {
    uint64_t id;
    uint64_t debit_account_id;
    uint64_t credit_account_id;
    uint64_t amount;
    uint32_t ledger;
    uint32_t timeout_seconds;
    uint16_t flags;
    uint8_t reserved[22];
};

// The balance is derived from the posted totals, not stored beside them, so they cannot disagree.
static inline uint64_t account_balance(const struct account *account) {
    ASSERT(account->debits_posted <= account->credits_posted);
    return account->credits_posted - account->debits_posted;
}
```

## pass-large-by-reference

**Status:** applies

Pass a struct over 16 bytes as `const struct x *`, never by value.

```c
_Static_assert(sizeof(struct transfer) > 16, "transfer is passed by pointer");

// A const pointer avoids a 64-byte stack copy and makes accidental mutation a compile error.
uint64_t transfer_amount(const struct transfer *transfer) {
    ASSERT(transfer->id != 0);
    ASSERT(transfer->amount > 0);
    return transfer->amount;
}
```

## in-place-init

**Status:** applies

Large structs are built through `x_init(struct x *target, ...)`, and a container's init calls each field's init on the field's address.

```c
void server_init(struct server *target) {
    ASSERT(target != NULL);

    target->inbox_head = 0;
    target->inbox_count = 0;
    // The ledger is initialized at its final address, so pointers into it stay valid forever.
    ledger_init(&target->ledger);
    ASSERT(target->ledger.accounts_count == 0);
}
```

## zero-buffers

**Status:** applies

```c
void sector_encode(uint8_t sector[SECTOR_SIZE], const struct account *accounts,
                   uint32_t accounts_count) {
    ASSERT(accounts_count <= SECTOR_ACCOUNTS_MAX);

    uint64_t accounts_size = (uint64_t)accounts_count * sizeof(struct account);
    ASSERT(accounts_size <= SECTOR_SIZE);
    memcpy(sector, accounts, accounts_size);
    // Stale bytes from the previous sector would otherwise leak to disk and into the checksum.
    memset(sector + accounts_size, 0, SECTOR_SIZE - accounts_size);
}
```

## group-resources

**Status:** applies

Blank line before the `fopen` (or init-time `malloc`), blank line after the matching `fclose` (or `free`). The work between them goes in a helper, so one release covers every path without `goto`.

```c
enum ledger_status ledger_load(struct ledger *ledger, const char *path) {
    ASSERT(ledger != NULL);
    ASSERT(path != NULL);

    FILE *file = fopen(path, "rb");
    if (file == NULL) {
        return LEDGER_STATUS_IO_ERROR;
    }
    // The helper returns instead of jumping, so this single fclose runs on every outcome.
    enum ledger_status status = ledger_load_accounts(ledger, file);
    int close_result = fclose(file);

    if (close_result != 0) {
        return LEDGER_STATUS_IO_ERROR;
    }
    return status;
}
```

## assertion-density

**Status:** applies

```c
void account_post_credit(struct account *account, uint64_t amount) {
    ASSERT(account != NULL);
    ASSERT(account->id != 0);
    ASSERT(amount > 0);
    // Unsigned addition wraps silently, so overflow is ruled out before it can happen.
    ASSERT(account->credits_posted <= UINT64_MAX - amount);

    uint64_t credits_before = account->credits_posted;
    account->credits_posted += amount;
    ASSERT(account->credits_posted == credits_before + amount);
}
```

## pair-assertions

**Status:** applies

```c
void ledger_account_insert(struct ledger *ledger, const struct account *account) {
    ASSERT(ledger->accounts_count < ACCOUNTS_MAX);
    ASSERT(account->ledger != 0);

    ledger->accounts[ledger->accounts_count] = *account;
    ledger->accounts_count++;
}

const struct account *ledger_account_get(const struct ledger *ledger, uint32_t account_index) {
    ASSERT(account_index < ledger->accounts_count);

    const struct account *account = &ledger->accounts[account_index];
    // Insert checked the ledger code on the way in, so get checks it again on the way out.
    ASSERT(account->ledger != 0);
    return account;
}
```

## assert-negative-space

**Status:** applies

```c
const char *transfer_result_name(enum transfer_result result) {
    switch (result) {
    case TRANSFER_RESULT_OK: return "ok";
    case TRANSFER_RESULT_ACCOUNT_MISSING: return "account_missing";
    case TRANSFER_RESULT_ACCOUNTS_SAME: return "accounts_same";
    case TRANSFER_RESULT_LEDGERS_DIFFER: return "ledgers_differ";
    case TRANSFER_RESULT_ACCOUNT_CLOSED: return "account_closed";
    case TRANSFER_RESULT_EXCEEDS_CREDITS: return "exceeds_credits";
    // A value outside the enum means memory corruption, so it crashes rather than being named.
    default: ASSERT(false); return NULL;
    }
}
```

## split-compound-assert

**Status:** applies

Instead of:

```c
ASSERT(transfer->amount > 0 && transfer->debit_account_id != transfer->credit_account_id);
```

Write:

```c
// Separate assertions make the abort point at the exact condition that broke.
ASSERT(transfer->amount > 0);
ASSERT(transfer->debit_account_id != transfer->credit_account_id);
```

## assert-implication

**Status:** applies

```c
void transfer_check(const struct transfer *transfer) {
    ASSERT(transfer->id != 0);

    // Only pending transfers can expire, so only they must carry a timeout.
    if (transfer->flags & TRANSFER_FLAG_PENDING) ASSERT(transfer->timeout_seconds > 0);
    if (transfer->timeout_seconds > 0) ASSERT(transfer->flags & TRANSFER_FLAG_PENDING);
}
```

## assert-constants

**Status:** applies

```c
#define SECTOR_ACCOUNTS_MAX (SECTOR_SIZE / sizeof(struct account))

// The on-disk format depends on these layouts, so a change must break the build, not the data.
_Static_assert(sizeof(struct transfer) == TRANSFER_SIZE, "transfer layout is the wire format");
_Static_assert(sizeof(struct account) == 32, "account layout is part of the disk format");
_Static_assert(SECTOR_SIZE % 512 == 0, "sector must be a multiple of the device block");
_Static_assert(SECTOR_SIZE % sizeof(struct account) == 0, "accounts must tile a sector");
_Static_assert(SECTOR_SIZE % TRANSFER_SIZE == 0, "transfers must tile a sector");
```

## handle-all-errors

**Status:** applies

Check every return code. A deliberate ignore is a `(void)` cast with a comment.

```c
enum ledger_status sector_write(FILE *file, const uint8_t sector[SECTOR_SIZE]) {
    ASSERT(file != NULL);
    ASSERT(sector != NULL);

    if (fwrite(sector, 1, SECTOR_SIZE, file) != SECTOR_SIZE) {
        return LEDGER_STATUS_IO_ERROR;
    }
    if (fflush(file) != 0) {
        return LEDGER_STATUS_IO_ERROR;
    }
    // The sector is already flushed, so a failed log line must not fail the write.
    (void)fprintf(stderr, "sector written\n");
    return LEDGER_STATUS_OK;
}
```

## sized-types

**Status:** applies

`<stdint.h>` types everywhere. `size_t` and `int` appear only where libc demands them (`memcpy` lengths, `fclose` results).

```c
// Fixed widths make this layout identical on every target, which the disk format relies on.
struct account {
    uint64_t id;
    uint64_t debits_posted;
    uint64_t credits_posted;
    uint32_t ledger;
    bool closed;
};
```

## simple-signatures

**Status:** applies

```c
// Pending is one bit with exactly two answers, so a bool carries all the caller needs.
bool transfer_pending(const struct transfer *transfer) {
    ASSERT(transfer->id != 0);
    ASSERT((transfer->flags & ~TRANSFER_FLAG_PENDING) == 0);

    return (transfer->flags & TRANSFER_FLAG_PENDING) != 0;
}
```

## options-struct

**Status:** applies

Pass the options struct by const pointer and build it with a compound literal and designated initializers at the call site.

```c
struct transfer_options {
    uint64_t debit_account_id;
    uint64_t credit_account_id;
    uint64_t amount;
};

void transfer_init(struct transfer *target, const struct transfer_options *options);

// Named fields make swapping the two account ids impossible to write by accident.
transfer_init(&transfer, &(struct transfer_options){
    .debit_account_id = 1001,
    .credit_account_id = 2002,
    .amount = 500,
});
```

## explicit-options

**Status:** applies

```c
enum parse_status account_id_parse(const char *text, uint64_t *account_id) {
    ASSERT(text != NULL);
    ASSERT(account_id != NULL);

    char *end = NULL;
    errno = 0;
    // Base 10 is explicit, so a leading zero never switches the parse to octal.
    unsigned long long value = strtoull(text, &end, 10);
    if (errno != 0) return PARSE_STATUS_OUT_OF_RANGE;
    if (end == text) return PARSE_STATUS_EMPTY;
    if (*end != '\0') return PARSE_STATUS_TRAILING;
    *account_id = (uint64_t)value;
    return PARSE_STATUS_OK;
}
```

## run-to-completion

**Status:** off: C has no suspension points, so every function already runs to completion.

## limit-indirection

**Status:** applies

One dereference per expression: take a named pointer for each hop. No `**`, no pointer typedefs, no dereferences inside macros. Function pointers only for a small, known set of callbacks.

```c
void ledger_credit(struct ledger *ledger, uint32_t account_index, uint64_t amount) {
    ASSERT(account_index < ledger->accounts_count);
    ASSERT(amount > 0);

    // A named pointer keeps each expression to one hop, so the reader sees every dereference.
    struct account *account = &ledger->accounts[account_index];
    ASSERT(account->credits_posted <= UINT64_MAX - amount);
    account->credits_posted += amount;
}
```

## limit-metaprogramming

**Status:** applies

The preprocessor is limited to header includes, simple constants and `ASSERT`. No `##`, no `#` stringizing tricks, no variadic or recursive macros. `#if` only for include guards and genuine platform splits.

```c
#ifndef LEDGER_H
#define LEDGER_H

#define ACCOUNTS_MAX 8192u
#define BATCH_TRANSFERS_MAX 8190u
#define SECTOR_SIZE 4096u
#define TRANSFER_SIZE 64u
#define TRANSFER_FLAG_PENDING 0x0001u
#define ACCOUNT_INDEX_MISSING UINT32_MAX

// A static inline function replaces a MIN macro, so arguments are type checked and evaluated once.
static inline uint64_t u64_min(uint64_t left, uint64_t right) {
    return left < right ? left : right;
}

#endif
```

## strict-warnings

**Status:** applies

```sh
# Every warning is an error from day one, so the count can only ever be zero.
gcc -std=c17 -Wall -Wextra -Wpedantic -Werror -Wconversion -Wsign-conversion -Wshadow \
    -Wstrict-prototypes -Wmissing-prototypes -Wcast-qual -Wvla -Wformat=2 -Wundef \
    -Wimplicit-fallthrough -Wdouble-promotion -fanalyzer -c src/ledger.c
clang-tidy src/*.c --warnings-as-errors='*' \
    -checks='bugprone-*,cert-*,clang-analyzer-*,misc-*,readability-*'
cppcheck --enable=all --error-exitcode=1 src/
```

## index-count-size

**Status:** applies

```c
uint64_t ledger_prefix_size(const struct ledger *ledger, uint32_t account_index_last) {
    ASSERT(account_index_last < ledger->accounts_count);

    // Each name says which kind it holds, so the +1 and the multiply each happen exactly once.
    uint32_t accounts_count = account_index_last + 1;
    uint64_t accounts_size = (uint64_t)accounts_count * sizeof(struct account);
    ASSERT(accounts_size <= (uint64_t)ledger->accounts_count * sizeof(struct account));
    return accounts_size;
}
```

## explicit-division

**Status:** applies

```c
static inline uint64_t divide_exact(uint64_t numerator, uint64_t denominator) {
    ASSERT(denominator > 0);
    ASSERT(numerator % denominator == 0);
    return numerator / denominator;
}

// A partial sector still needs a whole sector on disk, so the count rounds up.
static inline uint64_t divide_ceiling(uint64_t numerator, uint64_t denominator) {
    ASSERT(denominator > 0);
    uint64_t quotient = numerator / denominator;
    return (numerator % denominator == 0) ? quotient : quotient + 1;
}
```

## batching

**Status:** applies

```c
void ledger_post_batch(struct ledger *ledger, const struct transfer *transfers,
                       uint32_t transfers_count) {
    ASSERT(transfers_count <= BATCH_TRANSFERS_MAX);
    ASSERT(ledger_batch_valid(ledger, transfers, transfers_count));

    // Validation ran once for the whole batch, so the data-plane loop carries no per-item checks.
    for (uint32_t transfer_index = 0; transfer_index < transfers_count; transfer_index++) {
        const struct transfer *transfer = &transfers[transfer_index];
        uint32_t debit_account_index = ledger_account_index(ledger, transfer->debit_account_id);
        uint32_t credit_account_index = ledger_account_index(ledger, transfer->credit_account_id);
        struct account *debit_account = &ledger->accounts[debit_account_index];
        struct account *credit_account = &ledger->accounts[credit_account_index];
        debit_account->debits_posted += transfer->amount;
        credit_account->credits_posted += transfer->amount;
    }
}
```

## hot-loop-extraction

**Status:** applies

```c
// Primitive arguments let the compiler keep the sum in a register without tracking the ledger.
static uint64_t ledger_debits_total_loop(const struct account *accounts, uint32_t accounts_count) {
    ASSERT(accounts != NULL);
    uint64_t debits_total = 0;
    for (uint32_t account_index = 0; account_index < accounts_count; account_index++) {
        debits_total += accounts[account_index].debits_posted;
    }
    return debits_total;
}

uint64_t ledger_debits_total(const struct ledger *ledger) {
    ASSERT(ledger != NULL);
    ASSERT(ledger->accounts_count <= ACCOUNTS_MAX);
    return ledger_debits_total_loop(ledger->accounts, ledger->accounts_count);
}
```

## descriptive-names

**Status:** applies

C names are `snake_case` for functions, variables and struct tags, `UPPER_SNAKE_CASE` for macros and enum constants, with a module prefix in place of namespaces. Acronyms stay lowercase in snake case (`crc32c`, `io`).

```c
// Full words and a module prefix make each name read as prose and mean one thing everywhere.
struct ledger {
    struct account accounts[ACCOUNTS_MAX];
    uint32_t accounts_count;
};

struct server {
    struct transfer inbox[BATCH_TRANSFERS_MAX];
    uint32_t inbox_head;
    uint32_t inbox_count;
    struct ledger ledger;
};

void server_tick(struct server *server);
uint32_t sector_checksum_crc32c(const uint8_t sector[SECTOR_SIZE]);
```

## units-last

**Status:** applies

Instead of:

```c
uint32_t max_latency_ms;
uint32_t min_latency_ms;
uint32_t max_accounts;
```

Write:

```c
// Qualifiers last group related fields together when sorted and align their suffixes.
uint32_t latency_ms_max;
uint32_t latency_ms_min;
uint32_t accounts_max;
```

## equal-length-names

**Status:** applies

```c
// Equal-length names keep both arguments aligned in every line that touches them.
void account_copy(struct account *target, const struct account *source) {
    ASSERT(target != NULL);
    ASSERT(source != NULL);
    ASSERT(target != source);
    memcpy(target, source, sizeof(*target));
}
```

## helper-prefix

**Status:** applies

```c
enum ledger_status ledger_load(struct ledger *ledger, const char *path);

// The prefix ties the helper to its only caller, so a reader finds both with one search.
static enum ledger_status ledger_load_accounts(struct ledger *ledger, FILE *file) {
    ASSERT(ledger->accounts_count == 0);
    ASSERT(file != NULL);
    size_t accounts_count = fread(ledger->accounts, sizeof(struct account), ACCOUNTS_MAX, file);
    if (ferror(file) != 0) return LEDGER_STATUS_IO_ERROR;
    ledger->accounts_count = (uint32_t)accounts_count;
    return LEDGER_STATUS_OK;
}
```

## callbacks-last

**Status:** applies

Write the function pointer type inline rather than behind a typedef, so the indirection stays visible.

```c
// The callback runs after the read completes, so it comes last, like the control flow.
void journal_read(struct journal *journal, uint32_t sector_index,
                  uint8_t target[SECTOR_SIZE],
                  void (*callback)(struct journal *journal, uint32_t sector_index));

void journal_read_callback(struct journal *journal, uint32_t sector_index);
```

## important-first

**Status:** applies

Declare `static` helpers as prototypes at the top so the public entry point can come first.

```c
#include "ledger.h"

static uint64_t ledger_debits_total_loop(const struct account *accounts, uint32_t accounts_count);

// The public entry point opens the file, so a reader meets the purpose before the details.
uint64_t ledger_debits_total(const struct ledger *ledger) {
    ASSERT(ledger != NULL);
    ASSERT(ledger->accounts_count <= ACCOUNTS_MAX);
    return ledger_debits_total_loop(ledger->accounts, ledger->accounts_count);
}

static uint64_t ledger_debits_total_loop(const struct account *accounts, uint32_t accounts_count) {
    ASSERT(accounts != NULL);
    uint64_t debits_total = 0;
    for (uint32_t account_index = 0; account_index < accounts_count; account_index++) {
        debits_total += accounts[account_index].debits_posted;
    }
    return debits_total;
}
```

## say-why

**Status:** applies

```c
static void test_account_post_debit_overdraft(void) {
    // Goal: an overdraft is rejected and leaves the account untouched.
    // Method: debit an account that holds no credits, then check its debits are still zero.
    static struct ledger ledger;
    ledger_init(&ledger);
    struct account *account = &ledger.accounts[0];
    enum transfer_result result = account_post_debit(account, 100);
    ASSERT(result == TRANSFER_RESULT_EXCEEDS_CREDITS);
    ASSERT(account->debits_posted == 0);
}
```

## formatting

**Status:** applies

Run `clang-format` with a checked-in `.clang-format`, and `clang-tidy`'s `readability-braces-around-statements` with `ShortStatementLines: 1` so single-line `if`s stay legal.

```yaml
# Short ifs may stay on one line, so single-line assertion implications survive formatting.
BasedOnStyle: LLVM
IndentWidth: 4
ColumnLimit: 100
AllowShortIfStatementsOnASingleLine: WithoutElse
```

## line-columns-max

**Status:** applies

`ColumnLimit: 100` in `.clang-format` enforces it. A long signature wraps after a parameter and aligns the rest.

```c
// Wrapped parameters align under the first, so the signature stays within 100 columns.
void journal_write(struct journal *journal, uint32_t sector_index,
                   const uint8_t source[SECTOR_SIZE],
                   void (*callback)(struct journal *journal, uint32_t sector_index));
```

## function-lines-max

**Status:** applies

Enforce it with `clang-tidy`'s `readability-function-size` check in `.clang-tidy`.

```yaml
# The check fails the lint step, so an overlong function cannot be merged unnoticed.
Checks: 'readability-function-size'
CheckOptions:
  readability-function-size.LineThreshold: 70
```
