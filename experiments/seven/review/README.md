# jods 7.0 ideas: an independent review by another agent

Asked for by Clay on Dec 29. The agent got `../ideas-before.md` and the branch, with the job to break the ideas.
This is its report, word for word. "Shown" means a script ran on a bundle of this branch (the scripts are beside this
file: run `node build.mjs` first). What became of each point is in `../README.md`.

## Verdict

A (one clock) is sound. The built part of C (shared data) really converges, but three of the four planned additions
(C1 positions, C3 the server's "no", C4 forgetting) each break something as written. B (undo) is right in aim but should
use C's change format, not its own. The bet in D holds only if it is scoped to small shared documents.

## Problems, most important first

**1. A wrong clock loses data silently (shown, `t1-clock.mjs`).**
- A phone with its clock 3 days ahead writes `title`. The server refuses it ("not a change") and only the server's console knows.
- The phone looks fine for 2.5 days while the laptop writes twice.
- The phone reconnects; its old change is now inside the one-day window and overwrites both newer edits everywhere.
- Repair: the server sends its time in the first message and pages number with `Date.now() + offset`. A refusal goes back to the sender, which renumbers what nobody else has.

**2. C4 + C1 together: sides end different (shown, `t3-forget.mjs`).**
- Day −1: the phone, offline, removes row 7 and undoes that.
- Day 0: the laptop removes row 7; this is later, so it wins.
- Phone back on day 29: row gone everywhere. Back on day 31, after the server forgot the deletion: the server and phone have row 7, the laptop does not.
- The laptop never resends its deletion, because C1 says the server already has it. Today's "send everything on connect" heals this; C1 removes the healing.
- Repair: keep a floor, the highest number of any forgotten deletion, and refuse changes at or below it. Unsent changes older than that are dropped, and the page is told.
- Also: if the row came from a parent's value (`source`, or a whole list), dropping the deletion brings it back. The row must be cut from that value too.

**3. C3: the server's "no" destroys valid changes (shown, `t4-refuse.mjs`).**
- A empties a title (refused) and types "Eggs" 150 ms later, both still in flight. The server's answer carries server time, so it beats "Eggs". Result everywhere: the old title.
- B writes "Bread" (allowed). A's refused write arrives first, B's after: "Bread" loses to the answer.
- Repair: no new change. Answer only the sender with what the server has at that place, original numbers. The sender swaps its change out if it is still the last one there.

**4. C1: positions do not survive real life (suspected, by argument).**
- The server confirms, then loses its tail (crash mid-line, restored backup) and reuses positions. Pages never ask again.
- Two tabs share `saved()` but count separately; a restored phone backup gives two devices one id.
- A late message from an old socket lifts "up to p" over a gap.
- Repair: positions only downwards, with an id the server changes when it cannot vouch for its log. Upwards, the page resends unconfirmed changes until the server says ok. Add a checksum over kept changes at connect; if it differs, send everything.

**5. Things C does today that an app will hit (shown, `t2-lists.mjs`).**
- A drags a card from `todo` to `done` while B edits it: B's text is gone. Repair: document one list plus a `column` field.
- A removes a row, B ticks it, A undoes: B's tick is gone. The re-add clears what is inside. This is exactly what B will do.
- Lists without ids, both push: one push is gone.
- Both add a row with `id: length + 1` (what agents write): one task is gone.
- `count++` on both sides gives 6, not 7.
- `updatedAt` in a subscriber on two pages: 7,999 messages in 20 quiet seconds, never ending.
- Read in code, not run: without `saved()`, offline changes are numbered at reconnect, so day-old edits beat newer ones.

**6. B, undo (not built; by the rules).**
- Entries hold objects. After someone removes the row and puts it back, sync builds a new object, so my undo writes into a dead one and the press does nothing.
- "Still has the value I wrote" fails when it goes there and back, and for objects that are equal but new.
- "Rows I added go" deletes what B typed into my new row.
- "Comes back behind its neighbor" fails when the neighbor is gone.
- A subscriber that writes after an incoming change becomes my step unless the whole turn counts as outside.
- Skipping a step undoes something older and off-screen. Return what was undone so the page can show it.

**7. A (shown, `t5-clock-engine.mjs`; all small).**
- `onUpdate(s, () => { if (s.n < 10) s.n++ })` stops at 3, silently in production.
- A subscriber cannot refuse a write by throwing any more.
- `flush` is not exported from the index; tests will want it.
- `flush()` has no `try/finally`; a throw outside `each` leaves `G.due = 2` and the page dead.

**Why the built part converges.** Each place keeps the highest (number, who), parents clear children, and everything is exchanged at connect, so order and repeats do not matter. I found no counter-order. It stops holding where acceptance depends on the receiver: the clock window, `check`, forgetting, cursors.

## Is it the right thing?

The bet is half right. Agents do get offline, live and undo wrong. But they pick what they know, and most apps they build are a database with logins.

jods 7 wants to be the database: a store in server memory plus a file. That fits small shared documents (boards, lists, tools for a team, up to about 1 MB). Say so plainly. There the pitch of plain objects, direct writes, tiny, UI included is a real difference.

From memory, not checked: Yjs has undo limited to your own changes (`UndoManager` with tracked origins) and merges text, but data is not plain objects. Liveblocks has per-user undo, hosted. TinyBase has sync and persistence. Convex has real transactions but is not offline. Replicache/Zero order changes on the server.

Missing before anyone trusts it:
- Who is writing (`canWrite` gets no user or old value), and rooms.
- A store beyond one file; IndexedDB instead of localStorage (about 5 MB, blocking, and `saved()` stops saving silently at the limit; suspected).
- Versions; presence.
- A place to run it: a WebSocket server with memory does not fit serverless hosts.
- The random checks published as a public test.

Nobody needs:
- Pages connected through pages, any-order delivery as a feature, BroadcastChannel beside `saved()`.
- Another 1.4 kB off the core. People choose on trust, not on that.

## Three ideas

**1. Undo uses the same changes as sync.** App code: `const mine = history(board)`.
- Inside: the recorder that sync has (`compare`) hands each step its changes plus what was there before.
- Undo restores a place only if my change is still the last one there, tested by number and writer, not by value.
- A row comes back at its old position number with later inner changes kept. A row I added goes only if all inside is mine.
- Size: roughly 0.5 kB on top of live, replacing a separate recorder.
- Against: undo-only apps pull in most of live, and there is a copy and compare per turn.

**2. The server is the clock and the judge.** App code as in your file.
- Inside: the repairs of 1 to 4 above as one design. Server time in the first message; positions downwards only; unconfirmed set upwards (this is `waiting`); private "no"; floor; checksum.
- Size: roughly +0.7 kB.
- Against: "everything is a link" ends. The server is special and the mesh keeps the old send-all path.

**3. jods gives rows their ids.** App code: `board.tasks.push({ title })`.
- Inside: while a store is synced, an object pushed into a list without `id` gets a random one at the write. Development warns on small number ids.
- Size: about 80 B.
- Against: it writes a key nobody asked for, and positional lists of objects need a way out.

## Open questions

- **Fetch every 5 s:** not a step. Data from a server should enter through a link, or `mine.outside(fn)`.
- **Text:** enough for fields. Add `onLost(path, mine, theirs)` when an unconfirmed change loses, so an app can keep a copy. No letter merge.
- **Subscribers answering for ever:** put a depth in the message. Changes made in answer get depth + 1; stop at 3 with an error.
- **Versions:** a `version` in the first message. An older page goes read-only with a flag; saved data of another version is dropped after sending what was unsent.
- **Wrong clock:** idea 2.
- **Rooms and read permission:** one store per room, loaded at first connect. When read rights change, close the socket and reuse the fresh-start path.
- **Last one wins:** right for documents. For stock and money, the page adds a request row and the server's subscriber answers. No transactions in 7.0.

## Build / change / drop

- **A:** build. Change: export `flush`, `try/finally` in it, louder hint for a subscriber that writes what it reads.
- **B:** change to idea 1. Drop object entries, value tests and neighbor placement.
- **C:** build C2, C5, auto ids, depth, `onLost`. Change C1, C3, C4 as in idea 2. Drop two-way positions, answers with new numbers, and forgetting by time alone.
