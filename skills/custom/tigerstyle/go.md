# TigerStyle in Go

## Assertion forms

- **always** (the default): `func assert(ok bool, message string) { if !ok { panic(message) } }`, defined once per package or in a shared internal package. Pass a constant message, because the arguments are evaluated even when the assertion holds.
- **debug**: Go has none, so a build-tagged assert that compiles to a no-op without the debug tag: `assert_debug.go` under `//go:build debug` panics, and `assert_release.go` under `//go:build !debug` has an empty body.

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

`panic` is for assertions only. Operating errors return an `error` (or a result such as `TransferResult`), and `recover` never steers ordinary flow.

```go
func transferValidate(transfer *Transfer) TransferResult {
	assert(transfer.id != 0, "transfer id is set")
	// Bad input is an operating error, so it is returned rather than panicked and recovered.
	if transfer.debitAccountID == transfer.creditAccountID {
		return accountsSame
	}
	return ok
}
```

## no-recursion

**Status:** applies

```go
const groupsMax = 1024
func groupsCreditsPosted(groups []Group, rootIndex uint32) uint64 {
	assert(rootIndex < uint32(len(groups)), "root index is in range")
	// A fixed-capacity stack bounds the walk, which recursion over the group tree would not.
	stack := [groupsMax]uint32{rootIndex}
	stackCount := uint32(1)
	var creditsPosted uint64
	for visitedCount := uint32(0); stackCount > 0; visitedCount++ {
		assert(visitedCount < groupsMax, "group walk visits each group once")
		stackCount--
		group := &groups[stack[stackCount]]
		creditsPosted += group.creditsPosted
		for _, childIndex := range group.childIndexes[:group.childrenCount] {
			assert(stackCount < groupsMax, "group stack has room")
			stack[stackCount] = childIndex
			stackCount++
		}
	}
	return creditsPosted
}
```

## bounded-loops

**Status:** applies

```go
func (l *Ledger) accountIndex(accountID uint64) (uint32, bool) {
	assert(accountID != 0, "account id is set")
	assert(l.accountsCount <= accountsMax, "accounts within bound")
	// The loop stops at the account count, so a missing id ends the scan instead of a hang.
	for accountIndex := uint32(0); accountIndex < l.accountsCount; accountIndex++ {
		if l.accounts[accountIndex].id == accountID {
			return accountIndex, true
		}
	}
	return 0, false
}
```

## centralize-control-flow

**Status:** applies

```go
func (l *Ledger) transferCreate(transfer *Transfer) TransferResult {
	assert(transfer.amount > 0, "transfer amount is positive")
	// ... accountsSame, accountMissing, ledgersDiffer and accountClosed are checked first.
	debitAccountIndex, debitFound := l.accountIndex(transfer.debitAccountID)
	assert(debitFound, "debit account was checked")
	// The parent owns every branch and every write; the helper only answers a question.
	if !creditsCover(l.accountGet(debitAccountIndex), transfer.amount) {
		return exceedsCredits
	}
	l.transferPost(transfer)
	return ok
}

func creditsCover(account *Account, amount uint64) bool {
	assert(amount > 0, "amount is positive")
	return account.debitsPosted+amount <= account.creditsPosted
}
```

## split-compound-conditions

**Status:** applies

Branches that assign rather than return keep the nesting clear of revive's `indent-error-flow` warning.

Instead of:

```go
result := ok
if !account.closed && account.debitsPosted+transfer.amount > account.creditsPosted {
	result = exceedsCredits
}
```

Write:

```go
var result TransferResult
// Each combination of the two facts gets its own branch, so none is handled by accident.
if account.closed {
	result = accountClosed
} else {
	if account.debitsPosted+transfer.amount <= account.creditsPosted {
		result = ok
	} else {
		result = exceedsCredits
	}
}
```

## positive-invariants

**Status:** applies

Instead of:

```go
if accountIndex >= l.accountsCount {
	return accountMissing
}
account := &l.accounts[accountIndex]
```

Write:

```go
var account *Account
// The comparison reads like a loop bound, so the valid case comes first.
if accountIndex < l.accountsCount {
	account = &l.accounts[accountIndex]
} else {
	return accountMissing
}
```

## own-pace

**Status:** applies

