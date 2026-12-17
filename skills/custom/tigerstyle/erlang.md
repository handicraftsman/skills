# TigerStyle in Erlang

## Assertion forms

- **always** (the default): `-include_lib("stdlib/include/assert.hrl").` and then `?assert(Condition)`, `?assertEqual(Expected, Actual)` and `?assertNotEqual(Unexpected, Actual)`, with neither `NOASSERT` nor `NODEBUG` defined in any build. A crashing match such as `true = Condition`, or a function clause whose guard must hold, is the same assertion with no flag that can remove it. `error(Reason)` marks a branch that must never be taken. A failed assertion crashes the process and its supervisor restarts it: "let it crash" is how a correctness bug becomes a liveness bug, so never catch an assertion failure.
- **debug**: the same `assert.hrl` macros, with `{d, 'NOASSERT'}` in the production profile's `erl_opts` so they compile out. Crashing matches and guards stay in every build, so a debug-only check uses the macro.

A repo with its own assertion helper uses it.

## simple-control-flow

**Status:** applies

Crash only on assertions. Operating errors return `{error, Reason}` or a result atom such as `exceeds_credits`; `throw` is never an early exit, and `try ... catch` never steers ordinary flow.

```erlang
-spec transfer_validate(#transfer{}) -> transfer_result().
transfer_validate(Transfer) ->
    ?assert(Transfer#transfer.id > 0),
    %% Bad input is an operating error, so it is returned as a result, never thrown and caught.
    case Transfer#transfer.debit_account_id =:= Transfer#transfer.credit_account_id of
        true -> accounts_same;
        false -> ok
    end.
```

## no-recursion

**Status:** relaxed: recursion is Erlang's only loop, so every recursive function is tail-recursive and carries an explicit decreasing budget (or walks a list whose length is asserted bounded), and `lists:foldl/3` or `lists:map/2` replace hand-written recursion where they fit.

```erlang
-define(GROUPS_MAX, 1024).

-spec groups_credits_posted(tuple(), non_neg_integer()) -> non_neg_integer().
groups_credits_posted(Groups, RootIndex) ->
    ?assert(tuple_size(Groups) =< ?GROUPS_MAX),
    ?assert(RootIndex < tuple_size(Groups)),
    %% The stack is a list and the budget falls by one per visit, so a cycle trips the assertion.
    groups_credits_posted_walk(Groups, [RootIndex], ?GROUPS_MAX, 0).

-spec groups_credits_posted_walk(
    tuple(), [non_neg_integer()], non_neg_integer(), non_neg_integer()
) -> non_neg_integer().
groups_credits_posted_walk(_Groups, [], _VisitsBudget, CreditsPosted) ->
    CreditsPosted;
groups_credits_posted_walk(Groups, [GroupIndex | Stack], VisitsBudget, CreditsPosted) ->
    ?assert(VisitsBudget > 0),
    Group = element(GroupIndex + 1, Groups),
    StackNext = Group#group.child_indexes ++ Stack,
    CreditsPostedNext = CreditsPosted + Group#group.credits_posted,
    groups_credits_posted_walk(Groups, StackNext, VisitsBudget - 1, CreditsPostedNext).
```

## bounded-loops

**Status:** applies

A recursive loop stops at a count or a budget argument. A gen_server loop is meant never to end, and OTP owns it, so bound the work each message does instead.

```erlang
-spec account_index(#ledger{}, pos_integer()) -> {ok, non_neg_integer()} | missing.
account_index(#ledger{accounts_count = AccountsCount} = Ledger, AccountId) ->
    ?assert(AccountId > 0),
    ?assert(AccountsCount =< ?ACCOUNTS_MAX),
    %% The scan stops at the account count, so a missing id ends the loop instead of a hang.
    account_index_scan(Ledger, AccountId, 0).

-spec account_index_scan(#ledger{}, pos_integer(), non_neg_integer()) ->
    {ok, non_neg_integer()} | missing.
account_index_scan(#ledger{accounts_count = AccountsCount}, _AccountId, AccountsCount) ->
    missing;
account_index_scan(Ledger, AccountId, AccountIndex) ->
    case array:get(AccountIndex, Ledger#ledger.accounts) of
        #account{id = AccountId} -> {ok, AccountIndex};
        #account{} -> account_index_scan(Ledger, AccountId, AccountIndex + 1)
    end.
```