```go
// Handlers only enqueue, so a burst of transfers cannot drive the ledger faster than it ticks.
func (s *Server) onTransfer(transfer *Transfer) bool {
	if len(s.inbox) < cap(s.inbox) {
		s.inboxPush(transfer)
		return true
	}
	return false
}

func (s *Server) tick() {
	for transfersCount := uint32(0); transfersCount < batchTransfersMax; transfersCount++ {
		select {
		case transfer := <-s.inbox:
			s.reply(transfer.id, s.ledger.transferCreate(&transfer))
		default:
			return
		}
	}
}
```

## static-allocation

**Status:** relaxed: preallocate slices with `make(..., 0, max)`, channels and pools at startup, never allocate in per-request or hot paths, and assert `len < cap` before every `append`.

```go
func (j *Journal) init(storage Storage, sectorsMax uint32) {
	assert(storage != nil, "storage is set")
	assert(sectorsMax > 0, "sectors max is set")
	// Every sector is reserved now, so no read or write after startup allocates.
	j.sectors = make([]byte, uint64(sectorsMax)*sectorSize)
	j.sectorsCount = 0
	j.storage = storage
}
```

## smallest-scope

**Status:** applies

An `if` or `switch` init statement is the tightest scope Go offers.

```go
func (l *Ledger) transferDebitCheck(transfer *Transfer) TransferResult {
	assert(transfer.amount > 0, "transfer amount is positive")
	// Each init statement scopes its value to the one check that needs it.
	if debitAccountIndex, found := l.accountIndex(transfer.debitAccountID); found {
		if debit := l.accountGet(debitAccountIndex); debit.closed {
			return accountClosed
		}
		return ok
	}
	return accountMissing
}
```

## no-aliases

**Status:** applies

In Go the common alias is a value copy of a struct taken from a slice or map.

```go
func (l *Ledger) accountClose(accountIndex uint32) {
	assert(accountIndex < l.accountsCount, "account index in range")
	// Taking the address changes the one owned account; a value copy would silently diverge.
	account := &l.accounts[accountIndex]
	assert(!account.closed, "account is not already closed")
	account.closed = true
}
```

## pass-large-by-reference

**Status:** applies

Go has no const pointer, so pass `*T` and mutate through it only when the function name says so.

```go
// A Transfer is 64 bytes, so it travels by pointer and never lands on the stack as a copy.
func transferExpired(transfer *Transfer, nowSeconds uint32) bool {
	assert(transfer.flags&pending != 0, "only pending transfers expire")
	assert(transfer.timeoutSeconds > 0, "pending transfer has a timeout")
	return transfer.timeoutSeconds <= nowSeconds
}
```

## in-place-init

**Status:** applies

```go
type Server struct {
	inbox  chan Transfer
	ledger Ledger
}

// The server is built in place, so pointers into its ledger stay valid after init.
func (s *Server) init() {
	s.inbox = make(chan Transfer, batchTransfersMax)
	s.ledger.init()
	assert(cap(s.inbox) == batchTransfersMax, "inbox holds one batch")
}

func (l *Ledger) init() {
	clear(l.accounts[:])
	l.accountsCount = 0
}
```

## zero-buffers

**Status:** relaxed: Go zeroes new memory, so the rule applies to reused and pooled buffers, which are cleared with `clear()` before reuse.

```go
func (j *Journal) journalWrite(payload []byte, offset uint64) {
	assert(len(payload) > 0, "payload is not empty")
	assert(offset%sectorSize == 0, "offset is sector aligned")
	j.sectorsCount = uint32(divideCeiling(uint64(len(payload)), sectorSize))
	writeSize := uint64(j.sectorsCount) * sectorSize
	assert(writeSize <= uint64(len(j.sectors)), "payload fits the sectors")
	buffer := j.sectors[:writeSize]
	copied := copy(buffer, payload)
	// The sectors are reused, so the previous payload's tail must not reach the disk.
	clear(buffer[copied:])
	j.storage.write(buffer, offset, j.journalWriteCallback)
}
```

## group-resources

**Status:** applies

The `defer` follows the acquisition and its error check, so the blank lines frame all three.