## centralize-control-flow

**Status:** applies

```erlang
-spec transfer_debit(#account{}, pos_integer()) -> {transfer_result(), #account{}}.
transfer_debit(Account, Amount) ->
    ?assert(Amount > 0),
    %% The helper only answers a question; the branch and the new account stay with the parent.
    case credits_cover(Account, Amount) of
        true ->
            DebitsPosted = Account#account.debits_posted + Amount,
            {ok, Account#account{debits_posted = DebitsPosted}};
        false ->
            {exceeds_credits, Account}
    end.

-spec credits_cover(#account{}, pos_integer()) -> boolean().
credits_cover(#account{debits_posted = DebitsPosted, credits_posted = CreditsPosted}, Amount) ->
    ?assert(Amount > 0),
    DebitsPosted + Amount =< CreditsPosted.
```

## split-compound-conditions

**Status:** applies

Erlang has no `else`: a `case` on a boolean with both a `true` and a `false` clause is the nested form, and a missing clause crashes with `case_clause`.

Instead of:

```erlang
if
    not Account#account.closed andalso DebitsPosted + Amount > CreditsPosted -> exceeds_credits;
    true -> ok
end
```

Write:

```erlang
%% Each combination of the two facts gets its own branch, so none is handled by accident.
case Account#account.closed of
    true ->
        account_closed;
    false ->
        case DebitsPosted + Amount =< CreditsPosted of
            true -> ok;
            false -> exceeds_credits
        end
end
```

## positive-invariants

**Status:** applies

Instead of:

```erlang
case AccountIndex >= Ledger#ledger.accounts_count of
    true -> account_missing;
    false -> {ok, array:get(AccountIndex, Ledger#ledger.accounts)}
end
```

Write:

```erlang
%% The comparison reads like a loop bound, so the valid case comes first.
case AccountIndex < Ledger#ledger.accounts_count of
    true -> {ok, array:get(AccountIndex, Ledger#ledger.accounts)};
    false -> account_missing
end
```

## own-pace

**Status:** applies

`handle_call` only queues, into a counted queue capped at `?BATCH_TRANSFERS_MAX`; a `tick` timer message drains it, so one tick never handles more than one batch.

```erlang
-spec handle_call({transfer, #transfer{}}, gen_server:from(), #server{}) ->
    {reply, ok | {error, busy}, #server{}}.
handle_call({transfer, Transfer}, _From, #server{inbox_count = InboxCount} = Server) ->
    %% Calls only enqueue, so a burst of transfers cannot drive the ledger faster than it ticks.
    case InboxCount < ?BATCH_TRANSFERS_MAX of
        true -> {reply, ok, inbox_push(Server, Transfer)};
        false -> {reply, {error, busy}, Server}
    end.

-spec handle_info(tick, #server{}) -> {noreply, #server{}}.
handle_info(tick, #server{inbox_count = InboxCount} = Server) ->
    ?assert(InboxCount =< ?BATCH_TRANSFERS_MAX),
    erlang:send_after(?TICK_INTERVAL_MS, self(), tick),
    {noreply, server_tick(Server)}.
```

## static-allocation