```go
func sectorRead(path string, sectorIndex uint32, sector *[sectorSize]byte) error {
	assert(path != "", "path is set")

	file, err := os.Open(path)
	if err != nil {
		return err
	}
	// A read-only file has nothing to flush, so its Close error carries no information.
	defer func() { _ = file.Close() }()

	_, err = file.ReadAt(sector[:], int64(sectorIndex)*sectorSize)
	return err
}
```

## assertion-density

**Status:** applies

```go
func (l *Ledger) transferPost(transfer *Transfer) {
	assert(transfer.amount > 0, "transfer amount is positive")
	assert(transfer.debitAccountID != transfer.creditAccountID, "transfer accounts differ")
	debitAccountIndex, debitFound := l.accountIndex(transfer.debitAccountID)
	creditAccountIndex, creditFound := l.accountIndex(transfer.creditAccountID)
	assert(debitFound, "debit account exists")
	assert(creditFound, "credit account exists")
	debit := l.accountGet(debitAccountIndex)
	credit := l.accountGet(creditAccountIndex)
	assert(debit.debitsPosted+transfer.amount <= debit.creditsPosted, "debit covers the amount")
	// Postconditions catch a wrapped counter, so a posting can never silently lose money.
	debit.debitsPosted += transfer.amount
	credit.creditsPosted += transfer.amount
	assert(debit.debitsPosted >= transfer.amount, "debits posted did not wrap")
	assert(credit.creditsPosted >= transfer.amount, "credits posted did not wrap")
}
```

## pair-assertions

**Status:** applies

```go
func (l *Ledger) accountInsert(account *Account) uint32 {
	assert(account.id != 0, "account id is set")
	assert(l.accountsCount < accountsMax, "accounts have room")
	accountIndex := l.accountsCount
	l.accounts[accountIndex] = *account
	l.accountsCount++
	return accountIndex
}

func (l *Ledger) accountGet(accountIndex uint32) *Account {
	assert(accountIndex < l.accountsCount, "account index in range")
	account := &l.accounts[accountIndex]
	// Lookup re-asserts what insert enforced, so a corrupted table fails on this path too.
	assert(account.id != 0, "account id is set")
	return account
}
```

## assert-negative-space

**Status:** applies

```go
const pending = 1 << 0

func (l *Ledger) transferApply(transfer *Transfer) {
	switch transfer.flags {
	case 0:
		l.transferPost(transfer)
	case pending:
		l.transferHold(transfer)
	default:
		// Unknown flags mean validation upstream let an invalid transfer through.
		assert(false, "transfer flags are valid")
	}
}
```

## split-compound-assert

**Status:** applies

Instead of:

```go
assert(
	transfer.amount > 0 && transfer.debitAccountID != transfer.creditAccountID,
	"transfer is valid",
)
```

Write:

```go
// Two assertions name the condition that broke, where one combined assertion cannot.
assert(transfer.amount > 0, "transfer amount is positive")
assert(transfer.debitAccountID != transfer.creditAccountID, "transfer accounts differ")
```

## assert-implication

**Status:** applies

gofmt expands the single-line `if` to three lines; keep the body to the one assertion.

```go
func transferEncode(buffer []byte, transfer *Transfer) {
	assert(len(buffer) >= transferSize, "buffer holds a transfer")
	assert(transfer.reserved == [22]byte{}, "reserved bytes are zero")
	// A pending transfer without a timeout would hold its funds forever.
	if transfer.flags&pending != 0 {
		assert(transfer.timeoutSeconds > 0, "pending transfer has a timeout")
	}
	copy(buffer, unsafe.Slice((*byte)(unsafe.Pointer(transfer)), transferSize))
}
```

## assert-constants

**Status:** applies

Assigning an array of length N to `[0]struct{}` fails the build unless N is zero, and a negative N overflows.

```go
const (
	accountsMax  = 8192
	sectorSize   = 4096
	transferSize = 64
)

type Transfer struct {
	id              uint64
	debitAccountID  uint64
	creditAccountID uint64
	amount          uint64
	ledger          uint32
	timeoutSeconds  uint32
	flags           uint16
	reserved        [22]byte
}

// Transfer's size is part of the disk format, so any change to it must fail the build.
var _ [0]struct{} = [unsafe.Sizeof(Transfer{}) - transferSize]struct{}{}
var _ [0]struct{} = [sectorSize % transferSize]struct{}{}
```

## handle-all-errors

**Status:** applies

Every `err` is checked; a deliberate discard is `_ =` with a comment.

```go
func (f *FileStorage) write(buffer []byte, offset uint64, callback func(err error)) {
	assert(len(buffer)%sectorSize == 0, "buffer holds whole sectors")
	assert(offset%sectorSize == 0, "offset is sector aligned")
	// WriteAt fails whenever it writes short, so its byte count is discarded on purpose.
	_, err := f.file.WriteAt(buffer, int64(offset))
	if err == nil {
		err = f.file.Sync()
	}
	callback(err)
}
```

## sized-types

**Status:** applies

Use `int32`, `int64`, `uint32` and friends; `int` appears only where `len`, `cap`, `copy` or a stdlib API returns or demands it.

```go
type Account struct {
	id            uint64
	ledger        uint32
	debitsPosted  uint64
	creditsPosted uint64
	closed        bool
}

func batchTransfersCount(transfers []Transfer) uint32 {
	// len returns int, so it is converted once at the API edge after a bound check.
	transfersCount := len(transfers)
	assert(transfersCount <= batchTransfersMax, "batch within bound")
	return uint32(transfersCount)
}
```

## simple-signatures

**Status:** applies

```go
// Capacity is checked by the caller, so push cannot fail and returns nothing.
func (s *Server) inboxPush(transfer *Transfer) {
	assert(transfer.id != 0, "transfer id is set")
	assert(len(s.inbox) < cap(s.inbox), "inbox has room")
	s.inbox <- *transfer
}
```

## options-struct

**Status:** applies

Name a nilable pointer parameter with an `OrNil` suffix so `nil` reads clearly at the call site.

```go
// Two account ids share a type, so they travel in a struct whose fields name each one.
func (s *Server) transferSubmit(logger *slog.Logger, transfer *Transfer) bool {
	assert(transfer.debitAccountID != transfer.creditAccountID, "transfer accounts differ")
	assert(transfer.amount > 0, "transfer amount is positive")
	logger.Debug("transfer", "id", transfer.id, "amount", transfer.amount)
	return s.onTransfer(transfer)
}
```

## explicit-options

**Status:** applies

```go
func httpServerCreate(handler http.Handler) *http.Server {
	assert(handler != nil, "handler is set")
	// The zero values mean no timeouts at all, so every limit is set at the call site.
	return &http.Server{
		Addr:              ":3000",
		Handler:           handler,
		ReadTimeout:       5 * time.Second,
		ReadHeaderTimeout: 2 * time.Second,
		WriteTimeout:      5 * time.Second,
		IdleTimeout:       60 * time.Second,
		MaxHeaderBytes:    1 << 16,
	}
}
```

## run-to-completion

**Status:** applies

Go suspends at channel operations and lock acquisition, so re-assert state after each blocking receive, send or `Lock`.

```go
func (s *Server) transferNext() {
	accountsCount := s.ledger.accountsCount
	transfer := <-s.inbox

	// Other goroutines ran while this one blocked, so its earlier reads are checked again.
	assert(s.ledger.accountsCount == accountsCount, "only the tick goroutine adds accounts")
	assert(transfer.id != 0, "transfer id is set")
	s.reply(transfer.id, s.ledger.transferCreate(&transfer))
}
```

## limit-indirection

**Status:** relaxed: Go has no pointer arithmetic, so keep pointer chains to one hop per expression and interface dispatch to a small, known set of implementations.

```go
type Storage interface {
	read(buffer []byte, offset uint64, callback func(err error))
	write(buffer []byte, offset uint64, callback func(err error))
}

// The full set of implementations is listed here, so a reader knows every dispatch target.
var (
	_ Storage = (*FileStorage)(nil)
	_ Storage = (*MemoryStorage)(nil)
)
```

## limit-metaprogramming

**Status:** applies

No `reflect`, no generics without a second concrete use, and as few `//go:generate` and build tags as possible.

```go
func (result TransferResult) String() string {
	switch result {
	case ok:
		return "ok"
	case accountMissing:
		return "account_missing"
	case accountsSame:
		return "accounts_same"
	case ledgersDiffer:
		return "ledgers_differ"
	case accountClosed:
		return "account_closed"
	case exceedsCredits:
		return "exceeds_credits"
	default:
		// A hand-written switch replaces stringer and reflection, so every path is visible here.
		assert(false, "transfer result is valid")
		return ""
	}
}
```