**Status:** relaxed: the BEAM allocates per process, so size everything at startup (the ledger's array of `?ACCOUNTS_MAX`, ETS tables, process counts) and bound every mailbox and queue, with no unbounded growth per request.

A fixed `array` refuses to grow past its size, which is the bound that matters on the BEAM.

```erlang
-record(ledger, {accounts :: array:array(#account{}), accounts_count :: non_neg_integer()}).

-spec ledger_init() -> #ledger{}.
ledger_init() ->
    %% Every account slot is sized now from the limit, so no transfer can grow the ledger later.
    Accounts = array:new(?ACCOUNTS_MAX, [{fixed, true}, {default, #account{}}]),
    ?assertEqual(?ACCOUNTS_MAX, array:size(Accounts)),
    ?assert(array:is_fix(Accounts)),
    #ledger{accounts = Accounts, accounts_count = 0}.
```

## smallest-scope

**Status:** applies

A variable lives for its whole function clause, and one bound inside a `case` clause leaks past the `case` (`warn_export_vars` flags its use). Keep clauses short and bind each value inside the clause that uses it.

```erlang
-spec transfer_debit_check(#ledger{}, #transfer{}) -> ok | account_missing | account_closed.
transfer_debit_check(Ledger, #transfer{amount = Amount, debit_account_id = DebitAccountId}) ->
    ?assert(Amount > 0),
    %% Each value is bound in the case clause that needs it, so nothing outlives its check.
    case account_index(Ledger, DebitAccountId) of
        {ok, DebitAccountIndex} ->
            case account_get(Ledger, DebitAccountIndex) of
                #account{closed = true} -> account_closed;
                #account{closed = false} -> ok
            end;
        missing ->
            account_missing
    end.
```

## no-aliases

**Status:** applies

Immutability rules out shared mutation, not stale copies. Each piece of state has one owner process; never mirror it into a second process or an ETS cache that can drift.

```erlang
-spec account_close(pid(), pos_integer()) -> ok | account_missing.
account_close(LedgerServer, AccountId) ->
    ?assert(AccountId > 0),
    %% The ledger process owns every account, so a close goes to it and no cached copy can drift.
    Result = gen_server:call(LedgerServer, {account_close, AccountId}, ?CALL_TIMEOUT_MS),
    ?assert(lists:member(Result, [ok, account_missing])),
    Result.
```

## pass-large-by-reference

**Status:** off: terms are immutable and large binaries are reference-counted and shared, so no callee can mutate or needlessly copy what it is passed.

## in-place-init

**Status:** off: Erlang has no mutable memory, so there is nothing to initialize in place.

## zero-buffers

**Status:** relaxed: binaries are built whole, so write every reserved and padding field explicitly as zero (`0:176`) and assert it zero on decode.

Decode matches the reserved field as the literal `0:176`, so a nonzero one fails the match.

```erlang
-spec transfer_encode(#transfer{}) -> <<_:512>>.
transfer_encode(#transfer{
    id = Id,
    debit_account_id = DebitAccountId,
    credit_account_id = CreditAccountId,
    amount = Amount,
    ledger = Ledger,
    timeout_seconds = TimeoutSeconds,
    flags = Flags
}) ->
    ?assert(Id > 0),
    %% The 22 reserved bytes are written as zero, so the wire never carries an unchecked value.
    Binary =
        <<Id:64, DebitAccountId:64, CreditAccountId:64, Amount:64, Ledger:32, TimeoutSeconds:32,
            Flags:16, 0:176>>,
    ?assertEqual(?TRANSFER_SIZE, byte_size(Binary)),
    Binary.
```

## group-resources

**Status:** applies

`try ... after` is the release. The acquisition sits directly above the `try`, and blank lines frame the pair.

```erlang
-spec sector_read(file:name_all(), non_neg_integer()) -> {ok, binary()} | eof | {error, term()}.
sector_read(Path, SectorIndex) ->
    ?assert(SectorIndex >= 0),

    maybe
        {ok, File} ?= file:open(Path, [read, raw, binary]),
        try
            file:pread(File, SectorIndex * ?SECTOR_SIZE, ?SECTOR_SIZE)
        after
            %% A read-only file has nothing to flush, so its close result carries no information.
            _ = file:close(File)
        end
    end.
```

## assertion-density

**Status:** applies

```erlang
-spec account_debit(#account{}, pos_integer()) -> #account{}.
account_debit(Account, Amount) ->
    #account{debits_posted = DebitsPosted, credits_posted = CreditsPosted} = Account,
    ?assert(Amount > 0),
    ?assert(DebitsPosted =< CreditsPosted),
    ?assert(Amount =< CreditsPosted - DebitsPosted),
    %% Arguments and the invariant are checked before the update, and the postcondition after it.
    AccountDebited = Account#account{debits_posted = DebitsPosted + Amount},
    ?assert(AccountDebited#account.debits_posted =< CreditsPosted),
    AccountDebited.
```

## pair-assertions

**Status:** applies

```erlang
-spec account_insert(#ledger{}, #account{}) -> {non_neg_integer(), #ledger{}}.
account_insert(#ledger{accounts = Accounts, accounts_count = AccountsCount} = Ledger, Account) ->
    ?assert(Account#account.id > 0),
    ?assert(AccountsCount < ?ACCOUNTS_MAX),
    AccountIndex = AccountsCount,
    AccountsNext = array:set(AccountIndex, Account, Accounts),
    {AccountIndex, Ledger#ledger{accounts = AccountsNext, accounts_count = AccountsCount + 1}}.

-spec account_get(#ledger{}, non_neg_integer()) -> #account{}.
account_get(#ledger{accounts = Accounts, accounts_count = AccountsCount}, AccountIndex) ->
    ?assert(AccountIndex < AccountsCount),
    Account = array:get(AccountIndex, Accounts),
    %% Lookup re-asserts what insert enforced, so a corrupted table fails on this path too.
    ?assert(Account#account.id > 0),
    Account.
```

## assert-negative-space

**Status:** applies

A `case` without a catch-all already crashes with `case_clause`; an explicit clause that calls `error/1` names the state that must not occur.

```erlang
-define(TRANSFER_FLAGS_PENDING, 1).

-spec transfer_apply(#ledger{}, #transfer{}) -> #ledger{}.
transfer_apply(Ledger, #transfer{flags = Flags} = Transfer) ->
    case Flags of
        0 ->
            transfer_post(Ledger, Transfer);
        ?TRANSFER_FLAGS_PENDING ->
            transfer_hold(Ledger, Transfer);
        _ ->
            %% Unknown flags mean validation upstream let an invalid transfer through.
            error({transfer_flags_invalid, Flags})
    end.
```

## split-compound-assert

**Status:** applies

Instead of:

```erlang
?assert(Amount > 0 andalso DebitAccountId =/= CreditAccountId),
```

Write:

```erlang
%% Two assertions name the condition that broke, where one combined assertion cannot.
?assert(Amount > 0),
?assertNotEqual(DebitAccountId, CreditAccountId),
```

## assert-implication

**Status:** applies

Erlang has no one-armed `if`, so the implication is a `case` on the premise whose `false` clause is `ok`.

```erlang
-spec account_assert_valid(#account{}) -> ok.
account_assert_valid(#account{id = Id, closed = Closed} = Account) ->
    ?assert(Id > 0),
    %% A closed account must have settled, so closing implies equal debits and credits.
    case Closed of
        true -> ?assertEqual(Account#account.debits_posted, Account#account.credits_posted);
        false -> ok
    end.
```

## assert-constants

**Status:** relaxed: Erlang has no compile-time assertions over types, so check macro relationships with `-if(...). -error(...). -endif.`, and anything the preprocessor cannot evaluate in an `-on_load` check or a test.

```erlang
-define(SECTOR_SIZE, 4096).
-define(TRANSFER_SIZE, 64).

%% The transfer layout is part of the disk format, so a change that breaks it fails the build.
-if(?TRANSFER_SIZE * 8 =/= 4 * 64 + 2 * 32 + 16 + 176).
-error("the transfer fields and reserved bits must fill TRANSFER_SIZE").
-endif.
-if(?SECTOR_SIZE rem ?TRANSFER_SIZE =/= 0).
-error("SECTOR_SIZE must hold a whole number of transfers").
-endif.
```

## handle-all-errors

**Status:** applies

Match every `{ok, _}` and `{error, _}`, and run Dialyzer with `-Wunmatched_returns` so an ignored result is a warning. A deliberate discard is `_ = f()` with a comment saying why.

```erlang
-spec storage_write(file:io_device(), non_neg_integer(), binary()) -> ok | {error, term()}.
storage_write(File, Offset, Buffer) ->
    ?assertEqual(0, byte_size(Buffer) rem ?SECTOR_SIZE),
    ?assertEqual(0, Offset rem ?SECTOR_SIZE),
    case file:pwrite(File, Offset, Buffer) of
        ok -> file:sync(File);
        {error, Reason} -> {error, Reason}
    end.

-spec reply_send(gen_tcp:socket(), binary()) -> ok.
reply_send(Socket, Reply) ->
    ?assert(byte_size(Reply) > 0),
    %% The client retries by transfer id, so a reply lost to a closed connection is safe to drop.
    _ = gen_tcp:send(Socket, Reply),
    ok.
```

## sized-types

**Status:** relaxed: Erlang integers are bignums with no fixed width, so guard every boundary value into its range (`is_integer(X), X >= 0, X =< ?U64_MAX`) and use sized binary fields on the wire.

A binary segment silently truncates an integer wider than the field, so the range check must come before the encode.

```erlang
-define(U32_MAX, 16#FFFFFFFF).
-define(U64_MAX, 16#FFFFFFFFFFFFFFFF).

-record(account, {
    id = 0 :: 0..?U64_MAX,
    ledger = 0 :: 0..?U32_MAX,
    debits_posted = 0 :: 0..?U64_MAX,
    credits_posted = 0 :: 0..?U64_MAX,
    closed = false :: boolean()
}).

-spec credits_post(#account{}, 1..?U64_MAX) -> #account{}.
credits_post(#account{credits_posted = CreditsPosted} = Account, Amount) ->
    ?assert(Amount > 0),
    CreditsPostedNext = CreditsPosted + Amount,
    %% Bignums never wrap, so the u64 bound the wire format needs is asserted by hand.
    ?assert(CreditsPostedNext =< ?U64_MAX),
    Account#account{credits_posted = CreditsPostedNext}.
```

## simple-signatures

**Status:** applies

Return a bare value over `{ok, Value}`, and `{ok, Value}` over `{ok, Value} | {error, Reason}`, whenever the caller has already ruled the failure out.

```erlang
%% Capacity is checked by the caller, so the push cannot fail and returns the server, not a tuple.
-spec inbox_push(#server{}, #transfer{}) -> #server{}.
inbox_push(#server{inbox = Inbox, inbox_count = InboxCount} = Server, Transfer) ->
    ?assert(Transfer#transfer.id > 0),
    ?assert(InboxCount < ?BATCH_TRANSFERS_MAX),
    Server#server{inbox = queue:in(Transfer, Inbox), inbox_count = InboxCount + 1}.
```

## options-struct

**Status:** applies

Erlang has no named arguments, so a map whose type marks its keys required (`:=`) plays the options struct. A value that may be absent says so in its name, such as `TimeoutSecondsOrUndefined`.

```erlang
-type transfer_options() :: #{
    debit_account_id := pos_integer(),
    credit_account_id := pos_integer(),
    amount := pos_integer(),
    ledger := pos_integer()
}.

%% Both account ids are integers, so named keys keep debit and credit from being swapped.
-spec transfer_new(pos_integer(), transfer_options()) -> #transfer{}.
transfer_new(TransferId, Options) ->
    #{debit_account_id := DebitAccountId, credit_account_id := CreditAccountId} = Options,
    ?assert(TransferId > 0),
    ?assertNotEqual(DebitAccountId, CreditAccountId),
    #transfer{
        id = TransferId,
        debit_account_id = DebitAccountId,
        credit_account_id = CreditAccountId,
        amount = maps:get(amount, Options),
        ledger = maps:get(ledger, Options)
    }.
```

## explicit-options

**Status:** applies

```erlang
-spec listener_open(inet:port_number()) -> {ok, gen_tcp:socket()} | {error, term()}.
listener_open(Port) ->
    ?assert(Port > 0),
    ?assert(Port =< 65535),
    %% Every option is spelled out, so a changed default cannot flood the mailbox or alter framing.
    gen_tcp:listen(Port, [
        binary,
        {active, false},
        {packet, raw},
        {reuseaddr, true},
        {nodelay, true},
        {backlog, 128}
    ]).
```

## run-to-completion

**Status:** applies

A process's own variables never change, but the world does: other processes run between messages. Re-assert after every `receive` and every `gen_server:call` anything read or sent before it.

```erlang
-spec transfers_submit(pid(), [#transfer{}]) -> [transfer_result()].
transfers_submit(LedgerServer, Transfers) ->
    TransfersCount = length(Transfers),
    ?assert(TransfersCount > 0),
    ?assert(TransfersCount =< ?BATCH_TRANSFERS_MAX),
    Results = gen_server:call(LedgerServer, {transfers_create, Transfers}, ?CALL_TIMEOUT_MS),
    %% The ledger ran other requests before replying, so the reply is checked against the request.
    ?assertEqual(TransfersCount, length(Results)),
    Results.
```

## limit-indirection

**Status:** relaxed: Erlang has no pointers, so keep funs passed as arguments, `apply/3` and dynamic `Module:function` calls to a small, known set.

Static calls also let Dialyzer and `xref` see every target.

```erlang
-type storage() :: {file, file:io_device()} | {memory, binary()}.

-spec storage_read(storage(), non_neg_integer()) -> {ok, binary()} | {error, term()}.
storage_read(Storage, SectorIndex) ->
    ?assert(SectorIndex >= 0),
    %% A tagged tuple keeps the backends closed, where Module:read would call any module.
    case Storage of
        {file, File} -> storage_file:read(File, SectorIndex);
        {memory, Memory} -> storage_memory:read(Memory, SectorIndex)
    end.
```

## limit-metaprogramming

**Status:** applies

Macros are constants or one-expression helpers: no parse transforms, no macro that hides control flow, and `-ifdef` only for build switches such as `NOASSERT`.

```erlang
%% A plain type and plain macros name every result and limit, so no parse transform hides code.
-type transfer_result() ::
    ok | account_missing | accounts_same | ledgers_differ | account_closed | exceeds_credits.

-define(ACCOUNTS_MAX, 8192).
-define(BATCH_TRANSFERS_MAX, 8190).
-define(SECTOR_SIZE, 4096).
-define(TRANSFER_SIZE, 64).
```

## strict-warnings

**Status:** applies

Run `rebar3 compile`, `rebar3 dialyzer` (which fails on any warning) and `rebar3 xref` in CI, and optionally Elvis through `rebar3_lint`.

```erlang
%% rebar.config: every warning fails the build, so the warning count stays at zero.
{erl_opts, [
    debug_info,
    warnings_as_errors,
    warn_missing_spec,
    warn_untyped_record,
    warn_export_vars,
    warn_unused_import
]}.

{dialyzer, [
    {warnings, [unmatched_returns, extra_return, missing_return, error_handling]}
]}.
```

## index-count-size

**Status:** applies

```erlang
-spec batch_size(non_neg_integer()) -> pos_integer().
batch_size(TransferIndexLast) ->
    ?assert(TransferIndexLast < ?BATCH_TRANSFERS_MAX),
    %% Index to count adds one and count to size multiplies by the unit, each step named.
    TransfersCount = TransferIndexLast + 1,
    TransfersSize = TransfersCount * ?TRANSFER_SIZE,
    ?assert(TransfersSize >= ?TRANSFER_SIZE),
    TransfersSize.
```

## explicit-division

**Status:** applies

`/` always returns a float, so integer code divides only with `div` and `rem`, through named helpers.

```erlang
-spec divide_exact(non_neg_integer(), pos_integer()) -> non_neg_integer().
divide_exact(Numerator, Denominator) ->
    ?assert(Denominator > 0),
    ?assertEqual(0, Numerator rem Denominator),
    Numerator div Denominator.

%% A partly filled sector still occupies a whole one, so sector counts round up.
-spec divide_ceiling(non_neg_integer(), pos_integer()) -> non_neg_integer().
divide_ceiling(Numerator, Denominator) ->
    ?assert(Numerator >= 0),
    ?assert(Denominator > 0),
    (Numerator + Denominator - 1) div Denominator.
```

## batching

**Status:** applies

```erlang
-spec transfers_write(file:io_device(), non_neg_integer(), [#transfer{}]) -> ok | {error, term()}.
transfers_write(File, Offset, Transfers) ->
    TransfersCount = length(Transfers),
    ?assert(TransfersCount > 0),
    ?assert(TransfersCount =< ?BATCH_TRANSFERS_MAX),
    ?assertEqual(0, Offset rem ?SECTOR_SIZE),
    TransfersBinary = <<<<(transfer_encode(Transfer))/binary>> || Transfer <- Transfers>>,
    TransfersSize = byte_size(TransfersBinary),
    SectorsCount = divide_ceiling(TransfersSize, ?SECTOR_SIZE),
    PaddingSize = SectorsCount * ?SECTOR_SIZE - TransfersSize,
    %% One write and one sync per batch spread the disk latency across every transfer.
    storage_write(File, Offset, <<TransfersBinary/binary, 0:(PaddingSize * 8)>>).
```

## hot-loop-extraction

**Status:** applies

Register allocation is the JIT's business, but the lesson holds: hand the hot loop the plain list or binary it walks, not the ledger or the gen_server state, so a reader sees exactly what it touches.

```erlang
%% The loop sees a plain list, not the ledger record, so it reads only the two fields it sums.
-spec net_balance_compute([#account{}]) -> integer().
net_balance_compute(Accounts) ->
    ?assert(length(Accounts) =< ?ACCOUNTS_MAX),
    lists:foldl(
        fun(#account{debits_posted = DebitsPosted, credits_posted = CreditsPosted}, NetBalance) ->
            NetBalance + CreditsPosted - DebitsPosted
        end,
        0,
        Accounts
    ).
```

## descriptive-names

**Status:** applies

Functions, atoms and record fields are `snake_case`, variables `CamelCase`, macros `SCREAMING_SNAKE_CASE`, and acronyms are one word (`TcpSocket`, `http_request`). No `Acc`, `Msg`, `Idx` or `Err` in folds and receives.

```erlang
%% Whole words keep each name readable in prose and easy to grep, so sectors is never secs.
-record(journal, {
    storage :: storage(),
    sectors :: binary(),
    sectors_count = 0 :: non_neg_integer(),
    reading = false :: boolean()
}).
```

## units-last

**Status:** applies

The same order holds for variables: `LatencyMsMax`, not `MaxLatencyMs`.

Instead of:

```erlang
-define(MAX_BATCH_TRANSFERS, 8190).
-define(MAX_LATENCY_MS, 50).
-define(MIN_LATENCY_MS, 1).
```

Write:

```erlang
%% Qualifiers go last, so related names group together and align.
-define(BATCH_TRANSFERS_MAX, 8190).
-define(LATENCY_MS_MAX, 50).
-define(LATENCY_MS_MIN, 1).
```

## equal-length-names

**Status:** applies

```erlang
-spec transfer_move(#account{}, #account{}, pos_integer()) -> {#account{}, #account{}}.
transfer_move(Source, Target, Amount) ->
    ?assertNotEqual(Source#account.id, Target#account.id),
    ?assert(Source#account.debits_posted + Amount =< Source#account.credits_posted),
    %% Equal-length names line the paired updates up, so a swapped side stands out.
    SourceNext = Source#account{debits_posted = Source#account.debits_posted + Amount},
    TargetNext = Target#account{credits_posted = Target#account.credits_posted + Amount},
    {SourceNext, TargetNext}.
```

## helper-prefix

**Status:** applies

```erlang
-spec journal_read(#journal{}, non_neg_integer()) -> #journal{}.
journal_read(#journal{reading = false, storage = Storage} = Journal, SectorIndex) ->
    ?assert(SectorIndex >= 0),
    ok = storage_read_request(Storage, SectorIndex * ?SECTOR_SIZE, ?SECTOR_SIZE, self()),
    Journal#journal{reading = true}.

%% The callback carries its caller's name, so both halves of the read sort together.
-spec journal_read_callback(#journal{}, binary()) -> #journal{}.
journal_read_callback(#journal{reading = true} = Journal, Sector) ->
    ?assertEqual(?SECTOR_SIZE, byte_size(Sector)),
    journal_read_done(Journal#journal{reading = false}, Sector).
```

## callbacks-last

**Status:** applies

The stdlib puts funs first (`lists:map/2`, `lists:foldl/3`); calls into it keep its order, and your own functions take the callback last.

```erlang
%% The callback runs last, so it sits last in the parameter list.
-spec memory_read(binary(), non_neg_integer(), pos_integer(), fun((binary()) -> ok)) -> ok.
memory_read(Memory, Offset, Size, Callback) ->
    ?assertEqual(0, Offset rem ?SECTOR_SIZE),
    ?assert(Offset + Size =< byte_size(Memory)),
    Callback(binary:part(Memory, Offset, Size)).
```

## important-first

**Status:** applies

Order a module as attributes, exports, records and types, then exported functions in call order, then helpers. Records and types shared across modules live in an `.hrl`.

```erlang
-module(ledger).
%% The public entry points open the module, so a reader meets the API before its helpers.
-export([ledger_init/0, transfer_create/2, account_get/2]).

-include("ledger.hrl").

-spec transfer_create(#ledger{}, #transfer{}) -> {transfer_result(), #ledger{}}.
transfer_create(Ledger, Transfer) ->
    ?assert(Ledger#ledger.accounts_count =< ?ACCOUNTS_MAX),
    ?assert(Transfer#transfer.amount > 0),
    case transfer_validate(Transfer) of
        ok -> {ok, transfer_post(Ledger, Transfer)};
        Result -> {Result, Ledger}
    end.
```

## say-why

**Status:** applies

```erlang
-spec transfer_debit_overdraft_test() -> ok.
transfer_debit_overdraft_test() ->
    %% Checks that an overdraft is rejected without side effects, by debiting one unit past
    %% the credits and comparing the account before and after.
    Account = #account{id = 1, ledger = 1, debits_posted = 0, credits_posted = 10},
    {Result, AccountAfter} = transfer_debit(Account, 11),
    ?assertEqual(exceeds_credits, Result),
    ?assertEqual(Account, AccountAfter).
```

## formatting

**Status:** applies

Run erlfmt (`rebar3 fmt --check` in CI). It indents 4 spaces and offers no choice, and every Erlang `case` and `if` closes with `end`, so the braces part does not apply.

```erlang
%% rebar.config: the width is pinned to the house limit so every machine formats alike.
{project_plugins, [erlfmt]}.
{erlfmt, [
    write,
    {print_width, 100},
    {files, ["{src,include,test}/*.{hrl,erl}", "rebar.config"]}
]}.
```

## line-columns-max

**Status:** applies

erlfmt wraps code at `print_width`, but it leaves long comments and strings alone, so Elvis's `line_length` rule catches those; wrap them by hand.

```erlang
%% elvis.config: erlfmt wraps code at 100 columns, and this catches the comments it leaves alone.
[
    {elvis, [
        {config, [
            #{
                dirs => ["src", "test"],
                filter => "*.erl",
                ruleset => erl_files,
                rules => [{elvis_text_style, line_length, #{limit => 100}}]
            }
        ]}
    ]}
].
```

## function-lines-max

**Status:** applies

Enforce with Elvis's `max_function_length` rule, in the same `rules` list as `line_length`.

```erlang
rules => [
    %% The house limit replaces the Elvis default of 30, counting every line of the body.
    {elvis_style, max_function_length, #{
        max_length => 70,
        count_comments => true,
        count_whitespace => true
    }}
]
```