## strict-warnings

**Status:** applies

Run `go vet ./...`, `golangci-lint run ./...` and `go test -race ./...` in CI.

```yaml
# .golangci.yml: everything here fails the build, so the warning count stays at zero.
version: "2"
linters:
  default: standard
  enable:
    - errcheck
    - errorlint
    - exhaustive
    - funlen
    - gocritic
    - gosec
    - lll
    - nilerr
    - revive
  settings:
    errcheck:
      check-type-assertions: true
    funlen:
      lines: 70
      statements: -1
    govet:
      enable-all: true
    lll:
      line-length: 100
```

## index-count-size

**Status:** applies

```go
func batchSize(transferIndexLast uint32) uint64 {
	assert(transferIndexLast < batchTransfersMax, "transfer index in range")
	// Index to count adds one and count to size multiplies by the unit, each step named.
	transfersCount := transferIndexLast + 1
	transfersSize := uint64(transfersCount) * transferSize
	assert(transfersSize >= transferSize, "batch holds at least one transfer")
	return transfersSize
}
```

## explicit-division

**Status:** applies

```go
func divideExact(numerator uint64, denominator uint64) uint64 {
	assert(denominator > 0, "denominator is positive")
	assert(numerator%denominator == 0, "division is exact")
	return numerator / denominator
}

// A partly filled sector still occupies a whole one, so sector counts round up.
func divideCeiling(numerator uint64, denominator uint64) uint64 {
	assert(denominator > 0, "denominator is positive")
	quotient := numerator / denominator
	if numerator%denominator != 0 {
		quotient++
	}
	return quotient
}
```

## batching

**Status:** applies

```go
func (j *Journal) transfersWrite(transfers []Transfer, offset uint64) {
	assert(len(transfers) > 0, "batch is not empty")
	assert(len(transfers) <= batchTransfersMax, "batch within bound")
	assert(offset%sectorSize == 0, "offset is sector aligned")
	transfersSize := uint64(len(transfers)) * transferSize
	j.sectorsCount = uint32(divideCeiling(transfersSize, sectorSize))
	buffer := j.sectors[:uint64(j.sectorsCount)*sectorSize]
	for index := range transfers {
		transferEncode(buffer[index*transferSize:], &transfers[index])
	}
	clear(buffer[transfersSize:])
	// One write and one sync per batch spread the disk latency across every transfer.
	j.storage.write(buffer, offset, j.journalWriteCallback)
}
```

## hot-loop-extraction

**Status:** applies

```go
// The loop takes slices rather than *Ledger, so the compiler can keep its state in registers.
func transfersApply(
	debitsPosted []uint64,
	creditsPosted []uint64,
	debitAccountIndexes []uint32,
	creditAccountIndexes []uint32,
	amounts []uint64,
) {
	assert(len(debitAccountIndexes) == len(amounts), "one debit account index per amount")
	assert(len(creditAccountIndexes) == len(amounts), "one credit account index per amount")
	for index := range amounts {
		debitsPosted[debitAccountIndexes[index]] += amounts[index]
		creditsPosted[creditAccountIndexes[index]] += amounts[index]
	}
}
```

## descriptive-names

**Status:** applies

Use MixedCaps with acronyms in one case (`ID`, `HTTP`). Short receiver names are Go convention and stay.

```go
// Whole words and one-case acronyms keep each name readable in prose and easy to grep.
type Journal struct {
	storage      Storage
	sectors      []byte
	sectorsCount uint32
	reading      bool
}
```

## units-last

**Status:** applies

Where a `time.Duration` carries the unit, the name drops it.

Instead of:

```go
const (
	maxBatchTransfers = 8190
	maxLatencyMs      = 50
	minLatencyMs      = 1
)
```

Write:

```go
// Qualifiers go last, so related names group together and align.
const (
	batchTransfersMax = 8190
	latencyMsMax      = 50
	latencyMsMin      = 1
)
```

## equal-length-names

**Status:** applies

```go
func transferMove(source *Account, target *Account, amount uint64) {
	assert(source != target, "source and target differ")
	assert(source.debitsPosted+amount <= source.creditsPosted, "source covers the amount")
	// Equal-length names line the paired writes up, so a swapped side stands out.
	source.debitsPosted += amount
	target.creditsPosted += amount
}
```

## helper-prefix

**Status:** applies

```go
func (j *Journal) journalRead(sectorIndex uint32) {
	assert(len(j.sectors) >= sectorSize, "journal holds a sector")
	assert(!j.reading, "one read in flight")
	j.reading = true
	// The callback carries its caller's name, so both halves of the read sort together.
	j.storage.read(j.sectors[:sectorSize], uint64(sectorIndex)*sectorSize, j.journalReadCallback)
}

func (j *Journal) journalReadCallback(err error) {
	assert(j.reading, "a read is in flight")
	j.reading = false
	j.journalReadDone(err)
}
```

## callbacks-last

**Status:** applies

```go
// The callback runs last, so it sits last in the parameter list.
func (m *MemoryStorage) read(buffer []byte, offset uint64, callback func(err error)) {
	assert(len(buffer) > 0, "buffer is not empty")
	assert(offset%sectorSize == 0, "offset is sector aligned")
	assert(offset+uint64(len(buffer)) <= uint64(len(m.memory)), "read is in range")
	copy(buffer, m.memory[offset:])
	callback(nil)
}
```

## important-first

**Status:** applies

Go has no nested types, so a type's declaration is followed by its methods, exported entry points first, then helpers in call order.

```go
// Ledger is the file's entry point, so its type and first method lead the file.
type Ledger struct {
	accounts      [accountsMax]Account
	accountsCount uint32
}

func (l *Ledger) transfersCreate(transfers []Transfer, results []TransferResult) {
	assert(len(transfers) <= batchTransfersMax, "batch within bound")
	assert(len(results) == len(transfers), "one result per transfer")
	for index := range transfers {
		results[index] = l.transferCreate(&transfers[index])
	}
}
```

## say-why

**Status:** applies

```go
func TestTransferPostConservesMoney(t *testing.T) {
	// Goal: posting never creates or destroys money. Method: post a run of transfers between
	// two accounts and check that credits posted minus debits posted stays at the seed.
	var ledger Ledger
	ledger.init()
	sourceAccountIndex := ledger.accountInsert(&Account{id: 1, creditsPosted: 1000})
	targetAccountIndex := ledger.accountInsert(&Account{id: 2})
	for amount := uint64(1); amount <= 10; amount++ {
		transfer := Transfer{id: amount, debitAccountID: 1, creditAccountID: 2, amount: amount}
		ledger.transferPost(&transfer)
		source := ledger.accountGet(sourceAccountIndex)
		target := ledger.accountGet(targetAccountIndex)
		credits := source.creditsPosted + target.creditsPosted
		debits := source.debitsPosted + target.debitsPosted
		if credits-debits != 1000 {
			t.Fatalf("credits posted minus debits posted is %d, want 1000", credits-debits)
		}
	}
}
```

## formatting

**Status:** applies

Run `gofmt` (or `go fmt ./...`). It indents with tabs and offers no choice, so the 4-space part does not apply, and Go already requires braces on every `if`.

```sh
# gofmt has no settings, so CI only checks that it would change no file.
test -z "$(gofmt -l .)"
```

## line-columns-max

**Status:** applies

gofmt never wraps, so enforce the limit with golangci-lint's `lll` (`line-length: 100`, `tab-width: 4`) and wrap long signatures one parameter per line.

```go
// One parameter per line keeps the signature inside the column limit and diffs small.
func transfersDecode(
	buffer []byte,
	transfers []Transfer,
	transfersCount uint32,
) {
	assert(transfersCount <= batchTransfersMax, "batch within bound")
	assert(uint32(len(transfers)) >= transfersCount, "transfers have room")
	assert(uint64(len(buffer)) >= uint64(transfersCount)*transferSize, "buffer holds the batch")
	for index := uint32(0); index < transfersCount; index++ {
		transferDecode(buffer[index*transferSize:], &transfers[index])
	}
}
```

## function-lines-max

**Status:** applies

Enforce with golangci-lint's `funlen`.

```yaml
linters:
  enable:
    - funlen
  settings:
    funlen:
      # The rule limits lines, not statements, so the statement check is switched off.
      lines: 70
      statements: -1
```
